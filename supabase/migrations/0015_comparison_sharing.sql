CREATE TABLE IF NOT EXISTS public.comparison_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  comparison_id UUID NOT NULL UNIQUE REFERENCES public.comparisons(id) ON DELETE CASCADE,
  token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS comparison_shares_token_idx ON public.comparison_shares(token);

CREATE TABLE IF NOT EXISTS public.comparison_share_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  share_id UUID NOT NULL REFERENCES public.comparison_shares(id) ON DELETE CASCADE,
  property_id UUID REFERENCES public.comparison_properties(id) ON DELETE CASCADE,
  question_id UUID REFERENCES public.questions(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('note', 'question_answer')),
  author_name TEXT,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS comparison_share_feedback_share_id_idx ON public.comparison_share_feedback(share_id, created_at);

ALTER TABLE public.comparison_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comparison_share_feedback ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.comparison_share_feedback IS
  'Visitor suggestions from a public result link. Feedback never mutates canonical priorities, listing facts, questions, or scores.';
