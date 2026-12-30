-- Buyers can ask nearby shops for something they do not list, and shops can answer.
-- Run once, after viewer.sql. A shop never learns who is asking: only the word and the distance.

create function public.distance_km(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision language sql immutable set search_path = '' as $$
  select case when a_lat is null or a_lng is null or b_lat is null or b_lng is null then null else
    round((6371 * 2 * asin(least(1, sqrt(
      power(sin(radians(b_lat - a_lat) / 2), 2) +
      cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2)
    ))))::numeric, 1)::double precision
  end
$$;

-- True when the text has one of the words as a whole word, so "tel" does not match "telephone".
create function public.has_word(p_text text, p_terms text[]) returns boolean
language sql immutable set search_path = '' as $$
  select exists (
    select 1 from unnest(p_terms) t, unnest(array['', 's', 'es']) ending
    where length(btrim(t)) >= 2 and position(
      ' ' || lower(btrim(t)) || ending || ' ' in
      ' ' || regexp_replace(lower(p_text), '[0-9\s().,;:/&+*_|!?"\[\]{}-]+', ' ', 'g') || ' ') > 0
  )
$$;

-- The shop search now takes the word in its different spellings, and returns where each shop is.
drop function public.find_shops(text, double precision, double precision);

create function public.find_shops(p_terms text[] default '{}', p_lat double precision default null, p_lng double precision default null)
returns table (id uuid, name text, type text, sells text, address text, lat double precision, lng double precision,
               distance_km double precision, matches jsonb)
language sql stable security definer set search_path = '' as $$
  with found as (
    select s.id, s.name, s.type, s.sells, s.address, s.lat, s.lng,
      public.distance_km(p_lat, p_lng, s.lat, s.lng) as distance_km,
      coalesce((
        select jsonb_agg(jsonb_build_object('name', m.name, 'price', m.price))
        from (
          select i.name, i.price from public.items i
          where i.shop_id = s.id and (i.stock is null or i.stock > 0) and public.has_word(i.name, p_terms)
          order by i.seq limit 5
        ) m
      ), '[]'::jsonb) as matches
    from public.shops s
    where s.visible
  )
  select f.id, f.name, f.type, f.sells, f.address, f.lat, f.lng, f.distance_km, f.matches
  from found f
  where cardinality(p_terms) = 0
    or jsonb_array_length(f.matches) > 0
    or public.has_word(f.name || ' ' || f.sells, p_terms)
  order by f.distance_km nulls last, f.name
  limit 50
$$;

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  word text not null check (length(word) between 2 and 40),
  terms text[] not null check (cardinality(terms) between 1 and 12),
  type text not null,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);

create table public.offers (
  request_id uuid not null references public.requests (id) on delete cascade,
  shop_id uuid not null references public.shops (id) on delete cascade,
  price numeric not null check (price > 0 and price < 10000000),
  created_at timestamptz not null default now(),
  primary key (request_id, shop_id)
);

-- What a shop does not want to be asked about. No end date means never.
create table public.mutes (
  shop_id uuid not null references public.shops (id) on delete cascade,
  word text not null,
  until timestamptz,
  primary key (shop_id, word)
);

-- Nobody reads or writes these tables directly; only the functions below do.
alter table public.requests enable row level security;
alter table public.offers enable row level security;
alter table public.mutes enable row level security;
revoke all on public.requests, public.offers, public.mutes from anon, authenticated;

