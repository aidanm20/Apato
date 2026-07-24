'use client';

import {
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  Legend, Tooltip,
} from 'recharts';
import { PROPERTY_COLOR } from '@/lib/chartColors';
import { labelForDimension } from '@/lib/priorityFit';

// Comparison-wide chart: a radar's whole point is overlaying every property
// on shared axes, so it stays page-level while each property's own score,
// confidence, and dimension breakdown live in that property's card.
export default function PriorityFit({ properties, scoresByPropertyId }) {
  const scoredProperties = properties.filter((p) => scoresByPropertyId[p.id]);
  const dimensionKeys = scoredProperties.length
    ? Object.keys(scoresByPropertyId[scoredProperties[0].id].dimension_scores ?? {})
        .filter((key) => scoredProperties.every((p) => scoresByPropertyId[p.id]?.dimension_scores?.[key] != null))
        .slice(0, 6)
    : [];

  // Short label for chart axes/legend/tooltip — a full street address
  // ("Fairfield Riverpark At Astoria, 18 Ditmars Blvd #1B-1Ba, Astoria, NY
  // 11105") is far too long for Recharts' legend row and collides with the
  // polar angle-axis labels beneath it.
  const shortLabel = (p, i) => p.address?.split(',')[0] ?? `Property ${i + 1}`;

  const radarData = dimensionKeys.map((key) => {
    const row = { dimension: labelForDimension(key, scoresByPropertyId[properties[0]?.id]?.dimension_scores ?? {}) };
    for (const p of properties) {
      const score = scoresByPropertyId[p.id]?.dimension_scores?.[key]?.score;
      if (score != null) row[p.id] = score;
    }
    return row;
  });

  if (dimensionKeys.length === 0) return null;

  return (
    <section>
      <h2 className="text-lg font-semibold mb-1">Priority Fit, Side by Side</h2>
      <p className="text-sm text-gray-500 mb-1">How each property performs on what genuinely matters to you.</p>
      <p className="text-xs text-gray-400 mb-4">
        This reflects fit for your stated needs — it is not a measure of the property&rsquo;s overall quality.
      </p>

      {/* Desktop: radar. Mobile: horizontal bars per dimension. Taller
          container + shrunk polygon (outerRadius) reserve room for both the
          6 axis labels and the legend row below without them colliding. */}
      <div className="hidden md:block h-[28rem]">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={radarData} outerRadius="62%" margin={{ top: 16, right: 24, bottom: 16, left: 24 }}>
            <PolarGrid stroke="#e1e0d9" />
            <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 12, fill: '#52514e' }} />
            <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#898781' }} />
            {properties.map((p, i) => (
              <Radar
                key={p.id}
                name={shortLabel(p, i)}
                dataKey={p.id}
                stroke={PROPERTY_COLOR[i % PROPERTY_COLOR.length]}
                fill={PROPERTY_COLOR[i % PROPERTY_COLOR.length]}
                fillOpacity={0.15}
              />
            ))}
            <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
            <Tooltip />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      <div className="md:hidden space-y-4">
        {dimensionKeys.map((key) => (
          <div key={key}>
            <p className="text-xs text-gray-500 mb-1">{labelForDimension(key, scoresByPropertyId[properties[0]?.id]?.dimension_scores ?? {})}</p>
            {properties.map((p, i) => {
              const score = scoresByPropertyId[p.id]?.dimension_scores?.[key]?.score;
              if (score == null) return null;
              return (
                <div key={p.id} className="flex items-center gap-2 mb-1">
                  <span className="text-xs w-20 truncate">{shortLabel(p, i)}</span>
                  <div className="flex-1 h-3 rounded bg-gray-100 overflow-hidden">
                    <div
                      className="h-full rounded"
                      style={{ width: `${score}%`, backgroundColor: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }}
                    />
                  </div>
                  <span className="text-xs w-8 text-right">{Math.round(score)}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
