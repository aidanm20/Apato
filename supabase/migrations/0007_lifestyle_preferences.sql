ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS lifestyle_preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS home_preferences JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.user_profiles.lifestyle_preferences IS
  'Lightweight Daily life profile: interests, preferred cuisines, and grocery routine used for neighborhood fit.';

COMMENT ON COLUMN public.user_profiles.home_preferences IS
  'Four-bucket home preference board: must avoid, prefer to avoid, nice to have, and essential.';
