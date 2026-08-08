import { describe, expect, it } from 'vitest';
import { analyzeComparison } from '@/lib/decisionAnalysis';
import { createDecisionState } from '@/lib/decisionState';
import { chooseDecisionAction } from '@/lib/decisionOrchestrator';
import {
  applyProfilePatch,
  applyQuestionOption,
  adaptiveResultForAction,
  recordQuestionAsked,
} from '@/lib/adaptiveQuestion';
import { computeAllCostLineItems, summarizeCosts } from '@/lib/costEngine';
import { computePriorityFit } from '@/lib/priorityFit';
import { DecisionStateSchema, ExplainResultSchema, PropertyFactStateSchema } from '@/lib/ai/contracts';

function confirmed(value) {
  return { status: 'confirmed_present', value, source: 'listing' };
}

function fixture() {
  const properties = [
    {
      id: 'A', label: 'A', rent: 2750, user_confirmed: true,
      fact_states: { commute: confirmed(34), laundry: confirmed('shared'), elevator: confirmed(true) },
    },
    {
      id: 'B', label: 'B', rent: 3000, user_confirmed: true,
      fact_states: { commute: confirmed(18), laundry: confirmed('in_unit'), elevator: confirmed(true) },
    },
  ];
  const comparison = { mode: 'comparison', status: 'conversation', decision_state: {} };
  const profile = { monthly_budget: 3200, must_haves: ['Elevator'], avoid_conditions: [] };
  const state = createDecisionState({ comparison, properties });
  return { properties, profile, state };
}

describe('comparison decision vertical slice', () => {
  it('asks only the high-value cost-versus-commute trade-off for the acceptance fixture', () => {
    const input = fixture();
    const analysis = analyzeComparison(input);

    expect(analysis.meaningful_differences.map((difference) => difference.dimension)).toEqual([
      'monthly_rent', 'commute', 'laundry',
    ]);
    expect(analysis.confirmed_conflicts).toEqual([]);
    expect(analysis.critical_unknowns).toEqual([]);
    expect(analysis.candidate_questions).toHaveLength(1);
    expect(analysis.candidate_questions[0].message).toBe(
      'B is $250 more, but saves about 16 minutes each way. Which matters more?',
    );
    expect(analysis.candidate_questions[0].message).not.toMatch(/budget|elevator|parking|household/i);
    expect(chooseDecisionAction(analysis)).toBe('ask_question');
  });

  it('proceeds to results after a predefined answer resolves the trade-off', () => {
    const input = fixture();
    const firstAnalysis = analyzeComparison(input);
    const question = adaptiveResultForAction('ask_question', firstAnalysis);
    const askedState = recordQuestionAsked(input.state, question);
    const shorterCommute = question.options.find((option) => option.id === 'shorter_commute');
    const answeredState = applyQuestionOption(askedState, question, shorterCommute);
    const profileUpdate = applyProfilePatch(input.profile, shorterCommute.profile_patch);
    const analysis = analyzeComparison({ ...input, state: answeredState });

    expect(answeredState.resolved_tradeoffs.cost_vs_commute).toBe('shorter_commute');
    expect(answeredState.questions_asked[0].answer_id).toBe('shorter_commute');
    expect(profileUpdate.priorities).toEqual(expect.arrayContaining([
      { dimension: 'monthly_affordability', weight: 2 },
      { dimension: 'commute', weight: 5 },
    ]));
    expect(analysis.candidate_questions).toEqual([]);
    expect(analysis.can_skip_questions).toBe(true);
    expect(analysis.readiness).toBeGreaterThanOrEqual(0.8);
    expect(analysis.ranking_stability).toBeGreaterThanOrEqual(0.8);
    expect(chooseDecisionAction(analysis)).toBe('show_results');
  });

  it('requests listing confirmation before asking a decision question', () => {
    const input = fixture();
    input.properties[1].user_confirmed = false;
    const analysis = analyzeComparison(input);

    expect(chooseDecisionAction(analysis)).toBe('request_listing_confirmation');
  });

  it('feeds the deterministic answer weights into the existing Step 05 scorer', () => {
    const input = fixture();
    const firstAnalysis = analyzeComparison(input);
    const question = adaptiveResultForAction('ask_question', firstAnalysis);
    const shorterCommute = question.options.find((option) => option.id === 'shorter_commute');
    const profile = { ...input.profile, ...applyProfilePatch(input.profile, shorterCommute.profile_patch) };
    const costLineItemsByPropertyId = Object.fromEntries(input.properties.map((property) => [
      property.id,
      computeAllCostLineItems(property, profile),
    ]));
    const costSummaryByPropertyId = Object.fromEntries(input.properties.map((property) => [
      property.id,
      summarizeCosts(costLineItemsByPropertyId[property.id]),
    ]));
    const commuteByPropertyId = Object.fromEntries(input.properties.map((property) => [
      property.id,
      { durationMinutes: property.fact_states.commute.value },
    ]));

    const scores = computePriorityFit(input.properties, profile, {
      costLineItemsByPropertyId,
      costSummaryByPropertyId,
      commuteByPropertyId,
      amenitiesByPropertyId: { A: {}, B: {} },
      amenityCategories: [],
    });

    expect(scores.A.dims.commute.weight).toBe(5);
    expect(scores.B.overall_score).toBeGreaterThan(scores.A.overall_score);
  });

  it('treats an unknown firm elevator as critical, not absent', () => {
    const input = fixture();
    input.properties[1].fact_states.elevator = { status: 'unknown', value: null };
    const analysis = analyzeComparison(input);

    expect(analysis.confirmed_conflicts).toEqual([]);
    expect(analysis.critical_unknowns).toEqual([
      expect.objectContaining({ property_id: 'B', field: 'elevator' }),
    ]);
  });

  it('enforces the shared fact, state, and Step 07 next-action contracts', () => {
    expect(PropertyFactStateSchema.parse({ status: 'unknown', value: null })).toEqual({
      status: 'unknown', value: null,
    });
    expect(() => DecisionStateSchema.parse({ ...fixture().state, profile: {} })).toThrow();
    expect(() => ExplainResultSchema.parse({
      answer: 'B leads on commute.',
      cited_dimensions: ['commute'],
      uncertainty_note: null,
      state_patch: {},
      next_action: 'show_results',
    })).toThrow();
  });
});
