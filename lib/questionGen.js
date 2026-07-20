import { askClaudeJSON } from '@/lib/anthropic';

const SYSTEM = `You write short, specific questions a renter should ask a landlord or
broker before applying, based ONLY on what's listed as missing or unresolved below. Never
invent facts, and never ask about a field that is already listed as known — only ask about
items explicitly listed under "Missing fields" or "Cost line items still needing
confirmation".`;

export async function generateQuestions(property, costLineItems) {
  const unresolvedCosts = costLineItems
    .filter((i) => i.source === 'needs_confirmation')
    .map((i) => i.label);
  const missingFields = property.missing_fields ?? [];

  if (missingFields.length === 0 && unresolvedCosts.length === 0) {
    return [];
  }

  const knownFacts = [
    property.rent != null && `Rent: $${property.rent}${property.rent_is_estimate ? ' (starting-at estimate)' : ''}`,
    property.sqft != null && `Size: ${property.sqft} sqft`,
    property.pet_policy && `Pet policy: ${property.pet_policy}`,
    property.parking_info && `Parking: ${property.parking_info}`,
    property.lease_term_months && `Lease term: ${property.lease_term_months} months`,
  ].filter(Boolean);

  const prompt = `Property: ${property.address ?? 'address unknown'}

Already known (do NOT ask about these): ${knownFacts.join('; ') || 'nothing else known'}

Missing fields (ask about these): ${missingFields.join(', ') || 'none'}
Cost line items still needing confirmation (ask about these): ${unresolvedCosts.join(', ') || 'none'}

Write up to 4 of the most important questions this renter should ask before applying,
one per topic, prioritized by what could most change their decision. Only cover topics
listed under "Missing fields" or "Cost line items still needing confirmation" above.
Return JSON: { "questions": [string] }`;

  const result = await askClaudeJSON({ system: SYSTEM, prompt, maxTokens: 400 });
  return (result.questions ?? []).slice(0, 4);
}
