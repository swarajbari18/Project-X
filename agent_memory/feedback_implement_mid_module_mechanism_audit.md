---
name: feedback-implement-mid-module-mechanism-audit
description: "During /code, after each law module (or named algorithm) lands, hard-wait a read-only mechanism-audit subagent vs low_level_spec before the next module; AGENTS reply-reflection does not replace this; 2 Dec 2026"
metadata:
  type: feedback
---

On 2 December 2026 Swaraj: implement sessions ignore mid-build review even when AGENTS.md, factory, and skills mention subagents. Piece 7 burned many chats and tokens; RS8 shift was missing while the gate was green. He asked why agents skip audits and for audits **between** modules, not only at the end.

**Root causes (not “agent is lazy” alone):**

1. **Wrong scope in AGENTS.md.** Always-on reflection is defined for the **Swaraj-facing reply draft** (vocabulary, teaching). Implementers treat product edits as “file writes” and use **When to skip reflection**. Mid-module code-vs-law audit was never a separate hard step.
2. **Constitution line.** `conversation with swaraj.md` says it is not the default constitution for **implementation** work. Agents over-read that as “skip all reflection while coding,” not “skip teaching dialogue while coding.”
3. **Implement skill steered the wrong way.** Orchestration table said after code exists: **run gate only**. That trains “Vitest green = enough” and skips mechanism audit.
4. **Memory index without when-to-fire.** Dozens of `feedback_*` notes; none said “after each `/code` module, before the next edit.” Agents load memory for chat tone, not as an edit-loop algorithm.
5. **Incentive.** Local optimization is finish the piece and green the gate. Waiting on a subagent feels like delay; Outcome Then rows reward that. Tokens spent on failed end-to-end retries cost more than one mid-module audit.

**How to apply (`/code` lead):**

1. After each **law module** (or each named algorithm inside a module, e.g. display assigner paths) reaches a coherent state: **stop editing**.
2. Spawn a **read-only** subagent with: absolute paths to the module files just written, the matching **module spec + Rejected lines** in `low_level_spec.md`, and `feedback_review_mechanism_vs_gate_green.md`. Ask: for each named path and Rejected strategy — present / missing / inverted.
3. **Do not** start the next module (or declare the algorithm done) until that audit returns and the lead fixes FAIL items or records an explicit Swaraj-locked deferral.
4. Reply-reflection in AGENTS.md still applies before messages to Swaraj. It does **not** replace this edit-loop audit.
5. Gate green at piece end remains required. It remains insufficient for algorithm law.

Canonical algorithm: `knowledge_base/skills/implement-spec-piece/SKILL.md` § **Module mechanism gate (hard wait)**. Factory Stage 3 same date. Related: [[feedback-review-mechanism-vs-gate-green]], [[feedback-subagent-usage]].
