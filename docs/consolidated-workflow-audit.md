# Consolidated agency workflow audit — 14 October 2026

## Verdict

NOT READY for unconditional production sign-off. This is one consolidated audit, not a claim that every hosted happy path was completed. Fixes should rerun this checklist plus focused regressions; do not restart discovery from scratch.

Story: receptionist/customer/owner action → authenticated application route → Supabase booking/financial records or separate document/operation store → protected response and audit trail.

Repository baseline: a141018. Local hardening changes and test-fixture corrections are not yet deployed. Latest tested hosted preview: https://btm-location-recette-dvjfx6fmr.vercel.app/. Owner/receptionist observations from previous preview are explicitly distinguished below. No production deployment, hosted migration, money confirmation, signature, or WhatsApp message performed in this audit.

## Remediation update — 14 October 2026

- F1 implemented locally: direct authenticated handover/closure transitions are rejected by a database trigger. The readiness-checking server route alone invokes the private transition RPC; the actual active staff actor is rechecked and preserved in audit records. Financial and calendar guards remain in place.
- F2 implemented locally: rental and guarantee mutations require a strict boolean confirmation at parser and SQL boundaries. Old private ledger functions are not executable by staff. The confirmation flag is removed before legacy idempotency comparisons, preserving existing attempt keys. Restored uncertain attempts require fresh human confirmation; form values remain locked but the checkbox is usable.
- F3 implemented locally: return validation requires an active/completed rental; early drafts remain allowed. Regression demonstrates that a confirmed booking cannot validate its return.
- F5 migration explicitly revokes historical demo-payment grants from all API roles. This does not establish that the hosted schema has been updated: migration deployment and hosted ACL verification remain required.
- F6 implemented locally: bounded streaming multipart intake protects private-operation and media uploads even with absent or false Content-Length. Route tests also verify auth/origin rejection before parsing and zero writes on oversized/malformed bodies.
- F4 extension flow implemented locally: reviewed owner quote, one temporary availability hold, manual WhatsApp sharing/client signature or staff paper-copy registration, immutable originals, and atomic separate extension plus rental date/amount update. Existing signed-contract amendment locks remain intact. Partner extensions and post-signature replacement stay explicitly blocked, not silently emulated. See `signed-rental-extension-workflow.md` for remaining cross-store concurrency/release boundaries.
- Current local evidence: 102 application tests; isolated operations, digital-signature, paper-contract, partner API and new actual-route/PostgreSQL extension integration pass. Fresh PostgreSQL applies all migrations and passes hardening/partner cases. Updated nine legacy SQL suites pass 151 assertions in a newly created Docker database, not the user's existing database. Disposable DB retained for inspection: btm_workflow_qa_80675f73dccf406480c288004d3ed48d. Last small extension audit-key change is additionally exercised by the fresh PGlite integration, not a second Docker run.
- Final webpack build passed compilation, TypeScript, all 32 static pages and build traces, including the new routes and archive metadata changes. Only the existing package-module warning remains.
- Browser fixture: real owner/receptionist/client components render with synthetic endpoints and submissions disabled; quote-before-approval, no receptionist approval controls, paper confirmation/file requirement, consent gate and blank-signature block observed. This is not hosted live evidence. No message or signature submitted.
- Legacy team integration fixtures now include strict receipt flags, the extension archive section, and expect the unsigned/return-document guards. The financial restitution fixture uses an explicitly labelled privileged LOCAL setup, not a claimed document-ready API transition. Browser-driving CLI sections were not rerun; prior HTTP/Auth evidence remains baseline evidence only.
- F7 operational/deferred policy limitations remain open. This update is not a live-release approval.

## Evidence baseline

- 96 application unit/API tests passed on a141018.
- 150 rollback-only SQL assertions across nine suites passed against local Supabase Docker.
- 10 HTTP/Auth tests passed using real local Supabase Auth and the actual Next routes. HTTP-only derivative of tests/team.integration.mjs; browser-driving sections and the old handover fixture were excluded, NOT counted as tested. First startup failed due to dependency junction; webpack startup then succeeded.
- Operations, electronic signatures and paper registration isolated integrations passed; operations suite exercises the new cross-store readiness check.
- Partner assignment isolated API/store integration passed after correcting its stale October 2027 timezone fixture (10:00 Casablanca is 10:00Z under the pinned rules, not 09:00Z).
- All repository migrations applied successfully to fresh isolated PostgreSQL/PGlite; partner assignment/RLS/calendar/closure suite passed. Vehicle-list fixture updated for the new readiness import; these were fixture errors, not application failures.
- Production webpack build and TypeScript passed for a141018.
- Hosted Omar session verified; actual form submissions for booking creation and invalid lifecycle transitions observed on latest preview. No browser-console/runtime-log completeness claim: Vercel scope access is unavailable.

## Permission and information matrix

Legend: LIVE = observed on hosted UI/response; HTTP = actual local route/Auth test; DB = local rollback SQL; STORE = real isolated store test; CODE = source review only. A passing lower layer is not equivalent to a completed hosted end-to-end test.

