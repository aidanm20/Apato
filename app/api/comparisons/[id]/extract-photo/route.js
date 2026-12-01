import { supabase } from '@/lib/supabase';
import { authorizeComparison } from '@/lib/authorizeComparison';
import { askClaudeVisionJSON } from '@/lib/anthropic';
import { PHOTO_EXTRACTION_SYSTEM } from '@/lib/prompts';
import {
  missingListingFields,
  reconcileListingExtraction,
  referencesMissingOptionalColumn,
  stripUnsupportedOptionalListingFields,
  formatLeftoverFieldsForAdditionalInfo,
  mergeAdditionalInfo,
  sanitizeListingFields,
  factStatesFromExtraction,
  tidyExtractedListing,
  OTHER_DETAIL_CATEGORIES,
} from '@/lib/listingSemantics';

const TYPED_FIELDS = [
  'address', 'rent', 'rent_is_estimate', 'sqft', 'beds', 'baths', 'property_type',
  'pet_policy', 'parking_info', 'utilities_included', 'deposit_amount', 'broker_fee',
  'application_fee', 'other_movein_fees', 'lease_term_months', 'image_urls',
  'required_fees_status', 'deposit_rule', 'application_fee_basis', 'available_date',
  'listing_updated_at', 'photo_reliability', 'extraction_evidence',
];

// Vision calls cost more tokens per image than text extraction; cap how much
// a single request can send.
const MAX_IMAGES = 6;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // base64 payload size, ~6MB raw
const ALLOWED_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const buildPrompt = () => `Extract a JSON object with these possible keys (omit any not legibly shown in the photos):
address (string), rent (number, monthly), rent_is_estimate (boolean, true only for “starting at”, “from”, a range, or "+"; “fees may apply” alone does not make base rent an estimate),
sqft (number), beds (number), baths (number), property_type (string, e.g. "studio", "1BR apartment"),
pet_policy (string, describe what's stated, e.g. "cats allowed, no dogs" or "not specified"),
parking_info (string), utilities_included (object mapping utility name to boolean, only for utilities mentioned),
deposit_amount (currency amount only), deposit_rule ({ "type": "months_of_rent", "multiplier": number }),
broker_fee (number), application_fee (number), application_fee_basis ("per_applicant" or "per_household"),
other_movein_fees (object mapping fee label to number), lease_term_months (number),
required_fees_status ("unconfirmed" when required/additional fees may apply),
available_date (YYYY-MM-DD), listing_updated_at (ISO date-time),
photo_reliability ("representative" when the photos are noted as not of the exact unit),
laundry ("in_unit", "shared", or "none"; use "none" only when the images say there is no laundry),
air_conditioning (boolean; true if AC is shown as included, false only if the images say there is no AC),
other_details (array of { "label": short name, "value": short string, "category": one of ${OTHER_DETAIL_CATEGORIES.map((c) => `"${c}"`).join(', ')} }).

For other_details, capture every other useful fact legibly shown that has no field above (appliances, building and unit features, policies, nearby transit, and who is offering the listing as label "Listed by": the management company or agent and any phone number). One short item per fact, at most 25.
Rules for other_details: copy values as shown and never calculate, convert or infer a number. Do not repeat anything already returned in another field: utilities belong ONLY in utilities_included, and lease term, pets, parking, laundry, AC, deposit, rent, beds, baths and size belong ONLY in their own fields.
Fees must be charged by the landlord or management company; ignore fees a rental website charges to apply through it.
Today's date is ${new Date().toISOString().slice(0, 10)}. If the images say the unit is available now or immediately, return available_date as today's date.

For utilities_included, true means explicitly included and false means explicitly tenant-paid/not included; omit utilities the photos don't address.
For “1 mo security”, return deposit_rule with multiplier 1 and never deposit_amount: 1.
Also return field_evidence as an object mapping each returned field to a short exact quote/description of where in the photos it appears.

Also include "missing_fields": an array of field names from the list above that are NOT legibly shown anywhere in the photos.`;

