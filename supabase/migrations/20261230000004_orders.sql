-- Buyers send their list to a shop as an order, and the shop accepts it.
-- Run once, after requests.sql. A shop sees a buyer's phone number only for orders sent to it.

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  buyer_id uuid not null references auth.users (id) on delete cascade,
  buyer_phone text not null,
  lines jsonb not null,
  total numeric not null,
  status text not null default 'new' check (status in ('new', 'accepted', 'ready', 'done', 'declined', 'cancelled')),
  created_at timestamptz not null default now()
);

-- Nobody reads or writes this table directly; only the functions below do.
alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;

-- Buyer: order from one visible shop. Prices come from the shop's own list, never from the app.
create function public.place_order(p_shop uuid, p_lines jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text;
  v_entry jsonb;
  v_item record;
  v_qty int;
  v_lines jsonb := '[]';
  v_total numeric := 0;
  v_order uuid;
begin
  -- Test users (development only) have no verified phone, only the number typed at login.
  select case when u.is_anonymous then '91' || (u.raw_user_meta_data ->> 'dev_phone') else u.phone end
  into v_phone from auth.users u where u.id = auth.uid();
  if coalesce(v_phone, '') = '' then raise exception 'log in with a phone number first'; end if;
  if not exists (select 1 from public.shops s where s.id = p_shop and s.visible) then
    raise exception 'this shop is not taking orders';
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
    v_total := v_total + v_item.price * v_qty;
  end loop;
  insert into public.orders (shop_id, buyer_id, buyer_phone, lines, total)
  values (p_shop, auth.uid(), v_phone, v_lines, v_total)
  returning id into v_order;
  return v_order;
end $$;

-- Buyer: their own orders.
create function public.my_orders()
returns table (id uuid, shop_id uuid, shop_name text, shop_phone text, lat double precision, lng double precision,
               lines jsonb, total numeric, status text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.id, s.id, s.name, right(s.phone, 10), s.lat, s.lng, o.lines, o.total, o.status, o.created_at
  from public.orders o join public.shops s on s.id = o.shop_id
  where o.buyer_id = auth.uid() and o.created_at > now() - interval '30 days'
  order by o.created_at desc
  limit 30
$$;

-- Buyer: take an order back, as long as the shop has not answered.
create function public.cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set status = 'cancelled' where id = p_order and buyer_id = auth.uid() and status = 'new';
  if not found then raise exception 'this order has changed'; end if;
end $$;

-- Seller: open orders, and the last day's finished ones.
create function public.shop_orders()
returns table (id uuid, buyer_phone text, lines jsonb, total numeric, status text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.id, case when o.status in ('declined', 'cancelled') then '' else right(o.buyer_phone, 10) end,
    o.lines, o.total, o.status, o.created_at
  from public.orders o join public.shops s on s.id = o.shop_id
  where s.owner_id = auth.uid()
    and (o.status in ('new', 'accepted', 'ready') or o.created_at > now() - interval '24 hours')
  order by o.status not in ('new', 'accepted', 'ready'), o.created_at desc
  limit 50
$$;

-- Seller: move an order along. Only these steps are allowed.
create function public.set_order_status(p_order uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders o set status = p_status from public.shops s
  where o.id = p_order and s.id = o.shop_id and s.owner_id = auth.uid()
    and (o.status, p_status) in (('new', 'accepted'), ('new', 'declined'), ('accepted', 'ready'),
      ('accepted', 'declined'), ('accepted', 'done'), ('ready', 'done'));
  if not found then raise exception 'this order has changed'; end if;
end $$;

revoke execute on function public.place_order(uuid, jsonb), public.my_orders(), public.cancel_order(uuid),
  public.shop_orders(), public.set_order_status(uuid, text) from public, anon;
grant execute on function public.place_order(uuid, jsonb), public.my_orders(), public.cancel_order(uuid),
  public.shop_orders(), public.set_order_status(uuid, text) to authenticated;
