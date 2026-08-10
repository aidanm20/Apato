-- Community ("apartments" URL) Zillow listings can list several floor plans
-- under one link, each with its own price — this was previously collapsed to
-- a single cheapest-unit rent with no trace of the range or the other units.

alter table comparison_properties
  add column if not exists rent_min numeric,
  add column if not exists rent_max numeric,
  add column if not exists floor_plans jsonb;
