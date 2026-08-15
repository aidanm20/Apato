import { describe, expect, it } from 'vitest';
import { applyProfilePatch } from '@/lib/profilePatch';

describe('structured profile patches', () => {
  it('applies multiple natural-language-derived updates without touching unrelated profile fields', () => {
    const profile = { id: 'profile-1', priorities: [{ dimension: 'commute', weight: 3 }] };
    const updates = applyProfilePatch(profile, {
      operations: [
        { op: 'set_budget', value: 3200, evidence_text: 'max budget $3,200' },
        { op: 'set_commute_destination', value: 'Grand Central', evidence_text: 'I work near Grand Central' },
        {
          op: 'upsert_requirement', evidence_text: 'I absolutely need an elevator',
          requirement: {
            id: 'conversation_elevator', field: 'elevator', kind: 'requirement', strength: 'firm', desired_value: true,
            label: 'Elevator', exceptions: [], source: 'conversation', evidence_text: 'I absolutely need an elevator',
          },
        },
        {
          op: 'upsert_pairwise_preference', evidence_text: 'I’d pay more for a shorter commute',
          preference: {
            id: 'monthly_rent_vs_commute', left: 'monthly_rent', right: 'commute', preferred: 'commute',
            tolerance: { field: 'monthly_rent', amount: 200, unit: 'usd_month' }, source: 'conversation',
            evidence_text: 'I’d pay more for a shorter commute',
          },
        },
      ],
    });

    expect(updates.monthly_budget).toBe(3200);
    expect(updates.commute_destination_address).toBe('Grand Central');
    expect(updates.commute_lat).toBeNull();
    expect(updates.commute_lng).toBeNull();
    expect(updates.structured_requirements[0].strength).toBe('firm');
    expect(updates.pairwise_preferences[0].tolerance.amount).toBe(200);
    expect(updates.priorities).toBeUndefined();
  });

  it('stores an explicit conditional exception on a requirement', () => {
    const profile = {
      structured_requirements: [{
        id: 'laundry', field: 'laundry', kind: 'requirement', strength: 'preference', desired_value: 'in_unit',
        label: 'In-unit laundry', exceptions: [], source: 'profile', evidence_text: null,
      }],
    };
    const updates = applyProfilePatch(profile, {
      operations: [{
        op: 'add_requirement_exception', requirement_id: 'laundry', evidence_text: 'shared laundry is okay under $2,800',
        exception: { allowed_value: 'shared', when: { field: 'monthly_rent', operator: 'lte', value: 2800 } },
      }],
    });

    expect(updates.structured_requirements[0].exceptions[0]).toEqual({
      allowed_value: 'shared', when: { field: 'monthly_rent', operator: 'lte', value: 2800 },
    });
  });
});
