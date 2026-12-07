begin;

create table public.markets (
  id text primary key,
  name text not null,
  flag text,
  iso2 text not null check (iso2 ~ '^[A-Z]{2}$'),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.markets (id, name, iso2, sort_order) values
  ('all-africa', 'All Africa', 'AF', 0),
  ('egypt', 'Egypt', 'EG', 1),
  ('morocco', 'Morocco', 'MA', 2),
  ('sudan', 'Sudan', 'SD', 3),
  ('south-sudan', 'South Sudan', 'SS', 4),
  ('ethiopia', 'Ethiopia', 'ET', 5),
  ('kenya', 'Kenya', 'KE', 6),
  ('tanzania', 'Tanzania', 'TZ', 7),
  ('uganda', 'Uganda', 'UG', 8),
  ('rwanda', 'Rwanda', 'RW', 9),
  ('burundi', 'Burundi', 'BI', 10),
  ('dr-congo', 'DR Congo', 'CD', 11),
  ('angola', 'Angola', 'AO', 12),
  ('malawi', 'Malawi', 'MW', 13),
  ('zambia', 'Zambia', 'ZM', 14),
  ('zimbabwe', 'Zimbabwe', 'ZW', 15),
  ('botswana', 'Botswana', 'BW', 16),
  ('namibia', 'Namibia', 'NA', 17),
  ('eswatini', 'Eswatini', 'SZ', 18),
  ('south-africa', 'South Africa', 'ZA', 19),
  ('nigeria', 'Nigeria', 'NG', 20),
  ('ghana', 'Ghana', 'GH', 21),
  ('cote-divoire', 'Cote d''Ivoire', 'CI', 22),
  ('senegal', 'Senegal', 'SN', 23)
on conflict (id) do nothing;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'buyer' check (role in ('farmer', 'manufacturer', 'seller', 'broker', 'buyer', 'electronics', 'mineral')),
  full_name text not null default '',
  phone text not null default '',
  region text not null default '',
  business_name text not null default '',
  specialty text not null default '',
  experience text not null default '',
  avatar_url text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null check (category in ('mineral', 'electronics', 'farm', 'construction', 'property', 'manufactured', 'broker', 'buyer', 'livestock')),
  category_label text not null,
  transaction text not null check (transaction in ('sell', 'buy', 'broker')),
  price numeric(14, 2) not null check (price >= 0),
  price_suffix text not null default 'total',
  location text not null,
  seller_name text not null,
  phone text not null default '',
  role_label text not null default '',
  condition text not null default '',
  description text not null default '',
  image_urls jsonb not null default '[]'::jsonb check (jsonb_typeof(image_urls) = 'array'),
  status text not null default 'active' check (status in ('active', 'pending', 'sold', 'hidden')),
  verified boolean not null default false,
  market_country text not null default 'ethiopia',
  area_sqm numeric(12, 2) check (area_sqm is null or area_sqm >= 0),
  property_type text,
  bedrooms integer check (bedrooms is null or bedrooms >= 0),
  bathrooms integer check (bathrooms is null or bathrooms >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index listings_owner_created_at_idx on public.listings (owner_id, created_at desc);
create index listings_market_country_created_at_idx on public.listings (market_country, created_at desc);
create index listings_status_created_at_idx on public.listings (status, created_at desc);

create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_role text := coalesce(nullif(new.raw_user_meta_data ->> 'role', ''), 'buyer');
begin
  if profile_role not in ('farmer', 'manufacturer', 'seller', 'broker', 'buyer', 'electronics', 'mineral') then
    profile_role := 'buyer';
  end if;

  insert into public.profiles (id, role, full_name, phone, region, business_name, specialty, experience, is_admin)
  values (
    new.id,
    profile_role,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    coalesce(new.raw_user_meta_data ->> 'region', ''),
    coalesce(new.raw_user_meta_data ->> 'business_name', ''),
    coalesce(new.raw_user_meta_data ->> 'specialty', ''),
    coalesce(new.raw_user_meta_data ->> 'experience', ''),
    false
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

alter function public.handle_new_auth_user() owner to postgres;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

alter table public.markets enable row level security;
alter table public.profiles enable row level security;
alter table public.listings enable row level security;

revoke all on public.markets, public.profiles, public.listings from public, anon, authenticated;
grant select on public.markets to anon, authenticated;
grant insert, update, delete on public.markets to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.listings to anon, authenticated;
grant insert, update, delete on public.listings to authenticated;

commit;
