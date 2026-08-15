import IconBadge from '@/components/IconBadge';
import { vibeFitFromStoredResults } from '@/lib/vibeFit';
import { lifestyleSummaryItems } from '@/lib/lifestyleProfile';

function tagTone(tone) {
  if (tone === 'strong') return 'bg-signal/15';
  if (tone === 'possible') return 'bg-zest/25';
  if (tone === 'tradeoff') return 'bg-coral/15';
  return 'bg-ink/5 text-ink/55';
}

function confidenceLabel(confidence) {
  return { high: 'High confidence', medium: 'Some gaps', low: 'Limited data' }[confidence] ?? 'Limited data';
}

export default function VibeFit({ properties, profile, amenitiesByPropertyId, scoresByPropertyId }) {
  const lifestyle = lifestyleSummaryItems(profile);
  const hasLifestyle = lifestyle.interests.length || lifestyle.cuisines.length || lifestyle.groceryHabit;
  if (!hasLifestyle) return null;

  return (
    <section className="bg-cream-raised border-2 border-ink rounded-2xl p-5">
      <div className="flex items-center gap-2.5 mb-1">
        <IconBadge icon="heart" color="coral" size={30} />
        <h2 className="font-display font-bold text-lg">Vibe Fit</h2>
      </div>
      <p className="text-sm text-ink/60 mb-5">
        How the area around each place fits the everyday life you described. Vibe never overrides your budget or hard nos.
      </p>

      <div className={`grid grid-cols-1 ${properties.length >= 3 ? 'lg:grid-cols-3' : properties.length === 2 ? 'md:grid-cols-2' : ''} gap-4`}>
        {properties.map((property, index) => {
          const label = property.label ?? String.fromCharCode(65 + index);
          const score = scoresByPropertyId?.[property.id] ?? {};
          const vibe = score.vibe_fit ?? vibeFitFromStoredResults({
            property,
            propertyLabel: label,
            profile,
            amenityRows: amenitiesByPropertyId?.[property.id] ?? [],
            dimensionScores: score.dimension_scores ?? score.dims ?? {},
          });
          const visibleTags = vibe.tags?.slice(0, 6) ?? [];

          return (
            <article key={property.id} className="rounded-2xl border-2 border-ink bg-cream p-4 flex flex-col">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <p className="text-xs uppercase tracking-wide font-bold text-ink/45">{label}</p>
                  <h3 className="font-display font-bold text-base">{vibe.verdict}</h3>
                </div>
                <span className="text-[10px] uppercase tracking-wide font-bold text-ink/45 text-right">
                  {confidenceLabel(vibe.confidence)}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 mb-4">
                {visibleTags.length ? visibleTags.map((tag) => (
                  <span
                    key={`${tag.emoji}-${tag.label}`}
                    className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${tagTone(tag.tone)}`}
                  >
                    <span aria-hidden="true" className="mr-1">{tag.emoji}</span>{tag.label}
                  </span>
                )) : (
                  <span className="inline-flex items-center rounded-full bg-ink/5 px-2.5 py-1 text-xs font-bold text-ink/55">
                    <span aria-hidden="true" className="mr-1">❓</span>Not enough nearby data
                  </span>
                )}
              </div>

              <p className="text-sm leading-relaxed text-ink/75 mt-auto">{vibe.summary}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
