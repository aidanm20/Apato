'use client';

import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import StepNav from '@/components/StepNav';
import ProgressBar from '@/components/ProgressBar';
import RaeSays from '@/components/RaeSays';
import Rae from '@/components/Rae';
import IconBadge from '@/components/IconBadge';
import Chip from '@/components/Chip';
import RLButton from '@/components/RLButton';
import Blob from '@/components/Blob';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';
import CommuteLocationInput from '@/components/CommuteLocationInput';
import PriorityHelpDrawer from '@/components/priorities/PriorityHelpDrawer';
import FloatingRaeHelp from '@/components/priorities/FloatingRaeHelp';
import { COMMUTE_MODES, COMMUTE_MODE_LABEL } from '@/lib/commuteModes';
import { HOME_AVOID_OPTIONS, HOME_WANT_OPTIONS } from '@/lib/homePreferences';
import { LIFESTYLE_OPTIONS, NEIGHBORHOOD_ENERGY_STEPS } from '@/lib/lifestyleProfile';
import { furthestStepIndex } from '@/lib/steps';

const SECTIONS = [
  { id: 'budget', title: 'Budget', icon: 'dollar', color: 'zest', rae: 'Start with the number that really closes the tab. Everything else here can stay flexible or unknown.', tip: 'Tiny plot twist: rent never travels alone. Utilities, insurance, and required extras love a group chat.' },
  { id: 'commute', title: 'Commute', icon: 'transit', color: 'signal', rae: 'Use the trip you actually make most often. No regular commute is a perfectly useful answer.', tip: 'Use the trip you would complain about most if it took too long. That is usually the one that matters.' },
  { id: 'must_haves', title: 'Must-haves', icon: 'home', color: 'iris', rae: 'Keep Must-have for things that could genuinely rule a place out. Nice-to-have can stay nice.', tip: 'A fifth-floor walk-up is free cardio until it is grocery day. Be honest with yourself.' },
  { id: 'dealbreakers', title: 'Dealbreakers', icon: 'moon', color: 'coral', rae: 'Hard no means hard no. Prefer to avoid leaves room for a listing to make a very good counteroffer.', tip: 'If you would resent it by week two, it probably belongs here. Future-you has filed a request.' },
  { id: 'day_to_day', title: 'Vibe', icon: 'heart', color: 'coral', rae: 'Pick what actually shows up in your week.', tip: 'Listings describe countertops. I am more interested in what your Tuesday evening looks like.' },
];

function defaultAnswers(value = {}) {
  const budget = value.budget ?? {};
  return {
    ...value,
    budget: { maximum: 3000, comfortable: null, moveIn: null, importance: 3, context: '', ...budget, moveInImportance: budget.moveInImportance ?? budget.importance ?? 3 },
    commute: { skip: false, address: '', lat: null, lng: null, mode: null, ...(value.commute ?? {}), targetMinutes: null },
    space: { importance: 3, ...(value.space ?? {}) },
    pet: value.pet ?? { id: 'none', label: 'No pet', hasPet: false },
    parking: value.parking ?? { id: 'none', label: 'No parking needed', needsParking: false },
    household: { sharing: false, totalPeople: 2, splitMethod: 'equal', userSharePercent: null, ...(value.household ?? {}) },
    home_priorities: { ratings: {}, ...(value.home_priorities ?? {}) },
    lifestyle: {
      interests: [],
      cuisines: [],
      grocery_habit: null,
      home_environment: null,
      other_interest: '',
      other_cuisine: '',
      other_grocery_habit: '',
      other_home_environment: '',
      importance: 3,
      ...(value.lifestyle ?? {}),
    },
    day_to_day_note: value.day_to_day_note ?? '',
  };
}

function money(value) {
  return value ? `$${Number(value).toLocaleString('en-US')}` : null;
}

const OTHER_WORD_LIMIT = 8;

function wordCount(value) {
  return String(value ?? '').trim().split(/\s+/).filter(Boolean).length;
}

function limitOtherWords(value) {
  const raw = String(value ?? '').slice(0, 80);
  const words = raw.trim().split(/\s+/).filter(Boolean);
  return words.length <= OTHER_WORD_LIMIT ? raw : words.slice(0, OTHER_WORD_LIMIT).join(' ');
}

