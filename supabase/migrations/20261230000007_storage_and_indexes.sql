-- Production storage bucket for shop logos, banners, and item photos + foreign-key indexes.

-- 1. Public storage bucket "shop-media" (images up to 5 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop-media', 'shop-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS policies (SELECT + INSERT + UPDATE + DELETE for owner folders so upsert works)
drop policy if exists "public read shop media" on storage.objects;
create policy "public read shop media" on storage.objects
  for select to public
  using (bucket_id = 'shop-media');

drop policy if exists "owners upload shop media" on storage.objects;
create policy "owners upload shop media" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'shop-media'
    and (storage.foldername(name))[1] in (
      select id::text from public.shops where owner_id = (select auth.uid())
    )
  );

drop policy if exists "owners update shop media" on storage.objects;
create policy "owners update shop media" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'shop-media'
    and (storage.foldername(name))[1] in (
      select id::text from public.shops where owner_id = (select auth.uid())
    )
  )
  with check (
    bucket_id = 'shop-media'
    and (storage.foldername(name))[1] in (
      select id::text from public.shops where owner_id = (select auth.uid())
    )
  );

drop policy if exists "owners delete shop media" on storage.objects;
create policy "owners delete shop media" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'shop-media'
    and (storage.foldername(name))[1] in (
      select id::text from public.shops where owner_id = (select auth.uid())
    )
  );

-- 2. Foreign-key covering indexes flagged by Supabase performance advisor
create index if not exists idx_offers_shop_id on public.offers (shop_id);
create index if not exists idx_orders_buyer_id on public.orders (buyer_id);
create index if not exists idx_orders_shop_id on public.orders (shop_id);
create index if not exists idx_requests_customer_id on public.requests (customer_id);
