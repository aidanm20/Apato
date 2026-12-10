import { cookies, headers } from 'next/headers';
import { randomUUID } from 'crypto';

const COOKIE_NAME = 'rr_session';
// The cookie is client-controlled, so only a well-formed UUID is ever trusted:
// anything else is treated as "no session" (it is interpolated into
// PostgREST filters elsewhere, where a crafted value could widen the query).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidSessionToken(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

// Anonymous comparisons are keyed by this cookie until a user signs in (Phase 7),
// at which point comparisons get attached to a real user_id instead.
// Secure only when the visitor is actually on HTTPS (Vercel and most proxies
// set x-forwarded-proto). Keying this on NODE_ENV alone made Safari drop the
// cookie on a production build served over plain http://localhost.
async function requestIsHttps() {
  const h = await headers();
  return (h.get('x-forwarded-proto') ?? '').split(',')[0].trim() === 'https';
}

export async function getOrCreateSessionToken() {
  const store = await cookies();
  const existing = store.get(COOKIE_NAME)?.value;
  if (isValidSessionToken(existing)) return existing;

  const token = randomUUID();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: await requestIsHttps(),
    maxAge: 60 * 60 * 24 * 90,
    path: '/',
  });
  return token;
}

export async function getSessionToken() {
  const store = await cookies();
  const value = store.get(COOKIE_NAME)?.value;
  return isValidSessionToken(value) ? value : null;
}