| Area / action | Receptionist rule / expected information | Evidence / result |
|---|---|---|
| Sign in | Active receptionist only | LIVE Omar; HTTP active/invited/suspended/expired cases pass |
| Invitations, roles, suspension, reset access | Owner only; receptionist cannot grant access | HTTP + DB pass; prior LIVE owner page denied |
| Suspension during active session | Next protected request denied | HTTP + DB pass |
| Staff admin, site content, agency signature, audit archive | Owner only | HTTP/DB and source; prior LIVE menu/admin denied |
| Reservations | Agency booking/client/vehicle/dates/locations/rent/paid/balance/internal notes | LIVE + HTTP pass; includes existing and newly created bookings |
| Customer directory | Name/phone/email/booking aggregate available to staff | CODE + unit tests; not a hosted mutation test |
| Customer identity-document module | Owner-only private files | STORE role checks + CODE route checks; no hosted ID file downloaded |
| Create phone/agency booking | Owner or receptionist; recheck rate and availability; cannot declare online success | LIVE new confirmed booking; HTTP atomic creation/retry/changed quote cases pass |
| Reuse known customer | Select saved contact data, do not invent verification | LIVE TEST WORKFLOW selected; HTTP changed-contact rejection |
| Edit booking dates/options | Pre-departure only; reason/version/review required; pending checkout/payment and prepared contracts block | HTTP/DB + unit tests pass |
| Replace fleet/partner vehicle | Separate owner-approved allocation; no arbitrary replacement via amendment | STORE + fresh PostgreSQL + unit tests pass |
| Change booking status/notes | Staff allowed, valid transitions only; notes do not falsely activate rental | HTTP/DB + latest LIVE guards |
| Vehicle catalogue | Staff read; owner-only edits/prices/status | HTTP/DB checks; prior LIVE navigation shows read access |
| Automatic inspection drafts | Staff can prepare missing departure/return; exactly one per phase; no overwrite of edits | LIVE + STORE concurrent tests pass |
| Inspection observations/attachments | Staff edit draft; booking/phase locked; actual readings not guessed | LIVE + STORE pass |
| Inspection validation | Client approval, signature, photo, signer name and valid actual fields required | STORE pass; hosted actual signing not performed |
| Return readings | Departure must be validated; no earlier date/lower mileage | STORE pass; booking-status ordering gap below |
| Signed inspection edits/deletion/files | Immutable; receptionist cannot delete even ordinary drafts | STORE + CODE checks; LIVE no receptionist delete control |
| Private operation attachments/printing | Active staff and allowed module; owner-only documents remain protected | CODE + STORE tests; no unrestricted direct-file exposure found in inspected route |
| Contract preparation/driver details/WhatsApp sharing | Owner review and save required; personal link, manual WhatsApp send | CODE + API tests; prior LIVE receptionist has no editing controls |
| Returning-driver information | Same customer, previous signed contract, blank fields only, review/save required | Unit/store tests; complete hosted owner reuse not performed |
| Remote client signature | Read → consent → draw → confirm; missing fields/expiry/stale hash block; signed archive immutable | Electronic integration + unit/API tests; earlier human hosted fictional signing completed |
| Paper registration | Owner/receptionist upload copy plus explicit physical-signature attestation; no invented digital consent; immutable afterwards | Paper integration + route tests; prior LIVE already signed overwrite denied; fresh hosted registration not performed |
| Rental collections | Staff cash/terminal receipts; transfers stay pending; references/amounts/retries enforced | HTTP + DB pass; server attestation gap below |
| Bank transfer verification/rejection | Both active owner and receptionist allowed; reason required; repeat/concurrent conflicts controlled | CODE + DB tests; not a new hosted bank attestation |
| Payment history/receipts | Staff view relevant rental amounts/references/notes/author; completed receipts; no rewrite/delete | HTTP/DB; prior LIVE signed/rental amounts preserved |
| Detailed payment audit | Owner only | HTTP/DB + CODE |
| Rental corrections/refunds | Staff request with evidence; owner decides; separate negative ledger, original unchanged | HTTP + DB pass |
| Guarantee collection/verification | Staff; frozen amount; separate from rental; pending transfers not counted | DB + unit + prior human LIVE tests |
| Guarantee retention | Staff request with evidence; owner approves/rejects only | DB + unit/CODE pass |
| Guarantee restitution | After completed/cancelled, no pending transfers/retentions; full remaining held amount; duplicate return rejected | DB pass; whole hosted return sequence not performed |
| Return fees | Validated return generates owner decision; staff collects approved fees only; no generic forged movements | STORE concurrent/retry tests pass |
| Supplier allocations/costs | Owner only; receptionist sees actual car identity, not supplier cost dossier | STORE/fresh PostgreSQL + source projection checks |
| Incidents | Staff draft/report with booking/driver/vehicle linkage | CODE + STORE generic access/validation; hosted action not completed |
| Maintenance | Staff report; blocking periods owner-only, availability conflicts checked | STORE/DB + CODE; calendar partial-success boundary noted below |
| Expenses, profitability, CSV, invoice settings and invoice issue | Owner only | STORE + CODE; prior LIVE expenses denied |
| Invoice generation | Completed booking; unresolved fees block; reuse existing invoice, sequential atomic number; issued document immutable | STORE pass |
| Financial alerts | Staff receives transfer checks; owner decision alerts hidden from receptionist | HTTP + unit tests + CODE |
| PWA/private caching | Sensitive routes not service-worker cached; public image cache only | Unit tests pass; actual Android install/device behavior not fully tested |

