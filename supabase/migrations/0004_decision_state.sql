-- Minimal application-owned state for the adaptive comparison slice.
-- Full property and profile records remain in their existing tables.

alter table comparisons
  add column if not exists mode text not null default 'comparison'
  check (mode in ('comparison', 'single_listing_fit'));

alter table comparisons
  add column if not exists decision_state jsonb not null default '{}'::jsonb;

alter table comparison_properties
  add column if not exists fact_states jsonb not null default '{}'::jsonb;
