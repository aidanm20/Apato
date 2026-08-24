-- Freeform catch-all text. Two purposes:
-- 1) A place for users to jot down anything that doesn't fit a structured
--    field.
-- 2) A fallback net: when scrape/extract/extract-photo finds a value for a
--    field that no longer has a manual override box in PropertyEditor
--    (commute mention, broker/application fee, utilities included/excluded)
--    or a fact that doesn't map to any known field at all, it gets appended
--    here as a readable line instead of silently vanishing. See
--    lib/listingSemantics.js formatLeftoverFieldsForAdditionalInfo /
--    mergeAdditionalInfo.

alter table comparison_properties
  add column if not exists additional_info text;

comment on column comparison_properties.additional_info is
  'Freeform notes: user-typed extras plus an auto-appended "From the listing (auto-detected)" section for facts with no dedicated field/box. The auto section is regenerated on each scrape/extract; text above it (the user''s own notes) is never touched.';
