# Backend contract tests

`npm test` also runs `npm run test:integrity`: an in-memory PostgreSQL regression
suite applying every migration and calling the authenticated handover RPCs and
real server Route Handlers without the UI. It uses pinned dev-only PGlite and
fresh disposable CMS data, never a remote Supabase project. Historical demo
rows are seeded fixtures only; no simulated payment endpoint is executed.
Apply `20261010220000_backend_handover_integrity.sql` locally before `test:db`
and `test:team`. The latter prepares and signs the contract and departure via
HTTP before checking handover funds. See `docs/backend-integrity-audit.md` for
the split-database evidence protocol, legacy consent and rollout order.

Run signature storage, immutability, concurrency, consent, changed-booking checks and PDF generation with:

```powershell
npm run test:signatures
```

This suite mocks Supabase reads and uses a new isolated SQLite directory under `tmp/`. No remote users, signatures or reservations are changed. It generates a fictitious PDF under `tmp/pdfs/` for visual checks. The fast `.test.ts` suite also rejects blank/invalid signature PNGs, missing authorization and unapproved contract conditions.

Run the fast application contracts with:

```powershell
npm run test:contracts
```

Run the transactional and RLS contracts against the local Supabase stack with:

```powershell
npx supabase start
npm run test:db
```

The database suite runs inside a transaction and rolls back all fixtures. It must never be pointed at production.

Run the complete team lifecycle with real local Auth, HTTP endpoints and Chrome:

```powershell
npx supabase start
npm run test:team
```

This suite reads credentials only from `supabase status` and rejects non-local
API hosts. It starts a separate test preview on port 3104, uses test-only content
storage, and stops that preview afterwards. Test accounts remain in the local
database for auditing; no remote users or reservations are changed. Chrome must
be installed. It verifies activation in the browser, receptionist permissions,
session suspension, reactivation, recovery, renewal, expiry, and audit attribution.
The browser follows the actual invitation and recovery verification URLs without
pre-installed session cookies. It also checks that callback tokens are removed
from the address bar and provider errors cannot reuse an existing login.

After adding migrations, run `npx supabase migration up --local` before the local
database/team suites. The team suite also creates labelled local phone/walk-in
bookings and verifies concurrent retries, availability conflicts/checkout holds,
server prices, existing-customer reuse, creation auditing, zero implicit payments,
and the browser form's quote invalidation. These bookings never touch the remote
project.

The staff suite also exercises pre-departure amendments: excluding the booking's
own availability, concurrent idempotent retries, stale versions/forged totals,
payment changes after preview, preservation of completed payments, reductions
requiring refunds, checkout-hold conflicts, contract-preparation locking and
browser preview invalidation. Apply `20261002190000_amend_staff_reservations.sql`
locally before running it. Never apply it remotely as part of tests.

Also apply `20261002200000_lock_vehicle_on_reservation_edits.sql` locally for the
reserved-vehicle guard tests. The browser checks the read-only vehicle field;
forged API changes and direct database substitutions are rejected, while date
and option editing remain available.

Apply `20261002210000_staff_payment_collections.sql` locally for collection tests.
They cover receptionist collections, persistent retry identities, bank references,
pending transfers, acceptance/rejection, suspension, audit attribution and disabling
the legacy RPC. The local Auth/browser suite checks concurrent retries and balance
limits, transfer verification, owner-only audit, authenticated per-payment PDF
downloads and both payment screens. Test screenshots/PDFs in ignored `tmp/` contain
only local TEST fixtures; no remote customer data is changed.

Apply `20261002220000_franchise_assurance_workflow.sql` locally for the separate
guarantee workflow. Unit/SQL tests cover frozen per-car amounts, restricted direct
writes, idempotent collections, pending transfers, handover blocking, unchanged
rental balances, closed-booking returns and owner-only evidenced deductions.
The Auth/browser suite exercises actual staff collections and verification,
owner audit, authenticated PDF receipts and concurrent returns. Screenshots and
PDFs under ignored `tmp/` are local fixtures only. Never push remote migrations
as part of these tests.

Also apply `20261003090000_require_full_rental_payment_before_handover.sql`
locally. Handover tests require both full verified rent and franchise assurance,
exclude pending/failed payments, subtract completed refunds, preserve the status
on rejection and retain staff audit attribution. The HTTP suite checks the
customer-facing denial message and successful handover after bank verification.
Apply `20261003090500_audit_vehicle_handover.sql` locally as well to verify
the dedicated successful-handover audit event and its token-free balance snapshot.

The team integration suite also verifies the global owner history: a receptionist receives 403 and has no navigation link; the owner filters by booking reference, opens a detail, sees the recorded actor, and receives none of the protected snapshot keys.

`payment_adjustments.test.sql` verifies immutable source payments, reserved pending amounts, owner-only decisions, accounting corrections, real-refund metadata, idempotent retries, online-provider blocking, non-negative net paid and audit attribution. The browser suite submits a correction as receptionist and approves it as owner, then checks that one separate negative ledger row exists.

## Casablanca display regression

`node --test tests/time-display.browser.mjs` starts an isolated local preview on
port 3107. All booking/session/contract reads are mocked; no remote data is changed.
It deliberately replaces browser Morocco timezone rules with UTC, then checks
reservation list/details, dashboard, planning day grouping and contract preview.
The fast application suite also checks October midnight rollover and Ramadan UTC.


## Invoice and return-fee regressions

`npm run test:operations` verifies rejection of generic manual return-fee writes,
source-linked approved collection, history reads, concurrent retries, and invoice
number rollback after an injected SQLite write failure.

For the PostgreSQL SQL path, use the same isolated PGlite tooling as the partner
DB suite (no Supabase server or remote database is needed):

```powershell
npm install --no-save --package-lock=false @electric-sql/pglite@0.5.8
node tests/invoice-atomic.database.mjs
```

The latter creates only an in-memory PostgreSQL database and verifies that a
failed invoice INSERT rolls back its counter, the retry gets the next expected
number, and reopening an issued invoice does not allocate a number. If PGlite
is installed outside the repository, `PGLITE_TEST_ROOT` can identify its parent
project directory. No credentials or production database are used.
