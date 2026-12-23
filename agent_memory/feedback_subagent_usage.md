---
name: feedback-subagent-usage
description: "Subagents: four read-only modes (reply reflection, claim/law audit, partitioned extract, crawl-only fetch); lead synthesizes; never Spec/code edit; 11 Dec 2026"
metadata:
  type: feedback
---

Subagents have **four allowed modes**. Do not collapse them. Do not invent a fifth that edits Spec or product code, correlates web research into a recommendation, assigns global rule IDs, or becomes the Swaraj-facing answer.

| Mode | When | What the subagent gets | What it may return | What it must not do |
|---|---|---|---|---|
| **1. Reply reflection** | Before a substantive message to Swaraj | Full Swaraj-facing draft; constitution + listed `feedback_*` | PASS/FAIL angles, gaps, vocabulary FAILs | Search the web; edit files; become the reply |
| **2. Claim / law audit** | Handoff paste audit; KB readability; Spec cohesion; `/code` mid-module mechanism audit; similar | Absolute paths + the claim or code under test | Present/missing/inverted; PASS/FAIL vs law | Edit files; web search; replace lead verdict to Swaraj |
| **3. Partitioned extract** | Large Stage 2 Phase E rule extraction / Exact-family proposals; other large **repo** slices when the lead cannot hold the whole Spec in one turn | Handoff with slice boundary, absolute Spec/code/KB paths, locked chat facts, return schema | Structured **candidates** (`DRAFT-{slice}-{n}` only) | Global R numbers; Exact yet? = Yes; invent Then values; edit Spec; web search; product decisions |
| **4. Crawl-only fetch** | Multi-page web research after the lead mapped sources | Exact URLs or queries + extract schema | Quotes, links, raw hits | Correlate, recommend, rubric, conclude |

Swaraj, 24 November 2026: use subagents for reflection on the lead’s own reasoning; do not use them for **correlating** research.  
Swaraj, 8 December 2026: crawl-only fetch is allowed; analysis stays with the lead.  
Swaraj, 11 December 2026: when Phase E (or similar) exceeds one lead turn, **partitioned extract** of the **repository** Spec/law is allowed under mode 3 — that is not web research. Partition by Spec **section/folder**, never by “easy vs hard Exact.” Lead merges, assigns global IDs, and Exact-locks with Swaraj.

**Why:** deflection of thought process; parallel read-only load; never outsourcing judgment or Spec authorship.

**Standing rules (all modes):**

- Never override model or effort on Agent/Task calls unless Swaraj says so.
- Subagents **must not edit** Spec, product code, or memory (returning text in the Task result is not a file edit).
- Treat subagent output as material to **verify**. The lead synthesizes. Do **not** paste subagent reports as the answer to Swaraj.
- Reflection prompts carry the **full** draft and **absolute paths** to read. See **Auditor subagents** in `AGENTS.md`.
- Web correlating research stays with the lead (`feedback_web_research_method.md`). Mode 4 only fetches.
- Repo/KB/code: the lead still owns enough reading to stand behind the answer; modes 2–3 partition load, they do not replace lead ownership.

**Reply reflection angles (mode 1)** — run several in parallel when the reply is substantive:

1. Attack the reasoning / Spec cohesion as applicable.  
2. Constitution + memory compliance on the **draft**.  
3. Steelman.  
4. **Vocabulary and fundamentals gate** (mandatory for substantive replies).  
5. **Teaching buildup** for planning walks, plan writes, architectural recommendations, handoffs (mandatory on those).

**Vocabulary gate:** list every technical token; PASS only if defined or walked in-window (or earlier turn he saw). Level 3 rows need a mechanism walk per option.

**Teaching buildup:** FAIL if pattern names, rule IDs, or file tables lead before problem → Given → one traced path.

**Plan audit ≠ reply audit:** Checking only `plan.md` / Spec on disk does not satisfy mode 1 for a message to Swaraj.

**Module mechanism audit (mode 2):** During `/code`, after each law module / named algorithm — see `feedback_implement_mid_module_mechanism_audit.md`. Reply reflection does not replace it.

**Phase E orchestration (mode 3):** See `feedback_stage2_phase_e_orchestration.md` and root `stage2_phase_e_subagent_handoff_template.md`. Anti-pattern: “easy batch / hard batch” of Exact.

Related: [[feedback-web-research-method]], [[feedback-stage2-phase-e-orchestration]], [[feedback-consultant-not-assistant]], [[feedback-handoff-prompts]], [[feedback-kb-write-audit-sequence]], [[feedback-implement-mid-module-mechanism-audit]], [[feedback-call-dynamic-tool-task-arguments]].
