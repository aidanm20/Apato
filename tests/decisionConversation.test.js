import { describe, expect, it } from 'vitest';
import {
  decisionTurnGroundingContext,
  normalizeDecisionInputOutput,
} from '@/lib/ai/interpretDecisionInput';

const emptyGroups = {
  budget: null,
  commute_destination: null,
  requirements: [],
  requirement_strength_updates: [],
  pairwise_preferences: [],
  requirement_exceptions: [],
  removed_requirements: [],
  answered_choice_id: null,
  needs_clarification: false,
  clarification_reason: null,
};

describe('free-form Rae decision turns', () => {
  it('allows an informational answer without forcing a profile patch', () => {
    const result = normalizeDecisionInputOutput({
      intent: 'answer_question',
      reply: 'A needs $3,280 to stay in play. Want me to raise the limit?',
      ...emptyGroups,
    });

    expect(result.intent).toBe('answer_question');
    expect(result.reply).toMatch(/\$3,280/);
    expect(result.patch.operations).toEqual([]);
    expect(result.needs_clarification).toBe(false);
  });

  it('grounds free-form answers in total monthly cost ranges and listing facts', () => {
    const context = decisionTurnGroundingContext({
      profile: { monthly_budget: 3000 },
      properties: [{
        id: 'A',
        label: 'A',
        rent: 3200,
        utilities_included: {
          heat: true,
          hot_water: true,
          electricity: true,
          gas: true,
          water: true,
          internet: true,
        },
        fact_states: {
          commute: { status: 'confirmed_present', value: 22 },
          air_conditioning: { status: 'confirmed_present', value: true },
          laundry: { status: 'confirmed_present', value: 'shared' },
        },
      }],
      state: {
        confirmed_conflicts: [{
          property_id: 'A', property_label: 'A', field: 'monthly_rent', observed_value: 3220,
        }],
      },
    });

    expect(context.listings[0]).toMatchObject({
      label: 'A',
      total_monthly_cost: { minimum: 3212, maximum: 3220 },
      commute: { status: 'confirmed_present', value: 22 },
    });
    expect(context.analysis.confirmed_conflicts[0].observed_value).toBe(3220);
  });
});
