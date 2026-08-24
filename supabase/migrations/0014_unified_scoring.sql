-- Self-heal environments whose earlier profile/scoring migrations were not
-- recorded or applied. Every addition is idempotent.
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS structured_requirements JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS pairwise_preferences JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS parking_preferences JSONB,
  ADD COLUMN IF NOT EXISTS lifestyle_preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS home_preferences JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.priority_fit_scores
  ADD COLUMN IF NOT EXISTS vibe_fit JSONB,
  ADD COLUMN IF NOT EXISTS base_score NUMERIC,
  ADD COLUMN IF NOT EXISTS requirement_status TEXT NOT NULL DEFAULT 'clear',
  ADD COLUMN IF NOT EXISTS score_modifiers JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS scoring_version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE public.priority_fit_scores
  DROP CONSTRAINT IF EXISTS priority_fit_scores_requirement_status_check;

ALTER TABLE public.priority_fit_scores
  ADD CONSTRAINT priority_fit_scores_requirement_status_check
  CHECK (requirement_status IN ('clear', 'conditional', 'conflicts'));

COMMENT ON COLUMN public.priority_fit_scores.base_score IS
  'Weighted fit score before firm-requirement and dealbreaker modifiers.';
COMMENT ON COLUMN public.priority_fit_scores.overall_score IS
  'Final score after capped decision modifiers.';
COMMENT ON COLUMN public.priority_fit_scores.score_modifiers IS
  'Requirement penalties and conditional verification warnings, including nominal and applied amounts.';
COMMENT ON COLUMN public.priority_fit_scores.scoring_version IS
  'Version of the shared server-side scoring and explanation model.';
