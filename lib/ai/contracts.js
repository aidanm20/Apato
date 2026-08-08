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
  'elevator',
  'laundry',
]);

export const StructuredRequirementSchema = z.object({
  id: z.string().min(1),
  field: RequirementFieldSchema,
  kind: z.enum(['requirement', 'dealbreaker']).default('requirement'),
  strength: z.enum(['firm', 'preference']),
  desired_value: z.unknown().optional(),
  prohibited_values: z.array(z.unknown()).optional(),
  label: z.string().min(1),
}).strict();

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

export const ProfilePatchSchema = z.object({
  priority_weight_updates: z.record(z.string(), z.number().min(0).max(5)).optional(),
  requirement_updates: z.array(StructuredRequirementSchema).optional(),
}).strict();

export const DecisionStatePatchSchema = z.object({
  resolved_tradeoffs: z.record(z.string(), z.string()).optional(),
  skipped_fields: z.array(z.string()).optional(),
  force_results: z.boolean().optional(),
}).strict();

export const QuestionOptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  profile_patch: ProfilePatchSchema.default({}),
  decision_state_patch: DecisionStatePatchSchema.default({}),
});

export const QuestionRecordSchema = z.object({
  id: z.string().min(1),
  goal: z.string().min(1),
  asked_at: z.string(),
  answered_at: z.string().nullable().default(null),
  answer_id: z.string().nullable().default(null),
  answer_text: z.string().nullable().default(null),
});

export const DifferenceSchema = z.object({
  id: z.string().min(1),
  dimension: RequirementFieldSchema,
  summary: z.string().min(1),
  property_values: z.record(z.string(), z.unknown()),
  decision_impact: z.number().min(0).max(1),
});

export const ConflictSchema = z.object({
  id: z.string().min(1),
  property_id: z.string().min(1),
  field: RequirementFieldSchema,
  requirement_id: z.string().min(1),
  summary: z.string().min(1),
});

export const UnknownItemSchema = z.object({
  id: z.string().min(1),
  property_id: z.string().min(1),
  field: RequirementFieldSchema,
  requirement_id: z.string().min(1),
  summary: z.string().min(1),
});

export const CandidateQuestionSchema = z.object({
  id: z.string().min(1),
  goal: z.string().min(1),
  priority: z.number().int().min(1).max(4),
  decision_impact: z.number().min(0).max(1),
  uncertainty: z.number().min(0).max(1),
  user_effort: z.enum(['low', 'medium', 'high']),
  reason: z.string().min(1),
  message: z.string().min(1),
  options: z.array(QuestionOptionSchema).min(2).max(4),
});

export const AnalysisResultSchema = z.object({
  mode: z.literal('comparison'),
  meaningful_differences: z.array(DifferenceSchema),
  confirmed_conflicts: z.array(ConflictSchema),
  critical_unknowns: z.array(UnknownItemSchema),
  candidate_questions: z.array(CandidateQuestionSchema),
  readiness: z.number().min(0).max(1),
  ranking_stability: z.number().min(0).max(1),
  can_skip_questions: z.boolean(),
  listing_confirmation_required: z.boolean(),
}).strict();

export const AdaptiveQuestionResultSchema = z.object({
  question_id: z.string().nullable(),
  message: z.string(),
  options: z.array(QuestionOptionSchema).max(4),
  profile_patch: ProfilePatchSchema.default({}),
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

export const DecisionStateSchema = z.object({
  mode: z.enum(['comparison', 'single_listing_fit']),
  stage: z.enum([
    'listing_input',
    'listing_confirmation',
    'analysis',
    'adaptive_questions',
    'results',
    'resolve_unknowns',
  ]),
  property_ids: z.array(z.string()),
  questions_asked: z.array(QuestionRecordSchema),
  skipped_fields: z.array(z.string()),
  meaningful_differences: z.array(DifferenceSchema),
  confirmed_conflicts: z.array(ConflictSchema),
  critical_unknowns: z.array(UnknownItemSchema),
  readiness: z.number().min(0).max(1),
  ranking_stability: z.number().min(0).max(1).nullable(),
  fit_stability: z.number().min(0).max(1).nullable(),
  remaining_question_limit: z.number().int().min(0),
  resolved_tradeoffs: z.record(z.string(), z.string()),
  current_question: AdaptiveQuestionResultSchema.nullable(),
  force_results: z.boolean(),
}).strict();

export const FreeTextInterpretationSchema = z.object({
  choice_id: z.string().min(1),
});
