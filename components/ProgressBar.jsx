export default function ProgressBar({ current, total }) {
  const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;

  return (
    <div className="flex items-center gap-3 justify-center">
      <span className="text-xs font-bold text-ink/65 shrink-0">
        {current} of {total}
      </span>
      <div className="w-40 h-2.5 rounded-full bg-cream-raised border-2 border-ink overflow-hidden">
        <div
          className="h-full bg-signal rounded-full transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
