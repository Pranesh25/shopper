-- Uber-style live dispatch for nearby shop requests:
--   * Expanding radius waves (1 km -> 3 km -> 5 km -> 10 km)
--   * Status lifecycle ('searching', 'fulfilled', 'cancelled', 'expired') + short TTL
--   * Per-wave notification log (prevents duplicate pings)
--   * Push token registry for background phone notifications via Expo Push
-- Privacy rule preserved: shops only ever see the requested word, distance, and timestamp.

-- 1. Upgrade public.requests with live dispatch lifecycle & wave state
alter table public.requests
  add column if not exists status text not null default 'searching'
    check (status in ('searching', 'fulfilled', 'cancelled', 'expired')),
  add column if not exists radius_km double precision not null default 1
    check (radius_km > 0 and radius_km <= 25),
  add column if not exists wave int not null default 1
    check (wave between 1 and 4),
  add column if not exists max_offers int not null default 5
    check (max_offers between 1 and 20),
  add column if not exists expires_at timestamptz not null default (now() + interval '10 minutes'),
  add column if not exists selected_shop_id uuid references public.shops (id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_requests_live
  on public.requests (type, status, expires_at)
  where status = 'searching';

create index if not exists idx_requests_customer_recent
  on public.requests (customer_id, created_at desc);

-- 2. Track which shops were already notified for each request/wave (never double-ping)
create table if not exists public.request_notifications (
  request_id uuid not null references public.requests (id) on delete cascade,
  shop_id uuid not null references public.shops (id) on delete cascade,
  wave int not null default 1 check (wave between 1 and 4),
  distance_km double precision,
  status text not null default 'sent' check (status in ('sent', 'offered', 'dismissed', 'muted')),
  sent_at timestamptz not null default now(),
  primary key (request_id, shop_id)
);

create index if not exists idx_request_notifications_shop
  on public.request_notifications (shop_id, sent_at desc);

alter table public.request_notifications enable row level security;
revoke all on public.request_notifications from anon, authenticated;

-- 3. Store Expo push tokens for background phone notifications
create table if not exists public.device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  shop_id uuid references public.shops (id) on delete cascade,
  expo_push_token text not null unique check (length(expo_push_token) between 10 and 255),
  platform text not null check (platform in ('ios', 'android', 'web')),
  updated_at timestamptz not null default now()
);

create index if not exists idx_device_tokens_user on public.device_tokens (user_id);
create index if not exists idx_device_tokens_shop on public.device_tokens (shop_id) where shop_id is not null;

alter table public.device_tokens enable row level security;
revoke all on public.device_tokens from anon, authenticated;

