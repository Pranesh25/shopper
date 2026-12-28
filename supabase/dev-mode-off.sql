-- Run before real shopkeepers join. Then turn off "Allow anonymous sign-ins" and remove
-- EXPO_PUBLIC_TEST_LOGIN from .env.local.

select cron.unschedule('dev-cleanup');
drop function public.dev_cleanup();
drop function public.dev_claim_shop(text);
drop function public.dev_claim_requests(text);

-- Put the original shop details function back.
create or replace function public.set_shop_details() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  prefix text := coalesce(nullif(upper(substr(regexp_replace(new.name, '[^A-Za-z]', '', 'g'), 1, 4)), ''), 'SHOP');
  digits int := 4;
  tries int := 0;
begin
  loop
    new.code := prefix || '-' || lpad(floor(random() * 10 ^ digits)::bigint::text, digits, '0');
    exit when not exists (select 1 from public.shops where code = new.code);
    tries := tries + 1;
    if tries % 5 = 0 then digits := digits + 1; end if;
  end loop;
  new.phone := coalesce((select u.phone from auth.users u where u.id = new.owner_id), '');
  return new;
end $$;

-- Removes any test users and their shops that are still there. This cannot be undone.
delete from auth.users where is_anonymous;
