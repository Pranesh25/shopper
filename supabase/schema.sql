-- Shopper database. Run this once in Supabase: SQL Editor > New query > paste > Run.
-- The rule that matters: a shopkeeper can only ever read or change rows of their own shop.
-- It is enforced here, in the database, so a modified app cannot get around it.

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  code text not null unique,
  owner_name text not null default '',
  phone text not null default '',
  name text not null check (length(btrim(name)) > 0),
  sells text not null default '',
  type text not null default 'general',
  address text not null default '',
  upi_id text not null default '',
  created_at timestamptz not null default now()
);

-- Gives every new shop a short ID such as RAJU-4821, and takes the phone number from the login.
create function public.set_shop_details() returns trigger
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

revoke execute on function public.set_shop_details() from public, anon, authenticated;

create trigger shop_details before insert on public.shops
for each row execute function public.set_shop_details();

create table public.items (
  shop_id uuid not null references public.shops (id) on delete cascade,
  id text not null,
  seq bigint generated always as identity,
  name text not null,
  price numeric not null,
  stock numeric,
  primary key (shop_id, id)
);

create table public.customers (
  shop_id uuid not null references public.shops (id) on delete cascade,
  id text not null,
  seq bigint generated always as identity,
  name text not null,
  phone text not null default '',
  created_at bigint not null,
  primary key (shop_id, id)
);

create table public.bills (
  shop_id uuid not null references public.shops (id) on delete cascade,
  id text not null,
  seq bigint generated always as identity,
  customer_id text,
  lines jsonb not null,
  total numeric not null,
  method text not null check (method in ('cash', 'upi', 'udhaar')),
  at bigint not null,
  primary key (shop_id, id)
);

create table public.payments (
  shop_id uuid not null references public.shops (id) on delete cascade,
  id text not null,
  seq bigint generated always as identity,
  customer_id text not null,
  amount numeric not null,
  method text not null check (method in ('cash', 'upi')),
  at bigint not null,
  primary key (shop_id, id)
);

create table public.appointments (
  shop_id uuid not null references public.shops (id) on delete cascade,
  id text not null,
  seq bigint generated always as identity,
  name text not null,
  service text not null default '',
  day text not null,
  time text not null,
  done boolean not null default false,
  primary key (shop_id, id)
);

-- Privacy rules -------------------------------------------------------------

alter table public.shops enable row level security;
revoke all on public.shops from anon, authenticated;
grant select on public.shops to authenticated;
-- The app cannot choose or change the shop ID, the owner or the phone number.
grant insert (owner_name, name, sells, type, address, upi_id) on public.shops to authenticated;
grant update (owner_name, name, sells, type, address, upi_id) on public.shops to authenticated;

create policy "read own shop" on public.shops for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "create own shop" on public.shops for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "change own shop" on public.shops for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['items', 'customers', 'bills', 'payments', 'appointments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create policy "own shop only" on public.%I for all to authenticated
         using (shop_id in (select id from public.shops where owner_id = (select auth.uid())))
         with check (shop_id in (select id from public.shops where owner_id = (select auth.uid())))', t);
  end loop;
end $$;
