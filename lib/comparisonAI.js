import { askClaudeJSON } from '@/lib/anthropic';
import { DIFF_SYSTEM, CHAT_SYSTEM } from '@/lib/prompts';

function describeProperty(p, i) {
  const utilities = p.utilities_included
    ? Object.entries(p.utilities_included).filter(([, v]) => v).map(([k]) => k).join(', ') || 'none stated'
    : 'not specified';

  return `Property ${i + 1} (${p.address ?? 'address unknown'}):
- Rent: ${p.rent != null ? `$${p.rent}${p.rent_is_estimate ? ' (starting-at estimate)' : ''}` : 'unknown'}
- Size: ${p.sqft ?? 'unknown'} sqft, ${p.beds ?? '?'} bed / ${p.baths ?? '?'} bath
- Property type: ${p.property_type ?? 'unknown'}
- Pet policy: ${p.pet_policy ?? 'not specified'}
- Parking: ${p.parking_info ?? 'not specified'}
- Utilities included: ${utilities}
- Deposit: ${p.deposit_amount ?? 'unknown'}, broker fee: ${p.broker_fee ?? 'unknown'}, application fee: ${p.application_fee ?? 'unknown'}
- Lease term: ${p.lease_term_months ? `${p.lease_term_months} months` : 'unknown'}
- Missing info: ${p.missing_fields?.join(', ') || 'none'}`;
}

export async function computeDiff(properties) {
  const prompt = `${properties.map(describeProperty).join('\n\n')}

Return JSON: { "differences": [ { "dimension": string, "summary": string } ], "missing_info": [string] }
"dimension" should be one of: rent, size, movein_cost, utilities, pet_policy, parking, lease_terms, other.
List only differences that are meaningfully different across properties, not every field.`;

  return askClaudeJSON({ system: DIFF_SYSTEM, prompt, maxTokens: 700 });
}

function buildChatPrompt({ properties, diff, history, userMessage }) {
  const transcript = history
    .map((m) => `${m.role === 'assistant' ? 'You' : 'User'}: ${m.content}`)
    .join('\n') || '(conversation just starting)';

  return `Properties being compared:
${properties.map(describeProperty).join('\n\n')}

Differences already identified between these properties:
${JSON.stringify(diff, null, 2)}

Conversation so far:
${transcript}
${userMessage ? `\nUser just replied: "${userMessage}"` : ''}

Return JSON:
{
  "message": "your next message to the user",
  "options": ["chip 1", "chip 2"],
  "profile_updates": {
    "commute_destination_address": string or null,
    "commute_mode": "walk" | "bike" | "drive" | "transit" or null,
    "household": {"adults": number, "kids": number, "roommates": number} or null,
    "has_pet": boolean or null,
    "pet_details": string or null,
    "needs_parking": boolean or null,
    "monthly_budget": number or null,
    "movein_budget": number or null,
    "must_haves": [string] or null,
    "priorities": [{"dimension": string, "weight": number}] or null,
    "avoid_conditions": [string] or null,
    "detail_level": "quick" | "detailed" or null,
    "free_text_notes": string or null
  },
  "done": boolean
}`;
}

export async function nextChatTurn({ properties, diff, history, userMessage }) {
  const prompt = buildChatPrompt({ properties, diff, history, userMessage });
  return askClaudeJSON({ system: CHAT_SYSTEM, prompt, maxTokens: 900 });
}
