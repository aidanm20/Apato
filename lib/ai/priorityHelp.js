import { z } from 'zod';
import { askClaudeStructured } from '@/lib/anthropic';
import { RAE_PRIORITY_HELP_SYSTEM } from '@/lib/prompts';
import { HOME_AVOID_OPTIONS, HOME_WANT_OPTIONS } from '@/lib/homePreferences';
import { LIFESTYLE_OPTIONS, normalizeLifestylePreferences } from '@/lib/lifestyleProfile';

export const PRIORITY_SECTIONS = ['budget', 'commute', 'must_haves', 'dealbreakers', 'day_to_day'];

const ImportanceSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);
const HouseholdSuggestionPatch = z.object({
  sharing: z.literal(true),
  totalPeople: z.number().int().min(2).max(8),
  splitMethod: z.literal('equal'),
}).strict();
const BudgetSuggestion = z.object({
  section: z.literal('budget'),
  label: z.string().trim().min(1).max(80),
  patch: z.object({
    comfortable: z.number().positive().nullable().optional(),
    maximum: z.number().positive().optional(),
    moveIn: z.number().positive().nullable().optional(),
    importance: ImportanceSchema.optional(),
    household: HouseholdSuggestionPatch.optional(),
  }).strict(),
}).strict();
const CommuteSuggestion = z.object({
  section: z.literal('commute'),
  label: z.string().trim().min(1).max(80),
  patch: z.object({
    importance: ImportanceSchema.optional(),
  }).strict(),
}).strict();
const HomeSuggestion = z.object({
  section: z.enum(['must_haves', 'dealbreakers']),
  label: z.string().trim().min(1).max(80),
  patch: z.object({ ratings: z.record(z.string(), z.enum(['nice_to_have', 'must_have', 'prefer_avoid', 'must_avoid'])) }).strict(),
}).strict();
const DaySuggestion = z.object({
  section: z.literal('day_to_day'),
  label: z.string().trim().min(1).max(80),
  patch: z.object({
    interests: z.array(z.string()).max(3).optional(),
    cuisines: z.array(z.string()).max(2).optional(),
    grocery_habit: z.string().nullable().optional(),
    home_environment: z.string().nullable().optional(),
    notes: z.string().trim().min(1).max(500).optional(),
    household: HouseholdSuggestionPatch.optional(),
  }).strict(),
}).strict();

export const PriorityHelpResponseSchema = z.object({
  reply: z.string().trim().min(1).max(500),
  suggestion: z.discriminatedUnion('section', [BudgetSuggestion, CommuteSuggestion, HomeSuggestion, DaySuggestion]).nullable(),
}).strict();

function numbers(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return [String(value)];
  if (Array.isArray(value)) return value.flatMap(numbers);
  if (value && typeof value === 'object') return Object.values(value).flatMap(numbers);
  return String(value ?? '').match(/\d+(?:,\d{3})*(?:\.\d+)?/g)?.map((token) => token.replaceAll(',', '')) ?? [];
}

function validateSuggestion(suggestion, section, draft) {
  if (!suggestion) return null;
  if (suggestion.section !== section) return null;
  if (section === 'budget') {
    const maximum = Number(suggestion.patch.maximum ?? draft?.budget?.maximum ?? draft?.budget?.amount);
    const comfortable = Number(suggestion.patch.comfortable);
    if (Number.isFinite(comfortable) && Number.isFinite(maximum) && comfortable > maximum) return null;
  }
  if (section === 'must_haves' || section === 'dealbreakers') {
    const allowedLabels = new Set((section === 'must_haves' ? HOME_WANT_OPTIONS : HOME_AVOID_OPTIONS).map((item) => item.label));
    const allowedBuckets = section === 'must_haves' ? new Set(['nice_to_have', 'must_have']) : new Set(['prefer_avoid', 'must_avoid']);
    if (Object.entries(suggestion.patch.ratings).some(([label, bucket]) => !allowedLabels.has(label) || !allowedBuckets.has(bucket))) return null;
  }
  if (section === 'day_to_day') {
    const normalized = normalizeLifestylePreferences(suggestion.patch);
    if (JSON.stringify(normalized.interests) !== JSON.stringify(suggestion.patch.interests ?? [])) return null;
    if (JSON.stringify(normalized.cuisines) !== JSON.stringify(suggestion.patch.cuisines ?? [])) return null;
    if ((suggestion.patch.grocery_habit ?? null) !== normalized.grocery_habit) return null;
    if ((suggestion.patch.home_environment ?? null) !== normalized.home_environment) return null;
  }
  return suggestion;
}

