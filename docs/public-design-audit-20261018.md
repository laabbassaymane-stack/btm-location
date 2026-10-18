# Public design consistency audit — 18 October 2026

Base: main / 19861b5 (merged PR #30). Branch: codex/public-design-consistency.

## Scope and source inventory

The story is public browsing → vehicle comparison → reservation stages → result,
with consistent navigation, readable text, aligned containers and contained mobile
controls. This is a presentation audit, not a database or authentication change.

Reviewed the CSS import order in `app/layout.tsx`, the shared legacy base in
`app/globals.css`, and all eight public override stylesheets:

- `app/ui/design.css`: tokens, containers, typography, controls, page introductions.
- `app/ui/shell.css`: fixed header, desktop navigation, mobile tabs, footer.
- `app/ui/home.css`: hero/search, categories, FAQ, service disclosure, contact CTA.
- `app/ui/catalogue.css`: filters, dates, sheets, vehicle cards and grids.
- `app/ui/vehicle.css`: detail sections, gallery, specs and fixed action bar.
- `app/ui/booking.css`: progress, forms, review/result and price regions.
- `app/ui/secondary.css`: services, about, contact and legal prose.
- `app/ui/documents.css`: receipt, signing and unavailable-document presentation.

Traced the route entry points to the active components: `site-shell`,
`site-provider`, `shared`, `public-pages` (PageIntro), `info-pages`,
`booking-page`, `rental-conditions`, and `client/{home-page,catalogue-page,
vehicle-card,vehicle-detail,trip-fields,booking-steps,bottom-sheet,receipt-view,
contract-terms,document-unavailable}`. Older unused public implementations were
not deleted, and management-specific CSS/components were not redesigned.

## Corrected

- One responsive gutter token for header and content. Desktop navigation is
  centered independently of the unequal logo/actions widths (three-column grid).
- Page/section heading scale, section spacing, button sizing and wrapping are
  consistent across the newer client UI and older information pages.
- Home search heading stays at 24px instead of being overridden by the generic
  home section heading rule.
- Vehicle cards stretch their content and pin the CTA to the bottom, including
  cards with longer titles/specifications.
- Services, FAQ, contact and legal text no longer shrink to 10–13px body text on
  phones. Contact icons do not shrink against wrapped hours or labels.
- Footer no longer repeats the hero paragraph and payment notice twice. Removed
  inherited 60px extra footer gap; kept one payment notice and all useful links.
- Contact page has its actual contact methods, without another generic contact
  band immediately after them. Instagram label is not repeated twice in one row.
- Legal draft notice remains in the introduction and demo badge; the identical
  warning is not repeated again below the body. No legal substance was invented
  or approved by this change.
- Booking desktop uses its price sidebar without a second fixed price bar.
  Mobile retains its measured fixed bar and existing safe-area/keyboard behavior.

## Verification

- TypeScript `tsc --noEmit`: pass.
- Existing unit tests: 140 pass, 0 fail.
- Production webpack build: pass; 33 pages generated. Existing package module-type
  warning remains; no build errors.
- Final local browser matrix: 132 route/language/size combinations, no horizontal
  document overflow or visible elements outside the viewport; exactly one h1.
  French: 320×568, 390×844, 430×932, 768×1024, 1024×768, 1280×900.
  English and Arabic: 320×568, 768×1024, 1280×900.
- Routes: home, catalogue, Hyundai Accent detail, services, about, contact,
  conditions, privacy, legal, booking, and unavailable contract.
- Options, customer details, review and synthetic result: another 24 checks over
  the six French sizes; no document overflow, correct single sidebar/bar mode.
- At desktop 1280px, header and hero content share x=32…1232.8; navigation and
  header centers both x=632.4 (subpixel rounding only). Search heading is 24px.
- At 320×568, filter sheet is 320×511.2 with internal scrolling; date sheet is
  320×448. Both remain within the viewport.

The preview harness uses the actual components/CSS/fonts, stubs Next navigation
and image delivery, and supplies synthetic API responses only. One in-memory fake
result was exercised; no hosted reservation, payment, customer or account was
created. The fixture also includes changes prepared during the earlier responsive
test work, now recorded in this branch. Its built-in controls are below the app
and do not change the header/content layout being measured.

Evidence is under workspace `output/public-design-*20261018*` (JSON metrics and
screenshots). Screenshots are local synthetic previews, not a deployed release.

## Limits / release boundary

No claim of a full management UI audit, physical Safari verification, private
signed-document end-to-end retest, or accessibility certification. Document layout
sources were reviewed and the unavailable state rendered; private receipt/signing
flows were not invoked. Keep their prior functional verification separate.

The existing owner review URL has not changed. Review/deploy this branch before
saying these visual changes are on that link. No merge, production promotion,
database cleanup, RLS change or account change is part of this audit. Owner legal
content approval and photo-upload verification remain separate launch checks.
