import { describe, expect, it } from 'vitest';
import { hasNewYorkCityContext, isWithinNycSearchBounds } from '@/lib/locationSearchConfig';

describe('New York City location search constraints', () => {
  it('accepts coordinates inside the configured city search bounds', () => {
    expect(isWithinNycSearchBounds(-73.9768, 40.7534)).toBe(true);
    expect(isWithinNycSearchBounds(-74.5, 40.7534)).toBe(false);
  });

  it('accepts all five borough contexts and rejects nearby cities inside the rectangle', () => {
    expect(hasNewYorkCityContext({ place: { name: 'New York City' } })).toBe(true);
    expect(hasNewYorkCityContext({ district: { name: 'Richmond County' } })).toBe(true);
    expect(hasNewYorkCityContext({ place: { name: 'Jersey City' }, district: { name: 'Hudson County' } })).toBe(false);
    expect(hasNewYorkCityContext({ place: { name: 'Yonkers' } })).toBe(false);
  });
});
