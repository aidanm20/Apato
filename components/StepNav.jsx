import Link from 'next/link';
import { STEPS } from '@/lib/steps';

export default function StepNav({ comparisonId, currentIndex, furthestIndex }) {
  const prevStep = currentIndex > 0 ? STEPS[currentIndex - 1] : null;
  const nextStep =
    currentIndex < STEPS.length - 1 && currentIndex + 1 <= furthestIndex
      ? STEPS[currentIndex + 1]
      : null;

  return (
    <div className="flex items-center gap-3 mb-6">
      {prevStep ? (
        <Link
          href={prevStep.path(comparisonId)}
          className="text-sm font-semibold text-ink/70 hover:text-ink shrink-0"
        >
          &larr; Back
        </Link>
      ) : (
        <span className="text-sm text-ink/25 shrink-0">&larr; Back</span>
      )}

      <ol className="flex items-center gap-2 flex-1 min-w-0">
        {STEPS.map((step, i) => {
          const reachable = i <= furthestIndex;
          const isCurrent = i === currentIndex;
          const content = (
            <span
              className={`text-xs font-bold px-2.5 py-1 rounded-full border-2 whitespace-nowrap ${
                isCurrent
                  ? 'bg-zest border-ink text-ink'
                  : reachable
                  ? 'border-ink/40 text-ink/70'
                  : 'border-ink/15 text-ink/25'
              }`}
            >
              {i + 1}. {step.label}
            </span>
          );
          return (
            <li key={step.key} className="flex items-center gap-2 min-w-0">
              {reachable && !isCurrent ? (
                <Link href={step.path(comparisonId)}>{content}</Link>
              ) : (
                content
              )}
              {i < STEPS.length - 1 && <span className="text-ink/20">&ndash;</span>}
            </li>
          );
        })}
      </ol>

      {nextStep ? (
        <Link
          href={nextStep.path(comparisonId)}
          className="text-sm font-semibold text-ink/70 hover:text-ink shrink-0"
        >
          Next &rarr;
        </Link>
      ) : (
        <span className="text-sm text-ink/25 shrink-0">Next &rarr;</span>
      )}
    </div>
  );
}
