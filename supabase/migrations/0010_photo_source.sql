-- Adds "photo" as a valid comparison_properties.source — the "upload a
-- photo, extract the listing details" import path that replaces "pick a
-- tracked listing" in the Add a listing UI.

alter table comparison_properties drop constraint comparison_properties_source_check;
alter table comparison_properties add constraint comparison_properties_source_check
  check (source in ('link', 'tracked_listing', 'manual', 'photo'));
