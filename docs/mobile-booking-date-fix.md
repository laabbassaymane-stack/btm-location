# Mobile booking correction — 16 October 2026

## Scope

- Contain native datetime-local inputs inside the home/date grid and wizard, including Safari's intrinsic date-control sizing. Use zero-minimum grid tracks and border-box controls; single-column wizard fields through600px.
- Add a Casablanca-wall-time minimum to the home and wizard departure pickers. Native bounds are assistance, not the only validation.
- Refresh date validity every15seconds and on focus/visibility changes. Recheck against the current instant at every Continue click, not only the date/place stages. Submission still validates again, and the existing server rejection of past new requests is unchanged.
- If departure expires during later stages, show the date problem and a “Modifier les dates” action beside the form actions instead of only a disabled Continue button.
- Reserve the measured bottom price-bar height plus24px rather than a fixed110px guess, including responsive safe-area/translation wrapping. No new booking writes or automatic retries.

## Evidence

-140 unit tests pass, including yesterday rejection independent of device timezone, departure expiration and corrected future period.
- TypeScript and production webpack build pass (33 generated pages).
- Actual TripFields/BookingPage/SiteProvider and public CSS exercised via tests/mobile-booking-preview.mjs; localhost3164 only, synthetic availability, submissions blocked.
- At390px, yesterday stays on the home form with errPast; past wizard remains on step1 with Continue disabled.
- A current-minute period advances to contact details. The fixture advances its clock3minutes and dispatches focus: a visible errPast/correct-dates action appears, Continue disables; the correction action returns to step1.
- A future3-day period advances through all stages to review with fictional local contact details. No request submitted. Fixture write counter0.
-320/390/430/1280px date controls remain inside their labels; no horizontal document overflow observed.390px Arabic RTL containment also passes. Footer reservation exceeds the observed bar height.
- Browser tests use Chromium at responsive widths, NOT physical iPhone/Safari emulation. The reported iOS native sizing correction still requires confirmation on the owner's phone after preview deployment. Synthetic tests are not hosted mutation tests.
- New fixes must be deployed to a preview before telling the owner their existing reviewed link has changed. No production promotion is part of this correction.
