# Approved signed-rental extension workflow

Approved by the user on 14 October 2026. Implemented and tested locally; not yet activated on the hosted preview.

1. The client requests additional days through the real agency interaction, usually by phone or WhatsApp.
2. Staff starts from the existing rental. Reuse the client, actual vehicle, current return time and original daily rate. Do not ask staff to retype known data.
3. Check availability for the additional period. The owner reviews and approves the added days and extra rental amount. Approval alone must not change the active return date or declare money received.
4. Prepare a short, separate extension document referencing the original signed contract. Show the old/new return time, extra days, price, extra amount and resulting rental total. Preserve the original contract and its signatures exactly.
5. If remote, staff opens a prepared WhatsApp message and sends it manually to the client. The client reads, consents and signs on their own phone. No email, automatic message, or staff-computer signing shortcut.
6. If physically present, print the extension; the client signs with a pen. Staff registers the complete signed copy with an explicit attestation, using the same practical pattern as paper contracts.
7. Only after accepting the new signature/copy, recheck availability and the current rental, then update the return time and rental total together. Store the separate signed extension and audit who approved/recorded it. Retry must not apply the extra amount twice.
8. Any extra payment is collected and verified through the existing rental ledger. A signature does not mean paid; a pending transfer is not verified payment. Never mix the guarantee with extra rental charges.

## Required safeguards

- An unsigned, cancelled or expired proposal does not extend the rental.
- Concurrent requests cannot double-apply an extension or overbook the vehicle.
- Preserve changed payments and notes; stale date/vehicle/price proposals need fresh review.
- Keep already-edited/validated inspections intact. Refresh only untouched planned return drafts, not actual readings or signatures.
- Owner approval and client acceptance are different actions, with separate evidence.
- Completed/cancelled rentals are not extended. A vehicle change is a separate workflow, not disguised as additional days.
- Outside-partner cars require checking their authorization period and agency agreement; fleet availability alone is not sufficient.
- The client sees their extension, not supplier costs or internal owner notes.

## Implementation and local evidence

- Owner calculates/reviews a quote before explicit approval. The reviewed price is bound to the rental's frozen data; changes require recalculation.
- Approval creates a 24-hour offer (or until the original return if sooner), protecting the extra period with the existing one-per-booking hold. No rental date/amount changes yet.
- The separate Supabase extension record includes the original signed document ID/hash and the approved client/vehicle/dates/prices. Only the service role can call its mutation function; active owner/staff roles are rechecked in SQL.
- Client reads, consents and draws a new signature through the personal WhatsApp link. At the agency, staff prints the short HTML document, receives a pen signature and records the complete PDF/JPEG/PNG copy plus attestation. No staff-device signing shortcut, email or automatic message.
- Signature/copy archival and rental amount/date application are one PostgreSQL transaction. Receipt ledger and guarantee are unchanged; lost-response retries do not apply the extension twice.
- Added days keep the original daily rate and daily-option prices. Once-per-rental options are not charged twice; original discounts are preserved rather than recalculated. Extension length is 1–30 whole days, total rental maximum 90 days.
- Original signed contracts remain unchanged. Current pricing/option quantities follow the extension; the separate extension remains available for printing, and paper copies for download.
- Owner administrative export includes safe extension metadata, not tokens, signature images or copy bytes.
- Untouched return planning refreshes on the inspection preparation/list path. Staff edits, actual readings, files, signatures and validated inspections are never overwritten. Repeated system-only planning updates remain supported.
- Staff form refreshes applied extensions on returning focus; paper registration updates the reservation list immediately without resetting unsaved notes when only amounts change.
- Real disposable PostgreSQL plus actual server/helper routes tested both signature methods, additional extensions, daily options, immutable originals, no invented payments, retries, stale prices, expired/cancelled offers, unavailable cars, inactive owner, licence coverage, private responses and copy integrity.
- Browser presentation fixture verified owner quote/disabled approval, receptionist lack of approval control, required paper copy/attestation, read/consent stages, and blank-signature blocking. Fixture submissions were disabled. This is not a hosted end-to-end success claim.

## Remaining release boundaries

- Hosted schema migrations, new preview deployment and live client/owner/receptionist scenario checks remain required.
- Outside-partner cars stay explicitly blocked because the supplier authorization period cannot be safely extended using fleet availability alone. Post-signature vehicle replacement remains a separate unresolved workflow.
- Rental/extension data are transactional within Supabase, but inspections and original contracts remain in the separate document store. The server blocks already-validated returns before accepting an extension; there is no cross-database atomicity claim for simultaneous return validation and extension acceptance. Verify/treat this concurrency boundary before unconditional launch approval.
- Printing uses an HTML document (browser Print / Save as PDF), not a regenerated original contract PDF. Paper-copy downloads return the actual uploaded signed PDF.
- No signed original was rewritten and no existing demo booking was altered by these local tests.
