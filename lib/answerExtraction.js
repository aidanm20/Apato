import { askClaudeJSON } from '@/lib/anthropic';

const TYPED_FIELDS = [
  'rent', 'rent_is_estimate', 'sqft', 'beds', 'baths', 'property_type', 'pet_policy',
  'parking_info', 'utilities_included', 'deposit_amount', 'broker_fee', 'application_fee',
  'other_movein_fees', 'lease_term_months',
];

const SYSTEM = `You update a rental property's known facts based on a landlord/broker's
answer to a specific question the renter asked. Only extract fields the answer directly
addresses — never invent or infer values the answer doesn't state.`;

// Given a question that was answered, figure out which structured property
// fields that answer resolves, so cost/scoring can recalculate automatically
// instead of the answer just sitting as unstructured text (Section 6.6.2).
export async function extractAnswerUpdates(property, questionText, answerText) {
  const prompt = `Property's current missing fields: ${property.missing_fields?.join(', ') || 'none'}

Question asked: "${questionText}"
Answer received: "${answerText}"

Return JSON with only the fields this answer resolves, using these possible keys:
rent (number), rent_is_estimate (boolean), sqft (number), beds (number), baths (number),
property_type (string), pet_policy (string), parking_info (string),
utilities_included (object mapping utility name to boolean), deposit_amount (number),
broker_fee (number), application_fee (number), other_movein_fees (object), lease_term_months (number).
Omit any key the answer doesn't address. Also include "resolved_fields": an array of the
field names above that this answer resolves (should match the keys you included).`;

  const result = await askClaudeJSON({ system: SYSTEM, prompt, maxTokens: 500 });
  const updates = {};
  for (const field of TYPED_FIELDS) {
    if (result[field] !== undefined) updates[field] = result[field];
  }
  return { updates, resolvedFields: result.resolved_fields ?? Object.keys(updates) };
}
