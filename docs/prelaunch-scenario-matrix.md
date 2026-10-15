# Pre-launch scenario audit — 15 October 2026

## Release gate

NOT approved for production. This is a tracked continuation of consolidated-workflow-audit.md, not another blanket claim that every possible interaction has passed. Normal, invalid, stale, duplicate, interrupted, concurrent and forbidden-role cases need evidence appropriate to each boundary. A safe explicit denial is a valid outcome for unsupported cases; do not silently emulate them.

Baseline: merged redesign-client-webapp d88fa84b6efd1b8d920b04a72f7f3ce28d9e3944, containing tested refund head e36811d. Working branch codex/prelaunch-scenario-audit. Hosted baseline https://btm-location-recette-dyhp2escq.vercel.app/. New audit fixes LOCAL ONLY. No production release or shared-schema changes in this audit.

Story: public request / staff operation / owner decision -> actual API and server-owned validation -> Supabase or private document database -> immutable result, attribution and recoverable response. No real contacts, transfers or signatures. TEST WEDN remains untouched.

## Evidence legend

- LOCAL: isolated real application-route/store/PostgreSQL integration; no hosted accounts or records.
- LIVE: earlier documented fictional hosted acceptance, not a claim all variants were repeated today.
- PHONE: current 390x844 hosted browser emulation, not an actual Android/iOS device.
- OPEN: incomplete verification or unresolved design; never counted as passed.

## Scenario coverage and next work