-- 4. Eligible shops for a live request within its current radius wave
create or replace function public.shops_to_ask(p_request uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.requests r
  join public.shops s on s.type = r.type
    and s.visible
    and coalesce(s.is_open, true)
    and s.owner_id <> r.customer_id
  where r.id = p_request
    and r.status = 'searching'
    and r.expires_at > now()
    and public.distance_km(r.lat, r.lng, s.lat, s.lng) <= r.radius_km
    and not exists (
      select 1 from public.items i
      where i.shop_id = s.id and public.has_word(i.name, r.terms)
    )
    and not exists (
      select 1 from public.mutes m
      where m.shop_id = s.id and m.word = r.word and (m.until is null or m.until > now())
    )
    and not exists (
      select 1 from public.offers o
      where o.request_id = r.id and o.shop_id = s.id
    )
    and not exists (
      select 1 from public.request_notifications rn
      where rn.request_id = r.id and rn.shop_id = s.id and rn.status in ('dismissed', 'muted')
    )
$$;

-- Helper: radius in km for each wave (1 -> 1 km, 2 -> 3 km, 3 -> 5 km, 4 -> 10 km)
create or replace function public.wave_radius_km(p_wave int) returns double precision
language sql immutable set search_path = '' as $$
  select case
    when p_wave <= 1 then 1.0
    when p_wave = 2 then 3.0
    when p_wave = 3 then 5.0
    else 10.0
  end
$$;

-- Internal: record newly targeted shops for the current wave so each shop is pinged at most once
create or replace function public.record_wave_notifications(p_request uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  inserted_count int := 0;
begin
  with req as (
    select id, wave, lat, lng from public.requests where id = p_request
  ),
  targets as (
    select req.id as request_id, s.id as shop_id, req.wave,
      public.distance_km(req.lat, req.lng, s.lat, s.lng) as distance_km
    from req
    join public.shops s on s.id in (select * from public.shops_to_ask(req.id))
  ),
  ins as (
    insert into public.request_notifications (request_id, shop_id, wave, distance_km)
    select request_id, shop_id, wave, distance_km from targets
    on conflict (request_id, shop_id) do nothing
    returning 1
  )
  select count(*) into inserted_count from ins;
  return inserted_count;
end $$;

-- Internal: build consistent buyer-facing request snapshot
create or replace function public.request_summary(p_request uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id,
    'status', case when r.status = 'searching' and r.expires_at <= now() then 'expired' else r.status end,
    'wave', r.wave,
    'radius_km', r.radius_km,
    'expires_at', r.expires_at,
    'selected_shop_id', r.selected_shop_id,
    'offers_count', (select count(*) from public.offers o where o.request_id = r.id),
    'asked', (select count(*) from public.shops_to_ask(r.id))
           + (select count(*) from public.offers o where o.request_id = r.id)
  )
  from public.requests r
  where r.id = p_request
$$;

-- 5. Buyer: create or reuse a live request; auto-expands up to wave 3 (5 km) if closer rings are empty
create or replace function public.ask_shops(
  p_word text,
  p_terms text[],
  p_type text,
  p_lat double precision default null,
  p_lng double precision default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  request_id uuid;
  w int;
  eligible int;
begin
  if auth.uid() is null then raise exception 'log in first'; end if;

  select r.id into request_id
  from public.requests r
  where r.customer_id = auth.uid()
    and r.word = lower(btrim(p_word))
    and r.type = p_type
    and r.status = 'searching'
    and r.expires_at > now()
  order by r.created_at desc
  limit 1;

  if request_id is null then
    if (select count(*) from public.requests r
        where r.customer_id = auth.uid() and r.created_at > now() - interval '1 hour') >= 10 then
      raise exception 'too many requests, try again later';
    end if;

    insert into public.requests (customer_id, word, terms, type, lat, lng, wave, radius_km, status, expires_at)
    values (
      auth.uid(), lower(btrim(p_word)), p_terms, p_type, p_lat, p_lng,
      1, public.wave_radius_km(1), 'searching', now() + interval '10 minutes'
    )
    returning id into request_id;

    -- Start at 1 km; if nobody is in range yet, step up through 3 km -> 5 km immediately.
    for w in 1..3 loop
      update public.requests
      set wave = w, radius_km = public.wave_radius_km(w), updated_at = now()
      where id = request_id;
      perform public.record_wave_notifications(request_id);
      select count(*) into eligible from public.shops_to_ask(request_id);
      exit when eligible > 0;
    end loop;
  end if;

  return public.request_summary(request_id);
end $$;

-- 6. Buyer: expand live search to the next radius wave (1 -> 3 -> 5 -> 10 km)
create or replace function public.expand_request_wave(p_request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  req record;
  next_wave int;
  new_targets int := 0;
begin
  select * into req from public.requests
  where id = p_request and customer_id = auth.uid();

  if req.id is null then raise exception 'request not found'; end if;

  if req.status = 'searching' and req.expires_at <= now() then
    update public.requests set status = 'expired', updated_at = now() where id = p_request;
    return public.request_summary(p_request) || jsonb_build_object('new_targets', 0);
  end if;

  if req.status <> 'searching' or req.wave >= 4 then
    return public.request_summary(p_request) || jsonb_build_object('new_targets', 0);
  end if;

  next_wave := req.wave + 1;
  update public.requests
  set wave = next_wave,
      radius_km = public.wave_radius_km(next_wave),
      updated_at = now()
  where id = p_request;

  new_targets := public.record_wave_notifications(p_request);
  return public.request_summary(p_request) || jsonb_build_object('new_targets', new_targets);
end $$;

-- 7. Buyer: cancel a live search or lock in a chosen shop offer
create or replace function public.cancel_request(p_request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.requests
  set status = 'cancelled', updated_at = now()
  where id = p_request and customer_id = auth.uid() and status = 'searching';
  if not found then
    raise exception 'this request is no longer active';
  end if;
  return public.request_summary(p_request);
end $$;

create or replace function public.select_request_offer(p_request uuid, p_shop uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.requests r
    join public.offers o on o.request_id = r.id and o.shop_id = p_shop
    where r.id = p_request and r.customer_id = auth.uid()
  ) then
    raise exception 'offer not found';
  end if;

  update public.requests
  set status = 'fulfilled', selected_shop_id = p_shop, updated_at = now()
  where id = p_request and customer_id = auth.uid();

  return public.request_summary(p_request);
end $$;

-- 8. Seller: incoming requests (same privacy-safe columns: id, word, distance_km, created_at)
create or replace function public.incoming_requests()
returns table (id uuid, word text, distance_km double precision, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.word, public.distance_km(r.lat, r.lng, s.lat, s.lng), r.created_at
  from public.shops s
  join public.requests r on r.type = s.type
    and r.status = 'searching'
    and r.expires_at > now()
  where s.owner_id = auth.uid() and s.id in (select * from public.shops_to_ask(r.id))
  order by r.created_at desc
  limit 30
$$;

-- 9. Seller: answer with 'offer', 'dismiss' (out of stock for this request), 'later' (24h mute), or 'never'
create or replace function public.answer_request(p_request uuid, p_action text, p_price numeric default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  shop uuid;
  asked text;
  offer_count int;
  cap int;
begin
  select s.id into shop from public.shops s where s.owner_id = auth.uid();
  if shop is null or shop not in (select * from public.shops_to_ask(p_request)) then
    raise exception 'this request is no longer open';
  end if;

  if p_action = 'offer' then
    insert into public.offers (request_id, shop_id, price) values (p_request, shop, p_price);
    insert into public.request_notifications (request_id, shop_id, wave, status)
    select r.id, shop, r.wave, 'offered' from public.requests r where r.id = p_request
    on conflict (request_id, shop_id) do update set status = 'offered';

    select count(*), max(r.max_offers) into offer_count, cap
    from public.offers o
    join public.requests r on r.id = o.request_id
    where o.request_id = p_request;

    if offer_count >= cap then
      update public.requests set status = 'fulfilled', updated_at = now() where id = p_request;
    end if;
  elsif p_action = 'dismiss' then
    insert into public.request_notifications (request_id, shop_id, wave, status)
    select r.id, shop, r.wave, 'dismissed' from public.requests r where r.id = p_request
    on conflict (request_id, shop_id) do update set status = 'dismissed';
  elsif p_action in ('later', 'never') then
    select r.word into asked from public.requests r where r.id = p_request;
    insert into public.mutes (shop_id, word, until)
    values (shop, asked, case when p_action = 'later' then now() + interval '24 hours' end)
    on conflict (shop_id, word) do update set until = excluded.until;

    insert into public.request_notifications (request_id, shop_id, wave, status)
    select r.id, shop, r.wave, 'muted' from public.requests r where r.id = p_request
    on conflict (request_id, shop_id) do update set status = 'muted';
  else
    raise exception 'unknown answer';
  end if;
end $$;

-- 10. Push token registration (bound to signed-in user & their shop if they own one)
create or replace function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  my_shop uuid;
begin
  if auth.uid() is null then raise exception 'log in first'; end if;
  if p_platform not in ('ios', 'android', 'web') then raise exception 'invalid platform'; end if;
  if length(btrim(p_token)) < 10 or length(btrim(p_token)) > 255 then raise exception 'invalid token'; end if;

  select s.id into my_shop from public.shops s where s.owner_id = auth.uid() limit 1;

  insert into public.device_tokens (user_id, shop_id, expo_push_token, platform, updated_at)
  values (auth.uid(), my_shop, btrim(p_token), p_platform, now())
  on conflict (expo_push_token) do update set
    user_id = excluded.user_id,
    shop_id = excluded.shop_id,
    platform = excluded.platform,
    updated_at = now();
end $$;

create or replace function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.device_tokens
  where user_id = auth.uid() and expo_push_token = btrim(p_token)
$$;

-- 11. Service-role-only lookup for the Edge Function that sends Expo Push + Realtime Broadcast
create or replace function public.get_wave_push_targets(p_request uuid, p_wave int default null)
returns table (
  shop_id uuid,
  word text,
  distance_km double precision,
  wave int,
  radius_km double precision,
  expo_push_token text
)
language sql stable security definer set search_path = '' as $$
  select rn.shop_id, r.word, rn.distance_km, rn.wave, r.radius_km, dt.expo_push_token
  from public.request_notifications rn
  join public.requests r on r.id = rn.request_id
  left join public.device_tokens dt on dt.shop_id = rn.shop_id
  where rn.request_id = p_request
    and rn.status = 'sent'
    and r.status = 'searching'
    and r.expires_at > now()
    and (p_wave is null or rn.wave = p_wave)
$$;

-- 12. Lock down internal/service functions and grant only intended client RPCs
revoke execute on function
  public.wave_radius_km(int),
  public.record_wave_notifications(uuid),
  public.request_summary(uuid),
  public.get_wave_push_targets(uuid, int)
from public, anon, authenticated;

revoke execute on function
  public.expand_request_wave(uuid),
  public.cancel_request(uuid),
  public.select_request_offer(uuid, uuid),
  public.register_push_token(text, text),
  public.unregister_push_token(text)
from public, anon;

grant execute on function
  public.expand_request_wave(uuid),
  public.cancel_request(uuid),
  public.select_request_offer(uuid, uuid),
  public.register_push_token(text, text),
  public.unregister_push_token(text)
to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.get_wave_push_targets(uuid, int) to service_role;
  end if;
end $$;
