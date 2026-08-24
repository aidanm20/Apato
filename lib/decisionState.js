import { AdaptiveQuestionResultSchema, DecisionStateSchema, UnknownItemSchema } from '@/lib/ai/contracts';

const EMPTY_UNKNOWNS = { decision_blocking: [], verification: [], non_blocking: [] };

function defaultStage(comparison) {
  if (comparison.status === 'generated') return 'results';
  if (comparison.status === 'conversation') return 'adaptive_questions';
  return 'analysis';
}

function validUnknownItems(items) {
  return Array.isArray(items)
    ? items.flatMap((item) => {
        const parsed = UnknownItemSchema.safeParse(item);
        return parsed.success ? [parsed.data] : [];
      })
    : [];
}

function sanitizedUnknowns(value) {
  if (!value || typeof value !== 'object') return EMPTY_UNKNOWNS;
  return {
    decision_blocking: validUnknownItems(value.decision_blocking),
    verification: validUnknownItems(value.verification),
    non_blocking: validUnknownItems(value.non_blocking),
  };
}

export function createDecisionState({ comparison, properties }) {
  const saved = comparison.decision_state && typeof comparison.decision_state === 'object'
    ? comparison.decision_state
    : {};

  const savedQuestion = AdaptiveQuestionResultSchema.safeParse(saved.current_question);
  return DecisionStateSchema.parse({
    mode: comparison.mode ?? (properties.length === 1 ? 'single_listing_fit' : 'comparison'),
    stage: saved.stage ?? defaultStage(comparison),
    property_ids: properties.map((property) => String(property.id)),
    questions_asked: saved.questions_asked ?? [],
    skipped_fields: saved.skipped_fields ?? [],
    answered_intervention_ids: saved.answered_intervention_ids ?? [],
    meaningful_differences: saved.meaningful_differences ?? [],
    confirmed_conflicts: saved.confirmed_conflicts ?? [],
    // Older decision states could contain arbitrary listing fields here.
    // Discard unsupported derived entries instead of blocking the screen.
    unknowns: sanitizedUnknowns(saved.unknowns),
    conflict_groups: saved.conflict_groups ?? [],
    tradeoffs: saved.tradeoffs ?? [],
    property_outcomes: saved.property_outcomes ?? [],
    interventions: saved.interventions ?? [],
    readiness: saved.readiness ?? 0,
    ranking_stability: saved.ranking_stability ?? null,
    fit_stability: saved.fit_stability ?? null,
    remaining_question_limit: saved.remaining_question_limit ?? 2,
    current_question: savedQuestion.success ? savedQuestion.data : null,
    force_results: saved.force_results ?? false,
    ...(saved.results_take ? { results_take: saved.results_take } : {}),
  });
}

export function mergeDecisionState(state, patch) {
  return DecisionStateSchema.parse({
    ...state,
    ...patch,
    skipped_fields: patch.skipped_fields
      ? [...new Set([...state.skipped_fields, ...patch.skipped_fields])]
      : state.skipped_fields,
    answered_intervention_ids: patch.answered_intervention_ids
      ? [...new Set([...state.answered_intervention_ids, ...patch.answered_intervention_ids])]
      : state.answered_intervention_ids,
  });
}

export function syncAnalysisToState(state, analysis) {
  return DecisionStateSchema.parse({
    ...state,
    stage: analysis.can_skip_questions ? 'analysis' : 'adaptive_questions',
    meaningful_differences: analysis.meaningful_differences,
    confirmed_conflicts: analysis.confirmed_conflicts,
    unknowns: analysis.unknowns,
    conflict_groups: analysis.conflict_groups,
    tradeoffs: analysis.tradeoffs,
    property_outcomes: analysis.property_outcomes,
    interventions: analysis.interventions,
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
