import { z } from 'zod';

export const PROPERTY_FACT_STATUSES = [
  'confirmed_present',
  'confirmed_absent',
  'unknown',
  'conflicting',
  'estimated',
];

export const PropertyFactStateSchema = z.object({
  status: z.enum(PROPERTY_FACT_STATUSES),
  value: z.unknown().nullable().default(null),
  source_text: z.string().nullable().optional(),
  source: z.enum(['listing', 'user', 'broker', 'calculated']).nullable().optional(),
}).strict();

export const RequirementFieldSchema = z.enum([
  'monthly_rent',
  'commute',
  'air_conditioning',
  'laundry',
]);

export const DecisionValueSchema = z.union([z.string(), z.number(), z.boolean()]);

export const RequirementExceptionSchema = z.object({
  allowed_value: DecisionValueSchema,
  when: z.object({
    field: RequirementFieldSchema,
    operator: z.enum(['lt', 'lte', 'gt', 'gte', 'equals']),
    value: z.union([z.string(), z.number(), z.boolean()]),
  }).strict(),
}).strict();

export const StructuredRequirementSchema = z.object({
  id: z.string().min(1),
  field: RequirementFieldSchema,
  kind: z.enum(['requirement', 'dealbreaker']).default('requirement'),
  strength: z.enum(['firm', 'preference']),
  desired_value: DecisionValueSchema.optional(),
  prohibited_values: z.array(DecisionValueSchema).optional(),
  label: z.string().min(1),
  exceptions: z.array(RequirementExceptionSchema).default([]),
  source: z.enum(['profile', 'conversation', 'legacy']).default('profile'),
  evidence_text: z.string().nullable().default(null),
}).strict();

export const PairwisePreferenceSchema = z.object({
  id: z.string().min(1),
  left: RequirementFieldSchema,
  right: RequirementFieldSchema,
  preferred: z.union([RequirementFieldSchema, z.literal('balanced')]),
  tolerance: z.object({
    field: RequirementFieldSchema,
    amount: z.number().nonnegative(),
    unit: z.enum(['usd_month', 'minutes_each_way']).optional(),
  }).strict().nullable().default(null),
  source: z.enum(['conversation', 'chip', 'profile']).default('conversation'),
  evidence_text: z.string().nullable().default(null),
}).strict().superRefine((value, ctx) => {
  if (value.left === value.right) {
    ctx.addIssue({ code: 'custom', path: ['right'], message: 'Pairwise dimensions must differ.' });
  }
  if (value.preferred !== 'balanced' && value.preferred !== value.left && value.preferred !== value.right) {
    ctx.addIssue({ code: 'custom', path: ['preferred'], message: 'Preferred must be one of the compared dimensions.' });
  }
});

export const NEXT_ACTION_VALUES = [
  'request_listing_confirmation',
  'ask_question',
  'show_results',
  'update_state_and_rescore',
  'resolve_unknown',
  'answer_only',
];

export const NextActionSchema = z.enum(NEXT_ACTION_VALUES);
export const DecisionNextActionSchema = z.enum([
  'request_listing_confirmation',
  'ask_question',
  'show_results',
]);
export const ExplainNextActionSchema = z.enum([
  'answer_only',
  'update_state_and_rescore',
  'resolve_unknown',
]);

const PatchEvidenceSchema = z.object({
  evidence_text: z.string().min(1),
}).strict();

export const ProfilePatchOperationSchema = z.discriminatedUnion('op', [
  PatchEvidenceSchema.extend({ op: z.literal('set_budget'), value: z.number().positive() }),
  PatchEvidenceSchema.extend({ op: z.literal('set_commute_destination'), value: z.string().min(1) }),
  PatchEvidenceSchema.extend({ op: z.literal('upsert_requirement'), requirement: StructuredRequirementSchema }),
  PatchEvidenceSchema.extend({
    op: z.literal('update_requirement_strength'),
    requirement_id: z.string().min(1),
    strength: z.enum(['firm', 'preference']),
  }),
  PatchEvidenceSchema.extend({ op: z.literal('upsert_pairwise_preference'), preference: PairwisePreferenceSchema }),
  PatchEvidenceSchema.extend({
    op: z.literal('add_requirement_exception'),
    requirement_id: z.string().min(1),
    exception: RequirementExceptionSchema,
  }),
  PatchEvidenceSchema.extend({ op: z.literal('remove_requirement'), requirement_id: z.string().min(1) }),
]);

export const ProfilePatchSchema = z.object({
  operations: z.array(ProfilePatchOperationSchema).max(8).default([]),
}).strict();

