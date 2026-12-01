import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

import { publicResultsData } from '@/lib/comparisonResults';
import { originalListingUrl } from '@/components/ListingTitleLink';

describe('shared comparison results', () => {
  it('keeps the result useful without exposing owner/session state or answered question text', () => {
    const result = publicResultsData({
      comparison: {
        id: 'comparison-1',
        name: 'Queens comparison',
        mode: 'comparison',
        status: 'generated',
        session_token: 'secret-session',
        user_id: 'secret-user',
        decision_state: { private: true },
        results_take: { headline: 'A wins' },
      },
      profile: {
        commute_destination_address: 'Private work address',
        commute_mode: 'transit',
        free_text_notes: 'Private note',
        must_haves: ['Dishwasher'],
      },
      questionsByPropertyId: {
        A: [
          { id: 'open', property_id: 'A', question_text: 'Is heat included?', status: 'open' },
          { id: 'answered', property_id: 'A', question_text: 'Private answered question', status: 'answered', answer_text: 'Private answer' },
        ],
      },
      commuteByPropertyId: {
        A: { duration_minutes: 22, destination_label: 'Private destination', mode: 'transit' },
      },
      sharedFeedback: [{ body: 'Owner-only copy' }],
      properties: [],
    });

    expect(result.comparison).not.toHaveProperty('session_token');
    expect(result.comparison).not.toHaveProperty('decision_state');
    expect(result.profile).not.toHaveProperty('free_text_notes');
    expect(result.profile).not.toHaveProperty('commute_destination_address');
    expect(result.questionsByPropertyId.A).toEqual([{ id: 'open', property_id: 'A', question_text: 'Is heat included?', status: 'open' }]);
    expect(result.commuteByPropertyId.A).not.toHaveProperty('destination_label');
    expect(result).not.toHaveProperty('sharedFeedback');
  });

  it('links only URL-imported listings back to their original page', () => {
    expect(originalListingUrl({ source: 'link', source_url: 'https://www.zillow.com/example' })).toBe('https://www.zillow.com/example');
    expect(originalListingUrl({ source: 'photo', source_url: 'https://www.zillow.com/example' })).toBeNull();
    expect(originalListingUrl({ source: 'link', source_url: null })).toBeNull();
  });
});
