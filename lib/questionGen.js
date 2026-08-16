import { askClaudeJSON } from '@/lib/anthropic';
import { QUESTION_GEN_SYSTEM as SYSTEM } from '@/lib/prompts';
import { verificationQuestionsForProfile } from '@/lib/requirementVerification';

function uniqueQuestions(questions) {
  const seen = new Set();
  return questions.filter((question) => {
    const key = String(question).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function generateQuestions(property, costLineItems, profile = {}) {
  const requirementQuestions = verificationQuestionsForProfile(property, profile);
  const unresolvedCosts = costLineItems
    .filter((i) => i.source === 'needs_confirmation')
    .map((i) => i.label);
  const missingFields = property.missing_fields ?? [];

  if (missingFields.length === 0 && unresolvedCosts.length === 0) {
    return requirementQuestions.slice(0, 8);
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

  let result;
  try {
    result = await askClaudeJSON({ system: SYSTEM, prompt, maxTokens: 400 });
  } catch {
    return requirementQuestions.slice(0, 8);
  }
  return uniqueQuestions([
    ...requirementQuestions,
    ...(result.questions ?? []).slice(0, 4),
  ]).slice(0, 8);
}