| Workflow | Normal path / safety variants | Current evidence / remaining gate |
|---|---|---|
| Public availability | 3–90 days, start/end ordering, timezone change, blocked car, failed lookup | 112-test baseline includes date/response checks; current PHONE live availability succeeds. Boundary dates local, not all hosted. |
| Public request | server prices, forged prices/options, valid phone, delivery address, terms, disabled online checkout | Actual-route tests preserve server900 DH calculation and reject unaccepted terms/online checkout. PHONE delivery and unaccepted terms blocked. Fresh hosted request-to-staff confirmation still OPEN. |
| Public request body | absent/false size header, chunked Unicode, malformed origin/JSON, disconnect/stall | Two failures reproduced on old route. Fixed locally with streaming byte limit, timeout and controlled errors. Focused5 tests pass; not deployed. |
| Lost public submission response | pending request may have been saved before connection loss; retry must not confuse client/staff | Fixed LOCAL ONLY: service-only transactional retry identity recovers original reference and price. API, fresh SQL, two real concurrent PostgreSQL connections and synthetic current-client browser passed. Browser transparently retried the deliberately lost response: two POSTs, one creation. Full page reload recovery and hosted acceptance remain OPEN. |
| Contact/options/mobile | daily/once charges, delivery/airport, optional email, no invented payment | PHONE French steps1–4, English and Arabic review: 960 rent+120 seat+120 delivery=1200, separate2500 guarantee. No send. More devices/real keyboard still OPEN. |
| Staff sessions | unauthenticated/invited/suspended/expired, role changes mid-session | Existing local Auth/SQL evidence; fresh Auth/API recheck and owner/receptionist map still required for final audit. |
| Phone/walk-in booking | known/new customer, stale quote, server price, simultaneous retry, conflicting vehicle | Existing LOCAL/SQL and LIVE creation. New late-arrival/backdated/invalid interactions not exhaustively hosted. |
| Amendments | pre-departure, contract/payment locks, changed price/date, reason/version | Existing LOCAL/SQL. Re-run isolated team HTTP suite against final schemas; no uncontrolled live edits. |
| Fleet/partner substitution | owner authority, supplier cost privacy, calendar lock, retries, prepared contract | Partner API and fresh PostgreSQL integration passed today. Hosted supplier-allocation actions OPEN. |
| Inspection drafts | one per phase, repeated/concurrent preparation, no guessed actual readings, edited records preserved | Operations integration passed today; merged hosted existing linked drafts/validated records seen. |
| Departure/return | paper/digital proof, missing photo, reverse mileage/date, return before start, edit after validation | Operations/signature/paper integrations passed today; previous LIVE complete paper path. Fresh live original-paper contract path OPEN. |
| Handover/closure | unsigned contract, unvalidated inspection, unpaid rent/guarantee, failed store read, direct RPC | Existing hardened LOCAL/SQL and prior LIVE guard/complete path. Recheck final production ACL during launch setup, not assumed. |
| Remote contract | read-consent-draw, blank/invalid signature, expired/replaced token, stale digest, two tabs | Signature integration passed today, prior fictional LIVE. Guest isolation/mobile client-signature variants OPEN. |
| Paper contract | complete copy, attestation, wrong/stale draft, duplicate upload, immutable result | Paper integration passed today. Fresh hosted paper-original contract registration OPEN. |
| Extension | owner quote/approval, separate client acceptance, immutable original, rate/options, expired offer, overlap/retry | Real PostgreSQL/route integration passed today, prior LIVE digital extension. Concurrent return validation versus extension acceptance across two stores remains OPEN. |
| Partner extension / signed replacement | unsupported cases denied safely; staff know practical alternative | Explicitly blocked today. Product decision and documented procedure OPEN; not a promise these cases are supported. |
| Rental receipts/transfers | true received confirmation, pending not paid, partial/overpay, duplicate reference/retry, rejection | Existing LOCAL/SQL/LIVE. History truncation reproduced and fixed LOCAL: 1005 payments and adjustments survive server pages of200, including older pending actions and related names. Later-page failure returns503 rather than a partial history. Safety ceiling20000 is explicit; larger histories and other catalogs remain OPEN. |
| Refund/correction | request-authorize-execute, owner/staff split, rejection/cancel, immutable source, repeat execution | Refund PostgreSQL suite passed today; recent LIVE owner/Omar acceptance and post-merge checks pass. |
| Refund export | owner authorization and actual executor/time/proof preserved without technical secrets | Export allowlist omission found and fixed locally; new regression passes. Not deployed. |
| Guarantee retention/return | separate funds, full remaining return, pending transfer/deduction, evidence, duplicate return | Existing LOCAL/SQL and prior LIVE no-deduction return. Return-fee linkage and avoiding double settlement remain OPEN. User clarified this is a register of real-world actions: no automatic money movement and no invented owner-approval gate. |
| Return extra charges | validated inspection -> owner approve/reject -> staff verified collection -> invoice | Isolated operations/invoice atomic integrations passed today. Hosted with-fees path and guarantee coordination OPEN. |
| Invoices | closed rental, fee decisions, atomic unique numbering, failure rollback, repeat issue, immutable document | SQLite operations + fresh PostgreSQL invoice integrations passed. Hosted preparation prefilled fictional client/address and1440 total/1425 paid/15 remaining. No invoice issued or official number consumed. Hosted print/rounding still OPEN. |
| Maintenance | role-scoped block, booking overlap, failed calendar write, actual retry/reconciliation | New isolated actual-route/store recovery integration passed: saved dossier plus failed calendar is explicit; same revision-aware dossier retries without duplication; failed block deletion remains retryable. LIVE fictional zero-cost, nonblocking maintenance saved as completed and refreshed. Blocking hosted case not performed on shared fleet. |
| Incidents / private docs / expenses | correct role, parent IDs, bounded files, invalid dates/amounts, deletion/retention, escaped output | New isolated route/store tests passed receptionist incident lifecycle, stale revision409, wrong vehicle400, private-document403, finance/export403 and suspended403/guest401. LIVE fictional zero-amount incident created, closed and refreshed. Hosted private-file authorization remains OPEN. |
| Alerts / history / archive | role scope, action links, resolved disappear, paging, no private tokens | Refund LIVE checks done; archive continuation tested. Other large histories and complete reconciliation OPEN. |
| Recovery / deployment | backups restore, target/environment, compatible migrations, rollback preserves new activity | Fresh Supabase SQL recovery51 table counts verified before refund activation; separate Neon recovery branch retained. Full joint two-store recovery and runtime monitoring OPEN. |
| Production content | owner-approved contact details, hours, licence rule, terms match procedure | OPEN: historical licence/contact decisions previously deferred. Do not invent policy or label draft content final. |

## Verification performed in this audit turn

106 baseline tests passed. Eight isolated integration scripts passed: operations, signatures, paper contracts, partner API, partner PostgreSQL, extensions, invoice PostgreSQL, refund PostgreSQL. After fixes112 application/API tests passed. Public PHONE path reached review only; no new booking or WhatsApp message. Viewport reset after inspection. Final local webpack build passed compilation, TypeScript and33 generated pages. Initial build caught a new test-fixture header-union annotation, corrected before the successful build; no production defect claimed from that fixture error.

## Next priorities

