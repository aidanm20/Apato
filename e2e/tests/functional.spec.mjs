// Functional suite: real user journeys, several users at once, each in its own
// isolated browser context (separate cookies, like separate people/devices).
import { test, expect } from '@playwright/test';
import { createComparison, shareComparison, signUpViaUi, logInViaUi, uniqueEmail, fillUntilEnabled, TEST_PASSWORD } from './helpers.mjs';

test.describe('First-time visitor', () => {
  test('home → Get started → choose "Compare my listings" → empty listing step', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('link', { name: 'Get started' }).first().click();
    await expect(page).toHaveURL(/\/compare\/new$/);
    await page.getByRole('button', { name: /Compare my listings/ }).click();
    await expect(page).toHaveURL(/mode=compare/);
    await expect(page.getByRole('heading', { name: 'Add your listings' })).toBeVisible();
    await expect(page.getByText('0/3 added')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });

  test('a listing that cannot be read shows an error and leaves no half-made listing behind', async ({ page }) => {
    await page.goto('/compare/new?mode=compare');
    await expect(page.getByText('0/3 added')).toBeVisible();
    await fillUntilEnabled(page, [[page.getByPlaceholder(/Paste the whole listing page/), '2BR apartment, $3,000/month, 123 Test St Brooklyn. In-unit laundry.']], page.getByRole('button', { name: 'Add listing' }));
    await page.getByRole('button', { name: 'Add listing' }).click();
    // AI extraction is deliberately unavailable in the test stack.
    await expect(page.locator('text=/error|could|fail|unavailable|try/i').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('0/3 added')).toBeVisible();
    await page.reload();
    await expect(page.getByText('0/3 added')).toBeVisible();
  });

  test('sample comparison renders and leads into the real flow', async ({ page }) => {
    await page.goto('/compare/sample');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('link', { name: /Compare my listings|Get started/ }).first().click();
    await expect(page).toHaveURL(/\/compare\/new/);
  });

  test('about page loads', async ({ page }) => {
    const response = await page.goto('/about');
    expect(response.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('unknown pages return 404', async ({ page }) => {
    const response = await page.goto('/definitely-not-a-page');
    expect(response.status()).toBe(404);
  });
});

test.describe('Accounts', () => {
  test('sign-up validates password length and confirmation', async ({ page }) => {
    await page.goto('/signup');
    await fillUntilEnabled(page, [
      [page.getByLabel('Email'), uniqueEmail('val')],
      [page.getByLabel('Password', { exact: true }), 'short'],
      [page.getByLabel('Confirm password'), 'short'],
    ], page.getByRole('button', { name: 'Sign up' }));
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page.getByText('Password must be at least 8 characters.')).toBeVisible();

    await page.getByLabel('Password', { exact: true }).fill('long-enough-1');
    await page.getByLabel('Confirm password').fill('long-enough-2');
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page.getByText('Passwords do not match.')).toBeVisible();
    await expect(page).toHaveURL(/\/signup$/);
  });

  test('signing up twice with the same email is refused', async ({ browser }) => {
    const email = uniqueEmail('dupe');
    const first = await browser.newContext();
    await signUpViaUi(await first.newPage(), email);
    const second = await browser.newContext();
    const page = await second.newPage();
    await page.goto('/signup');
    await fillUntilEnabled(page, [
      [page.getByLabel('Email'), email],
      [page.getByLabel('Password', { exact: true }), TEST_PASSWORD],
      [page.getByLabel('Confirm password'), TEST_PASSWORD],
    ], page.getByRole('button', { name: 'Sign up' }));
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page.locator('p.text-coral', { hasText: /already/i })).toBeVisible();
    await expect(page).not.toHaveURL(/\/account$/);
    await Promise.all([first.close(), second.close()]);
  });

  test('sign up → sign out → log back in', async ({ page }) => {
    const { email } = await signUpViaUi(page);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
    await logInViaUi(page, email);
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });

  test('comparisons started before signing up stay with the new account', async ({ page, context }) => {
    const { comparison } = await createComparison(context.request, { names: ['Pre-signup Studio', 'Pre-signup Loft'] });
    await signUpViaUi(page);
    await expect(page.getByText('Pre-signup Studio')).toBeVisible();
    const list = await (await context.request.get('/api/comparisons')).json();
    expect(list.comparisons.map((c) => c.id)).toContain(comparison.id);
  });
});

