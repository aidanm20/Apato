// End-to-end tests. They run against an isolated local Supabase (Docker) and a
// production build of the app on port 3100, with every third-party API key
// blanked — nothing reaches the hosted database, Anthropic, Google or Mapbox.
//
//   npm run e2e:db     # once: start local Supabase + write e2e/.env.test
//   npm run e2e        # build + run every project
import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';

const envFile = 'e2e/.env.test';
const testEnv = fs.existsSync(envFile)
  ? Object.fromEntries(fs.readFileSync(envFile, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => {
    const i = line.indexOf('=');
    return [line.slice(0, i), line.slice(i + 1)];
  }))
  : {};
Object.assign(process.env, testEnv);

const PORT = Number(process.env.E2E_PORT || 3100);
export const BASE_URL = `http://localhost:${PORT}`;

// Device matrix for the responsive suite: phones, tablets, laptop, desktop,
// across Chromium and WebKit (WebKit stands in for iOS Safari).
const responsiveDevices = {
  'iphone-se': devices['iPhone SE'],
  'iphone-15': devices['iPhone 15'],
  'pixel-7': devices['Pixel 7'],
  'galaxy-s9': devices['Galaxy S9+'],
  'ipad-mini': devices['iPad Mini'],
  'ipad-pro-landscape': devices['iPad Pro 11 landscape'],
  // Firefox would belong here, but its binary is blocked from executing on this
  // Windows machine ("spawn UNKNOWN"); Edge covers the 1280px laptop size.
  'laptop-edge': { ...devices['Desktop Edge'], channel: 'msedge', viewport: { width: 1280, height: 800 } },
  'desktop-chrome-1920': { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } },
};

export default defineConfig({
  testDir: 'e2e/tests',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: 4,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'security', testMatch: /security\.spec\.mjs/, use: { ...devices['Desktop Chrome'] } },
    { name: 'functional-chromium', testMatch: /functional\.spec\.mjs/, use: { ...devices['Desktop Chrome'] } },
    { name: 'functional-webkit-mobile', testMatch: /functional\.spec\.mjs/, use: { ...devices['iPhone 15'] } },
    ...Object.entries(responsiveDevices).map(([name, device]) => ({
      name: `responsive-${name}`,
      testMatch: /responsive\.spec\.mjs/,
      use: device,
    })),
  ],
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: BASE_URL,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    env: { ...testEnv, NEXT_DIST_DIR: '.next-e2e' },
    stdout: 'pipe',
  },
});
