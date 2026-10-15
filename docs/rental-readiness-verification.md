# Rental readiness audit

Hosted preview rcp2g7940 accepted TEST WORKFLOW / BTM-3B089E384D as En location while its departure inspection remained Brouillon. The fictional booking is now active; no financial or signature action was submitted, no forced database rollback, and TEST WEDN is untouched.

Application status-route safeguards added:
- Confirmed → in progress: require a signed electronic or registered paper contract and a validated departure inspection with explicit client approval and signature.
- In progress → completed: require a validated return inspection.
- Failed readiness-store or reservation reads block status changes, never fail open.
- Existing database rent, guarantee, availability and transition checks remain in force.
- Notes, cancellation, confirmation and repeated statuses retain existing behavior. Existing active rentals are not silently rolled back.

Validated inspections are immutable in the operation store and already require observations, photo attachment, client approval and signature before validation. Readiness uses these existing rules rather than adding a second inspection format.

## Evidence and limits

Regression tests exercise the actual bundled status route with isolated session/store dependencies: missing contract/departure/return prevents the RPC, authorized ready receptionist succeeds, inaccessible booking and unauthenticated/inactive staff fail, read failures block mutation, ordinary notes and statuses remain usable.

This is an application API guard across Supabase reservations and the separate operations/contract store. It is NOT a new atomic Supabase database constraint. Direct authenticated Supabase RPC access remains a separate hardening concern: database functions cannot read the other store. Before production, verify/restrict every alternate reservation-write path or implement a reviewed server-owned evidence bridge and database guard. Do not claim direct database bypass protection from these application tests.

Still pending live: new deployment regression, receptionist session, full fresh paper registration, repeat-customer history reuse, return/closure and guarantee restitution. Production policy decisions previously deferred (licence duration text and agency contact consistency) remain unresolved. No production release approval follows from this audit.
