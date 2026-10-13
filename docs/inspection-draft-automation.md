# Inspection draft preparation

Staff opens Départs et retours -> same-origin authenticated PUT prepareInspections -> authoritative reservation catalogue -> missing draft slots inserted transactionally with creation audit -> UI lists linked drafts. GET requests remain read-only. Both owner and receptionist can prepare inspections under the existing permission boundary.

This is on-demand automatic preparation when the operational screen opens, not a background job or a second database write attached to reservation confirmation. It avoids making a successfully confirmed reservation look failed if the separate operations store is temporarily unavailable. The screen reports preparation errors and can retry safely.

One departure and one return draft are prepared per confirmed/ongoing reservation. Existing drafts, validated records and their files are not rewritten. Requested, cancelled and completed reservations are not backfilled. Unique slots prevent concurrent duplication. Staff edits retain revision protection; an existing inspection cannot be reassigned to a different reservation/phase.

Only known planning data is filled: reservation, phase, client name and actual allocated vehicle. Planned dates are labelled as planned; the actual observation date, kilometres, fuel, damage observations and all fees stay blank. No photos, client consent, signatures, validation, handover, payment or guarantee movements are generated. Existing inspection-signing UI remains unchanged pending a separately agreed client-facing inspection procedure.

Departure/return reminders now target the matching existing draft. Other duplication review: contract prefill, completed-rental invoice drafts, invoice numbering, fee approval follow-up and linked extra-payment history already exist and are preserved; no automatic legal attestation, invoice issuance, WhatsApp delivery or money receipt is added.

Verification: 84 application tests pass; the isolated SQLite operations suite passes, including simultaneous preparation, creation audits, preservation of staff edits and validation gates. Production webpack build and TypeScript pass. Targeted component lint has no errors. Browser checks on the real React screen with synthetic API responses confirm automatic listing, planned-vs-actual labels, blank observed values, locked reservation/phase and browser rejection of empty required observations. The local fixture is not evidence of hosted PostgreSQL behaviour: deployed Preview and database acceptance remain required before merging. No hosted data was modified during implementation.
