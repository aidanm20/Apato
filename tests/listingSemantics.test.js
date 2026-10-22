import { describe, expect, it } from 'vitest';
import {
  extractListingSemantics,
  reconcileListingExtraction,
  stripUnsupportedOptionalListingFields,
  formatLeftoverFieldsForAdditionalInfo,
  mergeAdditionalInfo,
  ADDITIONAL_INFO_AUTO_MARKER,
  sanitizeListingFields,
} from '@/lib/listingSemantics';

const listingText = `
$2,525/mo
Price may not include required fees and charges.
Available Mon Aug 31 2026
laundry ad garages for rent!
Picture not exact but of another previously rented unit of the same layout
20.00 pp credit check fee
1 mo security
electric/varies
gas /vaies
Listing updated: August 12, 2026 at 02:28am
`;

describe('listing extraction semantics', () => {
  it('normalizes month-based deposits, per-person fees, variable utilities, and source caveats', () => {
    const result = extractListingSemantics(listingText, 2525);

    expect(result).toMatchObject({
      utilities_included: { electricity: false, gas: false },
      deposit_rule: { type: 'months_of_rent', multiplier: 1 },
      deposit_amount: 2525,
      required_fees_status: 'unconfirmed',
      application_fee_basis: 'per_applicant',
      application_fee: 20,
      available_date: '2026-08-31',
      photo_reliability: 'representative',
      parking_info: 'Garage parking available for rent; fee not listed',
    });
    expect(result.listing_updated_at).toMatch(/^2026-08-12T/);
  });

  it('lets explicit prose correct weak structured placeholders and utility conflicts', () => {
    const result = reconcileListingExtraction({
      mapped: {
        rent: 2525,
        parking_info: 'Contact manager',
        utilities_included: { heat: true, electricity: true, gas: true },
        deposit_amount: 1,
      },
      prose: {},
      text: listingText,
    });

    expect(result.parking_info).toBe('Garage parking available for rent; fee not listed');
    expect(result.utilities_included).toEqual({ heat: true, electricity: false, gas: false });
    expect(result.deposit_amount).toBe(2525);
    expect(result.rent_is_estimate).toBe(false);
  });

  it('drops a suspicious all-included utility block when the description contradicts it', () => {
    const result = reconcileListingExtraction({
      mapped: {
        rent: 2525,
        utilities_included: {
          heat: true,
          hot_water: true,
          electricity: true,
          gas: true,
          water: true,
          internet: true,
        },
      },
      text: listingText,
    });

    expect(result.utilities_included).toEqual({ electricity: false, gas: false });
  });

  it('removes optional semantic fields when the schema cache does not include them', () => {
    const updates = {
      rent: 2525,
      application_fee_basis: 'per_applicant',
      required_fees_status: 'unconfirmed',
      available_date: '2026-08-31',
      raw_extracted: { ok: true },
    };

    expect(stripUnsupportedOptionalListingFields(updates)).toEqual({
      rent: 2525,
      raw_extracted: { ok: true },
    });
  });

  it('does not let an empty-string prose value overwrite a good mapped value', () => {
    const result = reconcileListingExtraction({
      mapped: { pet_policy: 'Cats allowed, no dogs' },
      prose: { pet_policy: '' },
      text: '',
    });

    expect(result.pet_policy).toBe('Cats allowed, no dogs');
  });
});

describe('additional info fallback net', () => {
  it('surfaces broker/application fee, utilities, and commute even though they map to their own columns', () => {
    const lines = formatLeftoverFieldsForAdditionalInfo({
      resolved: {
        broker_fee: 500,
        application_fee: 75,
        utilities_included: { heat: true, electricity: false },
        commute_minutes: 12,
      },
      proseRaw: {},
    });

    expect(lines).toEqual(expect.arrayContaining([
      'Broker fee: $500',
      'Application fee: $75',
      expect.stringContaining('heat included'),
      'Commute mentioned in listing: 12 min each way',
    ]));
  });

  it('surfaces prose fields that map to no known column at all', () => {
    const lines = formatLeftoverFieldsForAdditionalInfo({
      resolved: {},
      proseRaw: { move_in_special: '1 month free on a 13-month lease', field_evidence: {} },
    });

    expect(lines).toEqual(['move in special: 1 month free on a 13-month lease']);
  });

  it('ignores extraction-envelope metadata keys', () => {
    const lines = formatLeftoverFieldsForAdditionalInfo({
      resolved: {},
      proseRaw: { field_evidence: { rent: 'quote' }, missing_fields: ['rent'], __extractionFailed: true },
    });

    expect(lines).toEqual([]);
  });

  it('merges without duplicating and regenerates the auto section on each pass', () => {
    const first = mergeAdditionalInfo(null, ['Broker fee: $500']);
    expect(first).toContain(ADDITIONAL_INFO_AUTO_MARKER);

    const second = mergeAdditionalInfo(first, ['Broker fee: $500', 'Application fee: $75']);
    expect(second.match(/Broker fee: \$500/g)).toHaveLength(1);
    expect(second).toContain('Application fee: $75');
  });

  it('never clobbers text the user typed above the auto marker', () => {
    const userText = 'Landlord said they might allow a dog if we ask.';
    const merged = mergeAdditionalInfo(userText, ['Broker fee: $500']);

    expect(merged.startsWith(userText)).toBe(true);
    expect(merged).toContain('Broker fee: $500');
  });

  it('leaves existing text alone when nothing new is detected', () => {
    const existing = `My own note.\n\n${ADDITIONAL_INFO_AUTO_MARKER}\n- Broker fee: $500`;

    expect(mergeAdditionalInfo(existing, [])).toBe(existing);
  });
});

