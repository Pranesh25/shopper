-- Storefront Studio, rich product listings, delivery/pickup fulfillment, and public guest browsing.
-- Run once in Supabase SQL Editor, AFTER schema.sql, viewer.sql, requests.sql, and orders.sql.
-- Safe to keep private tables locked down: only explicit RPCs expose public storefront fields.

-- 1. Branded shop customization & fulfillment fields -----------------------------------------------
alter table public.shops
  add column if not exists slug text,
  add column if not exists bio text not null default '',
  add column if not exists brand_color text not null default '#0f766e'
    check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists logo_url text not null default '',
  add column if not exists banner_url text not null default '',
  add column if not exists instagram text not null default '',
  add column if not exists website text not null default '',
  add column if not exists open_hours text not null default '',
  add column if not exists is_open boolean not null default true,
  add column if not exists offers_pickup boolean not null default true,
  add column if not exists offers_delivery boolean not null default false,
  add column if not exists delivery_fee numeric not null default 0 check (delivery_fee >= 0),
  add column if not exists delivery_min numeric not null default 0 check (delivery_min >= 0),
  add column if not exists delivery_eta text not null default '',
  add column if not exists whatsapp text not null default '',
  add column if not exists email text not null default '';

-- Backfill unique handles for any existing shops.
update public.shops
set slug = lower(regexp_replace(coalesce(nullif(code, ''), 'shop-' || left(id::text, 6)), '[^a-zA-Z0-9]+', '-', 'g'))
where slug is null;

alter table public.shops
  add constraint shops_slug_format check (slug is null or slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  add constraint shops_slug_unique unique (slug);

-- Normalize & default slug on insert/update.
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
  new.phone := coalesce((select u.phone from auth.users u where u.id = new.owner_id), '');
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

grant insert (slug, bio, brand_color, logo_url, banner_url, instagram, website, open_hours, is_open, offers_pickup, offers_delivery, delivery_fee, delivery_min, delivery_eta, whatsapp, email) on public.shops to authenticated;
grant update (slug, bio, brand_color, logo_url, banner_url, instagram, website, open_hours, is_open, offers_pickup, offers_delivery, delivery_fee, delivery_min, delivery_eta, whatsapp, email) on public.shops to authenticated;

-- Real-time unique shop handle check during onboarding (returns true when unused).
create or replace function public.is_slug_available(p_slug text) returns boolean
language sql stable security definer set search_path = '' as $$
  select lower(btrim(p_slug)) ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'
    and not exists (select 1 from public.shops s where lower(s.slug) = lower(btrim(p_slug)))
$$;

revoke execute on function public.is_slug_available(text) from public;
grant execute on function public.is_slug_available(text) to anon, authenticated;

-- 2. Rich product & service metadata -------------------------------------------------------------
alter table public.items
  add column if not exists description text not null default '',
  add column if not exists brand text not null default '',
  add column if not exists category text not null default '',
  add column if not exists mrp numeric check (mrp is null or mrp >= 0),
  add column if not exists image_url text not null default '',
  add column if not exists featured boolean not null default false;

-- 3. Order fulfillment (pickup / delivery + address + note + fee) --------------------------------
alter table public.orders
  add column if not exists fulfillment text not null default 'pickup' check (fulfillment in ('pickup', 'delivery')),
  add column if not exists delivery_address text not null default '',
  add column if not exists note text not null default '',
  add column if not exists delivery_fee numeric not null default 0 check (delivery_fee >= 0);

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('new', 'accepted', 'ready', 'out_for_delivery', 'done', 'declined', 'cancelled'));

-- 4. Public storefront discovery & viewing (guest-friendly for postrama.com / share links) -------
drop function if exists public.find_shops(text[], double precision, double precision);

