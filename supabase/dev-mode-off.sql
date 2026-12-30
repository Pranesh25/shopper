-- Run before real shopkeepers join. Then turn off "Allow anonymous sign-ins" and remove
-- EXPO_PUBLIC_TEST_LOGIN from .env.local.

select cron.unschedule('dev-cleanup');
drop function public.dev_cleanup();
drop function public.dev_claim_shop(text);
drop function public.dev_claim_requests(text);

-- Put the production shop details function back (preserves slug & Google email defaults).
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
  select coalesce(u.phone, ''), coalesce(nullif(btrim(new.email), ''), coalesce(u.email, ''))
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

revoke execute on function public.set_shop_details() from public, anon, authenticated;

-- Removes any test users and their shops that are still there. This cannot be undone.
delete from auth.users where is_anonymous;
