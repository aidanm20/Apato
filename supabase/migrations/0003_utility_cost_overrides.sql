-- Lets a renter override the per-utility monthly cost estimate
-- (lib/costEngine.js's UTILITY_ESTIMATES defaults) with a real number once
-- they know it, without needing the listing itself to specify it.
-- Shape: { heat: 65, electricity: 80, ... } — same keys as utilities_included,
-- values in whole dollars. Missing/absent keys keep using the default estimate.

alter table comparison_properties
  add column if not exists utility_cost_overrides jsonb;
