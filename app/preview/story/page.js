'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import ResultsStory from '@/components/results/ResultsStory';
import { sampleComparison } from '@/lib/sampleComparison';
import { buildResultsInsights } from '@/lib/resultsInsights';

// Preview of the real <ResultsStory> component fed with the sample comparison.
export default function StoryPreviewPage() {
  const router = useRouter();
  const { properties, profile, scoresByPropertyId, costLineItemsByPropertyId, costSummaryByPropertyId, commuteByPropertyId, questionsByPropertyId } = sampleComparison;
  const insights = useMemo(() => buildResultsInsights({ properties, profile, scoresByPropertyId, costLineItemsByPropertyId, costSummaryByPropertyId, commuteByPropertyId }), [properties, profile, scoresByPropertyId, costLineItemsByPropertyId, costSummaryByPropertyId, commuteByPropertyId]);
  return (
    <ResultsStory
      properties={properties}
      profile={profile}
      scoresByPropertyId={scoresByPropertyId}
      costSummaryByPropertyId={costSummaryByPropertyId}
      costLineItemsByPropertyId={costLineItemsByPropertyId}
      commuteByPropertyId={commuteByPropertyId}
      questionsByPropertyId={questionsByPropertyId}
      insights={insights}
      onClose={() => router.push('/compare/sample')}
    />
  );
}
