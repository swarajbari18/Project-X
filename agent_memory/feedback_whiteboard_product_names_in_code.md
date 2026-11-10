---
name: feedback-whiteboard-product-names-in-code
description: "Product naming is decided in source code; the whiteboard shows what the code recorded, not a separate UI dictionary of shortened labels"
metadata:
  type: feedback
---

Swaraj, 12 November 2026, on WB14 and the visual design conversation: "product name" means names in the **code** — variables and functions say what they are for (`status_for_what_purpose`, not bare `status`; a class is `SituationRegistrar`, not ambiguous `Situation` or `Register`). The whiteboard prettifies **layout**, not **names** or **payloads**. It shows what the run store and code actually sent, so he can search the repo one-to-one.

**What was wrong:** an agent read plan rule WB14 ("Product words come first, with the code name beneath them") as a **screen-layer trick** — friendly block title on top, technical name underneath. That is not what he meant.

**How to apply:**
- Teach and design naming with [[feedback-product-names]] at code and plan level.
- For the whiteboard visual spec: display identifiers and data from the log as recorded; typography and grouping carry clarity, not renamed components.
- If the visual section needs words for WB14, they must match this ruling, not the UI-alias reading.

Related: [[feedback-product-names]], [[feedback-product-engineering-not-software]], [[project-plan-1-conversation]].