-- The shops a request still goes to: right kind, visible, within 5 km, not already listing it.
create function public.shops_to_ask(p_request uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.requests r
  join public.shops s on s.type = r.type and s.visible and s.owner_id <> r.customer_id
  where r.id = p_request
    and r.created_at > now() - interval '2 hours'
    and public.distance_km(r.lat, r.lng, s.lat, s.lng) <= 5
    and not exists (select 1 from public.items i where i.shop_id = s.id and public.has_word(i.name, r.terms))
    and not exists (select 1 from public.mutes m
                    where m.shop_id = s.id and m.word = r.word and (m.until is null or m.until > now()))
    and not exists (select 1 from public.offers o where o.request_id = r.id and o.shop_id = s.id)
$$;

-- Buyer: send a request, or get back the one already open for the same word.
create function public.ask_shops(p_word text, p_terms text[], p_type text,
  p_lat double precision default null, p_lng double precision default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  request uuid;
begin
  if auth.uid() is null then raise exception 'log in first'; end if;
  select r.id into request from public.requests r
  where r.customer_id = auth.uid() and r.word = lower(btrim(p_word)) and r.type = p_type
    and r.created_at > now() - interval '2 hours'
  order by r.created_at desc limit 1;
  if request is null then
    if (select count(*) from public.requests r
        where r.customer_id = auth.uid() and r.created_at > now() - interval '1 hour') >= 10 then
      raise exception 'too many requests, try again later';
    end if;
    insert into public.requests (customer_id, word, terms, type, lat, lng)
    values (auth.uid(), lower(btrim(p_word)), p_terms, p_type, p_lat, p_lng)
    returning id into request;
  end if;
  return jsonb_build_object('id', request, 'asked',
    (select count(*) from public.shops_to_ask(request)) +
    (select count(*) from public.offers o where o.request_id = request));
end $$;

-- Buyer: the shops that answered one of their own requests.
create function public.request_offers(p_request uuid)
returns table (shop_id uuid, name text, price numeric, distance_km double precision, lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, o.price, public.distance_km(r.lat, r.lng, s.lat, s.lng), s.lat, s.lng
  from public.requests r
  join public.offers o on o.request_id = r.id
  join public.shops s on s.id = o.shop_id and s.visible
  where r.id = p_request and r.customer_id = auth.uid()
  order by 4 nulls last, 3
$$;

-- Seller: what nearby buyers are asking for right now.
create function public.incoming_requests()
returns table (id uuid, word text, distance_km double precision, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.word, public.distance_km(r.lat, r.lng, s.lat, s.lng), r.created_at
  from public.shops s
  join public.requests r on r.type = s.type and r.created_at > now() - interval '2 hours'
  where s.owner_id = auth.uid() and s.id in (select * from public.shops_to_ask(r.id))
  order by r.created_at desc
  limit 30
$$;

-- Seller: 'offer' with a price, 'later' (quiet for 24 hours) or 'never'.
create function public.answer_request(p_request uuid, p_action text, p_price numeric default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  shop uuid;
  asked text;
begin
  select s.id into shop from public.shops s where s.owner_id = auth.uid();
  if shop is null or shop not in (select * from public.shops_to_ask(p_request)) then
    raise exception 'this request is no longer open';
  end if;
  if p_action = 'offer' then
    insert into public.offers (request_id, shop_id, price) values (p_request, shop, p_price);
  elsif p_action in ('later', 'never') then
    select r.word into asked from public.requests r where r.id = p_request;
    insert into public.mutes (shop_id, word, until)
    values (shop, asked, case when p_action = 'later' then now() + interval '24 hours' end)
    on conflict (shop_id, word) do update set until = excluded.until;
  else
    raise exception 'unknown answer';
  end if;
end $$;

revoke execute on function public.distance_km(double precision, double precision, double precision, double precision),
  public.has_word(text, text[]), public.shops_to_ask(uuid) from public, anon, authenticated;
revoke execute on function public.find_shops(text[], double precision, double precision),
  public.ask_shops(text, text[], text, double precision, double precision), public.request_offers(uuid),
  public.incoming_requests(), public.answer_request(uuid, text, numeric) from public, anon;
grant execute on function public.find_shops(text[], double precision, double precision),
  public.ask_shops(text, text[], text, double precision, double precision), public.request_offers(uuid),
  public.incoming_requests(), public.answer_request(uuid, text, numeric) to authenticated;
