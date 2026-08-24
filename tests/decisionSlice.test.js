import { describe, expect, it } from 'vitest';
import { analyzeComparison, requirementsFromProfile } from '@/lib/decisionAnalysis';
import { createDecisionState } from '@/lib/decisionState';
import { chooseDecisionAction } from '@/lib/decisionOrchestrator';
import {
  applyProfilePatch,
  applyQuestionOption,
  adaptiveResultForAction,
  recordQuestionAsked,
} from '@/lib/adaptiveQuestion';
import {
  firstTurnGroundingContext,
  renderFirstTurnMessages,
  renderObservations,
} from '@/lib/ai/raeDecisionCopy';
import { DecisionStateSchema, ExplainResultSchema, PropertyFactStateSchema } from '@/lib/ai/contracts';

function confirmed(value) {
  return { status: 'confirmed_present', value, source: 'listing' };
}

function fixture() {
  const allUtilitiesIncluded = {
    heat: true,
    hot_water: true,
    electricity: true,
    gas: true,
    water: true,
    internet: true,
  };
  const properties = [
    {
      id: 'A', label: 'A', rent: 2750, user_confirmed: true,
      utilities_included: allUtilitiesIncluded,
      fact_states: { commute: confirmed(34), laundry: confirmed('shared'), air_conditioning: confirmed(true) },
    },
    {
      id: 'B', label: 'B', rent: 3000, user_confirmed: true,
      utilities_included: allUtilitiesIncluded,
      fact_states: { commute: confirmed(18), laundry: confirmed('in_unit'), air_conditioning: confirmed(true) },
    },
  ];
  const comparison = { mode: 'comparison', status: 'conversation', decision_state: {} };
  const profile = { monthly_budget: 3200, must_haves: ['AC'], avoid_conditions: [] };
  const state = createDecisionState({ comparison, properties });
  return { properties, profile, state };
}

