-- Lock every app table to the server.
--
-- The app reads and writes these tables only from Next.js route handlers and
-- server components, through the service-role client (lib/supabase.js), which
-- bypasses RLS. The anon key, by contrast, ships to every browser
-- (NEXT_PUBLIC_SUPABASE_ANON_KEY). Without RLS, anyone holding it could read,
-- change or delete every comparison, session token, profile and newsletter
-- email straight through the PostgREST API.
--
-- Enabling RLS with no policies denies the anon and authenticated roles
-- entirely, and changes nothing for the service-role client.
alter table if exists public.comparisons enable row level security;
alter table if exists public.comparison_properties enable row level security;
alter table if exists public.user_profiles enable row level security;
alter table if exists public.conversation_messages enable row level security;
alter table if exists public.cost_line_items enable row level security;
alter table if exists public.commute_results enable row level security;
alter table if exists public.nearby_amenities enable row level security;
alter table if exists public.priority_fit_scores enable row level security;
alter table if exists public.questions enable row level security;
alter table if exists public.scenarios enable row level security;
alter table if exists public.decision_status enable row level security;
alter table if exists public.newsletter_subscribers enable row level security;
alter table if exists public.comparison_shares enable row level security;
alter table if exists public.comparison_share_feedback enable row level security;
alter table if exists public.listings enable row level security;
alter table if exists public.units enable row level security;
