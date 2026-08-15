import { describe, expect, it } from 'vitest';
import { STEPS, furthestStepIndex } from '@/lib/steps';

describe('rental case flow', () => {
  it('uses three plain-language action steps', () => {
    expect(STEPS.map((step) => step.label)).toEqual([
      'Add listings',
      'Set priorities',
      'See results',
    ]);
  });

  it('opens saved priority answers when returning from results', () => {
    expect(STEPS[1].path('case-123')).toBe('/compare/case-123/chat?edit=priorities');
  });

  it('only exposes results after a result-ready status', () => {
    expect(furthestStepIndex('draft')).toBe(1);
    expect(furthestStepIndex('conversation')).toBe(1);
    expect(furthestStepIndex('profile_confirmed')).toBe(2);
    expect(furthestStepIndex('generated')).toBe(2);
  });
});
