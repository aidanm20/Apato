'use client';

import { useMemo, useState } from 'react';
import CommuteMap from './CommuteMap';
import IconBadge from '@/components/IconBadge';
import SelectDropdown from '@/components/SelectDropdown';
import { COMMUTE_MODES, COMMUTE_MODE_LABEL } from '@/lib/commuteModes';
import { AMENITY_CATEGORY_KEYWORDS, buildAmenityCategories } from '@/lib/amenityCategories';

export default function LifestyleFit({ comparisonId, properties, profile, commuteByPropertyId = {}, readOnly = false }) {
  const hasWorkDestination = profile?.commute_lat != null && profile?.commute_lng != null;
  const destinationOptions = useMemo(() => {
    const personalized = buildAmenityCategories(profile).map((category) => ({
      type: category.key ?? category.type,
      label: category.label,
    }));
    const defaults = AMENITY_CATEGORY_KEYWORDS.map((category) => ({ type: category.type, label: category.label }));
    const seen = new Set();
    return [
      ...(hasWorkDestination ? [{ type: 'work', label: 'Your daily destination' }] : []),
      ...personalized,
      ...defaults,
    ].filter((option) => {
      if (seen.has(option.type)) return false;
      seen.add(option.type);
      return true;
    });
  }, [hasWorkDestination, profile]);

  const initialDestination = hasWorkDestination ? 'work' : destinationOptions[0]?.type;
  const [exploring, setExploring] = useState(false);
  // profile.commute_mode can hold a stale value left over from before the
  // current mode set (e.g. an old "mixed" option) — fall back to a known
  // mode rather than passing an unroutable value straight to the map.
  const [mode, setMode] = useState(
    COMMUTE_MODES.includes(profile?.commute_mode) ? profile.commute_mode : 'walk'
  );
  const [destinationType, setDestinationType] = useState(initialDestination);
  const [maxNearby, setMaxNearby] = useState(3);
  const destinationLabel = destinationOptions.find((option) => option.type === destinationType)?.label ?? 'Destination';
  const initialRoutesByPropertyId = useMemo(() => Object.fromEntries(
    Object.entries(commuteByPropertyId).map(([propertyId, commute]) => [propertyId, [{
      provider: commute.provider === 'google_routes' || commute.mode === 'transit_google' ? 'google_routes' : commute.provider,
      label: `To ${profile?.commute_destination_address ?? 'your destination'}`,
      durationMinutes: commute.duration_minutes ?? commute.durationMinutes,
      distanceMeters: commute.distance_meters ?? commute.distanceMeters,
      lat: profile?.commute_lat,
      lng: profile?.commute_lng,
    }]]),
  ), [commuteByPropertyId, profile?.commute_destination_address, profile?.commute_lat, profile?.commute_lng]);

  return (
    <section className="relative mt-4 bg-cream-raised border-2 border-ink rounded-2xl px-5 pb-5 pt-5">
      <IconBadge icon="transit" color="iris" size={58} sticker className="absolute -top-4 left-5 -rotate-3" />
      <div className="flex items-center min-h-8 pl-16 mb-1">
        <h2 className="font-display font-bold text-xl">Commute</h2>
      </div>
      <p className="text-sm text-ink/60 mb-4">Your usual route, using the travel mode you chose.</p>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-sm text-ink">
          Comparing the route by <span className="font-bold">{COMMUTE_MODE_LABEL[mode]}</span> to <span className="font-bold">{destinationLabel}</span>
        </p>
        {!readOnly && (
          <button
            type="button"
            aria-expanded={exploring}
            onClick={() => setExploring((open) => !open)}
            className="text-xs font-semibold bg-cream-raised border-2 border-ink px-3.5 py-1.5 rounded-full hover:bg-cream"
          >
            {exploring ? 'Done exploring' : 'Explore more'}
          </button>
        )}
      </div>

      {exploring && (
        <div className="flex flex-wrap items-end gap-6 mb-4 rounded-2xl border-2 border-ink/15 bg-cream/60 p-4">
          <div className="flex-1 min-w-48">
            <SelectDropdown
              label="Travel mode"
              value={mode}
              onChange={setMode}
              options={COMMUTE_MODES.map((item) => ({ value: item, label: COMMUTE_MODE_LABEL[item] }))}
            />
          </div>
          <div className="flex-1 min-w-48">
            <SelectDropdown
              label="Show routes to"
              value={destinationType}
              onChange={setDestinationType}
              options={destinationOptions.map((option) => ({ value: option.type, label: option.label }))}
            />
          </div>
          {destinationType !== 'work' && (
            <div>
              <label className="block text-xs uppercase tracking-wide text-ink/55 font-bold mb-1">Nearby places: {maxNearby}</label>
              <input
                type="range"
                min={1}
                max={6}
                step={1}
                value={maxNearby}
                onChange={(event) => setMaxNearby(Number(event.target.value))}
                className="w-36 accent-signal align-middle"
              />
            </div>
          )}
        </div>
      )}

      <CommuteMap
        key={`${mode}:${destinationType}:${maxNearby}`}
        comparisonId={comparisonId}
        properties={properties}
        profile={profile}
        mode={mode}
        destinationType={destinationType}
        maxNearby={maxNearby}
        initialRoutesByPropertyId={initialRoutesByPropertyId}
        skipFetch={readOnly}
      />
    </section>
  );
}
