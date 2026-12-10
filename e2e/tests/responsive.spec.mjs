// Responsive suite: runs once per device project in playwright.config.mjs
// (iPhone SE → 1920px desktop, Chromium/WebKit/Firefox). Every check is a hard
// pass/fail measurement of the rendered page, plus a full-page screenshot
// attached to the report for a visual pass.
import { test, expect } from '@playwright/test';
import { createComparison, shareComparison } from './helpers.mjs';

const STATIC_PAGES = ['/', '/about', '/login', '/signup', '/forgot-password', '/compare/new', '/compare/new?mode=compare', '/compare/sample'];

async function layoutProblems(page, { isMobile }) {
  return page.evaluate(({ isMobile }) => {
    const vw = window.innerWidth;
    const problems = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > vw + 1) problems.push(`page scrolls sideways: scrollWidth ${doc.scrollWidth} > viewport ${vw}`);

    // checkVisibility also accounts for hidden/transparent ancestors (e.g.
    // inactive story slides), which the element's own style doesn't show.
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    };
    const describe = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''} "${(el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().slice(0, 40)}"`;

    for (const el of document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [role=button]')) {
      if (!visible(el) || el.closest('[aria-hidden=true]')) continue;
      const r = el.getBoundingClientRect();
      if (r.left < -1 || r.right > vw + 1) problems.push(`control cut off at the screen edge: ${describe(el)} spans ${Math.round(r.left)}–${Math.round(r.right)}px of ${vw}px`);

      if (isMobile) {
        const inlineTextLink = el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.closest('p, li, span');
        if (!inlineTextLink && (Math.round(r.width) < 24 || Math.round(r.height) < 24)) {
          problems.push(`tap target smaller than 24×24 (WCAG 2.5.8): ${describe(el)} is ${Math.round(r.width)}×${Math.round(r.height)}`);
        }
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && !['checkbox', 'radio', 'range', 'file'].includes(el.type)) {
          const size = parseFloat(getComputedStyle(el).fontSize);
          if (size < 16) problems.push(`form field font ${size}px < 16px makes iOS Safari zoom on focus: ${describe(el)}`);
        }
      }
    }

    for (const img of document.querySelectorAll('img')) {
      if (!visible(img)) continue;
      const r = img.getBoundingClientRect();
      if (r.right > vw + 1 && !img.closest('[class*=overflow-hidden], [class*=overflow-x]')) problems.push(`image overflows the viewport: ${img.src.slice(-40)}`);
    }

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const tiny = new Set();
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const el = node.parentElement;
      if (!node.textContent.trim() || !el || !visible(el) || el.closest('[aria-hidden=true], svg')) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 10) tiny.add(`text below 10px (${size}px): "${node.textContent.trim().slice(0, 30)}"`);
    }
    problems.push(...tiny);
    return problems;
  }, { isMobile });
}

async function checkPage(page, testInfo, url, label = url) {
  const response = await page.goto(url);
  expect(response.status(), `${label} status`).toBeLessThan(400);
  await page.waitForLoadState('load');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500); // let client data fetches settle and render
  await expect(page.locator('header').getByRole('link', { name: 'Apato' })).toBeVisible();

  const viewportMeta = await page.locator('meta[name=viewport]').getAttribute('content');
  expect(viewportMeta).toContain('width=device-width');

  const isMobile = Boolean(testInfo.project.use.hasTouch || testInfo.project.use.isMobile);
  const problems = await layoutProblems(page, { isMobile });
  await testInfo.attach(`${label.replace(/[^a-z0-9]+/gi, '_')}.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
  expect(problems, `${label} on ${testInfo.project.name}`).toEqual([]);
}

for (const url of STATIC_PAGES) {
  test(`layout holds: ${url}`, async ({ page }, testInfo) => {
    await checkPage(page, testInfo, url);
  });
}

test('layout holds: My Comparisons with saved comparisons', async ({ page, context }, testInfo) => {
  await createComparison(context.request, { names: ['A rather long listing nickname that could wrap badly', 'Second listing'] });
  await checkPage(page, testInfo, '/account');
});

test('layout holds: results page', async ({ page, context }, testInfo) => {
  const { comparison } = await createComparison(context.request, { listings: 3, names: ['Sunny Loft', 'Garden Walkup', 'Tower Studio'] });
  await checkPage(page, testInfo, `/compare/${comparison.id}/results`, 'results');
});

test('layout holds: priorities page', async ({ page, context }, testInfo) => {
  const { comparison } = await createComparison(context.request, { generate: false });
  await checkPage(page, testInfo, `/compare/${comparison.id}/priorities`, 'priorities');
});

test('layout holds: listing review step with listings', async ({ page, context }, testInfo) => {
  const { comparison } = await createComparison(context.request, { generate: false, listings: 3 });
  await checkPage(page, testInfo, `/compare/new?mode=compare&caseId=${comparison.id}`, 'listing-review');
});

test('layout holds: shared results page', async ({ page, context, browser }, testInfo) => {
  const { comparison } = await createComparison(context.request);
  const token = await shareComparison(context.request, comparison.id);
  const guest = await browser.newContext({ ...testInfo.project.use });
  const guestPage = await guest.newPage();
  await checkPage(guestPage, testInfo, `/share/${token}`, 'share');
  await guest.close();
});

test('every device can reach My Comparisons and About from the header', async ({ page }) => {
  for (const [name, path] of [['My Comparisons', /\/account$/], ['About Us', /\/about$/]]) {
    await page.goto('/');
    const header = page.locator('header');
    const direct = header.getByRole('link', { name });
    if (!(await direct.isVisible())) {
      await header.getByRole('button', { name: /open menu/i }).click();
    }
    await header.getByRole('link', { name }).click();
    await expect(page).toHaveURL(path);
  }
});

test('the home page call to action is visible without scrolling', async ({ page }) => {
  await page.goto('/');
  const cta = page.getByRole('link', { name: 'Get started' }).first();
  await expect(cta).toBeInViewport();
});