const DAY_CHOICE_ICON = {
  laundry: <><rect x="5" y="3.5" width="14" height="17" rx="2.5" /><circle cx="12" cy="13" r="4" /><path d="M8 7h.1M11 7h4" /></>,
  air_conditioning: <><path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" /><path d="m9.5 5 2.5-2 2.5 2M9.5 19l2.5 2 2.5-2M4.2 10.5 4 7.5l2.8-1.2M17.2 17.7l2.8-1.2-.2-3M17.2 6.3 20 7.5l-.2 3M4.2 13.5 4 16.5l2.8 1.2" /></>,
  dishwasher: <><rect x="5" y="3.5" width="14" height="17" rx="2.5" /><path d="M8 7h.1M11 7h4M8 16c2.5-3 5.5-3 8 0M9 12h6" /></>,
  outdoor_space: <><path d="M12 21V10M12 14c-4 0-6-2.3-6-6 4 0 6 2 6 6ZM12 11c0-4 2.5-6.5 7-6.5 0 4.2-2.3 6.5-7 6.5Z" /></>,
  natural_light: <><circle cx="12" cy="12" r="3.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" /></>,
  secure_entry: <><rect x="6" y="10" width="12" height="10" rx="2" /><path d="M9 10V7a3 3 0 0 1 6 0v3M12 14v2" /></>,
  walk_up: <><path d="M4 19h4v-4h4v-4h4V7h4" /><path d="m15 4 5 3-3 5" /></>,
  shared_laundry: <><rect x="4" y="4" width="13" height="16" rx="2.5" /><circle cx="10.5" cy="13" r="3.5" /><path d="M7 7h.1M10 7h3M18 8h2v12H8" /></>,
  basement: <><path d="M4 10h16M6 10v10h12V10M9 14h6v6M3 6h18" /><path d="m12 3 2 3h-4l2-3Z" /></>,
  loud_inside: <><path d="M5 14h3l4 4V6L8 10H5v4Z" /><path d="M15 9c1.5 1.5 1.5 4.5 0 6M18 6c3 3 3 9 0 12" /></>,
  far_transit: <><circle cx="7" cy="5" r="1.5" /><path d="m6.5 8-1 5 3 2 1 5M6 13l-3 5M9 9l3 2" /><path d="M14 7h7M18 4l3 3-3 3" /></>,
  broker_fee: <><rect x="4" y="6" width="16" height="12" rx="2" /><path d="M8 10h8M8 14h4M16 14h.1" /></>,
  cafes: <><path d="M5 8.5h11v4.2a5.3 5.3 0 0 1-5.3 5.3h-.4A5.3 5.3 0 0 1 5 12.7V8.5Z" /><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 4.5c0 1 1 1.2 1 2.2M12 3.5c0 1.2 1.1 1.5 1.1 2.7" /></>,
  parks: <><path d="m12 3-4 5.3h2L6.5 13h11L14 8.3h2L12 3Z" /><path d="M12 13v7M9.2 20h5.6" /></>,
  fitness: <><path d="M7 8v8M17 8v8M3.5 10v4M20.5 10v4M7 12h10" /></>,
  restaurants_takeout: <><path d="M5 13h14c-.5 4-2.8 6-7 6s-6.5-2-7-6Z" /><path d="M8 10c0-1.5 1-1.5 1-3M12 10c0-1.5 1-1.5 1-3M16 10c0-1.5 1-1.5 1-3" /></>,
  nightlife: <><path d="M18.5 15.5A7.5 7.5 0 0 1 9 5.3a7.5 7.5 0 1 0 9.5 10.2Z" /><path d="m17 4 .5 1.3L19 6l-1.5.7L17 8l-.6-1.3L15 6l1.4-.7L17 4Z" /></>,
  live_music: <><path d="M10 18V6l8-2v12" /><ellipse cx="7.5" cy="18" rx="2.5" ry="2" /><ellipse cx="15.5" cy="16" rx="2.5" ry="2" /><path d="m10 9 8-2" /></>,
  movies: <><rect x="4" y="6.5" width="16" height="12" rx="2.5" /><path d="m4.8 10 3-3.5M10 10l3-3.5M15.2 10l3-3.5M4 10h16" /><path d="m10 12.5 4 2.2-4 2.2v-4.4Z" /></>,
  shops: <><path d="M6 8h12l1 12H5L6 8Z" /><path d="M9 8a3 3 0 0 1 6 0" /></>,
  walk_nearby: <><circle cx="12" cy="4.5" r="1.7" /><path d="m10.8 7.5-2 5 3 2 1.5 5M11 9l3.5 2 2.5-1M8.8 12.5 6 18M13.8 11.7l2.2 4.8" /></>,
  weekly_run: <><path d="M4 5h2l1.8 9.5h9.8l2-6H7" /><circle cx="10" cy="18" r="1.4" /><circle cx="17" cy="18" r="1.4" /></>,
  delivery: <><path d="m5 8 7-4 7 4v9l-7 4-7-4V8Z" /><path d="m5 8 7 4 7-4M12 12v9M8.5 6l7 4" /></>,
  specialty_markets: <><path d="M5 10h14l-1.5 10h-11L5 10Z" /><path d="M9 10a3 3 0 0 1 6 0M12 9c0-3 2-5 5-5-1 3-2.5 4.5-5 5ZM12 9C11 6 9 5 7 5c.5 2.5 2 4 5 4Z" /></>,
  rarely_cook: <><path d="M7 4v6M4.5 4v3.5A2.5 2.5 0 0 0 7 10v10M9.5 4v3.5A2.5 2.5 0 0 1 7 10M16 4v16M16 4c4 2 4 7 0 10" /></>,
  peace_quiet: <><path d="M5 10c1.5-1.5 3.5-1.5 5 0M14 10c1.5-1.5 3.5-1.5 5 0M9 16c2 1.3 4 1.3 6 0" /><path d="M4 5.5C6 3.8 8.7 3 12 3s6 .8 8 2.5" /></>,
  little_life: <><path d="M4 20V10l5-3v13M9 20V5l6 3v12M15 20v-7l5-2v9M2.5 20h19" /><path d="M6.5 13h.1M6.5 16h.1M12 10h.1M12 14h.1M18 15h.1" /></>,
  middle_of_things: <><path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.3 6.3l2.8 2.8M14.9 14.9l2.8 2.8M17.7 6.3l-2.8 2.8M9.1 14.9l-2.8 2.8" /><path d="m12 9 1 2 2 .9-2 1-1 2-1-2-2-1 2-.9 1-2Z" /></>,
  indifferent: <><path d="M6 9c1.3-1 2.7-1 4 0M14 9c1.3-1 2.7-1 4 0M9 16h6" /><path d="M3 15 6 12l2 2M21 15l-3-3-2 2" /></>,
  chinese: <><path d="M5 13c1-5 3.5-7 7-7s6 2 7 7c-2 3-4.3 4.5-7 4.5S7 16 5 13Z" /><path d="M8 10c2 1.5 6 1.5 8 0M12 6v4" /></>,
  japanese: <><path d="M6 12.5c0-1.7 1.8-3 4-3h4c2.2 0 4 1.3 4 3v3c0 1.7-1.8 3-4 3h-4c-2.2 0-4-1.3-4-3v-3Z" /><path d="M5 10c.4-2.2 2.2-4 4.5-4.4l7-1.2c1.3-.2 2.5.7 2.5 2 0 2-1.5 3.6-3.5 3.8L8 11.1c-1.5.2-2.8.5-3-.1-.1-.3-.1-.6 0-1Z" /><path d="m10 6 1.2 4M14 5.2l1.2 4" /></>,
  korean: <><path d="M5 11h14l-1 6.5c-.2 1.4-1.4 2.5-2.9 2.5H8.9C7.4 20 6.2 18.9 6 17.5L5 11Z" /><path d="M3 13h3M18 13h3M8 8c0-1.5 1-1.5 1-3M12 8c0-1.5 1-1.5 1-3M16 8c0-1.5 1-1.5 1-3" /><path d="M8 14c1-1 2-1 3 0s2 1 3 0 2-1 3 0" /></>,
  italian: <><path d="M12 4 4.5 19h15L12 4Z" /><path d="M7.2 14.5c3.2 1.4 6.4 1.4 9.6 0M9.5 11h.1M14 12h.1" /><path d="M5.5 17.2c4.3 1.5 8.7 1.5 13 0" /></>,
  mexican: <><path d="M4.5 15a7.5 7.5 0 0 1 15 0h-15Z" /><path d="M8 11.5c1 .8 2 .8 3 0s2-.8 3 0 2 .8 3 0" /></>,
  indian: <><path d="M5 12h14c-.5 4.5-2.8 6.5-7 6.5S5.5 16.5 5 12Z" /><path d="M8 9c0-1.5 1-1.5 1-3M12 9c0-1.5 1-1.5 1-3M16 9c0-1.5 1-1.5 1-3" /></>,
  mediterranean: <><path d="M7 20C9 13 12 8 18 4" /><path d="M9 15c-3 0-4-1.5-4-4 3 0 5 1 4 4ZM13 10c-2.5-1-3-3-2-5 3 1 4 2.5 2 5ZM14 12c3-1 5 0 5 3-3 1-5 0-5-3Z" /></>,
  vegetarian: <><path d="M5 14c0-6 5-9 14-9 0 9-3 14-9 14-3 0-5-2-5-5Z" /><path d="M7 17c3-4 6-6 10-9" /></>,
  other: <><path d="M12 5v14M5 12h14" /></>,
};

function DayChoiceIcon({ id }) {
  return (
    <span className="grid h-5 w-5 shrink-0 place-items-center" aria-hidden="true">
      <svg viewBox="0 0 24 24" className="h-[19px] w-[19px] overflow-visible" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {DAY_CHOICE_ICON[id] ?? DAY_CHOICE_ICON.other}
      </svg>
    </span>
  );
}

function DayChoiceChip({ option, ...props }) {
  return (
    <Chip
      {...props}
      className={`inline-flex items-center justify-center leading-none ${props.className ?? ''}`}
      label={(
        <span className="inline-flex items-center justify-center gap-2 leading-none">
          <DayChoiceIcon id={option.id} />
          <span className="leading-none">{option.label}</span>
        </span>
      )}
    />
  );
}

function OtherChoiceInput({ label, value, onChange, placeholder }) {
  const count = wordCount(value);
  return (
    <label className="mt-3 block max-w-md">
      <span className="mb-1.5 flex items-center justify-between gap-3 text-xs font-semibold text-ink/55">
        <span>{label}</span>
        <span>{count}/{OTHER_WORD_LIMIT} words</span>
      </span>
      <input
        type="text"
        value={value}
        maxLength={80}
        autoFocus
        onChange={(event) => onChange(limitOtherWords(event.target.value))}
        placeholder={placeholder}
        className="w-full rounded-xl border-2 border-ink bg-white px-3.5 py-2.5 text-sm font-semibold focus:border-signal focus:outline-none"
      />
    </label>
  );
}

