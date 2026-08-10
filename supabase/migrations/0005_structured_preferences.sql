ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS structured_requirements JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS pairwise_preferences JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.user_profiles.structured_requirements IS
  'Normalized firm requirements, preferences, dealbreakers, and explicit conditional exceptions.';

COMMENT ON COLUMN public.user_profiles.pairwise_preferences IS
  'Resolved dimension-to-dimension preferences. Kept separate from general priority weights.';
