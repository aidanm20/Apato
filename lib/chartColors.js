// Validated categorical palette (see dataviz skill / references/palette.md).
// Light-mode only for now — the rest of this app's UI isn't dark-mode wired yet either.

// What a cost line item is FOR — the primary color channel in the cost
// comparison chart. Deliberately blue/aqua/yellow/violet (the hues
// PROPERTY_COLOR moved away from below), since almost every utility line
// item defaults to the same "estimated" provenance — coloring by provenance
// alone made the whole bar read as one undifferentiated color.
export const COST_CATEGORY_COLOR = {
  rent: '#2a78d6', // blue
  utilities: '#1baf7a', // aqua
  insurance: '#eda100', // yellow
  needs_based: '#4a3aa7', // violet
};

export const COST_CATEGORY_LABEL = {
  rent: 'Rent',
  utilities: 'Utilities',
  insurance: 'Insurance',
  needs_based: 'Based on your needs (pet/parking)',
};

// Groups a cost line item's free-text label (from lib/costEngine.js) into
// one of the four category buckets above. Order matters: pet/parking must
// be checked before the generic "rent" check, since "Pet rent" contains "rent".
export function costCategoryFor(label) {
  const text = (label || '').toLowerCase();
  if (text.includes('pet') || text.includes('parking')) return 'needs_based';
  if (text.includes('insurance')) return 'insurance';
  if (text.includes('rent')) return 'rent';
  return 'utilities'; // heat, hot water, electricity, gas, water, internet, and the generic "Utilities" fallback
}

// Where a cost number actually came from — now a secondary channel (opacity
// in StackedCostBar) rather than the primary hue. Kept as labels for the
// hover tooltip; "needs_confirmation" stays a hatch pattern, not a color.
export const COST_SOURCE_LABEL = {
  listed: 'Listed',
  included: 'Included',
  estimated: 'Estimated',
  based_on_needs: 'Based on your needs',
  needs_confirmation: 'Needs confirmation',
};

// Confirmed data (listed/included) renders solid; modeled data (estimated/
// based_on_needs) renders translucent — "we're not sure yet" reads as
// literally lighter, without needing a second hue.
export const COST_SOURCE_OPACITY = {
  listed: 1,
  included: 1,
  estimated: 0.6,
  based_on_needs: 0.6,
};

// Deliberately NOT the same hues as COST_CATEGORY_COLOR above (was: blue/
// aqua/yellow, identical to rent/utilities/insurance) — a property's
// identity color and a cost bar's category color appear side by side in the
// cost comparison chart, so reusing the same hues for two different
// meanings read as a contradiction (e.g. a "blue" property with a mostly-
// orange bar). Magenta/orange/indigo validated distinct via dataviz's
// validate_palette.js (all checks pass, worst-case normal ΔE 55.3).
export const PROPERTY_COLOR = ['#e87ba4', '#eb6834', '#5b57d1'];
