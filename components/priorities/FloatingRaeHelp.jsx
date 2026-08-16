'use client';

import { useEffect, useState } from 'react';
import Rae from '@/components/Rae';

export default function FloatingRaeHelp({ comparisonId, section, tip, onOpen }) {
  const [showTip, setShowTip] = useState(false);

  useEffect(() => {
    const key = `rentwise:rae-tip:${comparisonId}:${section}`;
    if (sessionStorage.getItem(key)) return undefined;
    const timer = window.setTimeout(() => {
      setShowTip(true);
      sessionStorage.setItem(key, 'shown');
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [comparisonId, section]);

  return (
    <div className="fixed bottom-5 right-4 z-40 flex max-w-[min(23rem,calc(100vw-2rem))] items-end gap-2 md:bottom-7 md:right-7">
      {showTip && (
        <div className="relative mb-3 rounded-2xl rounded-br-sm border-2 border-ink bg-white px-4 py-3 shadow-[var(--shadow-sticker-sm)]">
          <button type="button" onClick={() => setShowTip(false)} aria-label="Dismiss Rae tip" className="absolute right-2 top-1 text-sm font-bold text-ink/35 hover:text-ink">×</button>
          <button type="button" onClick={onOpen} className="pr-4 text-left text-sm font-semibold leading-snug">{tip}</button>
        </div>
      )}
      <button type="button" onClick={onOpen} aria-label="Ask Rae" className="shrink-0 rounded-full border-[3px] border-white bg-white p-1 shadow-[6px_6px_0_var(--color-ink)] transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[8px_8px_0_var(--color-ink)] active:translate-x-1 active:translate-y-1 active:shadow-[2px_2px_0_var(--color-ink)] focus:outline-none focus-visible:ring-3 focus-visible:ring-signal/35">
        <Rae size={72} expression={showTip ? 'happy' : 'default'} followPointer mirrored />
      </button>
    </div>
  );
}
