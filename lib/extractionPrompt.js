import { OTHER_DETAIL_CATEGORIES } from './listingSemantics';

// Prompt for the paste-a-listing extraction. Lives here (not in the route) so it
// can be exercised outside Next.
export function buildExtractionPrompt({ sourceUrl, rawText, today = new Date() }) {
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return `Listing URL (may be empty): ${sourceUrl ?? '(none provided)'}

Pasted listing text:
"""
${rawText ?? '(none provided)'}
"""

Extract a JSON object with these possible keys (omit any not stated in the text):
address (string), rent (number, monthly), rent_is_estimate (boolean, true only for “starting at”, “from”, a range, or "+"; “fees may apply” alone does not make base rent an estimate),
sqft (number), beds (number), baths (number), property_type (string, e.g. "studio", "1BR apartment"),
pet_policy (string, describe what's stated, e.g. "cats allowed, no dogs" or "not specified"),
parking_info (string), utilities_included (object mapping utility name to boolean, only for utilities mentioned),
deposit_amount (currency amount only), deposit_rule ({ "type": "months_of_rent", "multiplier": number }),
broker_fee (number), application_fee (number), application_fee_basis ("per_applicant" or "per_household"),
other_movein_fees (object mapping fee label to number), lease_term_months (number),
required_fees_status ("unconfirmed" when required/additional fees may apply),
available_date (YYYY-MM-DD), listing_updated_at (ISO date-time),
photo_reliability ("representative" when photos are not of the exact unit),
laundry ("in_unit", "shared", or "none"; use "none" only when the listing says there is no laundry, e.g. "No laundry"),
air_conditioning (boolean; true if AC / central air / A/C units are mentioned as included, false only if the listing says there is no AC),
image_urls (array of strings, only if image URLs are present in the text).

Return EVERY field above that the main listing states, even if it is mentioned only once, in a small "facts & features" section, or more than once on the page. Never leave a stated field out.
For utilities_included, true means explicitly included and false means explicitly tenant-paid/not included; omit utilities the text does not address.
For “1 mo security”, return deposit_rule with multiplier 1 and never deposit_amount: 1.
Fees (application_fee, broker_fee, other_movein_fees) must be charged by the landlord or management company. A fee a rental website charges to apply through it (for example Zillow's "Just $40 for 30 days") is NOT the landlord's fee: leave it out.
Today's date is ${todayIso}. If the listing says it is available now or immediately, return available_date as today's date.

Then add "other_details": an array of { "label": short name, "value": short string, "category": one of ${OTHER_DETAIL_CATEGORIES.map((c) => `"${c}"`).join(', ')} } for useful facts about the main listing that have NO field above, such as appliances, building and unit features, policies (smoking, guarantors, subletting, income and credit-score requirements), nearby transit, and who is offering the listing (label "Listed by": the company or agent and any phone number).
- Copy values as stated; never calculate, convert or infer a number (write "3x rent", not a dollar amount).
- Do not put anything here that already has its own field above (utilities, lease term, pets, parking, laundry, AC, deposit, rent, beds, baths, size).
- Leave out marketing slogans, neighborhood/walk/bike scores, school ratings, and anything about other listings.
- One short item per fact, at most 25.

Also return field_evidence as an object mapping each returned field to a short exact supporting phrase.
Last, return main_listing_start and main_listing_end: the first 8 words and the last 8 words, copied exactly from the pasted text, of the section that describes the main listing (from its price/address heading through its description, facts and features, fees, and landlord criteria; stop before any "nearby" or "similar" listings and footers).

Also include "missing_fields": an array of field names from the list above that are NOT stated anywhere in the text.`;
}
