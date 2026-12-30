-- Google Sign-In / OAuth support (optional phone numbers + email identity).
-- Run once in Supabase SQL Editor AFTER schema.sql, viewer.sql, requests.sql, orders.sql, and storefront.sql.
-- Safe to run whether or not dev-mode.sql is enabled (preserves slug generation and test phone fallback).

-- 1. Store optional buyer email on orders so Google buyers without a phone can still place orders.
alter table public.orders
  add column if not exists buyer_email text not null default '';

-- 2. Preserve slug generation, optional phone, email default, and test-login phone fallback.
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
  from auth.users u
  where u.id = new.owner_id;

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

-- 3. Public shop view falls back to WhatsApp when a Google seller has no verified login phone.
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
    'phone', coalesce(nullif(right(s.phone, 10), ''), right(regexp_replace(s.whatsapp, '[^0-9]', '', 'g'), 10)),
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

revoke execute on function public.view_shop(uuid) from public;
grant execute on function public.view_shop(uuid) to anon, authenticated;

-- 4. Allow authenticated users with either a phone OR an email (e.g. Google Sign-In) to order.
drop function if exists public.place_order(uuid, jsonb, text, text, text);

create function public.place_order(
  p_shop uuid,
  p_lines jsonb,
  p_fulfillment text default 'pickup',
  p_delivery_address text default '',
  p_note text default '',
  p_buyer_phone text default ''
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := '';
  v_email text := '';
  v_extra_phone text := regexp_replace(coalesce(p_buyer_phone, ''), '[^0-9]', '', 'g');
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
  if auth.uid() is null then raise exception 'log in first'; end if;

  select
    case
      when coalesce(nullif(u.phone, ''), '') <> '' then u.phone
      when u.is_anonymous and coalesce(u.raw_user_meta_data ->> 'dev_phone', '') <> ''
        then '91' || (u.raw_user_meta_data ->> 'dev_phone')
      else ''
    end,
    coalesce(u.email, '')
  into v_phone, v_email
  from auth.users u where u.id = auth.uid();

  if coalesce(v_phone, '') = '' and coalesce(v_email, '') = '' then
    raise exception 'log in with a phone number or Google first';
  end if;

  -- For OAuth users without a verified phone, keep an optional 10-digit profile number if valid.
  if coalesce(v_phone, '') = '' and length(v_extra_phone) >= 10 then
    v_phone := '91' || right(v_extra_phone, 10);
  end if;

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
  insert into public.orders (shop_id, buyer_id, buyer_phone, buyer_email, lines, total, fulfillment, delivery_address, note, delivery_fee)
  values (
    p_shop,
    auth.uid(),
    coalesce(v_phone, ''),
    coalesce(v_email, ''),
    v_lines,
    v_subtotal + v_fee,
    v_mode,
    case when v_mode = 'delivery' then left(btrim(p_delivery_address), 300) else '' end,
    left(btrim(coalesce(p_note, '')), 300),
    v_fee
  )
  returning id into v_order;
  return v_order;
end $$;

-- 5. Return WhatsApp fallback for Google sellers in my_orders, and buyer_email in shop_orders.
drop function if exists public.my_orders();
create function public.my_orders()
returns table (
  id uuid, shop_id uuid, shop_name text, shop_slug text, shop_phone text, lat double precision, lng double precision,
  lines jsonb, total numeric, status text, fulfillment text, delivery_address text, note text, delivery_fee numeric,
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select o.id, s.id, s.name, s.slug,
    coalesce(nullif(right(s.phone, 10), ''), right(regexp_replace(s.whatsapp, '[^0-9]', '', 'g'), 10)),
    s.lat, s.lng,
    o.lines, o.total, o.status, o.fulfillment, o.delivery_address, o.note, o.delivery_fee, o.created_at
  from public.orders o join public.shops s on s.id = o.shop_id
  where o.buyer_id = auth.uid() and o.created_at > now() - interval '30 days'
  order by o.created_at desc
  limit 30
$$;

drop function if exists public.shop_orders();
create function public.shop_orders()
returns table (
  id uuid, buyer_phone text, buyer_email text, lines jsonb, total numeric, status text,
  fulfillment text, delivery_address text, note text, delivery_fee numeric, created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select o.id,
    case when o.status in ('declined', 'cancelled') then '' else right(o.buyer_phone, 10) end,
    case when o.status in ('declined', 'cancelled') then '' else o.buyer_email end,
    o.lines, o.total, o.status, o.fulfillment,
    case when o.status in ('declined', 'cancelled') then '' else o.delivery_address end,
    o.note, o.delivery_fee, o.created_at
  from public.orders o join public.shops s on s.id = o.shop_id
  where s.owner_id = auth.uid()
    and (o.status in ('new', 'accepted', 'ready', 'out_for_delivery') or o.created_at > now() - interval '24 hours')
  order by o.status not in ('new', 'accepted', 'ready', 'out_for_delivery'), o.created_at desc
  limit 50
$$;

revoke execute on function public.place_order(uuid, jsonb, text, text, text, text),
  public.my_orders(), public.shop_orders() from public, anon;
grant execute on function public.place_order(uuid, jsonb, text, text, text, text),
  public.my_orders(), public.shop_orders() to authenticated;
