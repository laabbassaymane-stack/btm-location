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
| Lost public submission response | pending request may have been saved before connection loss; retry must not confuse client/staff | OPEN: no persistent client request identity found in public API; investigate/resolve duplicate pending requests before acceptance. Current submit lock only prevents simultaneous local clicks. |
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
| Rental receipts/transfers | true received confirmation, pending not paid, partial/overpay, duplicate reference/retry, rejection | Existing LOCAL/SQL/LIVE. Payment histories above1000 rows OPEN (current history API limit). |
| Refund/correction | request-authorize-execute, owner/staff split, rejection/cancel, immutable source, repeat execution | Refund PostgreSQL suite passed today; recent LIVE owner/Omar acceptance and post-merge checks pass. |
| Refund export | owner authorization and actual executor/time/proof preserved without technical secrets | Export allowlist omission found and fixed locally; new regression passes. Not deployed. |
| Guarantee retention/return | separate funds, full remaining return, pending transfer/deduction, owner evidence, duplicate return | Existing LOCAL/SQL and prior LIVE no-deduction return. Return-fee decision linkage and avoiding double settlement remain OPEN. Asked user whether owner must review extra charges before guarantee release. No new automatic deduction assumed. |
| Return extra charges | validated inspection -> owner approve/reject -> staff verified collection -> invoice | Isolated operations/invoice atomic integrations passed today. Hosted with-fees path and guarantee coordination OPEN. |
| Invoices | closed rental, fee decisions, atomic unique numbering, failure rollback, repeat issue, immutable document | SQLite operations + fresh PostgreSQL invoice integrations passed today. Hosted issue/print/rounding/partial balance review OPEN. |
| Maintenance | role-scoped block, booking overlap, failed calendar write, actual retry/reconciliation | Existing local guards. Cross-store partial save recovery is OPEN; saved note must not imply calendar block succeeded. |
| Incidents / private docs / expenses | correct role, parent IDs, bounded files, invalid dates/amounts, deletion/retention, escaped output | Existing isolated validation and role evidence. Hosted/mixed workflow/error paths OPEN. |
| Alerts / history / archive | role scope, action links, resolved disappear, paging, no private tokens | Refund LIVE checks done; archive continuation tested. Other large histories and complete reconciliation OPEN. |
| Recovery / deployment | backups restore, target/environment, compatible migrations, rollback preserves new activity | Fresh Supabase SQL recovery51 table counts verified before refund activation; separate Neon recovery branch retained. Full joint two-store recovery and runtime monitoring OPEN. |
| Production content | owner-approved contact details, hours, licence rule, terms match procedure | OPEN: historical licence/contact decisions previously deferred. Do not invent policy or label draft content final. |

## Verification performed in this audit turn

106 baseline tests passed. Eight isolated integration scripts passed: operations, signatures, paper contracts, partner API, partner PostgreSQL, extensions, invoice PostgreSQL, refund PostgreSQL. After fixes112 application/API tests passed. Public PHONE path reached review only; no new booking or WhatsApp message. Viewport reset after inspection. Final local webpack build passed compilation, TypeScript and33 generated pages. Initial build caught a new test-fixture header-union annotation, corrected before the successful build; no production defect claimed from that fixture error.

## Next priorities

1. Confirm guarantee-release policy, then reproduce the corresponding return-fee failure in an isolated scenario. Treat return fees and guarantee deductions as distinct recorded decisions, never charge twice.
2. Resolve public lost-response/retry identity and prove retry behavior at API plus transaction boundaries.
3. Make payment/request history completeness explicit beyond1000 rows; no hidden pending action or wrong available balance.
4. Test/reconcile cross-store return/extension and maintenance failures; retain clear fail-closed outcomes and recoverable audit.
5. Finish named hosted role/client/private-document/with-fee cases on fictional records, then reconcile production policy and operational setup.

Passing this document's tested rows does not close OPEN rows. Keep old audit findings as historical context, but use this matrix for current remaining work rather than treating old pending statuses as current failures.