export function validatePriorityHelp(value, { section, draft, grounding }) {
  const parsed = PriorityHelpResponseSchema.parse(value);
  const allowedNumbers = new Set(numbers(grounding));
  const unsupportedReplyNumber = numbers(parsed.reply).some((token) => !allowedNumbers.has(token));
  if (unsupportedReplyNumber) throw new Error('Priority help introduced an unsupported number.');
  const suggestion = validateSuggestion(parsed.suggestion, section, draft);
  if (suggestion && numbers(suggestion.patch).some((token) => !allowedNumbers.has(token) && !['1', '2', '3', '4', '5'].includes(token))) {
    return { ...parsed, suggestion: null };
  }
  return { ...parsed, suggestion };
}

function roundTo50(value) {
  return Math.round(value / 50) * 50;
}

export function buildBudgetDecisionContext(thread = [], grounding = {}) {
  const userMessages = thread.filter((message) => message.role === 'user').map((message) => String(message.content ?? ''));
  let income = null;
  let sourceText = '';
  for (const message of [...userMessages].reverse()) {
    const match = message.match(/(?:monthly\s+income|income|salary|i\s+(?:make|earn)|take[- ]?home(?:\s+pay)?)[^0-9]{0,30}\$?\s*([\d,]+(?:\.\d+)?)/i)
      ?? message.match(/\$\s*([\d,]+(?:\.\d+)?)[^.!?]{0,24}(?:income|salary|per\s+month|monthly)/i);
    if (!match) continue;
    income = Number(match[1].replaceAll(',', ''));
    sourceText = message;
    break;
  }
  if (!Number.isFinite(income) || income <= 0) return null;
  const isAnnual = /annual|yearly|per\s+year|a\s+year/i.test(sourceText);
  const isMonthly = /monthly|per\s+month|a\s+month/i.test(sourceText);
  const period = isAnnual ? 'annual' : isMonthly ? 'monthly' : 'unspecified';
  const monthlyIncome = isAnnual ? income / 12 : income;
  if (period === 'unspecified') return { stated_income: income, period, basis: 'unspecified' };
  const basis = /gross|before[- ]?tax|pre[- ]?tax/i.test(sourceText)
    ? 'gross'
    : /take[- ]?home|after[- ]?tax|\bnet\b/i.test(sourceText)
      ? 'take_home'
      : 'unspecified';
  const comfortable = roundTo50(monthlyIncome * 0.30);
  const maximum = roundTo50(monthlyIncome * 0.35);
  const listingMinimums = (grounding.listings ?? [])
    .map((listing) => ({ label: listing.label, monthly_min: Number(listing.monthly_known_range?.[0]) }))
    .filter((listing) => Number.isFinite(listing.monthly_min));
  return {
    stated_income: income,
    period,
    basis,
    monthly_income: Math.round(monthlyIncome),
    comfortable_percent: 30,
    comfortable,
    stretch_percent: 35,
    maximum,
    listing_minimums: listingMinimums,
  };
}

function budgetFallback(decisionContext) {
  if (!decisionContext) {
    return { reply: 'Tell me your monthly income and whether that number is before tax or take-home. I can turn it into a comfortable target, a stretch ceiling, and show how the current listings compare.', suggestion: null };
  }
  if (decisionContext.period === 'unspecified') {
    return { reply: `Is the $${decisionContext.stated_income.toLocaleString('en-US')} income monthly or annual, and is it before tax or take-home? I need that distinction before I recommend a housing limit.`, suggestion: null };
  }
  const { comfortable, maximum, monthly_income: monthlyIncome, listing_minimums: listingMinimums } = decisionContext;
  const listingText = listingMinimums.length
    ? ` Your current options start at ${listingMinimums.slice(0, 3).map((item) => `${item.label}: $${item.monthly_min.toLocaleString('en-US')}`).join(' and ')}, so ${listingMinimums.every((item) => item.monthly_min > maximum) ? 'each would be a deliberate stretch' : 'you can see which ones stay inside that ceiling'}.`
    : '';
  const assumption = decisionContext.basis === 'unspecified'
    ? `Assuming the $${monthlyIncome.toLocaleString('en-US')} is monthly gross income, `
    : decisionContext.basis === 'gross'
      ? `Using your $${monthlyIncome.toLocaleString('en-US')} monthly gross income, `
      : `Using a conservative check against your $${monthlyIncome.toLocaleString('en-US')} monthly take-home income, `;
  return {
    reply: `${assumption}I’d start at $${comfortable.toLocaleString('en-US')} comfortable and use $${maximum.toLocaleString('en-US')} as a stretch ceiling for total housing cost.${listingText}${decisionContext.basis === 'unspecified' ? ' Tell me if that income is take-home and I’ll adjust the reasoning.' : ''}`,
    suggestion: {
      section: 'budget',
      label: `Use $${comfortable.toLocaleString('en-US')} comfortable / $${maximum.toLocaleString('en-US')} max`,
      patch: { comfortable, maximum },
    },
  };
}