describe('comparison decision vertical slice', () => {
  it('does not create opposite laundry requirements from legacy profile answers', () => {
    expect(requirementsFromProfile({
      must_haves: ['In-unit laundry'],
      avoid_conditions: ['Shared laundry'],
    })).toEqual([
      expect.objectContaining({ id: 'must_have_in_unit_laundry', field: 'laundry' }),
    ]);
  });

  it('asks only the highest-value trade-off for the acceptance fixture', () => {
    const analysis = analyzeComparison(fixture());
    const questions = analysis.interventions.filter((item) => item.type === 'ask_user');
    const question = adaptiveResultForAction('ask_question', analysis);

    expect(analysis.meaningful_differences.map((difference) => difference.dimension)).toEqual([
      'monthly_rent', 'commute', 'laundry',
    ]);
    expect(analysis.confirmed_conflicts).toEqual([]);
    expect(analysis.unknowns.verification).toEqual([]);
    expect(questions).toHaveLength(1);
    expect(question.message).toBe('B is $250 more, but saves about 16 minutes each way. Which matters more?');
    expect(question.message).not.toMatch(/budget|\bac\b|parking|household/i);
    expect(chooseDecisionAction(analysis)).toBe('ask_question');
  });

  it('records a pairwise preference without replacing general weights, then proceeds', () => {
    const input = fixture();
    const firstAnalysis = analyzeComparison(input);
    const question = adaptiveResultForAction('ask_question', firstAnalysis);
    const askedState = recordQuestionAsked(input.state, question);
    const shorterCommute = question.options.find((option) => option.id === 'prefer_commute');
    const answeredState = applyQuestionOption(askedState, question, shorterCommute);
    const profileUpdate = applyProfilePatch(input.profile, shorterCommute.profile_patch);
    const profile = { ...input.profile, ...profileUpdate };
    const analysis = analyzeComparison({ ...input, profile, state: answeredState });

    expect(answeredState.answered_intervention_ids).toContain('ask_tradeoff_monthly_rent_vs_commute');
    expect(answeredState.questions_asked[0].answer_id).toBe('prefer_commute');
    expect(profileUpdate.priorities).toBeUndefined();
    expect(profileUpdate.pairwise_preferences[0]).toEqual(expect.objectContaining({ preferred: 'commute' }));
    expect(analysis.interventions.filter((item) => item.type === 'ask_user')).toEqual([]);
    expect(analysis.can_skip_questions).toBe(true);
    expect(chooseDecisionAction(analysis)).toBe('show_results');
  });

  it('requests listing confirmation before asking a decision question', () => {
    const input = fixture();
    input.properties[1].user_confirmed = false;
    const analysis = analyzeComparison(input);
    expect(chooseDecisionAction(analysis)).toBe('request_listing_confirmation');
  });

  it('checks the housing budget against total recurring cost, not listed rent alone', () => {
    const input = fixture();
    input.profile.monthly_budget = 3100;
    input.properties[0].rent = 3000;
    input.properties[0].utilities_included = {
      heat: false,
      hot_water: false,
      electricity: false,
      gas: false,
      water: false,
      internet: false,
    };

    const analysis = analyzeComparison(input);
    const conflict = analysis.confirmed_conflicts.find((item) => item.property_id === 'A' && item.field === 'monthly_rent');

    expect(conflict).toBeDefined();
    expect(conflict.observed_value).toBeGreaterThan(input.properties[0].rent);
  });

  it('honors a higher total-cost ceiling when the explicit commute condition is met', () => {
    const input = fixture();
    const allUtilitiesIncluded = {
      heat: true,
      hot_water: true,
      electricity: true,
      gas: true,
      water: true,
      internet: true,
    };
    input.profile.monthly_budget = 2800;
    input.profile.structured_requirements = [{
      id: 'monthly_budget',
      field: 'monthly_rent',
      kind: 'requirement',
      strength: 'firm',
      desired_value: 2800,
      label: 'Total monthly housing budget',
      source: 'conversation',
      evidence_text: 'I can stretch to $3,300 if the commute is under 30 minutes.',
      exceptions: [{
        allowed_value: 3300,
        when: { field: 'commute', operator: 'lte', value: 30 },
      }],
    }];
    input.properties[0].rent = 3100;
    input.properties[0].utilities_included = allUtilitiesIncluded;
    input.properties[0].fact_states.commute = confirmed(25);
    input.properties[1].rent = 3100;
    input.properties[1].utilities_included = allUtilitiesIncluded;
    input.properties[1].fact_states.commute = confirmed(40);

    const analysis = analyzeComparison(input);
    const budgetConflicts = analysis.confirmed_conflicts.filter((item) => item.requirement_id === 'monthly_budget');

    expect(budgetConflicts.map((item) => item.property_id)).toEqual(['B']);
  });

  it('flags unresolved recurring costs instead of treating them as zero', () => {
    const input = fixture();
    delete input.properties[0].utilities_included;
    input.properties[0].missing_fields = ['utilities_included'];

    const analysis = analyzeComparison(input);

    expect(analysis.unknowns.verification).toContainEqual(expect.objectContaining({
      property_id: 'A',
      field: 'monthly_rent',
      requirement_label: 'Total monthly housing budget',
    }));
  });

  it('flags an unknown firm fact for verification without turning it into a question', () => {
    const input = fixture();
    input.properties[1].fact_states.air_conditioning = { status: 'unknown', value: null };
    const analysis = analyzeComparison(input);

    expect(analysis.confirmed_conflicts).toEqual([]);
    expect(analysis.unknowns.verification).toEqual([
      expect.objectContaining({ property_id: 'B', field: 'air_conditioning', classification: 'verification_unknown' }),
    ]);
    expect(analysis.interventions.some((item) => item.type === 'ask_user' && item.unknown_items.length)).toBe(false);
    expect(renderObservations(analysis)).toEqual([]);
  });

  it('groups multiple verification unknowns into one silent observation', () => {
    const input = fixture();
    input.properties[0].rent = 2800;
    input.properties[1].rent = 2800;
    input.properties[0].fact_states.commute = confirmed(20);
    input.properties[1].fact_states.commute = confirmed(20);
    input.properties[0].fact_states.laundry = { status: 'unknown', value: null };
    input.properties[1].fact_states.air_conditioning = { status: 'unknown', value: null };
    input.profile.structured_requirements = [
      { id: 'laundry', field: 'laundry', kind: 'requirement', strength: 'firm', desired_value: 'in_unit', label: 'In-unit laundry' },
      { id: 'air_conditioning', field: 'air_conditioning', kind: 'requirement', strength: 'firm', desired_value: true, label: 'AC' },
    ];
    const analysis = analyzeComparison(input);
    const verificationInterventions = analysis.interventions.filter((item) => item.type === 'flag_for_verification');

    expect(analysis.unknowns.verification).toHaveLength(2);
    expect(verificationInterventions).toHaveLength(1);
    expect(verificationInterventions[0].unknown_items).toHaveLength(2);
    expect(analysis.interventions.filter((item) => item.type === 'ask_user')).toEqual([]);
    expect(renderObservations(analysis)).toEqual([]);
  });

  it('marks one conflicting property as a poor fit without asking to loosen the rule', () => {
    const input = fixture();
    input.properties[0].fact_states.air_conditioning = confirmed(false);
    const analysis = analyzeComparison(input);

    expect(analysis.property_outcomes.find((item) => item.property_id === 'A')?.viability).toBe('conflicting_fit');
    expect(analysis.interventions.some((item) => item.type === 'ask_user')).toBe(false);
    expect(renderObservations(analysis)).toContain('A doesn’t have AC, which clashes with one of your hard nos.');
  });

  it('opens with Rae\'s analysis and one decision question instead of asking the renter to start', () => {
    const messages = renderFirstTurnMessages({
      propertyCount: 3,
      observations: ['A conflicts with your AC requirement.'],
      questionMessage: 'C costs $180 more but saves 14 minutes each way. Which matters more?',
      nextAction: 'ask_question',
    });

    expect(messages).toEqual([
      'Hi, I’m Rae. Let me take a look at your listings and priorities.',
      'I have one quick question before we compare them. A conflicts with your AC requirement. C costs $180 more but saves 14 minutes each way. Which matters more?',
    ]);
    expect(messages.join(' ')).not.toMatch(/anything else|tell me what matters/i);
  });

  it('uses a lifestyle detail in Rae’s greeting without inventing a listing claim', () => {
    const messages = renderFirstTurnMessages({
      profile: { lifestyle_preferences: { interests: ['live_music'] } },
      questionMessage: 'Which matters more?',
      nextAction: 'ask_question',
    });

    expect(messages[0]).toBe('Hi, I’m Rae. Let me take a look at your listings and priorities.');
    expect(messages[1]).toContain('Live music & culture—got it.');
    expect(messages[1]).toContain('I have one quick question before we compare them.');
  });

  it('grounds AI-written opening copy in explicit profile and conflict data', () => {
    const context = firstTurnGroundingContext({
      profile: {
        monthly_budget: 3000,
        lifestyle_preferences: {
          interests: ['museums_arts', 'fitness'],
          cuisines: ['japanese'],
          grocery_habit: 'walk_nearby',
        },
      },
      properties: [{ label: 'A', rent: 3200 }, { label: 'B', rent: 3300 }],
      analysis: {
        confirmed_conflicts: [{
          property_label: 'A', field: 'monthly_rent', observed_value: 3280,
          requirement_label: 'Total monthly housing budget',
        }],
      },
      result: {
        next_action: 'ask_question',
        message: 'Both options are over budget. Keep that limit firm, or compare them anyway?',
        options: [{ label: 'Keep it firm' }, { label: 'Compare them anyway' }],
      },
    });

    expect(context.renter).toMatchObject({
      total_monthly_budget: 3000,
      interests: ['Museums & galleries', 'Fitness'],
      favorite_cuisines: ['Japanese'],
    });
    expect(context.confirmed_conflicts[0]).toMatchObject({ field: 'monthly_rent', observed_value: 3280 });
    expect(context.answer_options).toEqual(['Keep it firm', 'Compare them anyway']);
    expect(context).not.toHaveProperty('unknowns');
  });

  it('only asks to loosen a firm rule when every option conflicts, and the flexible chip really patches it', () => {
    const input = fixture();
    input.properties.forEach((property) => {
      property.rent = 2800;
      property.fact_states.commute = confirmed(20);
      property.fact_states.air_conditioning = confirmed(false);
    });
    const first = analyzeComparison(input);
    const question = adaptiveResultForAction('ask_question', first);
    const flexible = question.options.find((option) => option.id === 'make_flexible');
    const profile = { ...input.profile, ...applyProfilePatch(input.profile, flexible.profile_patch) };
    const state = applyQuestionOption(recordQuestionAsked(input.state, question), question, flexible);
    const rerun = analyzeComparison({ ...input, profile, state });

    expect(question.message).toBe('Both don’t have AC, which hits one of your hard nos; keep that rule, or compare them anyway?');
    expect(profile.structured_requirements[0].strength).toBe('preference');
    expect(rerun.confirmed_conflicts).toEqual([]);
    expect(rerun.interventions.some((item) => item.type === 'ask_user')).toBe(false);
  });

  it('phrases an all-options budget conflict with brief empathy', () => {
    const input = fixture();
    input.profile.monthly_budget = 2500;
    input.profile.structured_requirements = [{
      id: 'monthly_budget', field: 'monthly_rent', kind: 'requirement', strength: 'firm',
      desired_value: 2500, label: 'Total monthly housing budget', exceptions: [], source: 'profile',
      evidence_text: 'Selected $2,500 per month.',
    }];
    const analysis = analyzeComparison(input);
    const question = adaptiveResultForAction('ask_question', analysis);

    expect(question.message).toBe(
      'I’m sorry—both options are over your total monthly budget. Do you want to keep that limit firm, or compare them anyway?',
    );
  });

  it('can generate a cost-versus-laundry question when it is the primary unresolved trade-off', () => {
    const input = fixture();
    input.properties[0].fact_states.commute = confirmed(20);
    input.properties[1].fact_states.commute = confirmed(20);
    const analysis = analyzeComparison(input);
    const question = adaptiveResultForAction('ask_question', analysis);

    expect(question.question_id).toBe('ask_tradeoff_monthly_rent_vs_laundry');
    expect(question.message).toMatch(/upgrades the laundry setup/);
  });

  it('honors an explicit conditional requirement exception during analysis', () => {
    const input = fixture();
    input.profile.structured_requirements = [{
      id: 'laundry', field: 'laundry', kind: 'requirement', strength: 'firm', desired_value: 'in_unit',
      label: 'In-unit laundry', source: 'conversation', evidence_text: 'Shared is okay under $2,800',
      exceptions: [{ allowed_value: 'shared', when: { field: 'monthly_rent', operator: 'lte', value: 2800 } }],
    }];
    const analysis = analyzeComparison(input);

    expect(analysis.confirmed_conflicts).toEqual([]);
    expect(analysis.property_outcomes.every((outcome) => outcome.viability === 'viable')).toBe(true);
  });

  it('enforces the shared fact, state, and Step 07 next-action contracts', () => {
    expect(PropertyFactStateSchema.parse({ status: 'unknown', value: null })).toEqual({ status: 'unknown', value: null });
    expect(() => DecisionStateSchema.parse({ ...fixture().state, profile: {} })).toThrow();
    expect(() => ExplainResultSchema.parse({
      answer: 'B leads on commute.', cited_dimensions: ['commute'], uncertainty_note: null, state_patch: {}, next_action: 'show_results',
    })).toThrow();
  });

  it('drops unsupported legacy non-blocking unknowns when restoring decision state', () => {
    const state = createDecisionState({
      comparison: {
        mode: 'comparison',
        status: 'conversation',
        decision_state: {
          unknowns: {
            decision_blocking: [],
            verification: [],
            non_blocking: [
              {
                id: 'legacy_dishwasher_A', property_id: 'A', property_label: 'A', field: 'dishwasher',
                requirement_id: null, requirement_label: null, classification: 'non_blocking_unknown', reason: 'optional_fact_unconfirmed',
              },
              {
                id: 'optional_commute_A', property_id: 'A', property_label: 'A', field: 'commute',
                requirement_id: null, requirement_label: null, classification: 'non_blocking_unknown', reason: 'optional_fact_unconfirmed',
              },
            ],
          },
        },
      },
      properties: [{ id: 'A' }, { id: 'B' }],
    });

    expect(state.unknowns.non_blocking).toHaveLength(1);
    expect(state.unknowns.non_blocking[0].field).toBe('commute');
  });
});
