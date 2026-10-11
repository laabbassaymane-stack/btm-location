# Signed contract access for receptionists

## Change

In a reservation dossier, an active receptionist can consult the existing signed
contract in a PDF tab or download its PDF. Draft preparation, public signing-link
generation, the contract archive, contract mutations and agency signature settings
remain owner-only. An unsigned case shows an explanation rather than a signing link.

The new GET `/api/gestion/contracts/signed?reservation=UUID` checks verified Auth
claims, an active owner/receptionist profile and reservation visibility through the
staff Supabase session/RLS before querying the signed CMS record. It exposes only
the signature date as metadata. `pdf=1` downloads; `preview=1` opens the signed PDF
inline. It neither returns public tokens nor creates drafts or changes records.
All responses disable caching. Unsigned PDFs, inaccessible reservations, invalid
references, suspended users and unexpected roles are rejected.

## Scope / coordination

Only the existing `components/contract-link.tsx` is modified. The endpoint,
read-only component, tests and this note are new files. No tutorial, mobile-header,
security lifecycle, licence or migration files are changed. Apply to a dedicated
branch from the current integration branch and resolve any newly overlapping work
before review. The starting archive was supplied by the repository owner; it does
not include Git commit metadata, so verify the actual base SHA on import.

## Validation performed locally

- 56 tests pass: `node node_modules/tsx/dist/cli.mjs --test tests/*.test.ts`.
- The new route tests exercise active owner/receptionist access, signed-only
  metadata/PDF, inline/download headers, anonymous/inactive/unexpected-role/profile
  failures, RLS-hidden reservations, missing/mismatched/unsigned records, and
  continued receptionist rejection by the existing owner GET/PUT routes.
- `node tests/signed-contract.browser.mjs` passes with isolated mock data:
  360, 390 and 1440px widths at 640px height; controls, no overflow, unsigned/error
  states, preserved owner preparation and no business writes.
- Application/components/lib/types/test TypeScript checking passes. The full
  repository check hits missing `@axe-core/playwright` in unrelated existing QA
  scripts because local validation reused an older installed dependency set.
- A full production build/lint and real Supabase/Vercel review have NOT been
  performed for this change. Run `npm ci`, build, targeted lint and the checks
  above with the current lockfile before merging. Mock permission tests are not
  substitutes for live RLS integration verification.

No remote data changed; no migration, live payment or deployment was performed.

## Preview acceptance

1. Owner: existing contract preparation and signature link remain available.
2. Receptionist: TEST WEDN shows signature date and signed PDF controls. Verify
   vehicle, drivers, dates and agreed conditions against the unchanged archive.
3. Receptionist: preparation, signing tokens, archive and mutations stay denied.
4. Unsigned disposable case: no PDF or signature-link controls.
5. After suspension/logout: the signed endpoint denies the request, including a
   previously copied PDF URL. Existing downloaded files cannot be revoked.
6. Verify desktop/mobile layout and private/no-store PDF headers on Vercel.

The owner guide and tutorial permissions remain unchanged. Keep TEST WEDN intact.

## Import verification — 11 October 2026

Imported without conflicts onto `codex/integrate-admin-vehicle` at
`eeb54971239ae6dcb4ff9d40a80e752dc52dc14a`, in the dedicated branch
`codex/receptionist-signed-contract-access`.

- All 56 tests and the supplied isolated signed-contract browser checks pass.
- The full production webpack build, including TypeScript and all routes, passes.
- Targeted component lint and explicit non-ignored route lint pass.
- Compatibility was checked on a temporary local branch combining this patch
  with PR #21 commit `7f1450f`: no conflicts, full build and 56 tests pass,
  signed-contract browser checks pass, and all 47 product-tour checks plus
  28 dossier/browser checks pass.
- PR #21 files and commits are excluded from this patch branch. Its published
  branch was not modified. Package files and database migrations are unchanged.

These checks use isolated fixtures. Hosted Supabase RLS and Preview acceptance
with the real staff accounts remain review steps; no real agency record,
including completed TEST WEDN, was accessed or modified during verification.
