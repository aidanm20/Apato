require('dotenv').config({ path: '.env.local' });
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Turns "$3,235+" or "$2,900+/mo" into { value: 2900, isEstimate: true/false }
function parsePrice(priceStr) {
  const isEstimate = priceStr.includes('+');
  const value = Number(priceStr.replace(/[^0-9.]/g, ''));
  return { value, isEstimate };
}

async function loadListing(raw) {
  const isBuilding = !!raw.isBuilding;

  const listingRow = {
    source: 'zillow',
    source_id: String(raw.zpid ?? raw.id),
    detail_url: raw.detailUrl,
    is_building: isBuilding,
    address_full: raw.address ?? null,
    address_street: raw.addressStreet ?? null,
    address_city: raw.addressCity ?? null,
    address_state: raw.addressState ?? null,
    address_zipcode: raw.addressZipcode ?? null,
    latitude: raw.latLong?.latitude ?? null,
    longitude: raw.latLong?.longitude ?? null,
    building_name: raw.buildingName ?? null,
    broker_name: raw.brokerName ?? null,
    home_type: raw.hdpData?.homeInfo?.homeType ?? null,
    main_photo_url: raw.imgSrc ?? null,
    status: 'active',
    last_scraped_at: new Date().toISOString(),
  };

  // Upsert the listing itself — this is the "have I seen this before" logic
  const { data: listing, error: listingError } = await supabase
    .from('listings')
    .upsert(listingRow, { onConflict: 'detail_url' })
    .select()
    .single();

  if (listingError) {
    console.error('Listing upsert failed:', listingError.message);
    return;
  }

  // Now handle units — buildings have an array, single listings have flat fields
  let unitsToInsert = [];

  if (isBuilding && Array.isArray(raw.units)) {
    unitsToInsert = raw.units.map((u) => {
      const { value, isEstimate } = parsePrice(u.price);
      return {
        listing_id: listing.id,
        price: value,
        price_is_estimate: isEstimate,
        beds: Number(u.beds),
        baths: null, // buildings don't give us this, remember
        room_for_rent: !!u.roomForRent,
      };
    });
  } else {
    unitsToInsert = [
      {
        listing_id: listing.id,
        price: raw.unformattedPrice ?? null,
        price_is_estimate: false,
        beds: raw.beds ?? null,
        baths: raw.baths ?? null,
        area_sqft: raw.area ?? null,
        availability_date: raw.availabilityDate
          ? raw.availabilityDate.split(' ')[0]
          : null,
        room_for_rent: false,
      },
    ];
  }

  // Simple approach for now: delete old units for this listing, insert fresh ones.
  // (Fine at MVP scale — we can optimize to per-unit upserts later if needed.)
  await supabase.from('units').delete().eq('listing_id', listing.id);
  const { error: unitsError } = await supabase.from('units').insert(unitsToInsert);

  if (unitsError) {
    console.error('Units insert failed:', unitsError.message);
  } else {
    console.log(`Loaded: ${listingRow.address_full}`);
  }
}

async function main() {
  const data = require('./sample-listings.json'); // we'll add this file next
  for (const raw of data) {
    await loadListing(raw);
  }
  console.log('Done.');
}

main();