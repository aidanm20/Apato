import { DecisionStateSchema } from '@/lib/ai/contracts';

function defaultStage(comparison) {
  if (comparison.status === 'generated') return 'results';
  if (comparison.status === 'conversation') return 'adaptive_questions';
  return 'analysis';
}

export function createDecisionState({ comparison, properties }) {
  const saved = comparison.decision_state && typeof comparison.decision_state === 'object'
    ? comparison.decision_state
    : {};

  return DecisionStateSchema.parse({
    mode: comparison.mode ?? (properties.length === 1 ? 'single_listing_fit' : 'comparison'),
    stage: saved.stage ?? defaultStage(comparison),
    property_ids: properties.map((property) => property.id),
    questions_asked: saved.questions_asked ?? [],
    skipped_fields: saved.skipped_fields ?? [],
    meaningful_differences: saved.meaningful_differences ?? [],
    confirmed_conflicts: saved.confirmed_conflicts ?? [],
    critical_unknowns: saved.critical_unknowns ?? [],
    readiness: saved.readiness ?? 0,
    ranking_stability: saved.ranking_stability ?? null,
    fit_stability: saved.fit_stability ?? null,
    remaining_question_limit: saved.remaining_question_limit ?? 2,
    resolved_tradeoffs: saved.resolved_tradeoffs ?? {},
    current_question: saved.current_question ?? null,
    force_results: saved.force_results ?? false,
  });
}

export function mergeDecisionState(state, patch) {
  return DecisionStateSchema.parse({
    ...state,
    ...patch,
    skipped_fields: patch.skipped_fields
      ? [...new Set([...state.skipped_fields, ...patch.skipped_fields])]
      : state.skipped_fields,
    resolved_tradeoffs: {
      ...state.resolved_tradeoffs,
      ...(patch.resolved_tradeoffs ?? {}),
    },
  });
}

export function syncAnalysisToState(state, analysis) {
  return DecisionStateSchema.parse({
    ...state,
    stage: analysis.can_skip_questions ? 'analysis' : 'adaptive_questions',
    meaningful_differences: analysis.meaningful_differences,
    confirmed_conflicts: analysis.confirmed_conflicts,
    critical_unknowns: analysis.critical_unknowns,
    readiness: analysis.readiness,
    ranking_stability: analysis.ranking_stability,
  });
}

export async function saveDecisionState(comparisonId, state) {
  const { supabase } = await import('@/lib/supabase');
  const validated = DecisionStateSchema.parse(state);
  const { error } = await supabase
    .from('comparisons')
    .update({ decision_state: validated, updated_at: new Date().toISOString() })
    .eq('id', comparisonId);
  if (error) throw new Error(error.message);
  return validated;
}
