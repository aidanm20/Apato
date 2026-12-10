import Link from 'next/link';
import { STEPS } from '@/lib/steps';

export default function StepNav({ comparisonId, currentIndex, furthestIndex, prioritiesComplete = false }) {
  return (
    <nav aria-label="Comparison progress" className="mb-6 overflow-x-auto">
      <ol className="flex items-center justify-center gap-1.5 sm:gap-2 min-w-max mx-auto px-1">
        {STEPS.map((step, i) => {
          const reachable = i <= furthestIndex;
          const isCurrent = i === currentIndex;
          const label = step.key === 'priorities' && prioritiesComplete ? step.completedLabel : step.label;
          const content = (
            <span
              aria-current={isCurrent ? 'step' : undefined}
              className={`text-xs font-bold px-2 sm:px-2.5 py-1 rounded-full border-2 whitespace-nowrap ${
                isCurrent
                  ? 'bg-zest border-ink text-ink'
                  : reachable
                  ? 'border-ink/40 text-ink/70'
                  : 'border-ink/15 text-ink/25'
              }`}
            >
              {i + 1}. {label}
            </span>
          );
          return (
            <li key={step.key} className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              {reachable && !isCurrent ? (
                <Link href={step.path(comparisonId)}>{content}</Link>
              ) : (
                content
              )}
              {i < STEPS.length - 1 && <span aria-hidden="true" className="hidden text-ink/20 sm:inline">&ndash;</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