function NeighborhoodEnergyScale({ value, otherValue, onSelect, onOtherChange }) {
  const selectedStep = NEIGHBORHOOD_ENERGY_STEPS.find((step) => step.id === value);
  const neutralOption = LIFESTYLE_OPTIONS.homeEnvironments.find((option) => option.id === 'indifferent');
  const otherOption = LIFESTYLE_OPTIONS.homeEnvironments.find((option) => option.id === 'other');

  return (
    <fieldset className="border-t-2 border-ink/10 pt-4">
      <legend className="text-sm font-bold">What kind of energy feels right around home?</legend>
      <div className="mt-5 px-1 sm:px-3">
        <div className="relative" role="radiogroup" aria-label="Neighborhood energy">
          <span className="absolute left-3 right-3 top-3 h-1 rounded-full bg-ink/15" aria-hidden="true" />
          <div className="relative z-10 flex items-start justify-between">
            {NEIGHBORHOOD_ENERGY_STEPS.map((step) => {
              const selected = value === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={`${step.level} of 5: ${step.label}`}
                  title={step.label}
                  onClick={() => onSelect(step.id)}
                  className={`grid h-7 w-7 place-items-center rounded-full border-2 border-ink text-[10px] font-extrabold transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 ${selected ? 'scale-110 bg-zest' : 'bg-white hover:-translate-y-0.5'}`}
                >
                  {step.level}
                </button>
              );
            })}
          </div>
        </div>
        <div className="mt-2 flex justify-between text-[11px] font-bold text-ink/50">
          <span>Quiet</span>
          <span>Lively</span>
        </div>
        <p className={`mt-2 min-h-5 text-center text-sm font-extrabold ${selectedStep ? 'text-ink' : 'text-ink/45'}`} aria-live="polite">
          {selectedStep?.label ?? 'Choose a point on the scale'}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <DayChoiceChip option={neutralOption} selected={value === 'indifferent'} onClick={() => onSelect(value === 'indifferent' ? null : 'indifferent')} />
        <DayChoiceChip option={otherOption} selected={value === 'other'} onClick={() => onSelect(value === 'other' ? null : 'other')} />
      </div>
      {value === 'other' && (
        <div className="mx-auto max-w-md">
          <OtherChoiceInput label="What kind of atmosphere feels right?" value={otherValue} onChange={onOtherChange} placeholder="e.g. Calm inside, social nearby" />
        </div>
      )}
    </fieldset>
  );
}

function petSummary(pet) {
  if (!pet?.hasPet) return null;
  if (pet.id === 'cat') return 'You have a cat.';
  if (pet.id === 'dog') return 'You have a dog.';
  return 'You’re bringing pets.';
}

function parkingSummary(parking) {
  if (!parking?.needsParking) return null;
  if (parking.id === 'on_site_required') return 'You need on-site parking.';
  if (parking.id === 'nearby_paid_ok') return 'Paid parking nearby works for you.';
  if (parking.id === 'street_ok') return 'Street parking works for you.';
  return 'You need parking.';
}

function commuteVerb(mode) {
  return {
    walk: 'walk',
    bike: 'bike',
    drive: 'drive',
    transit: 'take transit',
  }[mode] ?? 'travel';
}

function CuteStar({ filled, size = 30, filledColor = 'var(--color-signal)' }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      className="block"
      style={{
        color: filled ? filledColor : '#d7d5d1',
        filter: 'drop-shadow(0 1px 0 rgba(28, 28, 28, 0.18))',
      }}
    >
      <path
        d="
          M32 8
          C34 8 37 18 39 21
          C41 23 52 22 53 25
          C54 28 45 34 43 37
          C42 40 47 50 44 52
          C41 54 34 46 31 46
          C28 46 20 54 17 52
          C14 50 20 40 19 37
          C18 34 9 28 10 25
          C11 22 22 23 25 21
          C27 18 29 8 32 8
          Z
        "
        fill="currentColor"
        stroke="var(--color-ink)"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ReviewStars({ value, onChange, label }) {
  const numericValue = Number(value);
  const selected = Number.isFinite(numericValue) ? Math.max(1, Math.min(5, numericValue)) : 3;
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label={`${label}: ${selected} out of 5 priority`}>
      {[1, 2, 3, 4, 5].map((weight) => (
        <button
          key={weight}
          type="button"
          aria-label={`Set ${label} priority to ${weight} out of 5`}
          aria-pressed={weight <= selected}
          onClick={() => onChange(weight)}
          className="grid h-5 w-5 place-items-center rounded-full transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-signal"
        >
          <CuteStar filled={weight <= selected} size={16} />
        </button>
      ))}
      <span className="sr-only">{selected} out of 5</span>
    </div>
  );
}

function AddTagMenu({ label, options, onAdd, disabled = false }) {
  if (!options.length) return null;
  return (
    <details className="relative" onClick={(event) => event.stopPropagation()}>
      <summary className={`cursor-pointer list-none rounded-full border-2 border-dashed border-ink px-3 py-1.5 text-xs font-bold marker:content-none ${disabled ? 'pointer-events-none opacity-40' : 'hover:bg-cream'}`}>
        + {label}
      </summary>
      <div className="absolute left-0 top-full z-20 mt-2 max-h-56 min-w-56 overflow-y-auto rounded-xl border-2 border-ink bg-white p-2 shadow-[var(--shadow-sticker-sm)]">
        {options.map((option) => (
          <button
            key={option.id ?? option.label}
            type="button"
            onClick={(event) => {
              onAdd(option);
              event.currentTarget.closest('details')?.removeAttribute('open');
            }}
            className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-cream"
          >
            {option.label}
          </button>
        ))}
      </div>
    </details>
  );
}

function QuickTagGroup({ title, tags, options, addLabel, onRemove, onAdd, limit }) {
  return (
    <div>
      <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-ink/45">{title}</p>
      <div className="flex flex-wrap items-center gap-2">
        {tags.map((tag) => (
          <span key={tag.id ?? tag.label} className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-cream px-3 py-1.5 text-xs font-bold">
            {tag.label}
            <button type="button" onClick={() => onRemove(tag)} aria-label={`Remove ${tag.label} from ${title}`} className="grid h-4 w-4 place-items-center rounded-full text-base leading-none hover:bg-ink hover:text-white">×</button>
          </span>
        ))}
        <AddTagMenu label={addLabel} options={options} onAdd={onAdd} disabled={limit != null && tags.length >= limit} />
      </div>
    </div>
  );
}

function ImportanceControl({ value, onChange, label }) {
  const numericValue = Number(value);
  const selected = Number.isFinite(numericValue) ? Math.max(1, Math.min(5, numericValue)) : 3;
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold">{label}</legend>
      <div className="px-0 py-0">
        <div className="flex items-center justify-between gap-4">
          <span className="shrink-0 text-left text-[11px] font-semibold text-ink/45">Barely matters</span>
          <div className="flex flex-1 items-center justify-center gap-1" role="radiogroup" aria-label={label}>
            {[1, 2, 3, 4, 5].map((weight) => (
              <button
                key={weight}
                type="button"
                role="radio"
                aria-checked={selected === weight}
                aria-label={`${weight} out of 5`}
                onClick={() => onChange(weight)}
                className="group grid h-11 w-11 place-items-center rounded-full transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                <CuteStar filled={weight <= selected} size={28} />
              </button>
            ))}
          </div>
          <span className="shrink-0 text-right text-[11px] font-semibold text-ink/45">Drives the decision</span>
        </div>
      </div>
    </fieldset>
  );
}

