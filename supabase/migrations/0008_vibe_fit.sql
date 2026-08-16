ALTER TABLE public.priority_fit_scores
  ADD COLUMN IF NOT EXISTS vibe_fit JSONB;

COMMENT ON COLUMN public.priority_fit_scores.vibe_fit IS
  'Evidence-grounded Vibe Fit verdict, emoji tags, confidence, and short AI explanation for one property.';
