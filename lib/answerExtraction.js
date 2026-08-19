import { askClaudeJSON } from '@/lib/anthropic';
import { ANSWER_EXTRACTION_SYSTEM as SYSTEM } from '@/lib/prompts';
import { VERIFIABLE_FACT_KEYS } from '@/lib/requirementVerification';
import { reconcileListingExtraction } from '@/lib/listingSemantics';

const TYPED_FIELDS = [
  'rent', 'rent_is_estimate', 'sqft', 'beds', 'baths', 'property_type', 'pet_policy',
  'parking_info', 'utilities_included', 'deposit_amount', 'broker_fee', 'application_fee',
  'other_movein_fees', 'lease_term_months', 'required_fees_status', 'deposit_rule',
  'application_fee_basis', 'available_date', 'photo_reliability', 'extraction_evidence',
];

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
utilities_included (true means included, false means explicitly tenant-paid), deposit_amount (currency amount only),
deposit_rule ({ "type": "months_of_rent", "multiplier": number }), broker_fee (number),
application_fee (number), application_fee_basis ("per_applicant" | "per_household"),
other_movein_fees (object), lease_term_months (number), required_fees_status ("unconfirmed" | "none_confirmed"),
available_date (YYYY-MM-DD), photo_reliability ("representative" | "exact_unit"),
elevator (boolean), laundry ("in_unit" | "shared" | "none"), dishwasher (boolean),
outdoor_space (boolean), central_ac (boolean), air_conditioning (boolean), secure_entry (boolean),
building_gym (boolean), storage (boolean), natural_light (boolean), home_office_space (boolean),
quiet_enough (boolean), below_grade (boolean), transit_access (boolean), cell_reception (boolean),
reliable_internet (boolean), pool (boolean), hot_tub (boolean), bike_storage (boolean),
package_service (boolean), business_center (boolean), rooftop_deck (boolean),
private_outdoor_space (boolean), hardwood_floors (boolean).
Omit any key the answer doesn't address. Also include "resolved_fields": an array of the
field names above that this answer resolves (should match the keys you included).`;

  const result = await askClaudeJSON({ system: SYSTEM, prompt, maxTokens: 500 });
  const resolved = reconcileListingExtraction({
    mapped: { rent: property.rent, ...result },
    prose: result,
    text: answerText,
  });
  const updates = {};
  for (const field of TYPED_FIELDS) {
    if (field === 'rent' && result.rent === undefined) continue;
    if (resolved[field] !== undefined && resolved[field] !== null) updates[field] = resolved[field];
  }
  const factStates = {};
  for (const field of VERIFIABLE_FACT_KEYS) {
    const value = result[field];
    const valid = field === 'laundry'
      ? ['in_unit', 'shared', 'none'].includes(value)
      : typeof value === 'boolean';
    if (!valid) continue;
    factStates[field] = {
      status: value === false || value === 'none' ? 'confirmed_absent' : 'confirmed_present',
      value,
      source: 'broker',
      source_text: answerText,
    };
  }
  if (factStates.central_ac?.value === true && !factStates.air_conditioning) {
    factStates.air_conditioning = { ...factStates.central_ac };
  }
  return {
    updates,
    factStates,
    resolvedFields: result.resolved_fields ?? [...Object.keys(updates), ...Object.keys(factStates)],
  };
}
