'use client';

import { useState } from 'react';
import {
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  Legend, Tooltip,
} from 'recharts';
import { PROPERTY_COLOR } from '@/lib/chartColors';

const CONFIDENCE_COLOR = {
  high: 'text-green-700 bg-green-50',
  medium: 'text-amber-700 bg-amber-50',
  low: 'text-red-700 bg-red-50',
};

const DIMENSION_LABEL = {
  monthly_affordability: 'Monthly affordability',
  movein_affordability: 'Move-in affordability',
  commute: 'Commute',
  space: 'Space',
  pet_fit: 'Pet fit',
  parking_fit: 'Parking fit',
};

function labelFor(key, dims) {
  return dims[key]?.label ?? DIMENSION_LABEL[key] ?? key.replace(/^amenity_/, '').replace(/_/g, ' ');
}

export default function PriorityFit({ properties, scoresByPropertyId }) {
  const [expanded, setExpanded] = useState(null);

  // Only chart dimensions every property actually has a score for — defaulting a
  // missing per-property lookup (e.g. commute geocode failure) to 0 would visually
  // assert "terrible score" instead of "not measured".
  const scoredProperties = properties.filter((p) => scoresByPropertyId[p.id]);
  const dimensionKeys = scoredProperties.length
    ? Object.keys(scoresByPropertyId[scoredProperties[0].id].dimension_scores ?? {})
        .filter((key) => scoredProperties.every((p) => scoresByPropertyId[p.id]?.dimension_scores?.[key] != null))
        .slice(0, 6)
    : [];

  const radarData = dimensionKeys.map((key) => {
    const row = { dimension: labelFor(key, scoresByPropertyId[properties[0]?.id]?.dimension_scores ?? {}) };
    for (const p of properties) {
      const score = scoresByPropertyId[p.id]?.dimension_scores?.[key]?.score;
      if (score != null) row[p.address ?? p.id] = score;
    }
    return row;
  });

  return (
    <section>
      <h2 className="text-lg font-semibold mb-1">Priority Fit</h2>
      <p className="text-sm text-gray-500 mb-1">How do these properties perform on what genuinely matters to you?</p>
      <p className="text-xs text-gray-400 mb-4">
        This score reflects fit for your stated needs — it is not a measure of the property&rsquo;s overall quality.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {properties.map((property, i) => {
          const s = scoresByPropertyId[property.id];
          if (!s) return null;
          const isExpanded = expanded === property.id;
          return (
            <div key={property.id} className="border rounded-xl p-4">
              <div className="flex items-center justify-between mb-1">
                <p className="font-semibold">{property.address ?? 'Property'}</p>
                <span className={`text-xs px-2 py-0.5 rounded-full ${CONFIDENCE_COLOR[s.confidence] ?? ''}`}>
                  {s.confidence} confidence
                </span>
              </div>
              <div className="flex items-baseline gap-1 mb-2">
                <span className="text-3xl font-bold" style={{ color: PROPERTY_COLOR[i % PROPERTY_COLOR.length] }}>
                  {s.overall_score}
                </span>
                <span className="text-sm text-gray-500">/100</span>
              </div>
              {s.strongest_advantage && <p className="text-sm">Advantage: {s.strongest_advantage}</p>}
              {s.largest_tradeoff && <p className="text-sm">Trade-off: {s.largest_tradeoff}</p>}
              {s.largest_unknown && <p className="text-sm text-amber-600">Unknown: {s.largest_unknown}</p>}

              <button
                onClick={() => setExpanded(isExpanded ? null : property.id)}
                className="text-xs text-gray-500 underline mt-2"
              >
                {isExpanded ? 'Hide details' : 'Show how this was scored'}
              </button>

              {isExpanded && (
                <div className="mt-2 border-t pt-2 space-y-1">
                  {Object.entries(s.dimension_scores ?? {}).map(([key, d]) => (
                    <div key={key} className="flex justify-between text-xs">
                      <span className="text-gray-600">{labelFor(key, s.dimension_scores)}</span>
                      <span className="font-medium">{Math.round(d.score)} (weight {d.weight})</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Desktop: radar. Mobile: horizontal bars per dimension. */}
      <div className="hidden md:block h-80">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={radarData}>
            <PolarGrid stroke="#e1e0d9" />
            <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 12, fill: '#52514e' }} />
            <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#898781' }} />
            {properties.map((p, i) => (
              <Radar
                key={p.id}
                name={p.address ?? `Property ${i + 1}`}
                dataKey={p.address ?? p.id}
                stroke={PROPERTY_COLOR[i % PROPERTY_COLOR.length]}
                fill={PROPERTY_COLOR[i % PROPERTY_COLOR.length]}
                fillOpacity={0.15}
              />
            ))}
            <Legend />
            <Tooltip />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      <div className="md:hidden space-y-4">
        {dimensionKeys.map((key) => (
          <div key={key}>
            <p className="text-xs text-gray-500 mb-1">{labelFor(key, scoresByPropertyId[properties[0]?.id]?.dimension_scores ?? {})}</p>
            {properties.map((p, i) => {
              const score = scoresByPropertyId[p.id]?.dimension_scores?.[key]?.score;
              if (score == null) return null;
              return (
                <div key={p.id} className="flex items-center gap-2 mb-1">
                  <span className="text-xs w-20 truncate">{p.address?.split(',')[0] ?? `Property ${i + 1}`}</span>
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
