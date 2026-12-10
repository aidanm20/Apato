// Writes e2e/.env.test from the running local Supabase stack. Every external
// API key is blanked so tests never reach Anthropic, Google, Mapbox, Apify or
// Resend (and never spend credits). .env* is gitignored.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const e2eDir = path.resolve(here, '..');
const raw = execSync('npx -y supabase@latest status -o json', { cwd: e2eDir, encoding: 'utf8' });
const status = JSON.parse(raw.slice(raw.indexOf('{')));

const env = {
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY,
  SUPABASE_URL: status.API_URL,
  SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
  E2E_DB_URL: status.DB_URL,
  E2E_MAILPIT_URL: status.MAILPIT_URL,
  ANTHROPIC_API_KEY: '',
  MAPBOX_TOKEN: '',
  GOOGLE_PLACES_API_KEY: '',
  GOOGLE_ROUTES_API_KEY: '',
  NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: '',
  APIFY_API_TOKEN: '',
  RESEND_API_KEY: '',
};
fs.writeFileSync(path.join(e2eDir, '.env.test'), Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
console.log('wrote e2e/.env.test');