// A small circled "i" that explains a term. Opens on hover, keyboard focus, or
// tap (a tap focuses the button), and closes on leave, blur, or Escape.
function InfoTip({ text }) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  return (
    <span className="relative ml-1.5 inline-block align-middle" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label="More info"
        aria-describedby={open ? tipId : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}
        onClick={(event) => event.preventDefault()}
        className="grid h-4 w-4 place-items-center rounded-full border-[1.5px] border-ink/50 text-[10px] font-bold italic leading-none text-ink/60 hover:border-ink hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-signal"
      >
        i
      </button>
      {open && (
        <span
          role="tooltip"
          id={tipId}
          className="absolute left-0 top-full z-20 mt-1.5 w-64 rounded-xl border-2 border-ink bg-white px-3 py-2 text-left text-xs font-normal leading-snug text-ink shadow-[var(--shadow-sticker-sm)]"
        >
          {text}
        </span>
      )}
    </span>
  );
}

function NumberField({ label, value, onChange, required = false, hint, info }) {
  return (
    <label className="block text-left">
      <span className="mb-1.5 block text-sm font-bold">{label}{required ? ' *' : ''}{info && <InfoTip text={info} />}</span>
      <div className="flex items-center rounded-xl border-2 border-ink bg-white px-3.5 py-2.5 focus-within:border-signal">
        <span className="text-ink/40">$</span>
        <input type="number" min="0" value={value ?? ''} onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))} className="min-w-0 flex-1 bg-transparent px-1 font-bold focus:outline-none" />
      </div>
      {hint && <span className="mt-1 block text-xs text-ink/50">{hint}</span>}
    </label>
  );
}

function MaximumBudgetSlider({ value, onChange }) {
  const amount = Math.min(8000, Math.max(100, Number(value) || 3000));
  return (
    <div>
      <p className="mb-2 text-sm font-bold">Maximum monthly cost *</p>
      <div className="px-5 py-4">
        <output className="mb-4 block text-center font-display text-3xl font-extrabold">
          ${amount.toLocaleString('en-US')}<span className="text-base text-ink/55"> / month</span>
        </output>
        <input
          type="range"
          min="100"
          max="8000"
          step="50"
          value={amount}
          aria-label="Maximum monthly cost"
          aria-valuetext={`$${amount.toLocaleString('en-US')} per month`}
          className="rl-budget-range w-full"
          style={{ '--range-progress': `${((amount - 100) / 7900) * 100}%` }}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <div className="mt-1 flex justify-between text-xs font-semibold text-ink/45">
          <span>$100</span>
          <span>$8,000+</span>
        </div>
      </div>
      <p className="mt-1 text-xs text-ink/50">Rent, utilities, insurance, parking, pet fees, and required extras.</p>
    </div>
  );
}

