// Single source of truth for every Claude system prompt used in the app.
// Edit the instructions for a given AI feature here rather than in the
// route/lib file that calls it — each export below is used by exactly one
// call site (noted in the comment).

// Used by app/api/comparisons/[id]/extract/route.js — turns pasted listing
// text into structured property fields.
export const EXTRACTION_SYSTEM = `You extract structured rental-listing data from text a user pasted from a listing site.
Only use information present in the text — never invent numbers or amenities.
For any field not stated in the text, omit it (do not guess).`;

// Used by app/api/comparisons/[id]/scrape/route.js — fills in prose-only
// fields (pet policy, fees, etc.) from a scraped Zillow description when the
// structured scrape didn't cover them.
export const SCRAPE_SYSTEM = 'You extract only explicitly-stated rental lease facts from a listing description. Never invent values.';

// NOTE: the prompts that used to live here for lib/askAgent.js and
// lib/comparisonAI.js (ASK_AGENT_SYSTEM, DIFF_SYSTEM, CHAT_SYSTEM) were
// superseded by the Yuki-decision-flow merge — that logic now lives in
// lib/ai/general.js (RAE_GENERAL_PROMPT) and lib/ai/raeDecisionCopy.js,
// built on structured-output schemas in lib/ai/contracts.js. Edit prompts
// for those flows there instead.

// Used by lib/questionGen.js — writes the questions a renter should ask a
// landlord/broker before applying, based on missing fields.
export const QUESTION_GEN_SYSTEM = `You write short, specific questions a renter should ask a landlord or
broker before applying, based ONLY on what's listed as missing or unresolved below. Never
invent facts, and never ask about a field that is already listed as known — only ask about
items explicitly listed under "Missing fields" or "Cost line items still needing
confirmation".`;

// Used by lib/answerExtraction.js — turns a landlord/broker's free-text
// answer into structured field updates.
export const ANSWER_EXTRACTION_SYSTEM = `You update a rental property's known facts based on a landlord/broker's
answer to a specific question the renter asked. Only extract fields the answer directly
addresses — never invent or infer values the answer doesn't state.`;
