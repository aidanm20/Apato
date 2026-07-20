// Validated categorical palette (see dataviz skill / references/palette.md).
// Light-mode only for now — the rest of this app's UI isn't dark-mode wired yet either.
export const COST_SOURCE_COLOR = {
  listed: '#2a78d6', // blue
  included: '#1baf7a', // aqua
  estimated: '#eda100', // yellow
  based_on_needs: '#4a3aa7', // violet
  needs_confirmation: null, // rendered unfilled/dashed, not a solid color
};

export const COST_SOURCE_LABEL = {
  listed: 'Listed',
  included: 'Included',
  estimated: 'Estimated',
  based_on_needs: 'Based on your needs',
  needs_confirmation: 'Needs confirmation',
};

export const PROPERTY_COLOR = ['#2a78d6', '#1baf7a', '#eda100'];
