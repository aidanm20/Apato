const APIFY_TOKEN = process.env.APIFY_API_TOKEN;
const ACTOR_ID = 'maxcopell~zillow-detail-scraper';

export function isZillowUrl(url) {
  try {
    return new URL(url).hostname.includes('zillow.com');
  } catch {
    return false;
  }
}

// Runs the actor synchronously (Apify waits for the run to finish and hands
// back the dataset items directly) and returns the first result, or null if
// scraping isn't configured/available. Throws on an actual run failure so the
// caller can decide how to fall back.
//
// Cost/latency note: this actor is metered per result (~$0.003/result at time
// of writing) and a sync run typically takes 15-40s (container start + page
// load) — fine for `next dev`/a normal Node server, but would exceed the
// default execution limit on some serverless hosts (e.g. Vercel Hobby's 10s
// cap). Revisit with an async job pattern if/when deploying there.
export async function scrapeZillowListing(url) {
  if (!APIFY_TOKEN) return null;

  const endpoint = `https://api.apify.com/v2/acts/${ACTOR_ID}/run-sync-get-dataset-items?token=${APIFY_TOKEN}&timeout=90`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      startUrls: [{ url }],
      propertyStatus: 'FOR_RENT',
    }),
  });

  if (!res.ok) {
    throw new Error(`Apify run failed: HTTP ${res.status}`);
  }

  const items = await res.json();
  if (!Array.isArray(items) || items.length === 0) return null;
  return items[0];
}
