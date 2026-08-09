import { DecisionNextActionSchema } from '@/lib/ai/contracts';

export function chooseDecisionAction(analysis) {
  if (analysis.listing_confirmation_required) {
    return DecisionNextActionSchema.parse('request_listing_confirmation');
  }

  if (!analysis.can_skip_questions && analysis.interventions.some((item) => item.type === 'ask_user')) {
    return DecisionNextActionSchema.parse('ask_question');
  }

  return DecisionNextActionSchema.parse('show_results');
}
