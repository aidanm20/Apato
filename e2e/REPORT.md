# Security, responsive and functional test report — 2026-12-10

**Result:** 188 passed, 1 skipped by design (clipboard test is Chromium-only), on three consecutive
full runs: Desktop Chrome, mobile WebKit (iPhone), and 8 responsive device profiles.
Unit tests: 163/163. ESLint: clean.

**Proof that the tests can fail:** I built a copy of the site with all my fixes reverted
and RLS turned off, then ran the same suites against it. **34 tests failed**, and each fix
below is caught by at least one of them.

## Security findings (all fixed)

| # | Severity | Issue | Fix |
| --- | --- | --- | --- |
| 1 | **Critical** | **Row Level Security was off on 14 of 16 tables** in the migrations. The anon key ships to every browser, so anyone could read, edit or delete every comparison, profile, session token and newsletter email straight through the Supabase REST API. | `supabase/migrations/0016_enable_rls.sql` enables RLS on every table. The app only uses the service-role key server-side, so nothing breaks. |
| 2 | **Critical** | **PostgREST filter injection** in `GET /api/comparisons`: a signed-in user could set their `rr_session` cookie to `x,id.not.is.null` and get **every comparison in the database, including other people's session tokens**, which hands over full control of their data. In the pre-fix run the test received all rows. The same request also deleted other people's empty drafts. | `lib/session.js` only trusts a cookie that is a well-formed UUID, and the query no longer builds the filter from a missing token. |
| 3 | High | `POST /api/compare` was an unauthenticated Claude proxy (unused component), so anyone could spend your Anthropic credits. | Route and the unused `ComparePanel` were removed. |
| 4 | Medium | `POST /api/auth/check-email` told anyone whether an email had an account, and silently generated a password-recovery link each time. | Endpoint removed. Login now says "Incorrect email or password." for both cases. |
| 5 | Medium | Listing links accepted `javascript:` and `data:` URLs and rendered them as `<a href>` (including on public share pages). React 19 blocks most of these, but nothing else did. | `lib/safeUrl.js`: the API rejects anything that isn't http(s), and every place that renders the link sanitises it. |
| 6 | Medium | No security headers, so the site could be framed (clickjacking). It also sent `X-Powered-By`. | `next.config.ts` adds CSP `frame-ancestors 'none'`, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy and HSTS, and removes X-Powered-By. |
| 7 | Low | Session cookie had no `Secure` flag. | Set when the request arrives over HTTPS (`x-forwarded-proto`). Keying it on NODE_ENV broke Safari on http://localhost, which the WebKit tests caught. |
| 8 | Low | Newsletter re-sent the welcome email on every repeat signup, so it could be used to flood an inbox. | Sends only to new or returning subscribers. |

Verified as OK, with tests: cross-user access on 12 comparison endpoints returns 404, share
links don't expose owner IDs or tokens, guest feedback can't target other comparisons,
HTML/script in feedback renders as text, and session tokens are random UUIDv4.

**⚠ You need to act on #1:** the RLS migration is only applied to the local test database.
Apply `0016_enable_rls.sql` to your hosted Supabase project. My read-only probe of the
hosted project got HTTP 526 (a Cloudflare/SSL error) on every table, so I couldn't confirm
its current state. Check it under Table Editor → each table → "RLS enabled".

## Functional bugs found (fixed)

- Running a comparison with no priorities profile crashed with "Cannot read properties of
  null". It now returns "Set your priorities before running the comparison."

## Responsive / mobile findings (fixed)

- **Phones had no way to reach My Comparisons or About**: the header hid them below 640px.
  Added a hamburger menu (`components/MobileNav.jsx`).
- **iOS Safari zoomed in on every form field** (14px inputs). On touch screens fields are now 16px.
- **Tap targets under 24px** (WCAG 2.5.8): Edit/Add/Remove, "See why", story dots and
  several links. Fixed with a touch-only min size plus a few per-link tweaks.
- **The Ask Rae "Send" button was cut off** at 320px. The input now shrinks (`min-w-0`) and
  has an aria-label.

## Not covered / caveats

- AI extraction, Zillow scraping, maps and commute routing were **not** exercised, because the keys
  are blanked on purpose. The tests do check that a failed extraction shows an error and
  leaves no half-made listing behind.
- Firefox couldn't run: Windows blocks its binary. Edge covers the laptop size instead.
- Remaining risk, not fixed: AI routes have no rate limiting (anyone can get an anonymous
  session), and some API errors return raw database messages.
