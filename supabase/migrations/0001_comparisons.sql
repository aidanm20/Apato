-- Reimagine Renting: comparison-flow schema
-- Existing `listings` / `units` tables are left untouched — they remain the
-- "tracked listings" pool (sample comparison + "pick from tracked" import path).
-- This migration adds the per-comparison data model described in the project plan.

create extension if not exists "pgcrypto";

create table if not exists comparisons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  session_token text,
  name text,
  status text not null default 'draft', -- draft | conversation | profile_confirmed | generated
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists comparisons_user_id_idx on comparisons(user_id);
create index if not exists comparisons_session_token_idx on comparisons(session_token);

create table if not exists comparison_properties (
  id uuid primary key default gen_random_uuid(),
  comparison_id uuid not null references comparisons(id) on delete cascade,
  position smallint not null check (position between 1 and 3),
  source text not null check (source in ('link', 'tracked_listing', 'manual')),
  tracked_listing_id uuid references listings(id),
  source_url text,
  raw_extracted jsonb,
  address text,
  lat double precision,
  lng double precision,
  rent numeric,
  rent_is_estimate boolean not null default false,
  sqft numeric,
  beds numeric,
  baths numeric,
  property_type text,
  pet_policy text,
  parking_info text,
  utilities_included jsonb,
  deposit_amount numeric,
  broker_fee numeric,
  application_fee numeric,
  other_movein_fees jsonb,
  lease_term_months integer,
  image_urls jsonb,
  missing_fields text[] not null default '{}',
  user_confirmed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (comparison_id, position)
);

create index if not exists comparison_properties_comparison_id_idx on comparison_properties(comparison_id);

create table if not exists user_profiles (
  id uuid primary key default gen_random_uuid(),
  comparison_id uuid not null unique references comparisons(id) on delete cascade,
  commute_destination_address text,
  commute_lat double precision,
  commute_lng double precision,
  commute_mode text, -- walk | bike | drive | transit
  household jsonb,
  has_pet boolean,
  pet_details jsonb,      
  needs_parking boolean,
  monthly_budget numeric,
  movein_budget numeric,
  must_haves jsonb not null default '[]',
  priorities jsonb not null default '[]', -- ranked/weighted dimensions
  avoid_conditions jsonb not null default '[]',
  detail_level text not null default 'quick' check (detail_level in ('quick', 'detailed')),
  free_text_notes text,
  confirmed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists conversation_messages (
  id uuid primary key default gen_random_uuid(),
  comparison_id uuid not null references comparisons(id) on delete cascade,
  role text not null check (role in ('assistant', 'user')),
  content text not null,
  options jsonb, -- suggested quick-reply chips
  created_at timestamptz not null default now()
);

create index if not exists conversation_messages_comparison_id_idx on conversation_messages(comparison_id);

create table if not exists cost_line_items (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references comparison_properties(id) on delete cascade,
  category text not null check (category in ('monthly', 'movein', 'moving_optional')),
  label text not null,
  amount_min numeric,
  amount_max numeric,
  source text not null check (source in ('listed', 'included', 'estimated', 'based_on_needs', 'needs_confirmation')),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists cost_line_items_property_id_idx on cost_line_items(property_id);

create table if not exists commute_results (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references comparison_properties(id) on delete cascade,
  destination_label text,
  mode text,
  distance numeric,
  duration_minutes numeric,
  computed_at timestamptz not null default now()
);

create table if not exists nearby_amenities (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references comparison_properties(id) on delete cascade,
  category text not null,
  place_name text,
  distance numeric,
  travel_time numeric,
  lat double precision,
  lng double precision,
  raw jsonb,
  created_at timestamptz not null default now()
);

create table if not exists priority_fit_scores (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references comparison_properties(id) on delete cascade,
  comparison_id uuid not null references comparisons(id) on delete cascade,
  overall_score numeric,
  confidence text check (confidence in ('high', 'medium', 'low')),
  dimension_scores jsonb,
  strongest_advantage text,
  largest_tradeoff text,
  largest_unknown text,
  computed_at timestamptz not null default now()
);

create index if not exists priority_fit_scores_property_id_idx on priority_fit_scores(property_id);

create table if not exists questions (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references comparison_properties(id) on delete cascade,
  question_text text not null,
  status text not null default 'open' check (status in ('open', 'answered')),
  answer_text text,
  created_by text not null default 'ai' check (created_by in ('ai', 'user')),
  created_at timestamptz not null default now()
);

create index if not exists questions_property_id_idx on questions(property_id);

create table if not exists scenarios (
  id uuid primary key default gen_random_uuid(),
  comparison_id uuid not null references comparisons(id) on delete cascade,
  name text not null,
  overrides jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists decision_status (
  id uuid primary key default gen_random_uuid(),
  comparison_id uuid not null references comparisons(id) on delete cascade,
  property_id uuid not null references comparison_properties(id) on delete cascade,
  status text not null check (status in ('contact_first', 'apply', 'schedule_visit', 'save', 'reject', 'not_sure')),
  updated_at timestamptz not null default now(),
  unique (property_id)
);
