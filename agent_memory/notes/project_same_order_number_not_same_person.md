---
name: project-same-order-number-not-same-person
description: Order number ≠ person; registrar lists situations under a number before save-done; identity/visibility outside registrar Spec; Fix 1–3 locked 11 Dec 2026
type: project
applies_to:
- lead
- reviewer
- builder
taught_by: Swaraj Bari, 2026-12-11
status: active
---

**Product law file:** `knowledge_base/implementation_specs/situation_registrar/same_order_number_not_same_person.md` — read that for the three questions, four stories, contact-merge reading, and registrar boundary.

**Registrar Spec locks (versions+notices `low_level_spec.md`):** (1) change-kind → hearer map; (2) write fields `causer_person_id` and `numbers_first_recorded`; (3) N11 / register append semantics — this situation listed under the number before save-done; append even if the number already lists others. Same-number dual situations are often correct; not a registrar redesign hole.

**How to apply:** On registrar Spec, piece, or audit threads, open the product law file above; do not treat “two situations share 8830” as forced merge. Deny/verify message depth stays outside the registrar save path.
