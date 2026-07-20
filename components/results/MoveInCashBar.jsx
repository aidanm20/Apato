'use client';

export default function MoveInCashBar({ label, min, max, maxScale, color }) {
  const minWidth = maxScale ? (min / maxScale) * 100 : 0;
  const rangeWidth = maxScale ? ((max - min) / maxScale) * 100 : 0;

  return (
    <div className="flex items-center gap-3">
      <span className="text-sm w-28 flex-shrink-0">{label}</span>
      <div className="flex-1 h-6 rounded overflow-hidden flex" style={{ background: '#f0efec' }}>
        <div style={{ width: `${minWidth}%`, backgroundColor: color, borderRadius: '4px 0 0 4px' }} />
        {rangeWidth > 0 && (
          <div style={{ width: `${rangeWidth}%`, backgroundColor: color, opacity: 0.4, borderRadius: '0 4px 4px 0' }} />
        )}
      </div>
      <span className="text-sm w-32 flex-shrink-0 text-right">
        {min === max ? `$${min.toLocaleString()}` : `$${min.toLocaleString()}–$${max.toLocaleString()}`}
      </span>
    </div>
  );
}
