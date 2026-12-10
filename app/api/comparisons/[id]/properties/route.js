import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { safeHttpUrl } from '@/lib/safeUrl';

// Fields tracked listings never carry — always flagged missing on import.
const TRACKED_LISTING_MISSING_FIELDS = [
  'sqft',
  'pet_policy',
  'parking_info',
  'utilities_included',
  'deposit_amount',
  'broker_fee',
  'application_fee',
  'required_fees_status',
  'available_date',
  'lease_term_months',
];

const MANUAL_FIELDS = [
  'address', 'lat', 'lng', 'rent', 'rent_is_estimate', 'sqft', 'beds', 'baths',
  'property_type', 'pet_policy', 'parking_info', 'utilities_included',
  'deposit_amount', 'broker_fee', 'application_fee', 'other_movein_fees',
  'required_fees_status', 'deposit_rule', 'application_fee_basis', 'available_date',
  'listing_updated_at', 'photo_reliability', 'extraction_evidence',
  'lease_term_months', 'image_urls',
];

async function nextPosition(comparisonId) {
  const { data } = await supabase
    .from('comparison_properties')
    .select('position')
    .eq('comparison_id', comparisonId)
    .order('position', { ascending: false })
    .limit(1);
  return (data?.[0]?.position ?? 0) + 1;
}

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const body = await request.json();
  const { source } = body;

  const position = await nextPosition(comparisonId);
  if (position > 3) {
    return Response.json({ error: 'A comparison can hold at most 3 listings.' }, { status: 400 });
  }

  let row = { comparison_id: comparisonId, position, source };
  if (typeof body.nickname === 'string' && body.nickname.trim()) {
    row.nickname = body.nickname.trim();
  }

  if (source === 'link') {
    if (!body.sourceUrl && !body.rawText) {
      return Response.json({ error: 'Provide a listing link or pasted description.' }, { status: 400 });
    }
    if (body.sourceUrl && !safeHttpUrl(body.sourceUrl)) {
      return Response.json({ error: 'Listing links must start with http:// or https://.' }, { status: 400 });
    }
    row.source_url = body.sourceUrl ? safeHttpUrl(body.sourceUrl) : null;
    row.missing_fields = MANUAL_FIELDS; // populated once /extract runs
    row.user_confirmed = false;
  } else if (source === 'photo') {
    row.missing_fields = MANUAL_FIELDS; // populated once /extract-photo runs
    row.user_confirmed = false;
  } else if (source === 'tracked_listing') {
    const { trackedListingId } = body;
    if (!trackedListingId) {
      return Response.json({ error: 'trackedListingId is required.' }, { status: 400 });
    }
    const { data: listing, error: listingError } = await supabase
      .from('listings')
      .select('id, address_full, latitude, longitude, main_photo_url, units(price, price_is_estimate, beds, baths, area_sqft)')
      .eq('id', trackedListingId)
      .single();

    if (listingError || !listing) {
      return Response.json({ error: 'Tracked listing not found.' }, { status: 404 });
    }

    const unit = listing.units?.[0];
    row.tracked_listing_id = listing.id;
    row.address = listing.address_full;
    row.lat = listing.latitude;
    row.lng = listing.longitude;
    row.image_urls = listing.main_photo_url ? [listing.main_photo_url] : [];
    row.rent = unit?.price ?? null;
    row.rent_is_estimate = unit?.price_is_estimate ?? false;
    row.beds = unit?.beds ?? null;
    row.baths = unit?.baths ?? null;
    row.sqft = unit?.area_sqft ?? null;
    row.missing_fields = TRACKED_LISTING_MISSING_FIELDS.filter((f) => row[f] == null);
    row.user_confirmed = false;
  } else if (source === 'manual') {
    for (const field of MANUAL_FIELDS) {
      if (body[field] !== undefined) row[field] = body[field];
    }
    row.missing_fields = MANUAL_FIELDS.filter((f) => row[f] == null || row[f] === '');
    row.user_confirmed = false;
  } else {
    return Response.json({ error: 'Unknown source type.' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('comparison_properties')
    .insert(row)
    .select()
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ property: data });
}
