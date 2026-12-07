-- Apply on the Supabase database used by the marketplace.
begin;

create table public.order_requests (
  id uuid primary key,
  listing_id uuid references public.listings(id) on delete set null,
  listing_title text not null,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  seller_id uuid not null references auth.users(id) on delete cascade,
  quantity integer not null check (quantity between 1 and 1000000),
  delivery_location text not null check (char_length(btrim(delivery_location)) between 3 and 200),
  created_at timestamptz not null default now(),
  check (buyer_id <> seller_id)
);

create index order_requests_buyer_idx on public.order_requests (buyer_id, created_at desc);
create index order_requests_seller_idx on public.order_requests (seller_id, created_at desc);
create index order_requests_listing_idx on public.order_requests (listing_id);

alter table public.order_requests enable row level security;
revoke all on public.order_requests from public, anon, authenticated;
grant select on public.order_requests to authenticated;
grant insert (id, listing_id, listing_title, buyer_id, seller_id, quantity, delivery_location)
  on public.order_requests to authenticated;

create policy order_requests_read on public.order_requests for select to authenticated
  using ((select auth.uid()) in (buyer_id, seller_id));

create policy order_requests_create on public.order_requests for insert to authenticated
  with check (
    buyer_id = (select auth.uid()) and exists (
      select 1 from public.listings as listing
      where listing.id = order_requests.listing_id
        and listing.owner_id = order_requests.seller_id
        and listing.title = order_requests.listing_title
        and listing.transaction = 'sell'
        and listing.status = 'active'
    )
  );

create function public.request_marketplace_order(
  p_id uuid, p_listing_id uuid, p_quantity integer, p_delivery_location text
) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  if exists (
    select 1 from public.order_requests
    where id = p_id and buyer_id = (select auth.uid())
      and listing_id = p_listing_id and quantity = p_quantity
      and delivery_location = btrim(p_delivery_location)
  ) then
    return;
  end if;
  insert into public.order_requests
    (id, listing_id, listing_title, buyer_id, seller_id, quantity, delivery_location)
  select p_id, id, title, (select auth.uid()), owner_id, p_quantity, btrim(p_delivery_location)
    from public.listings
    where id = p_listing_id and transaction = 'sell' and status = 'active'
      and owner_id <> (select auth.uid());
  if not found then
    raise exception 'This listing is unavailable for orders.';
  end if;
end;
$$;

revoke all on function public.request_marketplace_order(uuid, uuid, integer, text) from public, anon;
grant execute on function public.request_marketplace_order(uuid, uuid, integer, text) to authenticated;
commit;
