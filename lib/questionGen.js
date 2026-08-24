import { askClaudeJSON } from '@/lib/anthropic';
import { QUESTION_GEN_SYSTEM as SYSTEM } from '@/lib/prompts';
import { verificationQuestionsForProfile } from '@/lib/requirementVerification';
import { questionTopic } from '@/lib/questionPresentation';

const PREFERENCE_FACT_FIELDS = new Set([
  'laundry', 'dishwasher', 'outdoor_space', 'central_ac', 'air_conditioning',
  'secure_entry', 'elevator', 'building_gym', 'storage', 'natural_light', 'home_office_space',
  'quiet_enough', 'below_grade', 'transit_access', 'cell_reception',
  'reliable_internet',
]);

function moveInQuestion(label) {
  const value = String(label ?? '');
  if (/security deposit|deposit amount/i.test(value)) return 'What is the security deposit amount, and when is it refundable?';
  if (/broker|realtor fee/i.test(value)) return 'Is there a broker fee, and how much is it?';
  if (/application fee/i.test(value)) return 'What application fees are required?';
  if (/move-in|upfront|first month|lease.signing/i.test(value)) return 'Which payments are required before move-in?';
  return null;
}

function uniqueQuestions(questions) {
  const seen = new Set();
  return questions.filter((question) => {
    const normalized = String(question).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const topic = questionTopic(question).key;
    const key = topic === 'listing_detail' ? normalized : `topic:${topic}`;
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
  // These preference facts are only worth asking about when the renter made
  // them firm. verificationQuestionsForProfile adds those targeted questions;
  // a nice-to-have alone should not create homework for the user.
  const missingFields = (property.missing_fields ?? []).filter((field) => !PREFERENCE_FACT_FIELDS.has(field));
  const moveInQuestions = unresolvedCosts.map(moveInQuestion).filter(Boolean);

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
    return uniqueQuestions([...requirementQuestions, ...moveInQuestions]).slice(0, 8);
  }
  return uniqueQuestions([
    ...requirementQuestions,
    ...moveInQuestions,
    ...(result.questions ?? []).slice(0, 4),
  ]).slice(0, 8);
}
