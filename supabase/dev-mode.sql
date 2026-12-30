-- DEVELOPMENT ONLY. Test login without SMS codes, and test data that deletes itself.
-- Run after schema.sql. Before real shopkeepers join, run dev-mode-off.sql.
-- Test users are Supabase "anonymous" users: turn on "Allow anonymous sign-ins".

-- A test user has no verified phone, so the shop keeps the number typed at login.
-- Preserves slug generation and optional Google email fallback if storefront.sql/google-auth.sql are applied.
create or replace function public.set_shop_details() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  prefix text := coalesce(nullif(upper(substr(regexp_replace(new.name, '[^A-Za-z]', '', 'g'), 1, 4)), ''), 'SHOP');
  base_slug text;
  candidate text;
  digits int := 4;
  tries int := 0;
begin
  loop
    new.code := prefix || '-' || lpad(floor(random() * 10 ^ digits)::bigint::text, digits, '0');
    exit when not exists (select 1 from public.shops where code = new.code);
    tries := tries + 1;
    if tries % 5 = 0 then digits := digits + 1; end if;
  end loop;
  select
    case
      when coalesce(nullif(u.phone, ''), '') <> '' then u.phone
      when u.is_anonymous and coalesce(u.raw_user_meta_data ->> 'dev_phone', '') <> ''
        then '91' || (u.raw_user_meta_data ->> 'dev_phone')
      else ''
    end,
    coalesce(nullif(btrim(new.email), ''), coalesce(u.email, ''))
  into new.phone, new.email
  from auth.users u where u.id = new.owner_id;
  new.phone := coalesce(new.phone, '');
  new.email := coalesce(new.email, '');
  if coalesce(btrim(new.slug), '') = '' then
    base_slug := trim(both '-' from regexp_replace(lower(new.name), '[^a-z0-9]+', '-', 'g'));
    if length(base_slug) < 3 then base_slug := 'shop'; end if;
    base_slug := left(base_slug, 30);
    candidate := base_slug;
    tries := 0;
    while exists (select 1 from public.shops where slug = candidate) loop
      tries := tries + 1;
      candidate := left(base_slug, 28) || '-' || floor(10 + random() * 899)::int::text;
      if tries > 20 then
        candidate := 'shop-' || floor(10000 + random() * 89999)::int::text;
      end if;
    end loop;
    new.slug := candidate;
  else
    new.slug := lower(btrim(new.slug));
  end if;
  return new;
end $$;

-- Typing the same number again brings back the same test shop. Anyone who types the number
-- gets it, which is why this only ever moves shops between test users.
create function public.dev_claim_shop(p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'test login only';
  end if;
  update public.shops set owner_id = auth.uid()
  where id = (
      select s.id from public.shops s join auth.users u on u.id = s.owner_id
      where s.phone = '91' || p_phone and u.is_anonymous
      order by s.created_at desc limit 1)
    and not exists (select 1 from public.shops where owner_id = auth.uid());
end $$;

revoke execute on function public.dev_claim_shop(text) from public, anon;
grant execute on function public.dev_claim_shop(text) to authenticated;

-- A buyer logging in again with the same number gets their requests and orders back.
create or replace function public.dev_claim_requests(p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'test login only';
  end if;
  update public.requests r set customer_id = auth.uid() from auth.users u
  where u.id = r.customer_id and u.is_anonymous and u.raw_user_meta_data ->> 'dev_phone' = p_phone;
  update public.orders o set buyer_id = auth.uid() from auth.users u
  where u.id = o.buyer_id and u.is_anonymous and u.raw_user_meta_data ->> 'dev_phone' = p_phone;
end $$;

revoke execute on function public.dev_claim_requests(text) from public, anon;
grant execute on function public.dev_claim_requests(text) to authenticated;

-- Deletes test shops (with their customers, bills and so on) 24 hours after they were made.
-- Real, phone-verified users are never touched.
create function public.dev_cleanup() returns void
language sql security definer set search_path = '' as $$
  delete from public.shops s using auth.users u
  where u.id = s.owner_id and u.is_anonymous and s.created_at < now() - interval '24 hours';
  delete from auth.users u
  where u.is_anonymous and u.created_at < now() - interval '24 hours'
    and not exists (select 1 from public.shops s where s.owner_id = u.id);
$$;

revoke execute on function public.dev_cleanup() from public, anon, authenticated;

-- schedule
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('dev-cleanup', '15 * * * *', 'select public.dev_cleanup()');
