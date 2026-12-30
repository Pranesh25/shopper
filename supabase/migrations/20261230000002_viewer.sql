-- Viewer mode: customers can find shops that choose to be visible. Run once, after schema.sql.
-- The tables stay private. Customers only get what the two functions below hand out:
-- a visible shop's name, type, address, phone, items and prices.

alter table public.shops
  add column visible boolean not null default false,
  add column lat double precision check (lat between -90 and 90),
  add column lng double precision check (lng between -180 and 180);

grant update (visible, lat, lng) on public.shops to authenticated;

-- Visible shops, nearest first. With a search word, only shops that list it.
create function public.find_shops(p_query text default '', p_lat double precision default null, p_lng double precision default null)
returns table (id uuid, name text, type text, sells text, address text, distance_km double precision, matches jsonb)
language sql stable security definer set search_path = '' as $$
  with found as (
    select s.id, s.name, s.type, s.sells, s.address,
      case when p_lat is null or p_lng is null or s.lat is null or s.lng is null then null else
        round((6371 * 2 * asin(least(1, sqrt(
          power(sin(radians(s.lat - p_lat) / 2), 2) +
          cos(radians(p_lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - p_lng) / 2), 2)
        ))))::numeric, 1)::double precision
      end as distance_km,
      coalesce((
        select jsonb_agg(jsonb_build_object('name', m.name, 'price', m.price))
        from (
          select i.name, i.price from public.items i
          where i.shop_id = s.id and btrim(p_query) <> '' and position(lower(btrim(p_query)) in lower(i.name)) > 0
            and (i.stock is null or i.stock > 0)
          order by i.seq limit 5
        ) m
      ), '[]'::jsonb) as matches
    from public.shops s
    where s.visible
  )
  select f.id, f.name, f.type, f.sells, f.address, f.distance_km, f.matches
  from found f
  where btrim(p_query) = ''
    or jsonb_array_length(f.matches) > 0
    or position(lower(btrim(p_query)) in lower(f.name || ' ' || f.sells)) > 0
  order by f.distance_km nulls last, f.name
  limit 50
$$;

-- One visible shop with its items. Returns nothing for a hidden shop.
create function public.view_shop(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'name', s.name, 'type', s.type, 'sells', s.sells, 'address', s.address,
    'phone', right(s.phone, 10), 'lat', s.lat, 'lng', s.lng,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'price', i.price) order by i.seq)
      from public.items i where i.shop_id = s.id and (i.stock is null or i.stock > 0)
    ), '[]'::jsonb))
  from public.shops s
  where s.id = p_id and s.visible
$$;

revoke execute on function public.find_shops(text, double precision, double precision) from public, anon;
revoke execute on function public.view_shop(uuid) from public, anon;
grant execute on function public.find_shops(text, double precision, double precision) to authenticated;
grant execute on function public.view_shop(uuid) to authenticated;