// This model-facing shape avoids a large discriminated union. Anthropic's
// structured-output grammar has a practical size limit, so operations are
// grouped by type and normalized into ProfilePatchSchema after generation.
export const DecisionInputModelOutputSchema = z.object({
  intent: z.enum(['answer_question', 'update_profile', 'answer_current_question', 'answer_and_update', 'clarify']),
  reply: z.string().trim().min(1).max(500),
  budget: PatchEvidenceSchema.extend({ value: z.number().positive() }).nullable(),
  commute_destination: PatchEvidenceSchema.extend({ value: z.string().min(1) }).nullable(),
  requirements: z.array(PatchEvidenceSchema.extend({ requirement: StructuredRequirementSchema })).max(8),
  requirement_strength_updates: z.array(PatchEvidenceSchema.extend({
    requirement_id: z.string().min(1),
    strength: z.enum(['firm', 'preference']),
  })).max(8),
  pairwise_preferences: z.array(PatchEvidenceSchema.extend({ preference: PairwisePreferenceSchema })).max(8),
  requirement_exceptions: z.array(PatchEvidenceSchema.extend({
    requirement_id: z.string().min(1),
    exception: RequirementExceptionSchema,
  })).max(8),
  removed_requirements: z.array(PatchEvidenceSchema.extend({ requirement_id: z.string().min(1) })).max(8),
  answered_choice_id: z.string().nullable(),
  needs_clarification: z.boolean(),
  clarification_reason: z.string().nullable(),
}).strict();

export const DecisionStatePatchSchema = z.object({
  answered_intervention_ids: z.array(z.string()).optional(),
  skipped_fields: z.array(z.string()).optional(),
  force_results: z.boolean().optional(),
}).strict();

export const QuestionOptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  profile_patch: ProfilePatchSchema.default({ operations: [] }),
  decision_state_patch: DecisionStatePatchSchema.default({}),
}).strict();

export const QuestionRecordSchema = z.object({
  id: z.string().min(1),
  goal: z.string().min(1),
  asked_at: z.string(),
  answered_at: z.string().nullable().default(null),
  answer_id: z.string().nullable().default(null),
  answer_text: z.string().nullable().default(null),
}).strict();

export const DifferenceSchema = z.object({
  id: z.string().min(1),
  dimension: RequirementFieldSchema,
  property_values: z.record(z.string(), z.unknown()),
  decision_impact: z.number().min(0).max(1),
}).strict();

export const ConflictSchema = z.object({
  id: z.string().min(1),
  property_id: z.string().min(1),
  property_label: z.string().min(1),
  field: RequirementFieldSchema,
  requirement_id: z.string().min(1),
  observed_value: z.unknown(),
}).strict();

export const ConflictGroupSchema = z.object({
  id: z.string().min(1),
  requirement: StructuredRequirementSchema,
  conflicts: z.array(ConflictSchema).min(1),
  affected_property_ids: z.array(z.string()).min(1),
  affects_all_viable_properties: z.boolean(),
  loosening_materially_reopens_choice: z.boolean(),
}).strict();

export const UnknownItemSchema = z.object({
  id: z.string().min(1),
  property_id: z.string().min(1),
  property_label: z.string().min(1),
  field: RequirementFieldSchema,
  requirement_id: z.string().nullable().default(null),
  requirement_label: z.string().nullable().default(null),
  classification: z.enum(['decision_blocking_unknown', 'verification_unknown', 'non_blocking_unknown']),
  reason: z.enum(['missing_core_fact', 'firm_requirement_unconfirmed', 'optional_fact_unconfirmed']),
}).strict();

export const TradeoffSchema = z.object({
  id: z.string().min(1),
  dimensions: z.tuple([RequirementFieldSchema, RequirementFieldSchema]),
  cheaper_property_id: z.string().min(1),
  cheaper_property_label: z.string().min(1),
  benefit_property_id: z.string().min(1),
  benefit_property_label: z.string().min(1),
  cost_delta: z.number().positive(),
  benefit_delta: z.number().positive(),
  benefit_unit: z.enum(['minutes_each_way', 'amenity_level']),
  decision_impact: z.number().min(0).max(1),
  resolved_by_profile: z.boolean(),
}).strict();

export const PropertyOutcomeSchema = z.object({
  property_id: z.string().min(1),
  viability: z.enum(['viable', 'conditional', 'conflicting_fit']),
  conflict_ids: z.array(z.string()),
  verification_unknown_ids: z.array(z.string()),
}).strict();

