const APIFY_TOKEN = process.env.APIFY_API_TOKEN;
const ACTOR_ID = 'maxcopell~zillow-detail-scraper';

// Apify-side run timeout (seconds). The scrape route still has to run the
// Claude description pass and the DB write after this, so it's kept well
// under the route's `maxDuration` — Apify gives up and hands back a clean
// HTTP error instead of the platform killing the function mid-flight.
const APIFY_RUN_TIMEOUT_S = 45;
// Our own fetch abort timeout — a bit above the Apify-side timeout, as a
// backstop in case Apify itself hangs past the timeout it was told to honor.
const FETCH_TIMEOUT_MS = (APIFY_RUN_TIMEOUT_S + 5) * 1000;

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

export function isZillowUrl(url) {
  try {
    return new URL(url).hostname.includes('zillow.com');
  } catch {
    return false;
  }
}

// Distinct error subclasses so the route can turn each failure mode into a
// specific, useful message instead of one generic "scrape failed" blob.
export class ScraperNotConfiguredError extends Error {}
export class ScraperTimeoutError extends Error {}
export class ScraperHttpError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callApifyOnce(url) {
  const endpoint = `https://api.apify.com/v2/acts/${ACTOR_ID}/run-sync-get-dataset-items?token=${APIFY_TOKEN}&timeout=${APIFY_RUN_TIMEOUT_S}`;
  const controller = new AbortController();
  const abortTimer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startUrls: [{ url }],
        propertyStatus: 'FOR_RENT',
      }),
      signal: controller.signal,
    });
    return res;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new ScraperTimeoutError(`Apify request exceeded ${FETCH_TIMEOUT_MS / 1000}s`);
    }
    throw err;
  } finally {
    clearTimeout(abortTimer);
  }
}

// Runs the actor synchronously (Apify waits for the run to finish and hands
// back the dataset items directly) and returns the first result, or null if
// the run succeeded but found nothing. Throws (ScraperNotConfiguredError /
// ScraperTimeoutError / ScraperHttpError) on failure so the caller can
// surface a specific reason instead of a generic 502.
//
// Cost/latency note: this actor is metered per result (~$0.003/result at time
// of writing) and a sync run typically takes 15-40s (container start + page
// load) — requires the route's maxDuration to be raised (see route.js).
//
// `deadline` (epoch ms) is when the caller needs the scrape finished by. The
// one retry only happens if a full run still fits before it, so a slow first
// attempt can't push the route past its own time limit.
export async function scrapeZillowListing(url, { deadline = Infinity } = {}) {
  if (!APIFY_TOKEN) {
    console.error('[apify] APIFY_API_TOKEN is not set — scraping is disabled.');
    throw new ScraperNotConfiguredError('Scraping is not configured on the server.');
  }

  let res;
  let lastErr;
  for (let attempt = 0; attempt <= 1; attempt++) {
    try {
      res = await callApifyOnce(url);
    } catch (err) {
      lastErr = err;
      break; // network errors / aborts: don't retry, they're likely to recur
    }

    if (res.ok) break;
    const retryFits = Date.now() + 1000 + FETCH_TIMEOUT_MS <= deadline;
    if (attempt === 0 && RETRYABLE_STATUS.has(res.status) && retryFits) {
      console.warn(`[apify] run failed with HTTP ${res.status}, retrying once...`);
      await sleep(1000);
      continue;
    }
    break;
  }

  if (lastErr) throw lastErr;

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.error(`[apify] run failed: HTTP ${res.status} — ${body.slice(0, 500)}`);
    throw new ScraperHttpError(`Apify run failed: HTTP ${res.status}`, res.status);
  }

  const items = await res.json();
  if (!Array.isArray(items) || items.length === 0) {
    console.warn(`[apify] run succeeded but returned no items for ${url}`);
    return null;
  }
  return items[0];
}
