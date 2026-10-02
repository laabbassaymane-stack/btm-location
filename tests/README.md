# Backend contract tests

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
