import { askClaudeStructured } from '@/lib/anthropic';
import {
  AdaptiveQuestionResultSchema,
  FreeTextInterpretationSchema,
  ProfilePatchSchema,
} from '@/lib/ai/contracts';
import { mergeDecisionState } from '@/lib/decisionState';

export function adaptiveResultForAction(action, analysis) {
  if (action === 'request_listing_confirmation') {
    return AdaptiveQuestionResultSchema.parse({
      question_id: null,
      message: 'Confirm the core listing details before we compare them.',
      options: [],
      readiness: analysis.readiness,
      next_action: action,
      done: false,
    });
  }

  if (action === 'show_results') {
    return AdaptiveQuestionResultSchema.parse({
      question_id: null,
      message: 'That is enough to generate a stable comparison.',
      options: [],
      readiness: analysis.readiness,
      next_action: action,
      done: true,
    });
  }

  const candidate = analysis.candidate_questions[0];
  return AdaptiveQuestionResultSchema.parse({
    question_id: candidate.id,
    message: candidate.message,
    options: candidate.options,
    readiness: analysis.readiness,
    next_action: 'ask_question',
    done: false,
  });
}

export function applyProfilePatch(profile, inputPatch) {
  const patch = ProfilePatchSchema.parse(inputPatch ?? {});
  const priorities = new Map((profile?.priorities ?? []).map((priority) => [priority.dimension, priority]));

  for (const [dimension, weight] of Object.entries(patch.priority_weight_updates ?? {})) {
    priorities.set(dimension, { dimension, weight });
  }

  return {
    priorities: [...priorities.values()],
  };
}

export function recordQuestionAsked(state, question) {
  if (!question.question_id || state.questions_asked.some((record) => record.id === question.question_id)) {
    return { ...state, current_question: question };
  }

  return {
    ...state,
    current_question: question,
    questions_asked: [
      ...state.questions_asked,
      {
        id: question.question_id,
        goal: question.question_id,
        asked_at: new Date().toISOString(),
        answered_at: null,
        answer_id: null,
        answer_text: null,
      },
    ],
  };
}

export function applyQuestionOption(state, question, option, answerText = null) {
  const patched = mergeDecisionState(state, option.decision_state_patch ?? {});
  const answeredAt = new Date().toISOString();

  return {
    ...patched,
    current_question: null,
    remaining_question_limit: Math.max(0, patched.remaining_question_limit - 1),
    questions_asked: patched.questions_asked.map((record) => record.id === question.question_id
      ? { ...record, answered_at: answeredAt, answer_id: option.id, answer_text: answerText ?? option.label }
      : record),
  };
}

export async function interpretFreeTextAnswer(question, answerText) {
  const optionSummary = question.options.map((option) => ({ id: option.id, label: option.label }));
  const result = await askClaudeStructured({
    system: `You interpret one free-text answer to a rental trade-off question.
Choose the closest supplied option. Do not create preferences, facts, or patches.`,
    prompt: `Question: ${question.message}
Options: ${JSON.stringify(optionSummary)}
User answer: ${JSON.stringify(answerText)}

Return JSON: { "choice_id": "one supplied option id" }`,
    schema: FreeTextInterpretationSchema,
    maxTokens: 120,
  });

  const option = question.options.find((candidate) => candidate.id === result.choice_id);
  if (!option) throw new Error('The answer did not map to an allowed option.');
  return option;
}