create function public.find_shops(
  p_terms text[] default '{}',
  p_lat double precision default null,
  p_lng double precision default null
)
returns table (
  id uuid,
  slug text,
  name text,
  type text,
  sells text,
  bio text,
  brand_color text,
  logo_url text,
  banner_url text,
  address text,
  open_hours text,
  is_open boolean,
  offers_pickup boolean,
  offers_delivery boolean,
  delivery_fee numeric,
  delivery_eta text,
  lat double precision,
  lng double precision,
  distance_km double precision,
  matches jsonb
)
language sql stable security definer set search_path = '' as $$
  with found as (
    select s.id, s.slug, s.name, s.type, s.sells, s.bio, s.brand_color, s.logo_url, s.banner_url,
      s.address, s.open_hours, s.is_open, s.offers_pickup, s.offers_delivery, s.delivery_fee, s.delivery_eta,
      s.lat, s.lng,
      public.distance_km(p_lat, p_lng, s.lat, s.lng) as distance_km,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', m.id, 'name', m.name, 'price', m.price, 'mrp', m.mrp,
          'brand', m.brand, 'category', m.category, 'imageUrl', m.image_url, 'featured', m.featured
        ))
        from (
          select i.id, i.name, i.price, i.mrp, i.brand, i.category, i.image_url, i.featured
          from public.items i
          where i.shop_id = s.id and (i.stock is null or i.stock > 0)
            and public.has_word(i.name || ' ' || i.brand || ' ' || i.category, p_terms)
          order by i.featured desc, i.seq limit 5
        ) m
      ), '[]'::jsonb) as matches
    from public.shops s
    where s.visible
  )
  select f.id, f.slug, f.name, f.type, f.sells, f.bio, f.brand_color, f.logo_url, f.banner_url,
    f.address, f.open_hours, f.is_open, f.offers_pickup, f.offers_delivery, f.delivery_fee, f.delivery_eta,
    f.lat, f.lng, f.distance_km, f.matches
  from found f
  where cardinality(p_terms) = 0
    or jsonb_array_length(f.matches) > 0
    or public.has_word(f.name || ' ' || f.sells || ' ' || f.bio || ' ' || coalesce(f.slug, ''), p_terms)
  order by f.is_open desc, f.distance_km nulls last, f.name
  limit 50
$$;

create or replace function public.view_shop(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id,
    'slug', s.slug,
    'name', s.name,
    'type', s.type,
    'sells', s.sells,
    'bio', s.bio,
    'brandColor', s.brand_color,
    'logoUrl', s.logo_url,
    'bannerUrl', s.banner_url,
    'instagram', s.instagram,
    'website', s.website,
    'address', s.address,
    'openHours', s.open_hours,
    'isOpen', s.is_open,
    'offersPickup', s.offers_pickup,
    'offersDelivery', s.offers_delivery,
    'deliveryFee', s.delivery_fee,
    'deliveryMin', s.delivery_min,
    'deliveryEta', s.delivery_eta,
    'phone', right(s.phone, 10),
    'lat', s.lat,
    'lng', s.lng,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id,
        'name', i.name,
        'price', i.price,
        'mrp', i.mrp,
        'brand', i.brand,
        'category', i.category,
        'description', i.description,
        'imageUrl', i.image_url,
        'featured', i.featured
      ) order by i.featured desc, i.seq)
      from public.items i where i.shop_id = s.id and (i.stock is null or i.stock > 0)
    ), '[]'::jsonb))
  from public.shops s
  where s.id = p_id and s.visible
$$;