function PreferenceRows({ options, ratings, buckets, onChange }) {
  return (
    <div className="space-y-2">
      {options.map((option) => (
        <div key={option.label} className="grid gap-2 rounded-xl border-2 border-ink/15 bg-white p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <p className="flex items-center gap-2 font-semibold"><DayChoiceIcon id={option.icon} /> <span>{option.label}</span></p>
          <div className="flex flex-wrap gap-1.5">
            {/* No rating is the same thing as "don't care", so this just makes that choice visible. */}
            <button
              type="button"
              aria-pressed={!ratings[option.label]}
              onClick={() => onChange(option.label, null)}
              className={`rounded-full border-2 px-2.5 py-1 text-[11px] font-bold ${!ratings[option.label] ? 'border-ink bg-cream text-ink' : 'border-ink/30 bg-white text-ink/45 hover:border-ink hover:text-ink/70'}`}
            >
              Don&rsquo;t care
            </button>
            {buckets.map((bucket) => (
              <button key={bucket.id} type="button" aria-pressed={ratings[option.label] === bucket.id} onClick={() => onChange(option.label, ratings[option.label] === bucket.id ? null : bucket.id)} className={`rounded-full border-2 border-ink px-2.5 py-1 text-[11px] font-bold ${ratings[option.label] === bucket.id ? bucket.active : 'bg-white text-ink/55'}`}>
                {bucket.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ReviewRow({ title, summary, importance, onImportanceChange, icon, color, wide = false, onEdit, children }) {
  const paragraphs = Array.isArray(summary) ? summary : [summary];
  const hasChildren = Array.isArray(children) ? children.some(Boolean) : Boolean(children);
  return (
    <article className={`relative h-full rounded-2xl border-2 border-ink bg-white px-5 pb-5 pt-4 ${wide ? 'md:col-span-2' : ''}`}>
      <IconBadge icon={icon} color={color} size={56} sticker className="absolute -top-4 left-4 -rotate-3" />
      <div className="flex min-h-10 items-center justify-between gap-3 pl-14">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="whitespace-nowrap font-display text-base font-bold">{title}</h3>
          {importance != null && <ReviewStars value={importance} onChange={onImportanceChange} label={title} />}
        </div>
        {onEdit && <button type="button" onClick={onEdit} className="shrink-0 text-sm font-bold underline decoration-2 underline-offset-4">Edit</button>}
      </div>
      <div className="mt-3 space-y-2 text-sm font-medium leading-relaxed text-ink/65">
        {paragraphs.filter(Boolean).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </div>
      {hasChildren && <div className="mt-4 space-y-4 border-t-2 border-ink/10 pt-4">{children}</div>}
    </article>
  );
}

export default function PrioritiesPage() {
  const { id } = useParams();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('draft');
  const [completed, setCompleted] = useState(false);
  const [screen, setScreen] = useState('section');
  const [sectionIndex, setSectionIndex] = useState(0);
  const [answers, setAnswers] = useState(() => defaultAnswers());
  const [savedAnswers, setSavedAnswers] = useState(() => defaultAnswers());
  const [editingFromReview, setEditingFromReview] = useState(false);
  const [reviewDirty, setReviewDirty] = useState(false);
  const [intervention, setIntervention] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpInitialInput, setHelpInitialInput] = useState('');
  const [helpThread, setHelpThread] = useState([]);

  useEffect(() => {
    let active = true;
    fetch(`/api/comparisons/${id}/priorities`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (!active) return;
        const normalized = defaultAnswers(result.answers);
        setAnswers(normalized);
        setSavedAnswers(normalized);
        setReviewDirty(false);
        setStatus(result.status);
        setCompleted(result.completed);
        setIntervention(result.current_intervention);
        const introSeen = sessionStorage.getItem(`Apato:priorities-intro:${id}`);
        setScreen(result.completed ? 'review' : result.started || introSeen ? 'section' : 'intro');
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const section = SECTIONS[sectionIndex];
  const ratings = answers.home_priorities?.ratings ?? {};
  const raeTip = section.id === 'day_to_day' && answers.lifestyle.interests.includes('cafes')
    ? 'Café person. Noted—I’ll look for coffee that does not require a commute of its own.'
    : section.id === 'budget' && answers.household?.sharing
      ? `Roommate math is on: shared housing costs are split between ${answers.household.totalPeople}, and I’ll keep the full total visible too.`
      : section.tip;

  const updateAnswer = useCallback((key, patch) => {
    setAnswers((current) => ({ ...current, [key]: { ...(current[key] ?? {}), ...patch } }));
  }, []);
  const closeHelp = useCallback(() => { setHelpOpen(false); setHelpInitialInput(''); }, []);

  function openHelp(initialInput = '') {
    setHelpInitialInput(initialInput);
    setHelpOpen(true);
  }

  function setRating(label, bucket) {
    setAnswers((current) => {
      const nextRatings = { ...(current.home_priorities?.ratings ?? {}) };
      if (bucket) nextRatings[label] = bucket;
      else delete nextRatings[label];
      return { ...current, home_priorities: { ratings: nextRatings } };
    });
  }

  function toggleLifestyleMulti(field, optionId, limit) {
    setAnswers((current) => {
      const lifestyle = current.lifestyle ?? {};
      const list = lifestyle[field] ?? [];
      const removing = list.includes(optionId);
      const next = removing ? list.filter((id) => id !== optionId) : list.length < limit ? [...list, optionId] : list;
      const patch = { ...lifestyle, [field]: next };
      if (field === 'interests' && optionId === 'restaurants_takeout' && removing) {
        patch.cuisines = [];
        patch.other_cuisine = '';
      }
      if (optionId === 'other' && removing) {
        patch[field === 'interests' ? 'other_interest' : 'other_cuisine'] = '';
      }
      return { ...current, lifestyle: patch };
    });
  }

  function toggleLifestyleSingle(field, optionId, otherField) {
    setAnswers((current) => {
      const lifestyle = current.lifestyle ?? {};
      const removing = lifestyle[field] === optionId;
      return {
        ...current,
        lifestyle: {
          ...lifestyle,
          [field]: removing ? null : optionId,
          ...(removing && optionId === 'other' ? { [otherField]: '' } : {}),
        },
      };
    });
  }

  async function saveDraft(nextAnswers = answers) {
    const response = await fetch(`/api/comparisons/${id}/priorities`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers: nextAnswers }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save your priorities.');
    const normalized = defaultAnswers(result.answers);
    setAnswers(normalized);
    setSavedAnswers(normalized);
    setReviewDirty(false);
    setStatus('conversation');
    return normalized;
  }

  async function requestReview() {
    const response = await fetch(`/api/comparisons/${id}/priorities`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'review' }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not review your priorities.');
    setIntervention(result.intervention);
    setScreen('review');
  }

  async function nextSection() {
    setBusy(true); setError('');
    try {
      await saveDraft();
      if (sectionIndex === SECTIONS.length - 1) await requestReview();
      else setSectionIndex((index) => index + 1);
    } catch (requestError) {
      setError(requestError.message);
    } finally { setBusy(false); }
  }

  async function runComparison() {
    if (completed && !reviewDirty) {
      router.push(`/compare/${id}/results`);
      return;
    }
    setBusy(true); setError('');
    try {
      if (reviewDirty) await saveDraft();
      if (intervention) {
        const deferResponse = await fetch(`/api/comparisons/${id}/priorities`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'decide_later' }),
        });
        if (!deferResponse.ok) throw new Error((await deferResponse.json()).error);
      }
      const response = await fetch(`/api/comparisons/${id}/priorities`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'run' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not run the comparison.');
      router.push(result.resultsUrl);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function saveEditAndReturn() {
    setBusy(true); setError('');
    try {
      await saveDraft();
      const response = await fetch(`/api/comparisons/${id}/priorities`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'run' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not update the comparison.');
      router.push(result.resultsUrl);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function answerIntervention(choiceId) {
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/comparisons/${id}/priorities`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'answer_intervention', choiceId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      const normalized = defaultAnswers(result.answers);
      setAnswers(normalized); setSavedAnswers(normalized); setIntervention(null);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function decideLater() {
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/comparisons/${id}/priorities`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'decide_later' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setIntervention(null);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  function editSection(index) {
    setSavedAnswers(answers);
    setEditingFromReview(true); setSectionIndex(index); setScreen('section'); setError('');
  }

  function cancelEdit() {
    setAnswers(savedAnswers); setEditingFromReview(false); setScreen('review'); setError('');
  }

  function setReviewImportance(key, importance) {
    updateAnswer(key, { importance });
    setReviewDirty(true);
  }

  function setReviewRating(label, bucket) {
    setRating(label, bucket);
    setReviewDirty(true);
  }

  function setReviewLifestyle(patch) {
    updateAnswer('lifestyle', patch);
    setReviewDirty(true);
  }

  function applyHelpSuggestion(suggestion) {
    const { household, notes, ...sectionPatch } = suggestion.patch ?? {};
    if (household) updateAnswer('household', household);
    if (suggestion.section === 'budget') updateAnswer('budget', sectionPatch);
    if (suggestion.section === 'commute') updateAnswer('commute', suggestion.patch);
    if (['must_haves', 'dealbreakers'].includes(suggestion.section)) {
      for (const [label, bucket] of Object.entries(suggestion.patch.ratings)) setRating(label, bucket);
    }
    if (suggestion.section === 'day_to_day') {
      updateAnswer('lifestyle', sectionPatch);
      if (notes) setAnswers((current) => ({ ...current, day_to_day_note: notes }));
    }
    setHelpOpen(false);
    setHelpInitialInput('');
  }

  const reviewRows = useMemo(() => {
    const budgetSummary = [];
    if (answers.budget.maximum) {
      budgetSummary.push(answers.budget.comfortable
        ? `Your monthly budget is up to ${money(answers.budget.maximum)}, with ${money(answers.budget.comfortable)} feeling comfortable.`
        : `Your monthly budget tops out at ${money(answers.budget.maximum)}.`);
    }
    if (answers.budget.moveIn) budgetSummary.push(`You can put up to ${money(answers.budget.moveIn)} toward move-in costs.`);
    if (answers.household?.sharing) {
      const people = Math.max(2, Number(answers.household.totalPeople) || 2);
      budgetSummary.push(people === 2
        ? 'You’re splitting shared housing costs evenly with one roommate.'
        : `You’re splitting shared housing costs evenly among ${people} people.`);
    }

    const vibeSummary = [];
    if (answers.day_to_day_note?.trim()) {
      const note = answers.day_to_day_note.trim();
      vibeSummary.push(`Note for Rae: “${note.length > 160 ? `${note.slice(0, 157).trim()}…` : note}”`);
    }

    return [
      { id: 'budget', title: 'Budget', icon: 'dollar', color: 'zest', importance: answers.budget.importance, summary: budgetSummary.length ? budgetSummary : ['You’re keeping the budget flexible.'] },
      { id: 'commute', title: 'Commute', icon: 'transit', color: 'signal', importance: answers.commute.skip ? null : answers.commute.importance, summary: [answers.commute.skip ? 'You don’t have a regular commute to plan around.' : `You usually ${commuteVerb(answers.commute.mode)} to ${answers.commute.address}.`] },
      { id: 'must_haves', title: 'Must-haves', icon: 'home', color: 'iris', summary: [petSummary(answers.pet), parkingSummary(answers.parking)].filter(Boolean) },
      { id: 'dealbreakers', title: 'Dealbreakers', icon: 'moon', color: 'coral', summary: [] },
      { id: 'day_to_day', title: 'Vibe', icon: 'heart', color: 'coral', importance: answers.lifestyle.importance, wide: true, summary: vibeSummary },
    ];
  }, [answers]);

  const homeRatings = answers.home_priorities?.ratings ?? {};
  const tagsForBucket = (bucket) => Object.entries(homeRatings)
    .filter(([, value]) => value === bucket)
    .map(([label]) => ({ id: label, label }));
  const availableHomeOptions = (options, buckets) => options
    .filter((option) => !buckets.includes(homeRatings[option.label]));
  const lifestyleTags = (field, options, otherField) => (answers.lifestyle[field] ?? [])
    .map((optionId) => ({
      id: optionId,
      label: optionId === 'other'
        ? answers.lifestyle[otherField] || 'Other'
        : options.find((option) => option.id === optionId)?.label ?? optionId,
    }));
  const lifestyleSingleTag = (field, options, otherField) => {
    const optionId = answers.lifestyle[field];
    if (!optionId) return [];
    return [{
      id: optionId,
      label: optionId === 'other'
        ? answers.lifestyle[otherField] || 'Other'
        : options.find((option) => option.id === optionId)?.label ?? optionId,
    }];
  };

  function quickToggleLifestyleMulti(field, optionId, limit) {
    toggleLifestyleMulti(field, optionId, limit);
    setReviewDirty(true);
  }

  function quickToggleLifestyleSingle(field, optionId, otherField) {
    toggleLifestyleSingle(field, optionId, otherField);
    setReviewDirty(true);
  }

  if (loading) return <main className="min-h-screen px-6 py-10 text-center text-sm text-ink/55">Loading your priorities…</main>;

  return (
    <main className="relative min-h-screen overflow-hidden px-6 py-8">
      <Blob top="8%" left="88%" color="iris" size={300} opacity={0.42} />
      <Blob top="88%" left="8%" color="zest" size={260} shape={1} opacity={0.35} />
      <div className={`relative mx-auto ${screen === 'review' ? 'max-w-4xl' : 'max-w-2xl'}`}>
        <StepNav comparisonId={id} currentIndex={1} furthestIndex={Math.max(1, furthestStepIndex(status))} prioritiesComplete={completed} />

        {screen === 'intro' ? (
          <section className="mx-auto flex min-h-[64vh] max-w-2xl flex-col items-center justify-center py-4 text-center sm:py-6">
            <Rae size={112} expression="happy" className="max-sm:h-auto max-sm:w-[84px]" />
            <div className="relative mt-4 max-w-md rounded-2xl sm:max-w-none border-2 border-ink bg-white px-5 py-3 shadow-[var(--shadow-sticker-sm)]">
              {/* Bubble tail pointing up at Rae */}
              <span aria-hidden="true" className="absolute -top-[9px] left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 border-l-2 border-t-2 border-ink bg-white" />
              <p className="relative text-[15px] font-semibold leading-snug">Tell me what matters and I&rsquo;ll weigh every listing against it.</p>
            </div>

            <h1 className="mt-6 font-display sm:mt-9 text-3xl font-extrabold leading-tight sm:text-4xl">
              What <HandDrawnUnderline variant={1}>matters</HandDrawnUnderline> to you?
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-ink/65">
              Five quick sections. You can review and change every answer before you see results.
            </p>

            <ol className="mt-5 flex flex-wrap justify-center gap-1.5 sm:mt-7 sm:gap-2" aria-label="Sections">
              {SECTIONS.map((section, index) => (
                <li key={section.id} className="flex items-center gap-1.5 rounded-full border-2 border-ink bg-white py-0.5 pl-0.5 pr-3 text-xs font-bold shadow-[var(--shadow-sticker-sm)] sm:gap-2 sm:py-1 sm:pl-1 sm:pr-3.5 sm:text-sm">
                  <IconBadge icon={section.icon} color={section.color} size={26} />
                  <span><span className="sr-only">{index + 1}. </span>{section.title}</span>
                </li>
              ))}
            </ol>

            <RLButton size="lg" className="mt-6 sm:mt-9" onClick={() => { sessionStorage.setItem(`Apato:priorities-intro:${id}`, 'seen'); setScreen('section'); }}>Let&rsquo;s get into it</RLButton>
          </section>
        ) : screen === 'review' ? (
          <>
            <header className="mb-7 text-center">
               <h1 className="font-display text-3xl font-extrabold">What matters to you</h1>
                <p className="mt-2 text-sm text-ink/60">Rae will keep these in mind when comparing your listings.</p>
            </header>
            <div className="grid gap-x-4 gap-y-7 pt-3 md:grid-cols-2">
              {reviewRows.map((row, index) => (
                <ReviewRow
                  key={row.id}
                  {...row}
                  onImportanceChange={row.importance == null ? undefined : (importance) => setReviewImportance(row.id === 'day_to_day' ? 'lifestyle' : row.id, importance)}
                  onEdit={() => editSection(index)}
                >
                  {row.id === 'must_haves' && <>
                    <QuickTagGroup
                      title="Must-have"
                      tags={tagsForBucket('must_have')}
                      options={availableHomeOptions(HOME_WANT_OPTIONS, ['must_have', 'nice_to_have'])}
                      addLabel="Add must-have"
                      onRemove={(tag) => setReviewRating(tag.label, null)}
                      onAdd={(option) => setReviewRating(option.label, 'must_have')}
                    />
                    <QuickTagGroup
                      title="Nice to have"
                      tags={tagsForBucket('nice_to_have')}
                      options={availableHomeOptions(HOME_WANT_OPTIONS, ['must_have', 'nice_to_have'])}
                      addLabel="Add nice-to-have"
                      onRemove={(tag) => setReviewRating(tag.label, null)}
                      onAdd={(option) => setReviewRating(option.label, 'nice_to_have')}
                    />
                  </>}
                  {row.id === 'dealbreakers' && <>
                    <QuickTagGroup
                      title="Hard no"
                      tags={tagsForBucket('must_avoid')}
                      options={availableHomeOptions(HOME_AVOID_OPTIONS, ['must_avoid', 'prefer_avoid'])}
                      addLabel="Add hard no"
                      onRemove={(tag) => setReviewRating(tag.label, null)}
                      onAdd={(option) => setReviewRating(option.label, 'must_avoid')}
                    />
                    <QuickTagGroup
                      title="Prefer to avoid"
                      tags={tagsForBucket('prefer_avoid')}
                      options={availableHomeOptions(HOME_AVOID_OPTIONS, ['must_avoid', 'prefer_avoid'])}
                      addLabel="Add preference"
                      onRemove={(tag) => setReviewRating(tag.label, null)}
                      onAdd={(option) => setReviewRating(option.label, 'prefer_avoid')}
                    />
                  </>}
                  {row.id === 'day_to_day' && <div className="grid gap-4 sm:grid-cols-2">
                    <QuickTagGroup
                      title="Close to home"
                      tags={lifestyleTags('interests', LIFESTYLE_OPTIONS.interests, 'other_interest')}
                      options={LIFESTYLE_OPTIONS.interests.filter((option) => option.id !== 'other' && !answers.lifestyle.interests.includes(option.id))}
                      addLabel="Add place"
                      limit={3}
                      onRemove={(tag) => quickToggleLifestyleMulti('interests', tag.id, 3)}
                      onAdd={(option) => quickToggleLifestyleMulti('interests', option.id, 3)}
                    />
                    <QuickTagGroup
                      title="Cuisine bonus"
                      tags={lifestyleTags('cuisines', LIFESTYLE_OPTIONS.cuisines, 'other_cuisine')}
                      options={LIFESTYLE_OPTIONS.cuisines.filter((option) => option.id !== 'other' && !answers.lifestyle.cuisines.includes(option.id))}
                      addLabel="Add cuisine"
                      limit={2}
                      onRemove={(tag) => quickToggleLifestyleMulti('cuisines', tag.id, 2)}
                      onAdd={(option) => quickToggleLifestyleMulti('cuisines', option.id, 2)}
                    />
                    <QuickTagGroup
                      title="Groceries"
                      tags={lifestyleSingleTag('grocery_habit', LIFESTYLE_OPTIONS.groceryHabits, 'other_grocery_habit')}
                      options={LIFESTYLE_OPTIONS.groceryHabits.filter((option) => option.id !== 'other' && option.id !== answers.lifestyle.grocery_habit)}
                      addLabel={answers.lifestyle.grocery_habit ? 'Change' : 'Add routine'}
                      onRemove={(tag) => quickToggleLifestyleSingle('grocery_habit', tag.id, 'other_grocery_habit')}
                      onAdd={(option) => setReviewLifestyle({ grocery_habit: option.id, other_grocery_habit: '' })}
                    />
                    <QuickTagGroup
                      title="Neighborhood energy"
                      tags={lifestyleSingleTag('home_environment', LIFESTYLE_OPTIONS.homeEnvironments, 'other_home_environment')}
                      options={LIFESTYLE_OPTIONS.homeEnvironments.filter((option) => option.id !== 'other' && option.id !== answers.lifestyle.home_environment)}
                      addLabel={answers.lifestyle.home_environment ? 'Change' : 'Add energy'}
                      onRemove={(tag) => quickToggleLifestyleSingle('home_environment', tag.id, 'other_home_environment')}
                      onAdd={(option) => setReviewLifestyle({ home_environment: option.id, other_home_environment: '' })}
                    />
                  </div>}
                </ReviewRow>
              ))}
            </div>
            {intervention && (
              <section className="mt-6 rounded-2xl border-2 border-ink bg-white p-4 shadow-[var(--shadow-sticker-sm)]">
                <RaeSays wide>{intervention.message}</RaeSays>
                <div className="mt-4 flex flex-wrap gap-2 pl-[4.25rem]">
                  {intervention.options?.map((option) => <button key={option.id} type="button" disabled={busy} onClick={() => answerIntervention(option.id)} className="rounded-full border-2 border-ink bg-cream px-3 py-2 text-xs font-bold hover:bg-zest">{option.label}</button>)}
                  <button type="button" disabled={busy} onClick={decideLater} className="px-3 py-2 text-xs font-bold text-ink/55 underline">Decide later</button>
                </div>
              </section>
            )}
            {error && <p role="alert" className="mt-4 rounded-xl border-2 border-coral bg-white p-3 text-sm font-semibold text-coral">{error}</p>}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-5">
              <RLButton size="lg" onClick={runComparison} disabled={busy}>{busy ? 'Updating comparison…' : completed && reviewDirty ? 'Save & update results' : completed ? 'Back to results' : 'Run comparison'}</RLButton>
              {completed && <button type="button" onClick={() => router.push(`/compare/${id}/results`)} className="text-sm font-bold text-ink/55 underline">Cancel</button>}
            </div>
          </>
        ) : (
          <>
            <ProgressBar current={sectionIndex + 1} total={SECTIONS.length} />
            <div className="mt-6 text-center">
              <div className="mb-2 flex justify-center"><IconBadge icon={section.icon} color={section.color} size={52} /></div>
              <h1 className="font-display text-3xl font-extrabold"><HandDrawnUnderline variant={1}>{section.title}</HandDrawnUnderline></h1>
              <p className="mx-auto mt-2 max-w-lg text-sm text-ink/60">{section.rae}</p>
            </div>

            <section className="mt-6 rounded-2xl border-2 border-ink bg-cream-raised p-4 shadow-[var(--shadow-sticker-sm)] sm:p-5">
              {section.id === 'budget' && (
                <div className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2"><MaximumBudgetSlider value={answers.budget.maximum ?? answers.budget.amount} onChange={(maximum) => updateAnswer('budget', { maximum, amount: maximum })} /></div>
                    <NumberField label="Comfortable monthly cost" value={answers.budget.comfortable} onChange={(comfortable) => updateAnswer('budget', { comfortable })} hint="Optional · Where the monthly cost still feels easy." />
                    <NumberField
                      label="Max up front cost"
                      value={answers.budget.moveIn}
                      onChange={(moveIn) => updateAnswer('budget', { moveIn })}
                      hint="Optional · Leave blank if you're not sure yet."
                      info="The most you can pay before you get the keys, on top of your monthly rent. This includes the first month's rent, security deposit, broker fee, application and credit-check fees, and any other one-time fees."
                    />
                  </div>
                  {answers.budget.comfortable && answers.budget.maximum && answers.budget.comfortable > answers.budget.maximum && <p className="text-sm font-semibold text-coral">Comfortable cost cannot be above your maximum.</p>}
                  <div>
                    <ImportanceControl label="How much should monthly cost drive the decision?" value={answers.budget.importance} onChange={(importance) => updateAnswer('budget', { importance })} />
                  </div>
                  <div>
                    <ImportanceControl label="How much should up front cost drive the decision?" value={answers.budget.moveInImportance} onChange={(moveInImportance) => updateAnswer('budget', { moveInImportance })} />
                  </div>
                </div>
              )}

              {section.id === 'commute' && (
                <div className="space-y-5">
                  {answers.commute.skip ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-ink bg-zest px-4 py-3">
                      <p className="text-sm font-bold">No regular commute</p>
                      <button type="button" onClick={() => updateAnswer('commute', { skip: false })} className="text-xs font-bold underline">Add one</button>
                    </div>
                  ) : <>
                    <div>
                      <p className="mb-2 text-sm font-bold">Where do you usually need to go?</p>
                      <CommuteLocationInput comparisonId={id} value={answers.commute.address ?? ''} selectedLocation={answers.commute.lat != null && answers.commute.lng != null ? answers.commute : null} onValueChange={(address) => updateAnswer('commute', { address, lat: null, lng: null })} onSelect={(location) => updateAnswer('commute', location ? { ...location, skip: false } : { lat: null, lng: null })} />
                    </div>
                    <div><p className="mb-2 text-sm font-bold">Travel mode</p><div className="flex flex-wrap gap-2">{COMMUTE_MODES.map((mode) => <Chip key={mode} label={COMMUTE_MODE_LABEL[mode]} selected={answers.commute.mode === mode} onClick={() => updateAnswer('commute', { mode })} />)}</div></div>
                    <ImportanceControl label="How much should commute drive the decision?" value={answers.commute.importance} onChange={(importance) => updateAnswer('commute', { importance })} />
                    <button type="button" onClick={() => updateAnswer('commute', { skip: true })} className="text-sm font-bold text-ink/50 underline decoration-2 underline-offset-4">I don&rsquo;t have a regular commute</button>
                  </>}
                </div>
              )}

              {section.id === 'must_haves' && (
                <div className="space-y-5">
                  <PreferenceRows options={HOME_WANT_OPTIONS} ratings={ratings} buckets={[{ id: 'nice_to_have', label: 'Nice to have', active: 'bg-iris-soft' }, { id: 'must_have', label: 'Must-have', active: 'bg-zest' }]} onChange={setRating} />
                  <div className="border-t-2 border-ink/10 pt-4"><ImportanceControl label="How much should apartment size drive the decision?" value={answers.space.importance} onChange={(importance) => updateAnswer('space', { importance })} /></div>
                  <div className="border-t-2 border-ink/10 pt-4"><p className="mb-2 text-sm font-bold">Bringing a pet?</p><div className="flex flex-wrap gap-2">{[{ id: 'none', label: 'No pet', hasPet: false }, { id: 'cat', label: 'Cat', hasPet: true }, { id: 'dog', label: 'Dog', hasPet: true }, { id: 'other', label: 'Other / multiple', hasPet: true }].map((option) => <Chip key={option.id} label={option.label} selected={answers.pet.id === option.id} onClick={() => setAnswers((current) => ({ ...current, pet: option }))} />)}</div></div>
                  <div className="border-t-2 border-ink/10 pt-4"><p className="mb-2 text-sm font-bold">Parking</p><div className="flex flex-wrap gap-2">{[{ id: 'none', label: 'No parking needed', needsParking: false }, { id: 'on_site_required', label: 'On-site required', needsParking: true }, { id: 'nearby_paid_ok', label: 'Nearby paid is okay', needsParking: true }, { id: 'street_ok', label: 'Street parking is okay', needsParking: true }].map((option) => <Chip key={option.id} label={option.label} selected={answers.parking.id === option.id} onClick={() => setAnswers((current) => ({ ...current, parking: option }))} />)}</div></div>
                </div>
              )}

              {section.id === 'dealbreakers' && <PreferenceRows options={HOME_AVOID_OPTIONS} ratings={ratings} buckets={[{ id: 'prefer_avoid', label: 'Prefer to avoid', active: 'bg-cream' }, { id: 'must_avoid', label: 'Hard no', active: 'bg-coral/25' }]} onChange={setRating} />}

              {section.id === 'day_to_day' && (
                <div className="space-y-5 text-left">
                  <RaeSays wide expression="happy">Okay, now the part listings are bad at explaining: what makes a neighborhood feel like yours?</RaeSays>
                  <fieldset>
                    <legend className="mb-2 text-sm font-bold">What do you like having close to home? <span className="font-normal text-ink/45">Pick up to 3</span></legend>
                    <div className="flex flex-wrap gap-2">
                      {LIFESTYLE_OPTIONS.interests.map((option) => (
                        <DayChoiceChip key={option.id} option={option} selected={answers.lifestyle.interests.includes(option.id)} onClick={() => toggleLifestyleMulti('interests', option.id, 3)} />
                      ))}
                    </div>
                    {answers.lifestyle.interests.includes('other') && (
                      <OtherChoiceInput label="What else should be nearby?" value={answers.lifestyle.other_interest} onChange={(other_interest) => updateAnswer('lifestyle', { other_interest })} placeholder="e.g. A public library" />
                    )}
                  </fieldset>

                  <fieldset className="border-t-2 border-ink/10 pt-4">
                    <legend className="mb-2 text-sm font-bold">How do groceries usually happen?</legend>
                    <div className="flex flex-wrap gap-2">
                      {LIFESTYLE_OPTIONS.groceryHabits.map((option) => (
                        <DayChoiceChip key={option.id} option={option} selected={answers.lifestyle.grocery_habit === option.id} onClick={() => toggleLifestyleSingle('grocery_habit', option.id, 'other_grocery_habit')} />
                      ))}
                    </div>
                    {answers.lifestyle.grocery_habit === 'other' && (
                      <OtherChoiceInput label="What does grocery shopping look like for you?" value={answers.lifestyle.other_grocery_habit} onChange={(other_grocery_habit) => updateAnswer('lifestyle', { other_grocery_habit })} placeholder="e.g. Farmers market on weekends" />
                    )}
                  </fieldset>

                  <NeighborhoodEnergyScale
                    value={answers.lifestyle.home_environment}
                    otherValue={answers.lifestyle.other_home_environment}
                    onSelect={(home_environment) => updateAnswer('lifestyle', {
                      home_environment,
                      ...(home_environment !== 'other' ? { other_home_environment: '' } : {}),
                    })}
                    onOtherChange={(other_home_environment) => updateAnswer('lifestyle', { other_home_environment })}
                  />

                  {(answers.lifestyle.interests.includes('restaurants_takeout') || answers.lifestyle.cuisines.length > 0) && (
                    <fieldset className="border-t border-dashed border-ink/20 pt-4">
                      <legend className="mb-2 text-xs font-bold">Cuisine bonus <span className="font-normal text-ink/45">Optional · Pick up to 2</span></legend>
                      <div className="flex flex-wrap gap-2">
                        {LIFESTYLE_OPTIONS.cuisines.map((option) => (
                          <DayChoiceChip key={option.id} option={option} selected={answers.lifestyle.cuisines.includes(option.id)} onClick={() => toggleLifestyleMulti('cuisines', option.id, 2)} />
                        ))}
                      </div>
                      {answers.lifestyle.cuisines.includes('other') && (
                        <OtherChoiceInput label="Which cuisine did we miss?" value={answers.lifestyle.other_cuisine} onChange={(other_cuisine) => updateAnswer('lifestyle', { other_cuisine })} placeholder="e.g. Thai or Ethiopian" />
                      )}
                    </fieldset>
                  )}

                  <label className="block pt-1">
                    <span className="mb-1.5 block text-sm font-bold">Tell me more about your dream apartment</span>
                    <span className="mb-2 block text-xs text-ink/50">Roommates, late shifts, neighborhood energy—anything the quick picks missed.</span>
                    <textarea rows={4} maxLength={700} value={answers.day_to_day_note} onChange={(event) => setAnswers((current) => ({ ...current, day_to_day_note: event.target.value }))} placeholder="e.g. I split rent with a roommate, usually get home after 10, and want groceries and takeout within an easy walk." className="w-full resize-y rounded-xl border-2 border-ink bg-white px-4 py-3 text-sm focus:border-signal focus:outline-none" />
                    {answers.household?.sharing && <p className="mt-2 inline-flex rounded-full border-2 border-ink bg-zest px-3 py-1 text-xs font-bold">Shared costs split between {answers.household.totalPeople}</p>}
                    {answers.day_to_day_note.trim() && (
                      <button type="button" onClick={() => openHelp(`Here is what I want you to know: ${answers.day_to_day_note.trim()}`)} className="mt-2 text-sm font-bold text-signal underline decoration-2 underline-offset-4">Let Rae turn this into usable priorities</button>
                    )}
                  </label>

                  <div className="border-t-2 border-ink/10 pt-5">
                    <ImportanceControl label="How much should vibe drive the decision?" value={answers.lifestyle.importance} onChange={(importance) => updateAnswer('lifestyle', { importance })} />
                  </div>
                </div>
              )}
            </section>

            {error && <p role="alert" className="mt-4 rounded-xl border-2 border-coral bg-white p-3 text-sm font-semibold text-coral">{error}</p>}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
              <button type="button" onClick={editingFromReview ? cancelEdit : () => sectionIndex === 0 ? router.push(`/compare/${id}/listings`) : setSectionIndex((index) => index - 1)} className="rounded-full border-2 border-ink/25 bg-white/60 px-5 py-2.5 text-sm font-bold text-ink/65 transition-colors hover:border-ink hover:text-ink">{editingFromReview ? 'Cancel' : '← Back'}</button>
              <RLButton size="lg" onClick={editingFromReview ? saveEditAndReturn : nextSection} disabled={busy || (section.id === 'budget' && (!answers.budget.maximum || (answers.budget.comfortable && answers.budget.comfortable > answers.budget.maximum))) || (section.id === 'commute' && !answers.commute.skip && (!answers.commute.address || answers.commute.lat == null || answers.commute.lng == null || !answers.commute.mode))}>{busy ? 'Saving…' : editingFromReview ? 'Save & update comparison' : sectionIndex === SECTIONS.length - 1 ? 'Review priorities' : 'Next →'}</RLButton>
            </div>
          </>
        )}
      </div>
      {screen === 'section' && <FloatingRaeHelp key={section.id} comparisonId={id} section={section.id} tip={raeTip} onOpen={() => openHelp()} />}
      {helpOpen && <PriorityHelpDrawer open onClose={closeHelp} comparisonId={id} section={section.id} draft={answers} thread={helpThread} onThreadChange={setHelpThread} onUseSuggestion={applyHelpSuggestion} initialInput={helpInitialInput} />}
    </main>
  );
}