1. Check return-fee/guarantee record reconciliation without inventing deductions or approval rules. Treat distinct recorded settlements carefully so totals do not double-count the same real-world action.
2. Finish local retry rollout review, then obtain fresh backup/preflight before any shared migration and preview acceptance. Nothing in this audit has activated that migration.
3. Extend history completeness review to remaining reservation/operations catalogs; payment and adjustment fixes are local and verified, not yet hosted.
4. Test/reconcile cross-store return/extension and maintenance failures; retain clear fail-closed outcomes and recoverable audit.
5. Finish named hosted role/client/private-document/with-fee cases on fictional records, then reconcile production policy and operational setup.

Passing this document's tested rows does not close OPEN rows. Keep old audit findings as historical context, but use this matrix for current remaining work rather than treating old pending statuses as current failures.

## Current pass evidence and limits

Focused regressions after the history/retry work:10 tests passed. New operations-recovery integration and public-booking-retry database integration passed. The concurrency script used two real PostgreSQL connections in isolated database `btm_public_retry_qa_7c265e104dc9416dacb2a3a158ec3487`; it created no hosted records. Browser retry screenshots are in workspace output/prelaunch-audit-20261015/public-retry-browser.png and public-retry-manual-{error,success}.png. These used the real current BookingPage with synthetic in-memory endpoints: they prove client behavior, not hosted persistence. Both browser/network retry and a separately clicked manual retry passed: two POSTs, one creation, identical key/reference, no payment. Current webpack production build passed compilation, TypeScript and33 generated pages. The existing Tailwind module-type warning is nonfatal; no package-mode change was made just to suppress it.

The retry key stays in component memory; a full reload clears it. Changed recognized form details create a new attempt. Existing client availability guards can still prevent recovery after a saved booking becomes unavailable; no full restart/resume promise is made. The server stores only a key/hash/booking mapping with service-only access. Neither this table nor its RPC creates payment records. Old clients without a key must reload after rollout. Missing retry schema fails closed503: apply and verify the additive migration before deploying the dependent API/client. Fresh backup and compatibility checks are required because all environments share Supabase. Do not export technical retry keys through the owner archive.

Anonymous hosted shell requests reached Vercel SSO, not the application's permission boundary; these checks remain OPEN. Deployment protection was not bypassed or disabled.

Retained fictional hosted records: incident8cb33aa7-d8b3-483a-89d8-29ae534d3ec0 (closed) and maintenance00a244bc-230e-46c9-b858-d2b6e12387f8 (completed, zero cost, no calendar block). TEST WEDN and existing official invoices were not modified. No automatic contact, real financial transaction or shared database migration was performed.

Owner audit history already has page cursors, but its reference-related ID lookup assumed a1001 response could detect overflow; a lower server cap invalidated that assumption. That lookup is fixed LOCAL with cursor reads and a fail-closed1000-record ceiling per related table. Actual-route regression passes:250 IDs under a100-row server cap are all included; later failure and1001 IDs return503 rather than incomplete history; receptionist remains403. This does not claim unlimited history or complete actor dropdowns.

Guarantee/return-fee reconciliation question is parked pending the user's answer: whether a retained guarantee amount used to settle a specific fee should explicitly link and clear that fee. No existing approval, automatic deduction or collection behavior was changed while waiting.

## Catalog continuation

Reproduced operation-catalog truncation:100 of1005 bookings returned under a100-row response cap. Fixed LOCAL operationsCatalog, main staff reservation/customer lists and staff booking-picker vehicle/customer reads with primary-key cursor paging. Existing display sorting, blocked-customer/active-vehicle selection and role gates are retained. Operations and main reservation lists now fetch payment movements separately rather than trusting an embedded array that could be truncated independently. Payment IDs/foreign keys used for grouping are not newly exposed in the operations catalog response. Any later-page failure or20000-row safety ceiling fails rather than presenting partial balances. These reads are not a transaction snapshot under concurrent edits; no stronger isolation claim is made.

New catalog regressions pass:1005 bookings/customers/vehicles remain present despite100-row server pages; all205 movements for an older booking contribute to the expected balance; demo movements remain separate in operations; older customers appear in staff selection while blocked entries remain excluded; later failures return503, inactive403 and guest401 remain intact. Actual operations-route recovery integration and operations-store integration passed after the change. The full local application suite now passes122 tests, TypeScript passes and the current webpack build passes with33 generated pages. Hosted acceptance of the updated catalogs is still required. Other legacy payment/fleet/team endpoints and actor dropdowns are not covered by these new completeness claims.
