# End-to-end tests (Playwright)

The suites run against an **isolated local Supabase in Docker** and a production
build of the app on `http://localhost:3100`. Every third-party key (Anthropic,
Google, Mapbox, Apify, Resend) is blanked, so a run never touches the hosted
database and never spends API credits.

## Run

```powershell
npm run e2e:db        # once per boot: start local Supabase, apply migrations, write e2e/.env.test
npm run e2e           # builds into .next-e2e, starts :3100, runs every project
npm run e2e:report    # open the HTML report (includes a screenshot of every page on every device)
npm run e2e:db:stop   # stop the Docker stack
```

One project only: `npx playwright test --project=security` (or `functional-chromium`,
`functional-webkit-mobile`, `responsive-iphone-se`, …).

If a server is already on :3100 it is reused. After changing app code, stop it
(or run `bash e2e/scripts/restart-server.sh`) so the build is fresh.

## Suites

| File | Projects | What it proves |
| --- | --- | --- |
| `tests/security.spec.mjs` | security | Headers, clickjacking, cookie flags, RLS on every table, cross-user access (IDOR) on 12 endpoints, PostgREST filter injection, share-link data leaks, stored XSS, URL scheme validation, removed endpoints, login enumeration |
| `tests/functional.spec.mjs` | Desktop Chrome, iPhone 15 (WebKit) | Real journeys with several users in separate browsers at once: sign-up/out/in, anonymous→account upgrade, share + guest feedback, isolation between users, delete/cancel, draft resume, listing confirm/remove |
| `tests/responsive.spec.mjs` | iPhone SE, iPhone 15, Pixel 7, Galaxy S9+, iPad Mini, iPad Pro landscape, 1280 laptop (Edge), 1920 desktop | 14 pages per device: no sideways scroll, nothing cut off, 24px tap targets, ≥16px form fields on touch (iOS zoom), no <10px text, header nav reachable |

## Notes

- `scripts/sync-migrations.mjs` copies `supabase/migrations` into `e2e/supabase/migrations`
  with unique version numbers (the source folder has two `0005_` and two `0006_`
  files) and adds a bootstrap for the `listings`/`units` tables that predate the
  migration history.
- Firefox is not in the matrix: its Playwright binary is blocked from running on this
  machine ("spawn UNKNOWN" / permission denied). Add a `Desktop Firefox` project back if
  it runs elsewhere (CI).