test.describe('Several users at once', () => {
  test('two signed-in users each see only their own comparisons', async ({ browser }) => {
    const [alice, bob] = await Promise.all([browser.newContext(), browser.newContext()]);
    const [alicePage, bobPage] = await Promise.all([alice.newPage(), bob.newPage()]);
    await Promise.all([signUpViaUi(alicePage), signUpViaUi(bobPage)]);

    await Promise.all([
      createComparison(alice.request, { names: ['Alice Garden Flat', 'Alice Tower Unit'] }),
      createComparison(bob.request, { names: ['Bob Brownstone', 'Bob Penthouse'] }),
    ]);

    await Promise.all([alicePage.goto('/account'), bobPage.goto('/account')]);
    await expect(alicePage.getByText('Alice Garden Flat')).toBeVisible();
    await expect(alicePage.getByText('Alice Tower Unit')).toBeVisible();
    await expect(alicePage.getByText(/Bob /)).toHaveCount(0);
    await expect(bobPage.getByText('Bob Brownstone')).toBeVisible();
    await expect(bobPage.getByText(/Alice /)).toHaveCount(0);
    await Promise.all([alice.close(), bob.close()]);
  });

  test('owner shares results; a guest leaves feedback; the owner sees it; another user cannot edit', async ({ browser }) => {
    const owner = await browser.newContext();
    const ownerPage = await owner.newPage();
    await signUpViaUi(ownerPage);
    const { comparison } = await createComparison(owner.request, { names: ['Shared Sunny 1BR', 'Shared Cozy 1BR'] });
    const token = await shareComparison(owner.request, comparison.id);

    // Guest: no account, different browser.
    const guest = await browser.newContext();
    const guestPage = await guest.newPage();
    await guestPage.goto(`/share/${token}`);
    await expect(guestPage.getByText(/Read only/i)).toBeVisible();
    await expect(guestPage.getByText('Shared Sunny 1BR').first()).toBeVisible();
    await expect(guestPage.getByText('Shared Cozy 1BR').first()).toBeVisible();
    await guestPage.getByLabel('Your name').fill('Mom');
    await guestPage.getByRole('textbox', { name: 'Note' }).fill('The sunny one is closer to us!');
    await guestPage.getByRole('button', { name: 'Add feedback' }).click();
    await expect(guestPage.getByText('The sunny one is closer to us!')).toBeVisible();

    // Owner sees the feedback on their own results page.
    await ownerPage.goto(`/compare/${comparison.id}/results`);
    await expect(ownerPage.getByText('Feedback from your people')).toBeVisible();
    await expect(ownerPage.getByText('The sunny one is closer to us!')).toBeVisible();

    // A different signed-in user can read the share page but not the owner's workspace.
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await signUpViaUi(otherPage);
    await otherPage.goto(`/share/${token}`);
    await expect(otherPage.getByText('Shared Sunny 1BR').first()).toBeVisible();
    const overview = await otherPage.goto(`/compare/${comparison.id}`);
    expect(overview.status()).toBe(404);
    const api = await other.request.get(`/api/comparisons/${comparison.id}/results`);
    expect(api.status()).toBe(404);
    await Promise.all([owner.close(), guest.close(), other.close()]);
  });

  test('deleting a comparison in the UI removes it for that user only', async ({ browser }) => {
    const [alice, bob] = await Promise.all([browser.newContext(), browser.newContext()]);
    const alicePage = await alice.newPage();
    await signUpViaUi(alicePage);
    await createComparison(alice.request, { names: ['Delete Me Studio', 'Delete Me Loft'] });
    const { comparison: bobComparison } = await createComparison(bob.request, { names: ['Bob Keeps This', 'Bob Also Keeps'] });

    await alicePage.goto('/account');
    await expect(alicePage.getByText('Delete Me Studio')).toBeVisible();
    alicePage.once('dialog', (dialog) => dialog.accept());
    await alicePage.getByRole('button', { name: 'Delete' }).first().click();
    await expect(alicePage.getByText('Delete Me Studio')).toHaveCount(0);
    await alicePage.reload();
    await expect(alicePage.getByText(/haven.t started a Comparison yet/)).toBeVisible();

    const bobList = await (await bob.request.get('/api/comparisons')).json();
    expect(bobList.comparisons.map((c) => c.id)).toContain(bobComparison.id);
    await Promise.all([alice.close(), bob.close()]);
  });

  test('cancelling the delete dialog keeps the comparison', async ({ page, context }) => {
    await createComparison(context.request, { names: ['Keep Me Studio', 'Keep Me Loft'] });
    await page.goto('/account');
    page.once('dialog', (dialog) => dialog.dismiss());
    await page.getByRole('button', { name: 'Delete' }).first().click();
    await page.reload();
    await expect(page.getByText('Keep Me Studio')).toBeVisible();
  });
});

