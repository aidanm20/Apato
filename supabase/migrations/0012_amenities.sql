-- Full categorized amenity/feature catalog (display-only). The decision-
-- relevant subset lives in fact_states (see requirementVerification.js's
-- VERIFIABLE_FACT_KEYS) — this column is for showing everything else a
-- listing reports, grouped the way Zillow itself groups it.

alter table comparison_properties
  add column if not exists amenities jsonb not null default '{}'::jsonb;

comment on column comparison_properties.amenities is
  'Full categorized amenity/feature catalog for display (building + unit). Not used for scoring — see fact_states for the decision-relevant subset.';