create or replace function public.view_shop_by_slug(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.view_shop(s.id)
  from public.shops s
  where lower(s.slug) = lower(btrim(p_slug)) and s.visible
  limit 1
$$;

-- Allow guests (anon) to discover and view visible storefronts; private tables stay locked.
revoke execute on function public.find_shops(text[], double precision, double precision) from public;
revoke execute on function public.view_shop(uuid) from public;
revoke execute on function public.view_shop_by_slug(text) from public;
grant execute on function public.find_shops(text[], double precision, double precision) to anon, authenticated;
grant execute on function public.view_shop(uuid) to anon, authenticated;
grant execute on function public.view_shop_by_slug(text) to anon, authenticated;

-- 5. Updated order functions with fulfillment, delivery fee & out_for_delivery -------------------
drop function if exists public.place_order(uuid, jsonb);

create function public.place_order(
  p_shop uuid,
  p_lines jsonb,
  p_fulfillment text default 'pickup',
  p_delivery_address text default '',
  p_note text default ''
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text;
  v_shop record;
  v_entry jsonb;
  v_item record;
  v_qty int;
  v_lines jsonb := '[]';
  v_subtotal numeric := 0;
  v_fee numeric := 0;
  v_mode text := coalesce(nullif(btrim(p_fulfillment), ''), 'pickup');
  v_order uuid;
begin
  select case when u.is_anonymous then '91' || (u.raw_user_meta_data ->> 'dev_phone') else u.phone end
  into v_phone from auth.users u where u.id = auth.uid();
  if coalesce(v_phone, '') = '' then raise exception 'log in with a phone number first'; end if;

  select s.id, s.offers_pickup, s.offers_delivery, s.delivery_fee, s.delivery_min
  into v_shop from public.shops s where s.id = p_shop and s.visible;
  if not found then
    raise exception 'this shop is not taking orders';
  end if;
  if v_mode not in ('pickup', 'delivery') then raise exception 'wrong fulfillment type'; end if;
  if v_mode = 'delivery' and not v_shop.offers_delivery then
    raise exception 'this shop does not deliver';
  end if;
  if v_mode = 'delivery' and length(btrim(coalesce(p_delivery_address, ''))) < 5 then
    raise exception 'enter a delivery address';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 50 then
    raise exception 'the list is empty or too long';
  end if;
  if (select count(*) from public.orders o
      where o.buyer_id = auth.uid() and o.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'too many orders, try again later';
  end if;
  for v_entry in select * from jsonb_array_elements(p_lines) loop
    v_qty := (v_entry ->> 'qty')::int;
    if v_qty is null or v_qty not between 1 and 99 then raise exception 'wrong quantity'; end if;
    select i.name, i.price into v_item from public.items i
    where i.shop_id = p_shop and i.name = v_entry ->> 'name' and (i.stock is null or i.stock > 0)
    order by i.seq limit 1;
    if not found then raise exception 'not available: %', v_entry ->> 'name'; end if;
    v_lines := v_lines || jsonb_build_object('name', v_item.name, 'price', v_item.price, 'qty', v_qty);
    v_subtotal := v_subtotal + v_item.price * v_qty;
  end loop;
  if v_mode = 'delivery' then
    if v_shop.delivery_min > 0 and v_subtotal < v_shop.delivery_min then
      raise exception 'minimum order for delivery is %', v_shop.delivery_min;
    end if;
    v_fee := coalesce(v_shop.delivery_fee, 0);
  end if;
  insert into public.orders (shop_id, buyer_id, buyer_phone, lines, total, fulfillment, delivery_address, note, delivery_fee)
  values (p_shop, auth.uid(), v_phone, v_lines, v_subtotal + v_fee, v_mode,
          case when v_mode = 'delivery' then left(btrim(p_delivery_address), 300) else '' end,
          left(btrim(coalesce(p_note, '')), 300), v_fee)
  returning id into v_order;
  return v_order;
end $$;

drop function if exists public.my_orders();
create function public.my_orders()
returns table (
  id uuid, shop_id uuid, shop_name text, shop_slug text, shop_phone text, lat double precision, lng double precision,
  lines jsonb, total numeric, status text, fulfillment text, delivery_address text, note text, delivery_fee numeric,
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select o.id, s.id, s.name, s.slug, right(s.phone, 10), s.lat, s.lng,
    o.lines, o.total, o.status, o.fulfillment, o.delivery_address, o.note, o.delivery_fee, o.created_at
  from public.orders o join public.shops s on s.id = o.shop_id
  where o.buyer_id = auth.uid() and o.created_at > now() - interval '30 days'
  order by o.created_at desc
  limit 30
$$;

drop function if exists public.shop_orders();
create function public.shop_orders()
returns table (
  id uuid, buyer_phone text, lines jsonb, total numeric, status text,
  fulfillment text, delivery_address text, note text, delivery_fee numeric, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select o.id,
    case when o.status in ('declined', 'cancelled') then '' else right(o.buyer_phone, 10) end,
    o.lines, o.total, o.status, o.fulfillment,
    case when o.status in ('declined', 'cancelled') then '' else o.delivery_address end,
    o.note, o.delivery_fee, o.created_at
  from public.orders o join public.shops s on s.id = o.shop_id
  where s.owner_id = auth.uid()
    and (o.status in ('new', 'accepted', 'ready', 'out_for_delivery') or o.created_at > now() - interval '24 hours')
  order by o.status not in ('new', 'accepted', 'ready', 'out_for_delivery'), o.created_at desc
  limit 50
$$;

create or replace function public.set_order_status(p_order uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders o set status = p_status from public.shops s
  where o.id = p_order and s.id = o.shop_id and s.owner_id = auth.uid()
    and (o.status, p_status) in (
      ('new', 'accepted'), ('new', 'declined'),
      ('accepted', 'ready'), ('accepted', 'out_for_delivery'), ('accepted', 'declined'), ('accepted', 'done'),
      ('ready', 'out_for_delivery'), ('ready', 'done'),
      ('out_for_delivery', 'done')
    );
  if not found then raise exception 'this order has changed'; end if;
end $$;

revoke execute on function public.place_order(uuid, jsonb, text, text, text), public.my_orders(),
  public.shop_orders(), public.set_order_status(uuid, text) from public, anon;
grant execute on function public.place_order(uuid, jsonb, text, text, text), public.my_orders(),
  public.shop_orders(), public.set_order_status(uuid, text) to authenticated;

-- 6. Optional Supabase Storage bucket for logo/banner/product photos -----------------------------
-- In Supabase Dashboard: Storage > New bucket > name: "shop-media" > Public bucket: ON.
-- Then add these policies in SQL Editor if you want direct in-app uploads:
--
-- create policy "public read shop media" on storage.objects for select to public
--   using (bucket_id = 'shop-media');
-- create policy "owners upload shop media" on storage.objects for insert to authenticated
--   with check (bucket_id = 'shop-media' and (storage.foldername(name))[1] in
--     (select id::text from public.shops where owner_id = (select auth.uid())));
-- create policy "owners delete shop media" on storage.objects for delete to authenticated
--   using (bucket_id = 'shop-media' and (storage.foldername(name))[1] in
--     (select id::text from public.shops where owner_id = (select auth.uid())));
