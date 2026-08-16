-- Optional user-set nickname so properties can be told apart at a glance
-- instead of by full street address everywhere they're listed.

alter table comparison_properties
  add column if not exists nickname text;
