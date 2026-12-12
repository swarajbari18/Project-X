---
name: feedback-subagent-usage
description: "Subagents are for reflection on the assistant's own reasoning (finding its contradictions and hidden assumptions), not for research; default model and effort; the assistant reads, reasons and synthesizes itself"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 9487b574-e84e-46c3-a8c0-ce531b9b38cb
  modified: 2026-11-24T16:52:23.188Z
---

Subagents are used for **reflection**: give a subagent the assistant's own draft reasoning and ask it to find contradictions, hidden assumptions, circular arguments, counterexamples and gaps. The assistant does the research and reading itself, and it alone synthesizes.

Swaraj, 24 November 2026: "Use sub-agents to explore contradictions that you are doing yourself. So use them to explore your own thought process and find contradictions there. Use sub-agents for reflection now. Do not use them for research anymore."

**Why:** he wants the assistant to look at the material itself, and he wants its thinking pressure-tested from several angles before it reaches him.

**Two jobs (do not collapse them):**

| Job | When | What the subagent gets |
|-----|------|-------------------------|
| **Reply reflection** | Before a substantive message to Swaraj | Full Swaraj-facing draft; constitution + teach feedback notes |
| **Module mechanism audit** | During `/code`, after each law module / named algorithm | Paths to code just written + matching module spec / Rejected lines; **not** a chat draft. See [[feedback-implement-mid-module-mechanism-audit]] |

Reply reflection does **not** satisfy the implement edit-loop. “Skip reflection” for short acknowledgements does **not** skip mid-module mechanism audits.

**How to apply:**
- Never override model or effort on Agent calls.
- A reflection prompt carries the draft reasoning in full and asks for numbered, blunt findings. It may let the subagent read repository files to check claims, but not search the web.
- Run several reflection subagents in parallel, one per angle (attack the reasoning; check it against his request and the constitution; steelman an alternative; **vocabulary and fundamentals gate** — see below; **teaching buildup** for planning walks and handoffs — see below).
- Each reflection task prompt must include the **full Swaraj-facing draft** and **absolute paths** for the subagent to read (`conversation with swaraj.md`, relevant `plan.md` slice, `knowledge_base/STRUCTURE.md` when KB routing matters, listed `feedback_*`). See **Auditor subagents** in `AGENTS.md`.
- Treat what they return as material to verify, not as conclusions. Say in the reply what the reflection changed.
- `AGENTS.md` encodes always-on reflection (parallel angles, no web, no edits) until he says otherwise. Research stays with the lead agent per [[feedback-web-research-method]].

**Fourth angle (mandatory for any substantive reply to Swaraj): vocabulary and fundamentals gate.** Give the subagent the full **Swaraj-facing draft**, not a plan-file diff. It reads `conversation with swaraj.md` (including *Planning work: file-level logic and fundamentals together*) and at minimum: [[feedback_teach_from_first_principles]], [[feedback_he_has_read_nothing]], [[feedback_explain_method_and_mechanism]], [[feedback_level_3_before_open_items]]. It lists every technical token in the draft (product names, Cloudflare terms, id formats, HTTP/binding words, rule ids used without explanation). PASS only if the draft already defines each term or walks one concrete step in that same message or in an earlier turn he saw. FAIL otherwise, with what to add.

**Level 3 row rule:** If the draft contains a decision matrix or Option A / Option B table, FAIL unless each option has a **mechanism walk** in plain language (what runs, in what order, on which machine) — not trade-off cells alone.

**Plan audit ≠ reply audit:** Subagents that only check `plan.md` or teachings on disk **do not satisfy** reflection for a message to Swaraj. Writing a lesson or plan file does **not** count as teaching in the conversation window ([[feedback_he_has_read_nothing]]).

Swaraj, 28 November 2026: use reflection to catch when memory existed but was not applied to the reply — contrast the draft against constitution, `AGENTS.md`, and the listed `feedback_*` notes; report which file would have blocked the shallow answer.

**Fifth angle (mandatory for planning walks, plan writes, architectural recommendations, and handoff drafts): teaching buildup.** Give the subagent the full Swaraj-facing draft. FAIL if the draft opens with pattern labels, rule-id tables, or plan Order rows before: (1) product problem, (2) Given, (3) one concrete traced path (what runs, where, in order), (4) only then pattern name and plan rule ids. Same bar as `conversation with swaraj.md` — Planning work: file-level logic and fundamentals together. Also FAIL if a Stage 2 draft jumps to Exact / test IDs before purpose, responsibilities, and how-it-works (`feedback_spec_authoring_design_before_exact.md`).

Related: [[feedback-web-research-method]], [[feedback-consultant-not-assistant]], [[feedback-handoff-prompts]], [[feedback-kb-write-audit-sequence]].