test.describe('Comparison workspace', () => {
  test('results page shows both listings and a ranked result', async ({ page, context }) => {
    const { comparison } = await createComparison(context.request, { names: ['Results Loft', 'Results Walkup'] });
    await page.goto(`/compare/${comparison.id}/results`);
    await expect(page.getByRole('heading', { name: 'Your top matches' })).toBeVisible();
    await expect(page.getByText('Results Loft').first()).toBeVisible();
    await expect(page.getByText('Results Walkup').first()).toBeVisible();
  });

  test('a saved draft can be resumed and continued to priorities', async ({ page, context }) => {
    const { comparison } = await createComparison(context.request, { generate: false, names: ['Draft One', 'Draft Two'] });
    await page.goto(`/compare/new?mode=compare&caseId=${comparison.id}`);
    await expect(page.getByText('Draft One').first()).toBeVisible();
    await expect(page.getByText('2/3 added')).toBeVisible();
    // Unconfirmed listings block Continue until the user checks each one.
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
    for (const name of ['Draft One', 'Draft Two']) {
      const card = page.getByRole('button', { name: new RegExp(`^${name}`) });
      if (await page.getByRole('button', { name: 'Looks right' }).count() === 0) await card.click();
      await page.getByRole('button', { name: 'Looks right' }).first().click();
      await expect(page.getByRole('button', { name: new RegExp(`^${name}.*Confirmed`) })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(new RegExp(`/compare/${comparison.id}/priorities`));
  });

  test('removing a listing from a draft updates the count and persists', async ({ page, context }) => {
    const { comparison } = await createComparison(context.request, { generate: false, listings: 3, names: ['Keep A', 'Keep B', 'Remove C'] });
    await page.goto(`/compare/new?mode=compare&caseId=${comparison.id}`);
    await expect(page.getByText('3/3 added')).toBeVisible();
    await page.getByRole('button', { name: 'Remove' }).last().click();
    await expect(page.getByText('2/3 added')).toBeVisible();
    await page.reload();
    await expect(page.getByText('2/3 added')).toBeVisible();
    await expect(page.getByText('Remove C')).toHaveCount(0);
  });

  test('share button on My Comparisons creates a working link', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard permission grant is Chromium-only');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await createComparison(context.request, { names: ['Clip Loft', 'Clip Walkup'] });
    await page.goto('/account');
    await page.getByRole('button', { name: 'Share' }).first().click();
    await expect(page.getByRole('button', { name: 'Link copied!' })).toBeVisible();
    const url = await page.evaluate(() => navigator.clipboard.readText());
    expect(url).toMatch(/\/share\/[0-9a-f-]{36}$/);
    await page.goto(url);
    await expect(page.getByText('Clip Loft').first()).toBeVisible();
  });
});
