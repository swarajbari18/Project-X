---
name: feedback-review-visual-code-vs-screen-law
description: "Stage 4 for screen pieces must audit product HTML/CSS/renderers against screen law and part-14 screen_tries; eye checklist for Swaraj; logic-first implement OK; gate/mechanism alone must not Accept look"
metadata:
  type: feedback
---

On 2 December 2026, after workbench spec 01 piece 8: gate and mechanism-facing review could look Accept-with-caveats while the whiteboard product was empty shells and `textContent` stubs. The low-level spec already locked **The screens: what they do** and part **14** (`screen_tries/` pictures). Swaraj’s gripe: Stage 4 should have caught the Visual miss in **code**. First implement may focus on logic; Stage 4 must still run a **Visual code audit**. Only he can judge the live page by eye — the review must **call out** that checklist, not pretend to Accept it.

**How to apply — Stage 4 / consultant review:** When the piece owns screens, translation fidelity = gate floor + **mechanism audit** + **Visual code audit**. Open screen law + only part-14-named tries; open product shell/CSS/painters; score each locked surface present / missing / inverted in **code structure**. Stub one-line painters vs structured screen law → translation **FAIL** for look. End with an **eye pass** list for Swaraj. No Playwright as plan-1 Visual Accept. Factory: `software_factory_with_coding_agents.md` Stage 4 **Visual code audit**. Related: [[feedback-review-mechanism-vs-gate-green]], [[feedback-no-playwright]], [[feedback-he-has-read-nothing]].

**How to apply — implement (`/code`):** Logic-first is allowed. Do not treat Visual as optional forever. When Swaraj starts a Visual pass, part-14 tries are pictures for product CSS/DOM (words win). Mid-module mechanism audits stay for algorithms; they do not replace Stage 4 Visual.

**How to apply — consultant `/code` paste (screen pieces):** The paste must attach part-14-named try paths and require a **per-try side-by-side matrix** in the checkpoint: try file + locked slice → try selectors/regions → product painter/CSS → **present / missing / inverted**. **Forbidden as Visual progress:** gate green alone; “map has boxes” / “I/O dots visible” / “row exists” without that matrix; a single merged “checkpoint PASS.” Existence-only browser look-fors are a **structural FAIL** for Visual. Separate lines required: Gate | Mechanism | Visual code (matrix) | Browser world (try vs live) | Eye list for Swaraj (agent does not Accept eye).

**How to apply — consultant handoff / templates:** Piece consultant and Stage 4 pastes must @ this note and the factory Stage 4 Visual section whenever the piece owns screens. Do not leave the agent to “find” screen_tries without an attached path and part-14 table.
