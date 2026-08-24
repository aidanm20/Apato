import { describe, expect, it } from 'vitest';
import { isMoveInQuestion, questionTitle, structuredAnswerConfig } from '@/lib/questionPresentation';

describe('question presentation', () => {
  it('uses the fact as the primary title instead of a generic confirmation label', () => {
    expect(questionTitle('Does this specific unit have air conditioning?')).toBe('Air conditioning');
    expect(questionTitle('Does this building have a doorman or secure entry?')).toBe('Secure entry');
    expect(questionTitle('Something unusual needs clarification')).toBe('Listing detail');
  });

  it('offers structured choices for simple facts while leaving freeform topics alone', () => {
    expect(structuredAnswerConfig('Does this specific unit have air conditioning?')).toEqual({
      field: 'air_conditioning',
      options: [{ label: 'Yes', value: true }, { label: 'No', value: false }],
    });
    expect(structuredAnswerConfig('Is the laundry in-unit, shared, or unavailable?')).toEqual({
      field: 'laundry',
      options: [
        { label: 'In-unit', value: 'in_unit' },
        { label: 'Shared', value: 'shared' },
        { label: 'None', value: 'none' },
      ],
    });
    expect(structuredAnswerConfig('What is the security deposit amount?')).toBeNull();
    expect(structuredAnswerConfig('How much does shared laundry cost per load?')).toBeNull();
    expect(structuredAnswerConfig('Does this building have an elevator?')).toEqual({
      field: 'elevator',
      options: [{ label: 'Yes', value: true }, { label: 'No', value: false }],
    });
  });

  it('recognizes the questions that can resolve move-in cost uncertainty', () => {
    expect(isMoveInQuestion('What is the security deposit amount?')).toBe(true);
    expect(isMoveInQuestion('What application fees are required?')).toBe(true);
    expect(isMoveInQuestion('Does this unit have a dishwasher?')).toBe(false);
  });
});