## Findings and launch risks

### F1 — Direct status RPC bypass remains (high priority)
The new application route verifies contract/departure/return readiness, but authenticated users can still execute Supabase staff_update_reservation directly. Source migrations and local has_function_privilege confirm access. That database function cannot read the separate document store. Rent/guarantee/availability remain DB-protected; document readiness is not. Harden the privileged status path or introduce a reviewed server-owned evidence bridge. Do not treat the API guard as complete database enforcement.

### F2 — Financial receipt confirmation is only a UI requirement (high priority)
parseManualPayment and parseGuaranteeInput do not require or retain a confirmed receipt/announcement flag. The real local HTTP suite successfully submits cash payments without such a field, and the SQL collection RPC does not require it. Payment-adjustment decisions and paper signatures do enforce explicit confirmation. Decide and enforce equivalent server-side attestation for rental/guarantee actions, preserving idempotency. This flag cannot prove real bank receipt; human verification remains necessary.

### F3 — Return inspection validation can occur before rental starts (ordering gap)
saveOperation requires a validated departure before a return, but does not require reservation status in_progress/completed for return validation. The isolated operations integration currently validates a return while its catalog booking is confirmed. Drafts may exist early; validation should follow actual handover/return. Add a booking-state guard and a regression test. Do not blanket-block automatic return drafts.

### F4 — Post-signature extension/replacement dead end (functional gap)
Prepared/signed contracts correctly block ordinary reservation amendments and vehicle replacement, with a message requiring an avenant. No implemented post-signature amendment/extension workflow was found; only pre-signature extension fields in the printed form. A real customer requesting more days after signing needs a controlled alternative. This is not permission to edit a signed original.

### F5 — Local database privilege drift (environment warning)
Local finalize_demo_payment ACL grants anon/authenticated/service_role execute, while the checked-out source currently grants service_role only. Local migration history lacks 20261005000000. Hence passing tests against that local instance do not establish identical hosted grants or latest schema. Verify deployed migration versions and explicit legacy-grant revocation before launch. This is NOT evidence that the hosted preview has the same anonymous grant.

### F6 — Unbounded multipart intake outside paper route (security hardening)
Operation-file route uses Content-Length as an early size check, then request.formData. An absent/false length can load an oversized body before the later file-size rejection. Paper upload already uses a bounded stream parser. Apply equivalent bounds to other private/media upload paths and verify malformed/large files.

### F7 — Other limitations requiring explicit release treatment
- Return-fee decisions live in a separate store from guarantee retention/restitution; verify that handing back the guarantee before fee decisions is acceptable operational policy. No cross-store guarantee-return lock found. Risk identified by source review, not a demonstrated hosted exploit.
- Maintenance operation save and Supabase calendar block update are separate writes; errors explicitly report partial success. Staff must not confuse a saved maintenance note with an active availability block. No new atomicity claim.
- Contract licence rule and agency-contact inconsistencies were explicitly deferred by the user; still unresolved production decisions.
- Several directories/payment histories have fixed read limits; large-history pagination/reconciliation is not established by the current demo dataset.

## Hosted observations / retained demo state

- TEST WEDN remains untouched.
- Earlier TEST WORKFLOW / BTM-3B089E384D remains active after the earlier guard-gap probe. Latest preview rejected attempted completion with: Validez l’état des lieux de retour avant de terminer la location. It did not become completed.
- Created fresh fictional confirmed booking BTM-B8FB0D7083 as Omar, TEST WORKFLOW existing customer, Hyundai Accent, 10–13 November 2026 at 10:00 Casablanca. Reviewed rental 1170 DH, separate guarantee 3000 DH. Paid 0; guarantee received 0. Creation explicitly said no payment recorded.
- Latest preview rejected its attempted handover with: Le contrat doit être signé, électroniquement ou sur papier enregistré, avant la remise du véhicule. Booking stayed confirmed.
- Opening inspections as Omar created exactly one departure and one return draft for BTM-B8FB0D7083 with the correct November dates; existing validated TEST WEDN records remained intact.
- No actual money/signature/WhatsApp send or TEST WEDN mutation occurred. Fresh booking is retained for subsequent controlled regression/paper/repeat-customer testing; not deleted.

## Remaining live evidence, not falsely passed

Full fresh hosted paper registration and owner returning-driver save; complete hosted departure → return → closure → guarantee restitution; hosted direct database privilege/schema audit; actual mobile device installation; logs/reconciliation under failures and production backup/restore. Local tests cover many constituent controls, but these are not complete hosted happy-path approvals.

Release approach: resolve F1–F3 and grant drift first; make an explicit practical decision for F4 and deferred contract policy. Rerun the saved matrix and focused regressions, then finish the few listed hosted end-to-end cases. No need to rediscover scope on every turn.
