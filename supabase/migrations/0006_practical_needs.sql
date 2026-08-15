ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS parking_preferences JSONB;

COMMENT ON COLUMN public.user_profiles.parking_preferences IS
  'Parking requirement type and optional maximum monthly parking cost from the fixed profile wizard.';
