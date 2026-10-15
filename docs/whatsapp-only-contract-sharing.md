# WhatsApp-only contract sharing

Follow-up to the merged signature fixes: remove the staff-facing in-agency signing shortcut and instructions to turn the staff screen toward the client. The agency agrees timing with the client; staff reviews the saved contract, then opens a prepared WhatsApp message and explicitly sends it to the verified recipient. The client reads, consents and signs on their own device.

Opening WhatsApp is not evidence of delivery or signature. No delivery status, automatic send, email, tablet requirement or notification service is introduced. The reviewed copy-link fallback is preserved for manual transmission to the client.

Only the staff sharing component changes. The readiness endpoint, owner/receptionist permissions, client consent and signature submission, signed-document lock, PDF generation, financial records and departure/return workflow are unchanged. Automatic inspection drafts are deferred to a separate agreed change, not included here.

Regression coverage checks removal of the direct signing shortcut and preservation of sharing safeguards, alongside the existing client-signing and readiness tests. A new deployed Preview still needs its visual acceptance check before merging.
