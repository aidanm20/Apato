// Security suite. Each test is written to FAIL if the protection it checks is
// removed (verified by running against the pre-fix code; see the report).
import { test, expect, request as pwRequest } from '@playwright/test';
import { createComparison, shareComparison, signUpViaUi, uniqueEmail, logInViaUi, TEST_PASSWORD } from './helpers.mjs';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

async function freshContext(baseURL) {
  return pwRequest.newContext({ baseURL });
}

test.describe('HTTP hardening', () => {
  for (const path of ['/', '/login', '/account', '/api/listings']) {
    test(`security headers on ${path}`, async ({ request }) => {
      const response = await request.get(path);
      const h = response.headers();
      expect(h['x-frame-options']).toBe('DENY');
      expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
      expect(h['content-security-policy']).toContain("object-src 'none'");
      expect(h['x-content-type-options']).toBe('nosniff');
      expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
      expect(h['strict-transport-security']).toMatch(/max-age=\d{7,}/);
      expect(h['permissions-policy']).toContain('camera=()');
      expect(h['x-powered-by']).toBeUndefined();
    });
  }

  test('the app cannot be framed by another site (clickjacking)', async ({ page, baseURL }) => {
    await page.setContent(`<iframe id="f" src="${baseURL}/login" width="800" height="600"></iframe>`);
    await page.waitForTimeout(1500);
    const frame = page.frame({ url: /\/login/ });
    const framedText = frame ? await frame.evaluate(() => document.body?.innerText ?? '').catch(() => '') : '';
    expect(framedText).not.toContain('Log in');
  });

  test('anonymous session cookie is httpOnly, SameSite=Lax, and Secure behind HTTPS', async ({ request }) => {
    // Simulates the production proxy (Vercel) telling the app the visitor is on HTTPS.
    const response = await request.post('/api/comparisons', { data: {}, headers: { 'x-forwarded-proto': 'https' } });
    const setCookie = response.headersArray().filter((x) => x.name.toLowerCase() === 'set-cookie').map((x) => x.value).join('\n');
    expect(setCookie).toMatch(/rr_session=[0-9a-f-]{36}/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toMatch(/;\s*Secure/i);
  });
});

test.describe('Database exposure (Row Level Security)', () => {
  const tables = ['comparisons', 'comparison_properties', 'user_profiles', 'questions', 'scenarios', 'newsletter_subscribers',
    'comparison_shares', 'comparison_share_feedback', 'cost_line_items', 'priority_fit_scores', 'listings'];

  test.beforeAll(async ({ browser }) => {
    // Make sure there is data to leak.
    const context = await browser.newContext();
    await createComparison(context.request);
    await context.request.post('/api/newsletter', { data: { email: uniqueEmail('news') } });
    await context.close();
  });

  for (const table of tables) {
    test(`public anon key cannot read or write ${table}`, async ({ request }) => {
      const headers = { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` };
      const read = await request.get(`${SUPABASE_URL}/rest/v1/${table}?select=*`, { headers });
      const rows = read.ok() ? await read.json() : [];
      expect(rows, `${table} rows visible to anon key`).toHaveLength(0);

      const del = await request.delete(`${SUPABASE_URL}/rest/v1/${table}?id=not.is.null`, { headers: { ...headers, Prefer: 'return=representation' } });
      const deleted = del.ok() ? await del.json() : [];
      expect(deleted, `${table} rows deletable by anon key`).toHaveLength(0);
    });
  }
});

test.describe('Authorization between users (IDOR)', () => {
  test('a stranger cannot read, change, share, regenerate or delete someone else’s comparison', async ({ browser, baseURL }) => {
    const owner = await browser.newContext();
    const { comparison, properties } = await createComparison(owner.request);
    const stranger = await freshContext(baseURL);
    await stranger.post('/api/comparisons', { data: {} }); // stranger has their own valid session
    const id = comparison.id;
    const pid = properties[0].id;

    const attempts = [
      ['GET', `/api/comparisons/${id}`],
      ['PATCH', `/api/comparisons/${id}`, { case_status: 'decided' }],
      ['GET', `/api/comparisons/${id}/results`],
      ['GET', `/api/comparisons/${id}/priorities`],
      ['POST', `/api/comparisons/${id}/priorities`, { action: 'run' }],
      ['POST', `/api/comparisons/${id}/share`],
      ['POST', `/api/comparisons/${id}/generate`],
      ['POST', `/api/comparisons/${id}/properties`, { source: 'manual', address: 'x' }],
      ['PATCH', `/api/comparisons/${id}/properties/${pid}`, { rent: 1 }],
      ['DELETE', `/api/comparisons/${id}/properties/${pid}`],
      ['GET', `/api/comparisons/${id}/scenarios`],
      ['DELETE', `/api/comparisons/${id}`],
    ];
    for (const [method, url, data] of attempts) {
      const response = await stranger.fetch(url, { method, data });
      expect(response.status(), `${method} ${url}`).toBe(404);
    }
    // The stranger's own comparison list never includes it.
    const list = await (await stranger.get('/api/comparisons')).json();
    expect(list.comparisons.map((c) => c.id)).not.toContain(id);

    // And nothing actually changed for the owner.
    const after = await (await owner.request.get(`/api/comparisons/${id}`)).json();
    expect(after.properties ?? after.comparison_properties ?? []).toBeTruthy();
    const ownerList = await (await owner.request.get('/api/comparisons')).json();
    const mine = ownerList.comparisons.find((c) => c.id === id);
    expect(mine, 'owner still has the comparison').toBeTruthy();
    expect(mine.comparison_properties).toHaveLength(2);
    expect(mine.comparison_properties.find((p) => p.id === pid).rent).toBe(3100);
    await owner.close();
    await stranger.dispose();
  });

  test('a property id from another comparison cannot be edited through my comparison', async ({ browser }) => {
    const victim = await browser.newContext();
    const attacker = await browser.newContext();
    const { properties: victimProps } = await createComparison(victim.request, { generate: false });
    const { comparison: mine } = await createComparison(attacker.request, { generate: false });
    const patch = await attacker.request.patch(`/api/comparisons/${mine.id}/properties/${victimProps[0].id}`, { data: { rent: 1 } });
    expect(patch.status()).not.toBe(200);
    const del = await attacker.request.delete(`/api/comparisons/${mine.id}/properties/${victimProps[1].id}`);
    const victimList = await (await victim.request.get('/api/comparisons')).json();
    const victimComparison = victimList.comparisons.find((c) => c.comparison_properties.some((p) => p.id === victimProps[0].id));
    expect(victimComparison.comparison_properties).toHaveLength(2);
    expect(victimComparison.comparison_properties.find((p) => p.id === victimProps[0].id).rent).toBe(3100);
    expect([200, 404]).toContain(del.status());
    await victim.close();
    await attacker.close();
  });

  test('a forged session cookie cannot inject PostgREST filters to list everyone’s comparisons', async ({ browser, baseURL }) => {
    const victim = await browser.newContext();
    const { comparison: victimComparison } = await createComparison(victim.request);

    // Signed-in attacker (the branch that builds an .or() filter) with a crafted cookie.
    const attacker = await browser.newContext();
    const page = await attacker.newPage();
    await signUpViaUi(page);
    const host = new URL(baseURL).hostname;
    for (const payload of ['x,id.not.is.null', 'x),or(id.not.is.null', '*', "' OR 1=1 --"]) {
      await attacker.addCookies([{ name: 'rr_session', value: encodeURIComponent(payload), domain: host, path: '/' }]);
      const response = await attacker.request.get('/api/comparisons');
      const body = await response.json();
      const ids = (body.comparisons ?? []).map((c) => c.id);
      expect(ids, `payload ${payload}`).not.toContain(victimComparison.id);
    }
    // Same against the anonymous branch.
    const anon = await browser.newContext();
    await anon.addCookies([{ name: 'rr_session', value: encodeURIComponent('x,id.not.is.null'), domain: host, path: '/' }]);
    const anonBody = await (await anon.request.get('/api/comparisons')).json();
    expect((anonBody.comparisons ?? []).map((c) => c.id)).not.toContain(victimComparison.id);

    // The victim's comparison still exists (the list endpoint also deletes "abandoned" drafts).
    const victimList = await (await victim.request.get('/api/comparisons')).json();
    expect(victimList.comparisons.map((c) => c.id)).toContain(victimComparison.id);
    await Promise.all([victim.close(), attacker.close(), anon.close()]);
  });

  test('another browser’s session token cannot be reused by guessing (tokens are random UUIDv4)', async ({ browser }) => {
    const tokens = new Set();
    for (let i = 0; i < 5; i += 1) {
      const ctx = await browser.newContext();
      await ctx.request.post('/api/comparisons', { data: {} });
      const cookie = (await ctx.cookies()).find((c) => c.name === 'rr_session');
      expect(cookie.value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      tokens.add(cookie.value);
      await ctx.close();
    }
    expect(tokens.size).toBe(5);
  });
});

test.describe('Share links', () => {
  test('shared results never expose owner identifiers or session tokens', async ({ browser, baseURL }) => {
    const owner = await browser.newContext();
    const { comparison } = await createComparison(owner.request);
    const token = await shareComparison(owner.request, comparison.id);
    const sessionToken = (await owner.cookies()).find((c) => c.name === 'rr_session').value;

    const guest = await freshContext(baseURL);
    const response = await guest.get(`/api/shared/${token}`);
    expect(response.status()).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(sessionToken);
    expect(text).not.toContain('session_token');
    expect(text).not.toMatch(/"user_id"\s*:\s*"[0-9a-f-]{36}"/);
    await owner.close();
    await guest.dispose();
  });

  test('unknown or malformed share tokens return 404, not 500', async ({ request }) => {
    for (const token of ['00000000-0000-4000-8000-000000000000', 'not-a-uuid', "'; drop table comparisons; --", '..%2F..%2Fetc%2Fpasswd']) {
      const response = await request.get(`/api/shared/${encodeURIComponent(token)}`);
      expect(response.status(), token).toBe(404);
    }
  });

  test('guest feedback cannot be attached to listings or questions from a different comparison', async ({ browser }) => {
    const ownerA = await browser.newContext();
    const ownerB = await browser.newContext();
    const { comparison: a } = await createComparison(ownerA.request);
    const { properties: bProps } = await createComparison(ownerB.request);
    const token = await shareComparison(ownerA.request, a.id);
    const response = await ownerB.request.post(`/api/shared/${token}`, { data: { body: 'hi', propertyId: bProps[0].id } });
    expect(response.status()).toBe(404);
    await Promise.all([ownerA.close(), ownerB.close()]);
  });

  test('guest feedback containing HTML/script is shown as text and never executes', async ({ browser }) => {
    const owner = await browser.newContext();
    const { comparison } = await createComparison(owner.request);
    const token = await shareComparison(owner.request, comparison.id);
    const payload = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';

    const guest = await browser.newContext();
    const page = await guest.newPage();
    await page.goto(`/share/${token}`);
    await page.getByLabel('Your name').fill('<b onmouseover=alert(1)>Eve</b>');
    await page.getByRole('textbox', { name: 'Note' }).fill(payload);
    await page.getByRole('button', { name: 'Add feedback' }).click();
    await expect(page.getByText(payload)).toBeVisible();
    await page.reload();
    await expect(page.getByText(payload)).toBeVisible();
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();

    // The owner's results page renders it too.
    const ownerPage = await owner.newPage();
    await ownerPage.goto(`/compare/${comparison.id}/results`);
    await expect(ownerPage.getByText(payload)).toBeVisible();
    expect(await ownerPage.evaluate(() => window.__xss)).toBeUndefined();
    await Promise.all([owner.close(), guest.close()]);
  });
});

test.describe('Input validation', () => {
  test('listing links must be http(s): javascript:, data: and vbscript: URLs are rejected', async ({ browser }) => {
    const ctx = await browser.newContext();
    const { comparison } = await createComparison(ctx.request, { listings: 1, generate: false });
    for (const sourceUrl of ['javascript:alert(document.cookie)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)']) {
      const response = await ctx.request.post(`/api/comparisons/${comparison.id}/properties`, { data: { source: 'link', sourceUrl } });
      expect(response.status(), sourceUrl).toBe(400);
    }
    const good = await ctx.request.post(`/api/comparisons/${comparison.id}/properties`, { data: { source: 'link', sourceUrl: 'https://www.zillow.com/homedetails/1_zpid/' } });
    expect(good.status()).toBe(200);
    await ctx.close();
  });

  test('a comparison is capped at 3 listings', async ({ browser }) => {
    const ctx = await browser.newContext();
    const { comparison } = await createComparison(ctx.request, { listings: 3, generate: false });
    const fourth = await ctx.request.post(`/api/comparisons/${comparison.id}/properties`, { data: { source: 'manual', address: 'x' } });
    expect(fourth.status()).toBe(400);
    await ctx.close();
  });

  test('invalid case status values are rejected', async ({ browser }) => {
    const ctx = await browser.newContext();
    const { comparison } = await createComparison(ctx.request, { listings: 1, generate: false });
    const response = await ctx.request.patch(`/api/comparisons/${comparison.id}`, { data: { case_status: "x'; drop table comparisons; --" } });
    expect(response.status()).toBe(400);
    await ctx.close();
  });

  test('newsletter rejects invalid emails', async ({ request }) => {
    for (const email of ['', 'not-an-email', 'a@b', '<script>@x.com']) {
      const response = await request.post('/api/newsletter', { data: { email } });
      expect(response.status(), email).toBe(400);
    }
  });

  test('non-UUID comparison ids return 404, not a server error', async ({ request }) => {
    await request.post('/api/comparisons', { data: {} });
    for (const id of ['not-a-uuid', '1 OR 1=1', '../../etc/passwd']) {
      const response = await request.get(`/api/comparisons/${encodeURIComponent(id)}`);
      expect(response.status(), id).toBe(404);
    }
  });
});

test.describe('Attack surface', () => {
  test('the unauthenticated Claude proxy (/api/compare) is gone', async ({ request }) => {
    const response = await request.post('/api/compare', { data: { listingIds: [] } });
    expect(response.status()).toBe(404);
  });

  test('the account-enumeration endpoint (/api/auth/check-email) is gone', async ({ request }) => {
    const response = await request.post('/api/auth/check-email', { data: { email: 'someone@example.test' } });
    expect(response.status()).toBe(404);
  });

  test('login gives the same error for an unknown email and a wrong password', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const { email } = await signUpViaUi(page);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();

    await logInViaUi(page, email, 'wrong-password-123');
    const wrongPassword = await page.getByText(/incorrect|couldn.t find/i).textContent();
    await logInViaUi(page, uniqueEmail('nobody'), 'wrong-password-123');
    const unknownEmail = await page.getByText(/incorrect|couldn.t find/i).textContent();
    expect(unknownEmail).toBe(wrongPassword);
    expect(wrongPassword).toBe('Incorrect email or password.');
    await ctx.close();
  });

  test('server errors do not leak stack traces', async ({ request }) => {
    await request.post('/api/comparisons', { data: {} });
    const response = await request.post('/api/comparisons', { headers: { 'content-type': 'application/json' }, data: '{not json' });
    const text = await response.text();
    expect(text).not.toMatch(/at \w+ \(|node_modules|\.js:\d+:\d+/);
  });
});

test.describe('Auth', () => {
  test('signed-in user’s comparisons follow them to a new browser; signed-out browsers see nothing', async ({ browser }) => {
    const first = await browser.newContext();
    const page = await first.newPage();
    const { email } = await signUpViaUi(page);
    const { comparison } = await createComparison(first.request);

    const second = await browser.newContext();
    const page2 = await second.newPage();
    await logInViaUi(page2, email, TEST_PASSWORD);
    await expect(page2).toHaveURL(/\/account$/);
    const list = await (await second.request.get('/api/comparisons')).json();
    expect(list.comparisons.map((c) => c.id)).toContain(comparison.id);

    const third = await browser.newContext();
    const anonList = await (await third.request.get('/api/comparisons')).json();
    expect(anonList.comparisons).toHaveLength(0);
    await Promise.all([first.close(), second.close(), third.close()]);
  });
});
