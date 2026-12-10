import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export const TEST_PASSWORD = 'e2e-Test-Passw0rd!';

export function uniqueEmail(label = 'user') {
  return `e2e-${label}-${randomUUID().slice(0, 8)}@example.test`;
}

// Typing before React hydrates is lost (the inputs are controlled), which shows
// up on slower engines such as WebKit. Refill until the submit button reacts.
export async function fillUntilEnabled(page, fields, submit) {
  await expect(async () => {
    for (const [locator, value] of fields) await locator.fill(value);
    await expect(submit).toBeEnabled({ timeout: 2500 });
  }).toPass({ timeout: 45_000 });
}

// Signs up through the real UI. Email confirmation is off in the local stack,
// so a successful sign-up lands on /account already signed in.
export async function signUpViaUi(page, email = uniqueEmail(), password = TEST_PASSWORD) {
  await page.goto('/signup');
  await fillUntilEnabled(page, [
    [page.getByLabel('Email'), email],
    [page.getByLabel('Password', { exact: true }), password],
    [page.getByLabel('Confirm password'), password],
  ], page.getByRole('button', { name: 'Sign up' }));
  await page.getByRole('button', { name: 'Sign up' }).click();
  // Sign-up does a full page load; WebKit under 4 parallel workers can take >10s.
  await expect(page).toHaveURL(/\/account$/, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible({ timeout: 30_000 });
  return { email, password };
}

export async function logInViaUi(page, email, password = TEST_PASSWORD) {
  await page.goto('/login');
  await fillUntilEnabled(page, [
    [page.getByLabel('Email'), email],
    [page.getByLabel('Password'), password],
  ], page.getByRole('button', { name: /^Log in$/ }).last());
  await page.getByRole('button', { name: /^Log in$/ }).last().click();
}

async function ok(response, label) {
  const body = await response.json().catch(() => ({}));
  expect(response.status(), `${label}: ${JSON.stringify(body)}`).toBe(200);
  return body;
}

// Builds a comparison through the app's own API, inside the given browser
// context (`request` shares its cookies), so it belongs to that visitor.
export async function createComparison(request, { listings = 2, generate = true, names = ['Alpha Loft', 'Beta Walkup'], sourceUrl } = {}) {
  const { comparison } = await ok(await request.post('/api/comparisons', { data: { mode: listings === 1 ? 'single_listing_fit' : 'comparison' } }), 'create comparison');
  const properties = [];
  const seeds = [
    { address: '100 Test St, Brooklyn, NY 11201', lat: 40.6928, lng: -73.9903, rent: 3100, beds: 1, baths: 1, sqft: 650 },
    { address: '200 Sample Ave, Queens, NY 11101', lat: 40.7447, lng: -73.9485, rent: 2650, beds: 1, baths: 1, sqft: 600 },
    { address: '300 Demo Rd, Manhattan, NY 10027', lat: 40.8116, lng: -73.9465, rent: 2900, beds: 2, baths: 1, sqft: 800 },
  ];
  for (let i = 0; i < listings; i += 1) {
    const { property } = await ok(await request.post(`/api/comparisons/${comparison.id}/properties`, {
      data: { source: 'manual', nickname: names[i] ?? `Listing ${i + 1}`, ...seeds[i] },
    }), `add property ${i + 1}`);
    properties.push(property);
  }
  if (sourceUrl) {
    const { property } = await ok(await request.post(`/api/comparisons/${comparison.id}/properties`, {
      data: { source: 'link', sourceUrl, nickname: 'Linked listing' },
    }), 'add linked property');
    properties.push(property);
  }
  if (generate) {
    await ok(await request.patch(`/api/comparisons/${comparison.id}/priorities`, { data: { answers: { budget: { maximum: 3500 } } } }), 'save priorities');
    await ok(await request.post(`/api/comparisons/${comparison.id}/priorities`, { data: { action: 'run' } }), 'run comparison');
  }
  return { comparison, properties };
}

export async function shareComparison(request, comparisonId) {
  const { shareUrl } = await ok(await request.post(`/api/comparisons/${comparisonId}/share`), 'share');
  return new URL(shareUrl).pathname.split('/').pop();
}
