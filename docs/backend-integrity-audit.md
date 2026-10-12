# Backend handover integrity

Original audit base: `180c874cb4167f52c5580b0d9ca5e96ec32368fe`. The security change was rebased on integration commit `b1f6e43` (PR #22 included) on 12 October 2026. The PR changes backend integrity only; the existing tours and signed-contract reader are retained.

## Findings compared with the base

| Finding | Base behavior | Change |
| --- | --- | --- |
| Handover without signed contract, eligible drivers or departure inspection | `staff_update_reservation` and reservation triggers require verified rental/guarantee funds, but do not require the signed CMS documents. Reproduced by the regression suite on the original migrations. Licence rules already exist at contract signing, but signing can be skipped entirely before handover. | Database transition requires private evidence for a signed contract and validated departure, tied to the current customer, vehicle/partner allocation, dates and agreed amounts. Both declared drivers are checked, and the default additional-driver option cannot hide a second driver. Early handover cannot advance a future licence anniversary. |
| Inspection signature reused after edits | Photos invalidate signature/approval, and validated records are frozen; ordinary draft edits still inherit `previous.signature` and accept the submitted approval flag. | Server hashes normalized observations, exact attachment contents and the reservation snapshot. Any changed draft clears signature and approval. A persistent signature-hash registry rejects replay against different contents/documents, including forged consent metadata. |
| Historical simulations counted as real funds | Operational catalog/reporting exclude `provider=demo`, but reservation DTOs, amendment calculations, financial SQL view, collection/verification/refund/advance/handover sums and receipt fallbacks do not consistently exclude them. | Shared predicates exclude provider, metadata and legacy reference markers from real balances. Real transaction RPCs reject the reserved demo reference so a new collection/refund cannot be hidden from its own balance. Historical rows are not deleted or rewritten. |

## Migration and storage

Additive Supabase migration: `20261010220000_backend_handover_integrity.sql`.

- Adds RLS-protected `reservation_handover_evidence` and a service-role-only evidence RPC. Authenticated owners and receptionists cannot insert/update evidence or call that RPC.
- Adds the document/licence handover trigger; existing rental and separate guarantee guards remain active. Owner/service updates cannot waive document requirements. Direct authenticated reservation writes remain revoked by the existing migrations.
- Replaces the existing real-payment aggregates without changing their grants or removing their row locks/retry behavior. The financial view remains a security-invoker view.
- Does not update existing reservations, payments, contracts or invoices; already ongoing/completed rentals are not retrospectively gated.

The existing CMS schema initialization adds private `agency_inspection_consents`. Only hashes/document identifiers are added to that registry; the stored inspection carries the content hash, ink hash, consent time and booking snapshot. Existing file upload/removal revision guards and signature invalidation remain intact.

## Split-database failure handling

Contracts/inspections are in the CMS database, while reservation status and funds are in Supabase. They cannot share one cross-database transaction. Document persistence is followed by evidence synchronization under a Supabase reservation row lock. Missing/stale evidence blocks handover in the database even if document persistence succeeded.

Reading a confirmed signed contract or a bound validated departure retries a failed evidence synchronization. An inspection retry uses the **stored signing snapshot**, not a newly synthesized binding. Changing dates, customer, vehicle or agreed amounts cannot silently rebind an old document.

Completed/in-progress documents skip synchronization. Completed TEST WEDN was neither accessed nor changed by these tests.

## Legacy departure consent

Unbound legacy inspections stay readable; they do not automatically become handover evidence. For a confirmed reservation only, an authenticated inspection operator can fetch `/api/gestion/operations?id=...`, review its contents/attachments and the current reservation, and submit:

```json
{"kind":"inspection","action":"reconsentDeparture","id":"<departure-id>","revision":2,"documentHash":"<GET record.documentHash>","clientApproved":true,"signature":"<new client PNG>"}
```

This backend action rejects stale hashes/revisions, the old signature, supplied observation edits, changed vehicle/client identity, returns, and ongoing/completed reservations. It changes only the consent/signature metadata on unchanged observations, records an audit entry and synchronizes proof. No new frontend or redesign flow is included. A signed legacy contract lacking valid licence details still needs a properly reissued/amended contract; it is not grandfathered into eligibility.

## Rollout

1. Review and apply the additive Supabase migration in an isolated/staging environment **before** deploying the backend code.
2. Validate signing, departure consent, verified rent and guarantee, then handover using new disposable cases. No demo checkout/provider must be executed.
3. Confirm the CMS role retains its existing schema-initialization privileges. Exercise an interrupted evidence sync and retry by reading the document.
4. Check legacy confirmed dossiers individually. Do not backfill consent, alter completed TEST WEDN, or bulk rewrite financial history.
5. Validate the full local/staging Supabase Auth paths before production rollout. This PR does not deploy or apply a remote migration.

## Regression coverage and limits

`npm test` includes the fast contract tests and `test:integrity`. PGlite is a pinned dev-only dependency; PostgreSQL fixtures are in memory and CMS fixtures use a fresh temporary directory. No remote database credentials are read. Historical simulation rows are **seeded legacy fixtures only**; no demo payment endpoint/provider is called.

The regression suite applies every production migration, reproduces the original missing-document handover, then tests the corrected RPCs/triggers under real `authenticated` and `service_role` SQL roles. It also calls the real authenticated Route Handlers, with Supabase transport/claims and Next cookies adapted to local SQL/profile fixtures. This exercises role checks, RLS, RPCs and persistence; it does not claim to test cryptographic JWT verification or hosted PostgREST/Auth.

`test:team` now prepares/signs both documents through real HTTP endpoints when a local Supabase stack is available. The existing guarantee/handover SQL and partner database tests include trusted document fixtures so they continue to isolate their original ledger/partner assertions.

Build, TypeScript, unit tests, isolated PostgreSQL/Route Handler regressions, operations/signatures/partner suites, and invoice PostgreSQL rollback checks are run locally. Full Docker-backed `test:db` and `test:team` cannot run on this machine because Docker/Podman is unavailable; run them before merge/deployment in a suitable environment.

## Review validation — 12 October 2026

- 57 application tests and 27 isolated PostgreSQL/Route Handler regressions passed on the integrated base.
- Production webpack build including TypeScript passed. Operations, signatures, partner API/database and PostgreSQL invoice rollback suites passed.
- `test:db` exited 1 before assertions: connection refused at `127.0.0.1:54322`.
- `test:team` exited 1 before assertions: Supabase status reports Docker command not found, and Podman also not found. These are unavailable environment checks, not successful Docker tests.
- Run `supabase start`, `supabase migration up --local`, `npm run test:db` and `npm run test:team` on a Docker-capable machine before merge. Do not point tests at a hosted project.
- Dependency audit reports eight high-severity entries in the existing shadcn/tooling dependency tree. No dependency remediation is included in this business-integrity change; these alerts remain a separate review item.
- No hosted data or migration was accessed or changed during validation. Completed TEST WEDN remains outside all test fixtures.
