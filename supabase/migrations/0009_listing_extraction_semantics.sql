-- Preserve listing caveats that cannot be represented by the original flat
-- rent/fee fields. Existing columns remain backward compatible.

alter table comparison_properties
  add column if not exists required_fees_status text,
  add column if not exists deposit_rule jsonb,
  add column if not exists application_fee_basis text,
  add column if not exists available_date date,
  add column if not exists listing_updated_at timestamptz,
  add column if not exists scraped_at timestamptz,
  add column if not exists photo_reliability text,
  add column if not exists extraction_evidence jsonb not null default '{}'::jsonb;
