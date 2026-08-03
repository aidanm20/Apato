-- Adds the Rental Case decision-lifecycle status described in the UX spec.
-- This is deliberately separate from `comparisons.status`, which tracks
-- *pipeline progress* (draft/conversation/profile_confirmed/generated), not
-- where the renter is in their decision (comparing/visiting/applying/done).

alter table comparisons
  add column if not exists case_status text not null default 'comparing_options'
  check (case_status in ('comparing_options', 'planning_visit', 'applying', 'completed', 'closed'));