describe('sanitizeListingFields', () => {
  it('coerces Claude-style strings to the column types', () => {
    const { values, rejected } = sanitizeListingFields({
      deposit_amount: '$2,500',
      broker_fee: 'No fee',
      application_fee: '$50',
      lease_term_months: '12',
      rent_is_estimate: 'false',
      available_date: '2026-09-01',
      pet_policy: 'Cats allowed',
      laundry: 'in_unit',
    });

    expect(values).toEqual({
      deposit_amount: 2500,
      broker_fee: 0,
      application_fee: 50,
      lease_term_months: 12,
      rent_is_estimate: false,
      available_date: '2026-09-01',
      pet_policy: 'Cats allowed',
      laundry: 'in_unit',
    });
    expect(rejected).toEqual([]);
  });

  it('drops unreadable values and reports them as notes instead of breaking the save', () => {
    const { values, rejected } = sanitizeListingFields({
      available_date: 'Now',
      deposit_amount: 'call for details',
      utilities_included: 'heat included',
      rent: 2400,
    });

    expect(values).toEqual({ rent: 2400 });
    expect(rejected).toEqual([
      'available date (as stated in listing): Now',
      'deposit amount (as stated in listing): call for details',
      'utilities included (as stated in listing): heat included',
    ]);
  });

  it('leaves null values alone', () => {
    expect(sanitizeListingFields({ rent: null, available_date: undefined }).values)
      .toEqual({ rent: null, available_date: undefined });
  });
});

describe('structured values win over prose', () => {
  it('keeps a structured value when the prose has a different one', () => {
    const result = reconcileListingExtraction({
      mapped: { lease_term_months: 12, broker_fee: null },
      prose: { lease_term_months: 6, broker_fee: 1500 },
      text: '',
    });

    expect(result.lease_term_months).toBe(12);
    expect(result.broker_fee).toBe(1500);
  });

  it('replaces a placeholder pet policy with a specific prose one', () => {
    const result = reconcileListingExtraction({
      mapped: { pet_policy: 'Allowed (details not specified)' },
      prose: { pet_policy: 'Cats only' },
      text: '',
    });

    expect(result.pet_policy).toBe('Cats only');
  });
});

describe('rent estimate wording', () => {
  it('ignores fee ranges and parking prices that are not the rent', () => {
    const result = reconcileListingExtraction({
      mapped: { rent: 2400, rent_is_estimate: false },
      text: 'Pet fee $100 - $200. Parking $150/mo.',
    });

    expect(result.rent_is_estimate).toBe(false);
  });

  it('still flags "starting at" on the rent itself', () => {
    const result = reconcileListingExtraction({
      mapped: { rent: 2400, rent_is_estimate: false },
      text: 'Units starting at $2,400. Parking $150/mo.',
    });

    expect(result.rent_is_estimate).toBe(true);
  });

  it('flags a range that contains the rent', () => {
    const result = reconcileListingExtraction({
      mapped: { rent: 2400 },
      text: '$2,400 - $2,900 depending on floor',
    });

    expect(result.rent_is_estimate).toBe(true);
  });
});

describe('utility wording', () => {
  it('does not read appliances as utilities', () => {
    const result = extractListingSemantics('Electric stove included. Gas range included.');
    expect(result.utilities_included).toEqual({});
  });

  it('does not mark water included when only hot water is', () => {
    const result = extractListingSemantics('Heat and hot water included.');
    expect(result.utilities_included).toEqual({ heat: true, hot_water: true });
  });

  it('still reads real utility mentions', () => {
    const result = extractListingSemantics('Water and electricity included.');
    expect(result.utilities_included).toEqual({ water: true, electricity: true });
  });
});
