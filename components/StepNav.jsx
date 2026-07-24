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
          className="text-sm text-gray-500 hover:underline shrink-0"
        >
          &larr; Back
        </Link>
      ) : (
        <span className="text-sm text-gray-300 shrink-0">&larr; Back</span>
      )}

      <ol className="flex items-center gap-2 flex-1 min-w-0">
        {STEPS.map((step, i) => {
          const reachable = i <= furthestIndex;
          const isCurrent = i === currentIndex;
          const content = (
            <span
              className={`text-xs px-2.5 py-1 rounded-full border whitespace-nowrap ${
                isCurrent
                  ? 'bg-green-700 text-white border-green-700'
                  : reachable
                  ? 'border-gray-300 text-gray-700'
                  : 'border-gray-200 text-gray-300'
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
              {i < STEPS.length - 1 && <span className="text-gray-200">&ndash;</span>}
            </li>
          );
        })}
      </ol>

      {nextStep ? (
        <Link
          href={nextStep.path(comparisonId)}
          className="text-sm text-gray-500 hover:underline shrink-0"
        >
          Next &rarr;
        </Link>
      ) : (
        <span className="text-sm text-gray-300 shrink-0">Next &rarr;</span>
      )}
    </div>
  );
}
