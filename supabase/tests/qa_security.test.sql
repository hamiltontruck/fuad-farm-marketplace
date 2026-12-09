begin;

create extension if not exists pgtap with schema extensions;
select plan(37);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'buyer.qa@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"role":"buyer","full_name":"QA Buyer"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'seller.qa@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"role":"seller","full_name":"QA Seller"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'broker.qa@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"role":"broker","full_name":"QA Broker"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'admin.qa@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"role":"buyer","full_name":"QA Admin"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'self-promo.qa@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"role":"buyer","full_name":"QA Self Promotion","is_admin":true}', now(), now());

update public.profiles
set is_admin = true
where id = '10000000-0000-4000-8000-000000000004';

insert into public.listings (
  id, owner_id, title, category, category_label, transaction, price,
  price_suffix, location, seller_name, phone, role_label, condition,
  description, status, market_country
) values (
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  'Isolated QA teff listing', 'farm', 'Farm Products', 'sell', 120,
  'kg', 'Adama', 'QA Seller', '+251900000000', 'Seller', 'New',
  'Synthetic listing used only by local Supabase security tests.', 'active', 'ethiopia'
);

select has_table('public', 'markets', 'markets base table exists');
select has_table('public', 'profiles', 'profiles base table exists');
select has_table('public', 'listings', 'listings base table exists');
select has_table('public', 'order_requests', 'order requests migration is applied');
select ok((select relrowsecurity from pg_class where oid = 'public.profiles'::regclass), 'profiles has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.listings'::regclass), 'listings has RLS enabled');
select is((select count(*)::integer from public.profiles where id between '10000000-0000-4000-8000-000000000001' and '10000000-0000-4000-8000-000000000005' and role in ('buyer', 'seller', 'broker')), 5, 'auth signup trigger creates role profiles for QA identities');
select ok(not (select is_admin from public.profiles where id = '10000000-0000-4000-8000-000000000005'), 'auth metadata cannot grant administrator access');
select ok((select prosecdef and coalesce(array_to_string(proconfig, ','), '') like '%search_path=%' from pg_proc where oid = 'private.is_admin()'::regprocedure), 'admin helper is SECURITY DEFINER with a fixed search_path');
select ok(has_function_privilege('authenticated', 'private.is_admin()', 'EXECUTE'), 'authenticated role can use admin helper in policies');
select ok(not has_function_privilege('anon', 'private.is_admin()', 'EXECUTE'), 'anonymous role cannot execute admin helper');
select ok(not has_function_privilege('anon', 'public.admin_moderate_listing(uuid, text, text)', 'EXECUTE'), 'anonymous role cannot execute admin moderation RPC');
select ok((select public and file_size_limit = 5242880 and allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[] from storage.buckets where id = 'listing-images'), 'listing image bucket is public-read with bounded supported image types');
select ok(exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'listing_images_public_read' and cmd = 'SELECT'), 'listing image public-read policy exists');
select ok(exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'listing_images_owner_insert' and cmd = 'INSERT' and with_check like '%foldername%' and with_check like '%auth.uid%'), 'image upload policy restricts first path segment to auth.uid');
select ok(exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'listing_images_owner_update' and cmd = 'UPDATE' and qual like '%foldername%' and with_check like '%foldername%'), 'image update policy restricts both old and new paths to owner');
select ok(exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'listing_images_owner_delete' and cmd = 'DELETE' and qual like '%foldername%' and qual like '%auth.uid%'), 'image delete policy restricts paths to owner');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select throws_ok($$ insert into public.listings (owner_id, title, category, category_label, transaction, price, location, seller_name, role_label, description) values ('10000000-0000-4000-8000-000000000002', 'Forged owner listing', 'farm', 'Farm Products', 'sell', 1, 'QA only', 'QA Buyer', 'Seller', 'Synthetic forged-owner security test.') $$, '42501', null, 'buyer cannot create a listing owned by another user');
select lives_ok($$ insert into storage.objects (bucket_id, name, metadata) values ('listing-images', '10000000-0000-4000-8000-000000000001/qa-test.png', '{}'::jsonb) $$, 'buyer can upload into own UUID folder');
select throws_ok($$ insert into storage.objects (bucket_id, name, metadata) values ('listing-images', '10000000-0000-4000-8000-000000000002/not-owned.png', '{}'::jsonb) $$, '42501', null, 'buyer cannot upload into seller UUID folder');
select is((select private.is_admin()), false, 'ordinary buyer is not an administrator');
select throws_ok($$ update public.profiles set is_admin = true where id = '10000000-0000-4000-8000-000000000001' $$, '42501', null, 'buyer cannot grant self administrator access');
select throws_ok($$ select public.admin_moderate_listing('20000000-0000-4000-8000-000000000001', 'hidden', 'QA denial check') $$, '42501', 'Admin access required', 'non-admin moderation RPC is denied');
select lives_ok($$ select public.request_marketplace_order('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 3, 'Adama QA') $$, 'buyer can request an active seller listing');
select is((select count(*)::integer from public.order_requests where buyer_id = '10000000-0000-4000-8000-000000000001'), 1, 'buyer can read sent order');
select throws_ok($$ insert into public.order_requests (id, listing_id, listing_title, buyer_id, seller_id, quantity, delivery_location) values ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'Isolated QA teff listing', '10000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 1, 'Adama QA') $$, '42501', null, 'buyer cannot create an order as another user');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
select lives_ok($$ insert into public.listings (id, owner_id, title, category, category_label, transaction, price, location, seller_name, role_label, description) values ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Seller INSERT RETURNING test', 'farm', 'Farm Products', 'sell', 1, 'QA only', 'QA Seller', 'Seller', 'Synthetic seller INSERT RETURNING regression test.') returning id, owner_id $$, 'seller can insert own listing with RETURNING');
select is((select owner_id from public.listings where id = '20000000-0000-4000-8000-000000000002'), '10000000-0000-4000-8000-000000000002'::uuid, 'seller INSERT RETURNING row is owner-scoped');
select is((select count(*)::integer from public.order_requests where seller_id = '10000000-0000-4000-8000-000000000002'), 1, 'seller can read received order');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
select is((select count(*)::integer from public.order_requests where buyer_id = '10000000-0000-4000-8000-000000000003' or seller_id = '10000000-0000-4000-8000-000000000003'), 0, 'unrelated broker cannot read order');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
select is((select private.is_admin()), true, 'authorized QA administrator is recognized');
select lives_ok($$ select public.admin_moderate_listing('20000000-0000-4000-8000-000000000001', 'hidden', 'Isolated QA moderation test') $$, 'admin can moderate isolated test listing');
reset role;

select is((select status from public.listings where id = '20000000-0000-4000-8000-000000000001'), 'hidden', 'moderation updates test listing status');
select is((select count(*)::integer from public.moderation_events where listing_id = '20000000-0000-4000-8000-000000000001' and actor_id = '10000000-0000-4000-8000-000000000004' and action = 'hide' and reason = 'Isolated QA moderation test'), 1, 'moderation creates an audit event');
select is((select count(*)::integer from public.notifications where user_id = '10000000-0000-4000-8000-000000000002' and listing_id = '20000000-0000-4000-8000-000000000001' and type = 'moderation_status'), 1, 'moderation notifies listing owner');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select ok(exists (
  select 1 from pg_policies
  where schemaname = 'storage'
    and tablename = 'objects'
    and policyname = 'listing_images_owner_delete'
    and cmd = 'DELETE'
    and qual like '%bucket_id%'
    and qual like '%foldername%'
    and qual like '%auth.uid%'
), 'database enforces owner-scoped image delete policy');
select is((select count(*)::integer from public.listings where id = '20000000-0000-4000-8000-000000000001'), 0, 'unrelated buyer cannot read hidden listing');
reset role;

select * from finish();
rollback;
