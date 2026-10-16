# Release candidate — 16 October 2026

Not yet approved for public production. This is a finite handover checklist, not a claim of zero bugs or a demand to repeat all historical tests.

## Completed evidence retained

- Shared booking-retry and return-coordination migrations activated with independent user-supplied SQL status checks.
- Fresh Supabase SQL export restored into an isolated database, all52 exported table counts matching. This is not joint Neon/object recovery.
- Preview jortyw9uf: fictional original contract and extension signed by user, separate payment ledgers, validated departure, guarded rental start, unsigned second proposal blocking return, owner cancellation, same-return retry, immutable return, subsequent extension refusal, normal closure and simulated guarantee restitution. No actual money/contact, forged signature, invoice numbering or TEST WEDN edit.
- Earlier hosted owner/Omar access, archive, fee/retention and invoice-preview evidence remains recorded in the scenario matrix. Do not restart unchanged cases.

## Current code-only usability fixes

- Digital inspection confirmation moved below signature. It cannot be checked before a drawing exists; validation cannot submit without drawing plus confirmation. Redrawing/changing observations still invalidates consent.
- Messages rendered beside the save control, rather than only above the workspace.
- Existing operations requests now have a30s deadline covering headers and response body, safe network/invalid-response wording, cancellation cleanup and no automatic mutation retry.
- Save acknowledgment updates the stored revision/list immediately. A later refresh failure preserves success and explicitly requests a read refresh rather than another save. Synchronous save guard rejects duplicate in-flight submission.
- Seven new request/recovery regressions and two conditions-summary checks pass;138 application tests pass, TypeScript and33-page webpack production build pass. Existing nonfatal Tailwind module-type warning remains.
- Actual OperationsPage browser fixture (localhost, no hosted dependencies;250ms accelerated deadline): confirmed save plus hung refresh retained version2, showed saved+refresh warning and released controls; lost write response showed uncertainty, reread same record, never replayed write. Server counters exactly1 write per scenario. Signature-after-confirmation order and redraw reset tested with a synthetic line ONLY on localhost.
- Hosted acceptance of this updated UI is still required on the next preview. No new SQL or backup required for these code changes.
- Local built `/conditions` page visually checked in FR/EN/AR: French clauses remain LTR in Arabic layout, localized introductions identify the summary language, and opening hours remain the requested agency-confirmation wording. Privacy/legal approval remains separate. React quality review found no new effects, remote requests, HTML injection or secret-bearing imports in these public content changes.

## Public-release gates still open

1. New preview: quick affected-screen acceptance; then final release commit/environment and owner/receptionist/client smoke checks. Retire older preview write paths before treating all active writers as return-coordinated.
2. Public content: owner confirms the supplied paper contract is the actual agency contract. New code replaces `/conditions` placeholder with a clearly labelled French summary of that source, retaining the separately confirmed two-year licence rule and current contract excess/extension wording. EN/AR introductions explicitly identify the French-language summary, not a verified legal translation. No invented cancellation schedule, age threshold or monetary policy; no signed archives or shared CMS modified. Owner explicitly requests keeping “Horaires à confirmer avec l’agence.” unchanged. Remaining identity/privacy pages are not approved by this conditions change and need review against supplied information before publication.
3. Operational handover: scheduled recovery/monitoring for both stores and uploaded files; current SQL backup/Neon branch are not a tested joint recovery plan. Revoke the temporary backup token after its use; never store it in the repo/chat.
4. Test/live data separation: do not deliver fictional receipts as real revenue or erase immutable signed archives without an explicit reviewed plan. Fictional fixture is closed with zero balance/guarantee held but retained in audit.
5. Define the supported launch scope from existing matrix: official invoice setup/issuance/print, hosted blocking-maintenance/partner variants and suspended/expired role variants still have evidence limits. Unsupported partner extension/signed replacement and exceptional pending-return correction require an explicit safe procedure; not blanket claims of support.

No production merge/promotion performed. Prior local concurrency and injected failures are not relabelled hosted concurrency proof. Owner-supplied business details and final release routing are external inputs, not code defects to guess around.
