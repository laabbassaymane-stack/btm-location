# Return / extension coordination — activated, sequential preview flow verified

The isolated defect was reproduced: the old extension service could check for a validated return, then accept an extension while the other store changed. The new migration and application change coordinate that boundary. On 2026-10-16 the user reported successful shared activation and all seven independent SELECT-only status flags true. The matching preview passed the sequential pending-proposal/refusal/cancel/same-return-retry/post-return-denial flow described below. Older return writers do not create the new intents; retirement remains a launch gate.

## Hosted acceptance — 16 October

Preview `btm-location-recette-jortyw9uf.vercel.app`; fictional TEST WORKFLOW / BTM-B8FB0D7083 only. User personally signed original contract, first extension, departure and return. No agent-created customer signature, paper attestation, contact or real money transfer.

- First extension signing moved return Nov13 -> Nov14 and rent1170 ->1560 while paid remained1170; separate fictional390 receipt required. Guarantee stayed3000, separate from rental.
- Departure digitally validated and immutable; normal guarded start succeeded after test receipts.
- Second unsigned extension proposed Nov14 -> Nov15, rent1560 ->1950, but booking remained unchanged.
- Return335bfb73-b5f6-4bea-9b86-cc5156c9bee3 rejected atversion4 with pending-extension message. Owner cancelled only that unsigned proposal; its old client link became non-signable, first signed extension preserved.
- User retried the same return without redraw/reload: savedversion5 at14:13, digitally validated and immutable. No second return created.
- New extension preview then refused: `Un retour est déjà validé. La prolongation est bloquée.` This UI path exercises the application guard, not an independent direct SQL attempt to bypass it.
- Fictional rental closed normally. Rental1560 paid1560/balance0; guarantee3000 explicitly simulated returned, held0, no retention. No invoice issued or official invoice number consumed. TEST WEDN not edited.

Hosted simultaneous sessions, injected network/private-write failures, direct SQL guard bypass attempts and independent fence-row/audit count checks were NOT performed. Independent PostgreSQL locking and fault injection remain local test evidence only. Signature-consent placement confused the user; post-save refresh stalled once and reload recovered the saved draft without resubmission. These usability/recovery follow-ups remain open; do not call the whole site launch-ready.

## Current checkpoint

- Fresh SQL export `btm-pre-launchfixes-20261016-114455Z` restored locally to `btm_restore_qa_c04e35d63ded4a3a87831ea7674502a9`; all 52 exported table counts matched.
- Exact activation/status and injected rollback rehearsals passed on separate clones of that fresh restore.
- Shared activation result supplied by the user: `applied_and_verified`; all seven independent status flags true. This is user-supplied dashboard evidence, not a direct agent query.
- Uploaded-object recovery, joint Neon recovery and older-preview write retirement remain separate gates. No production promotion is implied.

## Protocol

1. Normal inspection checks (actor, phase/status, signature or paper confirmation, vehicle photo, client identity, departure order/mileage) run first.
2. The private store CAS-freezes that exact return revision with `immutable=2`. Normal draft edits, file changes and deletion require `immutable=0`, so cannot remove the retryable source while the remote request is in flight. This is pending validation, not a validated inspection.
3. `reserve_rental_return` validates the active staff actor, locks the Supabase reservation, and compares current vehicle, pickup/return dates and total against the catalog reviewed by staff. An active unsigned extension must be cancelled by the owner before return validation.
4. A non-expiring return intent is recorded once. Extension creation/signing and reservation-period/price changes are guarded under the same reservation lock. Existing signed extension retries remain archive reads.
5. The existing private transaction saves the immutable validated inspection, copy and audit. Failures preserve the pending source/intent for the same-dossier retry. No timeout unlock, fake successful validation, payment or automatic extension cancellation is introduced.

A pending source is deliberately not editable/deletable as an ordinary draft. If a business precondition fails, resolve it and retry validation on the same dossier. Exceptional abandonment/correction of a pending source needs a reviewed reconciliation procedure; no destructive unlock endpoint is provided. Do not claim this operational edge case is fully solved by automatic lease expiry.

## Verification

- 129 application tests and TypeScript pass; local production webpack build passes with33 generated pages (existing nonfatal Tailwind module-type warning).
- Extension integration includes actual application client route and actual SQL migration plus actual private operation saves. Both SQLite and separate PostgreSQL/PGlite private-store branches pass.
- Missing coordination/migration fails closed; lost remote response retains one intent; private transaction failure leaves no validated record; protected source cannot be deleted/uploaded over; same-source retry/concurrent finalization produces one winner.
- Two independent local Docker PostgreSQL connections test both orders: return-first blocks new extension; extension-sign-first makes stale return reject after waiting on the shared row lock.
- Exact activation package rehearsed against clones of the verified restored backup. Existing public function definitions unchanged; all7 independent status checks pass. A duplicate activation is refused. Injected failure rolls back DDL and history together.
- No hosted acceptance, shared activation or deployment is implied by local evidence. Older deployments do not reserve new return intents; retire their write paths before treating the live rollout as coordinated.

## Activation order

1. Preserve a current recovery checkpoint and inspect the shared project before mutation. Earlier verified SQL backup remains retained; do not label it a fresh backup of later activity. Neon recovery is separate. Never silently drop this gate because CLI credentials are unavailable.
2. Use the normal authenticated Supabase dashboard SQL Editor for `btm-location`, project `anjrgkoysmaifbizqyhi`. An API token is not required for that interface. The in-app browser currently needs normal sign-in; the user's usual browser may already be signed in. Do not ask the user to retrieve the previously hidden temporary token again.
3. Generate the package with `node scripts/prepare-return-coordination.mjs`. Output is workspace `output/return-coordination-activation/{activate.sql,status.sql,manifest.json}`. Generation makes no network/database request.
4. Only after checkpoint/preflight approval, run `activate.sql` once in the correct SQL Editor. It checks the reviewed existing extension source, retry prerequisite, absent new objects/history, then installs and verifies atomically. No existing business-record DML is included. If the response is interrupted, do not rerun; run SELECT-only `status.sql` first.
5. Run `status.sql` independently: all7 flags must be true. No business RPC is invoked by status.
6. Only then push/deploy the dependent app, verify the preview with fictional fixtures, and prevent writes through older previews. No production merge/promotion is authorized by this local change.

Do not drop the coordination table/guards after intents have been recorded; that can reopen returned rentals. Preserve new activity and use forward reconciliation. All local rehearsal databases are uniquely named and retained, not removed automatically.
