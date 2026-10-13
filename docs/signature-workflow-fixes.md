# Signature workflow and login fixes — 13 October 2026

Base: deployed client redesign merge `e18e44e3db8f003cc15547b50f7e4ceb60efea67`.
Branch: `codex/signature-workflow-fixes`.

## Implemented

- Consent step cannot enter signing until explicit consent, complete details and idle request state. Guard in both click handler and disabled button. Final signing guards, drawing consent resets, signature payload, hash and server signing validation remain intact.
- Four driver licence date fields use native date controls, accepting existing French/ISO dates for display and visibly flagging unparseable saved dates. Stored data is not silently rewritten.
- Owner-only actions: verify saved contract, attest identity/data review, then WhatsApp sharing or signing at the agency. Missing data, non-confirmed reservation, signed contract or disabled agency signature are rejected by the new server readiness gate. Receptionists retain signed-contract read-only access.
- WhatsApp opens a prepared message containing the personal link. Staff selects the verified client and presses Send. No guessed phone number, email service, background send, delivery confirmation or new account integration. Copy link retained only as an alternative. Links use no-referrer and noopener/noreferrer.
- Editing details clears the review approval and links; unsaved changes block re-verification until saved. Late readiness responses cannot restore cleared links.
- Management HTTP requests have a 15-second bound covering response headers and JSON body; no automatic mutation retry. Timeout/transport session errors now show Retry instead of endless loading or silent redirect. Successful login uses its authenticated response and a fresh navigation rather than waiting on a redundant session request. Stale session reads cannot overwrite the accepted login.
- Login card headings and labels explicitly use dark text on the white card. Chrome-profile-specific font corruption is not claimed fixed; Incognito rendered correctly.

## Verification

- 78 application tests passed, including server readiness restrictions, consent predicate, date parsing and bounded requests.
- Production webpack build / TypeScript passed.
- Targeted component lint: zero errors, two pre-existing unused-type warnings in admin-views.tsx.
- Browser checks on the actual React components with synthetic context/API fixtures: unchecked consent disabled/no progression; checked consent enables signing; empty ink disabled; changing signer name resets consent; owner review gate; correct WhatsApp and in-agency hrefs (not opened/sent); native licence date fields; edit invalidation and unsaved-change block; receptionist no new preparation/sharing permissions; login label colour #18181b verified.
- Existing byte-preservation tests for public signature API, signed data, consent text, receipt logic and drawing remain passing. No changes to PDF template, business rules, licence seniority policy, Supabase migrations or financial calculations.

## Limits / next step

Synthetic fixture server blocks POST/PUT; no real signature, external message or agency write was performed. Test data TEST WORKFLOW and TEST WEDN remain untouched. Full live login navigation, saved-draft sharing and real-device WhatsApp opening must be retested on a Preview of this commit. No claim of full end-to-end production verification, actual message delivery or post-signature push notifications.

The 1-year PDF vs 2-year app licence rule and differing printed agency contacts are intentionally unchanged, as requested, and remain delivery decisions. Security/finance PR #23 remains separate. Changes are local only; no push, merge, deployment or remote migration.

React/auth guidance influenced bounded loading, stale-response handling, owner authorization and explicit review/consent gating. Verification used the existing dependencies through a junction; clean CI installation remains a separate release check.
