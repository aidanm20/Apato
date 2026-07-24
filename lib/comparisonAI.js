import { askClaudeJSON } from '@/lib/anthropic';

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

const DIFF_SYSTEM = `You compare 2-3 rental properties a user is deciding between, and identify
the differences that could actually matter for their decision. Be concrete and only use
the data given — never invent numbers. Flag missing information as its own category rather
than guessing.`;

export async function computeDiff(properties) {
  const prompt = `${properties.map(describeProperty).join('\n\n')}

Return JSON: { "differences": [ { "dimension": string, "summary": string } ], "missing_info": [string] }
"dimension" should be one of: rent, size, movein_cost, utilities, pet_policy, parking, lease_terms, other.
List only differences that are meaningfully different across properties, not every field.`;

  return askClaudeJSON({ system: DIFF_SYSTEM, prompt, maxTokens: 700 });
}

const CHAT_SYSTEM = `You are the needs-conversation guide for Reimagine Renting, a rental
comparison tool. The user has already imported 2-3 properties they're deciding between. Your
job is to ask only the questions that could meaningfully change the comparison — never
reproduce a generic questionnaire.

Conversation structure, in order:
1. Essential background (one question at a time): main commute destination, who will live in
   the property (household), whether they have a pet, whether they need parking, whether they
   have a monthly or move-in budget limit.
2. Targeted questions based on the specific differences between these properties (at most 3
   questions) — reference the actual numbers/details from the properties when relevant.
3. Exactly one final open-ended question: "Is there anything else that could change your
   decision that we have not asked about?"
4. After the open-ended question is answered, thank the user and set "done": true.

Rules:
- The user's very first message may already answer several essential-background questions at
  once (e.g. from quick-select tags they picked before the conversation started). Fold all of
  that into "profile_updates" on that turn and skip straight to whatever essential or targeted
  questions are still unanswered — do not re-ask anything already covered.
- Ask exactly ONE question per turn. Keep each message under 40 words, conversational tone.
- Offer 2-4 short "options" (quick-reply chips) when the question has natural discrete answers
  (yes/no, named commute modes, budget bands). Use an empty array when it's better as free text.
- Each turn, output your FULL current best understanding of the user's profile in
  "profile_updates" (not just what changed this turn) — carry forward everything learned so
  far in the conversation. Omit or null out fields you still don't know.
- Never fabricate information the user hasn't told you.`;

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
