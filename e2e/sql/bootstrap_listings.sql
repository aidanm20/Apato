-- Test-only bootstrap: the hosted project created these tables before the
-- migration history began. Columns match scripts/load-listings.js.
create table if not exists listings (
  id uuid primary key default gen_random_uuid(),
  source text,
  source_id text,
  detail_url text unique,
  is_building boolean default false,
  address_full text,
  address_street text,
  address_city text,
  address_state text,
  address_zipcode text,
  latitude double precision,
  longitude double precision,
  building_name text,
  broker_name text,
  home_type text,
  main_photo_url text,
  status text default 'active',
  last_scraped_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists units (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references listings(id) on delete cascade,
  price numeric,
  price_is_estimate boolean default false,
  beds numeric,
  baths numeric,
  area_sqft numeric,
  availability_date date,
  room_for_rent boolean default false,
  created_at timestamptz default now()
);