export const InterventionSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['ask_user', 'flag_for_verification', 'auto_resolve', 'surface_tradeoff', 'proceed_to_results']),
  reason: z.enum(['listing_confirmation', 'all_properties_conflict', 'unresolved_tradeoff', 'verification_group', 'partial_conflict', 'profile_resolves_tradeoff', 'analysis_complete']),
  priority: z.number().int().min(1).max(5),
  unknown_items: z.array(UnknownItemSchema).default([]),
  conflict_group: ConflictGroupSchema.nullable().default(null),
  tradeoff: TradeoffSchema.nullable().default(null),
}).strict();

export const AnalysisResultSchema = z.object({
  mode: z.literal('comparison'),
  meaningful_differences: z.array(DifferenceSchema),
  confirmed_conflicts: z.array(ConflictSchema),
  unknowns: z.object({
    decision_blocking: z.array(UnknownItemSchema),
    verification: z.array(UnknownItemSchema),
    non_blocking: z.array(UnknownItemSchema),
  }).strict(),
  conflict_groups: z.array(ConflictGroupSchema),
  tradeoffs: z.array(TradeoffSchema),
  property_outcomes: z.array(PropertyOutcomeSchema),
  interventions: z.array(InterventionSchema),
  readiness: z.number().min(0).max(1),
  ranking_stability: z.number().min(0).max(1),
  can_skip_questions: z.boolean(),
  listing_confirmation_required: z.boolean(),
}).strict();

export const AdaptiveQuestionResultSchema = z.object({
  question_id: z.string().nullable(),
  message: z.string(),
  options: z.array(QuestionOptionSchema).max(4),
  profile_patch: ProfilePatchSchema.default({ operations: [] }),
  decision_state_patch: DecisionStatePatchSchema.default({}),
  readiness: z.number().min(0).max(1),
  next_action: DecisionNextActionSchema,
  done: z.boolean(),
}).strict().superRefine((value, ctx) => {
  if (value.next_action === 'ask_question') {
    const words = value.message.trim().split(/\s+/).filter(Boolean).length;
    if (words > 40) {
      ctx.addIssue({ code: 'custom', path: ['message'], message: 'Question turns must not exceed 40 words.' });
    }
    if (value.options.length < 2) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'Adaptive questions require at least two options.' });
    }
  }
});

export const ExplainResultSchema = z.object({
  answer: z.string().min(1),
  cited_dimensions: z.array(z.string()).default([]),
  uncertainty_note: z.string().nullable().default(null),
  state_patch: z.record(z.string(), z.unknown()).default({}),
  next_action: ExplainNextActionSchema,
}).strict();

export const PersistedResultsTakeSchema = z.object({
  headline: z.string().trim().min(1).max(100),
  sentences: z.array(z.object({
    text: z.string().trim().min(1).max(260),
    evidence_ids: z.array(z.string().trim().min(1)).min(1).max(3),
  }).strict()).min(1).max(2),
  source: z.enum(['ai', 'deterministic']),
}).strict();

export const DecisionStateSchema = z.object({
  mode: z.enum(['comparison', 'single_listing_fit']),
  stage: z.enum(['listing_input', 'listing_confirmation', 'analysis', 'adaptive_questions', 'results', 'resolve_unknowns']),
  property_ids: z.array(z.string()),
  questions_asked: z.array(QuestionRecordSchema),
  skipped_fields: z.array(z.string()),
  answered_intervention_ids: z.array(z.string()),
  meaningful_differences: z.array(DifferenceSchema),
  confirmed_conflicts: z.array(ConflictSchema),
  unknowns: z.object({
    decision_blocking: z.array(UnknownItemSchema),
    verification: z.array(UnknownItemSchema),
    non_blocking: z.array(UnknownItemSchema),
  }).strict(),
  conflict_groups: z.array(ConflictGroupSchema),
  tradeoffs: z.array(TradeoffSchema),
  property_outcomes: z.array(PropertyOutcomeSchema),
  interventions: z.array(InterventionSchema),
  readiness: z.number().min(0).max(1),
  ranking_stability: z.number().min(0).max(1).nullable(),
  fit_stability: z.number().min(0).max(1).nullable(),
  remaining_question_limit: z.number().int().min(0),
  current_question: AdaptiveQuestionResultSchema.nullable(),
  force_results: z.boolean(),
  results_take: PersistedResultsTakeSchema.optional(),
}).strict();

export const DecisionInputInterpretationSchema = z.object({
  intent: z.enum(['answer_question', 'update_profile', 'answer_current_question', 'answer_and_update', 'clarify']),
  reply: z.string().trim().min(1).max(500),
  patch: ProfilePatchSchema,
  answered_choice_id: z.string().nullable().default(null),
  needs_clarification: z.boolean().default(false),
  clarification_reason: z.string().nullable().default(null),
}).strict();

export const FreeTextInterpretationSchema = z.object({ choice_id: z.string().min(1) }).strict();