function roommateFallback(section, thread) {
  if (!['budget', 'day_to_day'].includes(section)) return null;
  const latest = [...(thread ?? [])].reverse().find((message) => message.role === 'user')?.content ?? '';
  if (!/roommate|split (?:the )?rent|share (?:the )?(?:apartment|rent)|合租|室友/i.test(latest)) return null;
  const statedRoommates = Number(String(latest).match(/(\d+)\s+roommates?/i)?.[1]);
  const totalPeople = Number.isFinite(statedRoommates) && statedRoommates > 0 ? Math.min(8, statedRoommates + 1) : 2;
  return {
    reply: `Roommate math changes the affordability picture. Should I treat rent and shared utilities as split evenly between ${totalPeople} people? I’ll still keep the full apartment cost visible in Results.`,
    suggestion: {
      section,
      label: `Split shared costs between ${totalPeople}`,
      patch: { household: { sharing: true, totalPeople, splitMethod: 'equal' } },
    },
  };
}

function fallbackResult(section, decisionContext) {
  if (section === 'budget') return budgetFallback(decisionContext);
  return {
    reply: {
      commute: 'If you do not have a regular trip, skip this section. Otherwise, choose the destination and travel mode you would actually use most often.',
      must_haves: 'Use Must-have only for something that could rule a listing out. Put everything else in Nice to have.',
      dealbreakers: 'Save Hard no for conditions that would make you reject the place. Prefer to avoid leaves room for a strong trade-off elsewhere.',
      day_to_day: 'For Vibe, pick the routines you notice every week. Cuisine can stay a bonus, and it is fine to leave this section blank.',
    }[section],
    suggestion: null,
  };
}

export async function generatePriorityHelp({ section, draft, thread, grounding }, { generate = askClaudeStructured } = {}) {
  if (!PRIORITY_SECTIONS.includes(section)) throw new Error('Unknown priority section.');
  const budgetDecisionContext = section === 'budget' ? buildBudgetDecisionContext(thread, grounding) : null;
  const enrichedGrounding = { ...grounding, ...(budgetDecisionContext ? { budget_decision_context: budgetDecisionContext } : {}) };
  const fallback = roommateFallback(section, thread) ?? fallbackResult(section, budgetDecisionContext);
  if (!process.env.ANTHROPIC_API_KEY && generate === askClaudeStructured) return fallback;
  try {
    const result = await generate({
      system: RAE_PRIORITY_HELP_SYSTEM,
      prompt: JSON.stringify({
        current_section: section,
        current_draft: draft,
        temporary_thread: (thread ?? []).slice(-8),
        grounding: enrichedGrounding,
        allowed_home_options: {
          must_haves: HOME_WANT_OPTIONS.map((item) => item.label),
          dealbreakers: HOME_AVOID_OPTIONS.map((item) => item.label),
        },
        allowed_day_to_day_ids: {
          interests: LIFESTYLE_OPTIONS.interests.filter((item) => item.id !== 'other').map((item) => item.id),
          cuisines: LIFESTYLE_OPTIONS.cuisines.filter((item) => item.id !== 'other').map((item) => item.id),
          grocery_habits: LIFESTYLE_OPTIONS.groceryHabits.filter((item) => item.id !== 'other').map((item) => item.id),
          home_environments: LIFESTYLE_OPTIONS.homeEnvironments.filter((item) => item.id !== 'other').map((item) => item.id),
        },
      }),
      schema: PriorityHelpResponseSchema,
      maxTokens: 500,
    });
    return validatePriorityHelp(result, { section, draft, grounding: { draft, thread, grounding: enrichedGrounding } });
  } catch (error) {
    console.warn('Falling back to deterministic priority help:', error.message);
    return fallback;
  }
}
