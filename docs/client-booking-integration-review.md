# Local client booking integration — 13 October 2026

Base: PR #24 client redesign, `2a1618f797092d44acd5019bc586075bf95fdf0b`.
Local branch: `codex/client-booking-verification`.

## Changes

- Keep the redesigned four-step booking wizard and original PWA assets/service worker.
- Use pinned Casablanca timezone rules for input conversion and displayed booking dates, independent of the browser/Node timezone database.
- Require successful availability evidence for the exact requested period. HTTP failures, malformed evidence, incomplete results and stale dates cannot authorize progression.
- Recheck availability immediately before creating a booking. Allow retry after a final check failure without losing the review or customer details.
- Display failed availability in the error colour, hide retry for invalid dates and avoid duplicate final-check error messages.
- Keep shared management date labels consistent with the booking instants.

## Verification completed

- 72 application tests passed, including strict availability transport, pinned timezone, client date conversion, PWA caching and existing signed-contract access tests.
- Production webpack build and TypeScript passed. Lint: zero errors, one pre-existing unused `locale` warning in `components/info-pages.tsx`.
- Browser: FR 390×844, all four booking steps, 91-day rejection, recovery after corrected dates, HTTP failure/retry, final-check failure with no POST, followed by a successful synthetic submission.
- Browser: EN 1440×900, all four steps through review, option pricing (3 × 40 DH child seat = 120 DH).
- Browser: AR 390×844, all four steps through review, date change invalidates old availability immediately, missing vehicle evidence blocks Continue, successful retry, mixed Arabic/Latin name and option pricing.
- November 10/13 at 10:00 remained 10:00 in review and were sent as 10:00Z. The local timezone dataset is pinned rather than trusting older Node ICU data.
- `git diff --check` passed. No changes to `supabase/`, operations/CMS stores or `public/sw.js` compared with the base commit.

Screenshots: `../output/client-integration-check/en-desktop-review.jpg` and `../output/client-integration-check/ar-mobile-review.jpg` in the parent workspace.

## Important limits

Browser checks used `tests/client-integration-preview.mjs`: actual built UI, synthetic availability and booking endpoints, no persisted booking, no payment and no live agency changes. This is not proof of the full Supabase workflow. TEST WEDN was not changed.

The existing browser script was updated for echoed availability periods and disabled progression but was not rerun through its separate Playwright runner. The direct browser checks above are the browser evidence for this batch. The complete six-language/viewport combination matrix and real Android/iOS installation remain outstanding.

Dependencies were reused through a local junction. A clean lockfile installation/CI run is still needed; webpack was used because of the local junction limitation with Turbopack.

Security/finance changes from PR #23 and the separate workflow-reliability branch were not integrated. Their Docker database/team suites, database timezone version and legacy PDF/signature date formatters need separate checks before production approval.

No push, GitHub merge, Vercel deployment or remote migration was performed. Next: publish a separately reviewable integration branch, obtain a READY Preview for the exact commit, then repeat live read-only checks and real-device PWA installation. Historical stored timestamps must not be shifted automatically.
