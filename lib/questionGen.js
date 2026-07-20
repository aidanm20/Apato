import { askClaudeJSON } from '@/lib/anthropic';

const SYSTEM = `You write short, specific questions a renter should ask a landlord or
broker before applying, based on what's genuinely unknown about one property. Never invent
facts. Only ask about things marked missing or unclear in the data given.`;

export async function generateQuestions(property, costLineItems) {
  const unresolvedCosts = costLineItems
    .filter((i) => i.source === 'needs_confirmation')
    .map((i) => i.label);

  const prompt = `Property: ${property.address ?? 'address unknown'}
Missing fields: ${property.missing_fields?.join(', ') || 'none'}
Cost line items still needing confirmation: ${unresolvedCosts.join(', ') || 'none'}
Pet policy on file: ${property.pet_policy ?? 'not specified'}
Parking info on file: ${property.parking_info ?? 'not specified'}
Lease term on file: ${property.lease_term_months ? `${property.lease_term_months} months` : 'not specified'}

Write up to 4 of the most important questions this renter should ask before applying,
prioritized by what could most change their decision. Return JSON:
{ "questions": [string] }`;

  const result = await askClaudeJSON({ system: SYSTEM, prompt, maxTokens: 400 });
  return (result.questions ?? []).slice(0, 4);
}
