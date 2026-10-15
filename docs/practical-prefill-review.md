# Practical prefill review

Scope: remove repeated data entry and unnecessary dossier selection, not staff judgment.

New small changes:
- Rental-payment deep links select the linked reservation once after data loads. Restored/uncertain payment attempts and user-entered drafts are never replaced. Choosing a different reservation suggests the remaining collectible amount excluding pending transfers, clears unrelated references/notes and resets confirmation. Amount remains editable for partial payment.
- Guarantee receipt starts with the remaining required amount excluding verified and pending collections. Partial receipts remain editable; methods, references, reasons and verification remain manual. Restitution already reuses the held balance; deductions are deliberately not prefilled.
- Reservation-linked expenses reuse the fleet vehicle. An outside allocation leaves the fleet vehicle blank rather than attributing costs to the car that was freed.
- Owner-only unsigned-contract preparation fills blank first-driver identity/address/licence fields from the latest signed contract belonging to the same customer ID. Saved nonblank values win. Vehicle, partner fields, second driver, inspection observations, payments and document-verification checkboxes are never copied. The source reference is shown and reused values must be reviewed and saved before sharing. Optional history failure shows a warning and retains the normal manual preparation path. Signed contracts are not changed.

Already handled and preserved: existing-customer booking contact details; booking duration/quote/options; current vehicle/partner assignment defaults; automatic departure/return drafts; incident driver/vehicle linkage and partner periods on reservation selection; invoice draft/settings/numbering and source amounts; return-fee decision/collection linkage and read-only payment history; receipt generation; paper/digital signed-document lock.

Intentionally manual: new incident/maintenance/expense creation (the event is not known merely because a rental exists), actual observation date/mileage/fuel/damage, costs incurred, bank/terminal references, reasons, original-document verification and retention date, charge decisions, client consent and real money received/returned. No default amount is evidence that money moved. Legacy numbered advance/payment fields in the paper template are not guessed from a net aggregate across several payments.

Hosted Preview acceptance is pending. No hosted records are altered by this local implementation.

Local verification: 91 application tests, production build/TypeScript, targeted React component lint and isolated operations/electronic-signature/paper-registration integrations pass. The browser fixture uses the real payment/guarantee components with synthetic data and blocks writes: rental deep-link selection and 670 DH suggestion (1170 - 200 paid - 300 pending) verified; guarantee suggestion 1500 DH (3000 - 500 verified - 1000 pending) verified; partial amounts 100/200 remain editable, changing payment mode preserves the partial amount and all confirmation checkboxes stay unchecked. Historical-driver source matching, allowlist, non-overwrite and optional-failure fallback are covered by automated tests; returning-client Preview acceptance remains pending.
