import { askClaudeStructured } from '@/lib/anthropic';
import {
  AdaptiveQuestionResultSchema,
  FreeTextInterpretationSchema,
} from '@/lib/ai/contracts';
import { renderAskUser } from '@/lib/ai/raeDecisionCopy';
import { mergeDecisionState } from '@/lib/decisionState';
export { applyProfilePatch } from '@/lib/profilePatch';

export function adaptiveResultForAction(action, analysis) {
  if (action === 'request_listing_confirmation') {
    return renderAskUser({ reason: 'listing_confirmation' }, analysis);
  }

  if (action === 'show_results') {
    return AdaptiveQuestionResultSchema.parse({
      question_id: null,
      message: 'That’s enough to compare these without another question.',
      options: [],
      readiness: analysis.readiness,
      next_action: action,
      done: true,
    });
  }

  const intervention = analysis.interventions.find((item) => item.type === 'ask_user');
  return renderAskUser(intervention, analysis);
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
    system: 'Map one free-text answer to the closest supplied choice. Do not create facts, preferences, or patches.',
    prompt: `Question: ${question.message}\nOptions: ${JSON.stringify(optionSummary)}\nUser answer: ${JSON.stringify(answerText)}\n\nReturn { "choice_id": "one supplied option id" }.`,
    schema: FreeTextInterpretationSchema,
    maxTokens: 120,
  });

  const option = question.options.find((candidate) => candidate.id === result.choice_id);
  if (!option) throw new Error('The answer did not map to an allowed option.');
  return option;
}
