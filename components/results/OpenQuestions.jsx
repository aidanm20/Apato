import { QuestionRow, AddQuestion } from './QuestionsPanel';
import IconBadge from '@/components/IconBadge';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import { propertyLabel } from '@/lib/propertyLabel';

// Comparison-wide "before applying, confirm" section: every property's open
// questions in one place, grouped by property, instead of buried in each
// PropertyCard's already-long detail list. Styled to match the other
// page-level sections (CostComparison, LifestyleFit): icon-badge header,
// color-dot + address per property group.
export default function OpenQuestions({ comparisonId, properties, questionsByPropertyId, onQuestionsChanged }) {
  return (
    <section className="bg-cream-raised border-2 border-ink rounded-2xl p-5">
      <div className="flex items-center gap-2.5 mb-1">
        <IconBadge icon="question" color="zest" size={30} />
        <h2 className="font-display font-bold text-lg">Before Applying, Confirm</h2>
      </div>
      <p className="text-sm text-ink/60 mb-4">
        Open questions worth checking with the landlord or broker before you commit.
      </p>

      <div className="space-y-4">
        {properties.map((property, i) => {
          const questionList = (questionsByPropertyId?.[property.id] ?? []).slice(0, 8);
          return (
            <div key={property.id} className={i > 0 ? 'border-t-2 border-ink/15 pt-4' : ''}>
              <p className="text-xs font-bold text-ink/70 flex items-center gap-1.5 min-w-0 mb-1.5">
                <span
                  className="inline-block w-3 h-3 rounded-full shrink-0 border border-ink"
                  style={{ backgroundColor: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }}
                  aria-hidden="true"
                />
                <span className="truncate">{propertyLabel(property, `Property ${i + 1}`)}</span>
              </p>
              {questionList.length === 0 && <p className="text-sm text-ink/60">No open questions.</p>}
              {questionList.map((q) => (
                <QuestionRow
                  key={q.id}
                  comparisonId={comparisonId}
                  question={q}
                  onAnswered={onQuestionsChanged}
                />
              ))}
              <AddQuestion comparisonId={comparisonId} propertyId={property.id} onAdded={onQuestionsChanged} />
            </div>
          );
        })}
      </div>
    </section>
  );
}