export async function POST(request, { params }) {
  const { id: comparisonId } = await params;
  const comparison = await authorizeComparison(comparisonId);
  if (!comparison) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { propertyId, images } = await request.json();
  if (!propertyId) {
    return Response.json({ error: 'propertyId is required.' }, { status: 400 });
  }
  if (!Array.isArray(images) || images.length === 0) {
    return Response.json({ error: 'Upload at least one image.' }, { status: 400 });
  }
  if (images.length > MAX_IMAGES) {
    return Response.json({ error: `Upload at most ${MAX_IMAGES} images.` }, { status: 400 });
  }
  for (const img of images) {
    if (!img || typeof img.data !== 'string' || !ALLOWED_MEDIA_TYPES.includes(img.mediaType)) {
      return Response.json({ error: 'Each image must be a JPEG, PNG, WebP, or GIF.' }, { status: 400 });
    }
    if (img.data.length > MAX_IMAGE_BYTES) {
      return Response.json({ error: 'One of those images is too large.' }, { status: 400 });
    }
  }

  let extracted;
  try {
    extracted = await askClaudeVisionJSON({
      system: PHOTO_EXTRACTION_SYSTEM,
      prompt: buildPrompt(),
      images: images.map((img) => ({ mediaType: img.mediaType, data: img.data })),
      // The prompt asks for every field plus a field_evidence quote per field
      // plus missing_fields — on a photo with lots of legible info that can
      // exceed 800 tokens and get cut off mid-object, breaking the JSON.
      maxTokens: 3000,
      temperature: 0,
    });
  } catch (err) {
    return Response.json({ error: `Extraction failed: ${err.message}` }, { status: 502 });
  }

  // laundry, AC and the open-ended extras live in fact_states, not columns.
  tidyExtractedListing(extracted);
  const factUpdates = factStatesFromExtraction(extracted ?? {});
  if (extracted) delete extracted.other_details;

  // Coerce Claude's reply to the column types first ("$2,500" -> 2500) so one
  // unreadable value can't make Postgres reject the whole update.
  const { values: cleaned, rejected: rejectedExtracted } = sanitizeListingFields(extracted);
  const resolved = reconcileListingExtraction({ mapped: cleaned, prose: cleaned, text: '' });
  // The uploaded images are only read for details (screenshots, flyers, signs).
  // They are deliberately NOT saved as the property's photos — those are added
  // separately on the listing card.
  const updates = {
    raw_extracted: extracted,
    scraped_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  const typedValues = {};
  for (const field of TYPED_FIELDS) {
    if (field === 'image_urls') continue; // photos of the apartment come from the user, not from these images
    if (resolved[field] !== undefined) typedValues[field] = resolved[field];
  }
  const { values: safeTypedValues, rejected: rejectedResolved } = sanitizeListingFields(typedValues);
  Object.assign(updates, safeTypedValues);
  updates.missing_fields = missingListingFields(TYPED_FIELDS, updates);

  // Fields that lost their manual edit box in PropertyEditor (broker fee,
  // application fee, utilities) still populate their normal columns above —
  // this just also mirrors them into additional_info, plus anything else
  // Claude extracted that maps to no known field at all.
  const leftoverLines = [
    ...formatLeftoverFieldsForAdditionalInfo({ resolved, proseRaw: cleaned }),
    ...rejectedExtracted,
    ...rejectedResolved,
  ];
  if (leftoverLines.length > 0 || Object.keys(factUpdates).length > 0) {
    const { data: existingRow } = await supabase
      .from('comparison_properties')
      .select('additional_info, fact_states')
      .eq('id', propertyId)
      .eq('comparison_id', comparisonId)
      .single();
    if (leftoverLines.length > 0) {
      updates.additional_info = mergeAdditionalInfo(existingRow?.additional_info, leftoverLines);
    }
    if (Object.keys(factUpdates).length > 0) {
      updates.fact_states = { ...(existingRow?.fact_states ?? {}), ...factUpdates };
    }
  }

  let { data, error } = await supabase
    .from('comparison_properties')
    .update(updates)
    .eq('id', propertyId)
    .eq('comparison_id', comparisonId)
    .select()
    .single();

  if (error && referencesMissingOptionalColumn(error)) {
    ({ data, error } = await supabase
      .from('comparison_properties')
      .update(stripUnsupportedOptionalListingFields(updates))
      .eq('id', propertyId)
      .eq('comparison_id', comparisonId)
      .select()
      .single());
  }

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ property: data });
}
