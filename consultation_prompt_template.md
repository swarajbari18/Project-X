# Consultation prompt template (implementation_specs pieces)

**Purpose.** Paste this into a **new consultant chat** at the start of each Spec piece (workbench and other `implementation_specs` components). Context gathering is **explicit**: attach every `@` path. Do not leave the agent to invent which law, skill, or memory notes matter.

**Relation to implement.** This chat is **not** `/code`. Loop (locked):

1. Consultant writes **Briefing-only** paste (see `implementation_prompt_template.md` Step 1) — or answers briefing in this chat if you ask.
2. You lock open items / Level 3 with the consultant here (including **feature branch / worktree**, **environment stage**, and **Wrangler / workbench-consumer scope** when relevant).
3. Consultant emits filled **Step 2 `/code`** for an implement chat (same or fresh — consultant recommends). Implement work runs on the locked feature branch (Cursor worktree OK).
4. After implement checkpoint, run **Stage 4** (see **Stage 4** below): default = **cold co-reviewer** (fresh chat or equal co-agent) + this consultant chat **synthesizes** dual verdicts for you. Gate floor + mechanism audit + **Visual code audit** when the piece owns screens + **eye checklist for you**. Same-chat role-play alone is not enough when this chat authored `/code`.

Filled implement prompts stay **chat-only** unless you say to save a file (`feedback_implementation_prompt_chat_only.md`).

**Do not** require Level 2 `status_quo.md` (none in repo). Do not dump all of `MEMORY.md` — only the notes listed below (plus piece-specific extras you add).

---

## Start-of-piece consultant handoff (copy, fill `N` / freezes, attach every `@`)

```text
CONSULTANT HANDOFF — start here. You are NOT the implementer. Do not edit product code. Do not run /code until I ask for a filled Step 2 paste. Do not answer briefing deliverables in the first message unless I say so — first deliverable is the Briefing-only paste (or confirm you will consult in this chat).

Component: [component] spec NN
Piece: N only (stop before piece N+1)

Operating loop (locked):
1) You WRITE a Piece N “briefing only” paste (implementation_prompt_template.md Step 1 shape) for me to use — full text in a fenced block.
2) I answer locks / open items with you in THIS consultant chat (including branch/worktree, environment stage, Wrangler / workbench-consumer scope).
3) Only after that, you emit a filled Step 2 /code paste (I choose same or separate implement chat).
4) After implement checkpoint, Stage 4: cold co-reviewer (fresh chat / equal co-agent) + return here to synthesize; see Stage 4 section in this template.

First reply: full Piece N briefing-only paste in a fenced text block — short orientation OK. Stop. Wait. Do not invent Exact Then into the law. Do not start implementing.

---
Plain glosses
- “Piece” = one build slice in implementation_pieces.md.
- “Briefing” = Step 1: read law + piece §; report scope, test readiness, open locks; stop; no product edits.
- “/code” = Step 2 paste for the implementer.
- “Stage 4” = after-piece review: gate green is the floor; mechanism audit (named paths + Rejected vs code); when this piece owns screens, Visual code audit (product HTML/CSS/renderers vs screen law + part-14 screen_tries); eye checklist for me — agent does not Accept the eye layer. **Default:** cold co-reviewer first (context separation), then consultant synthesizes — see Stage 4 section.
- “Mid-module mechanism audit” = during /code, after each law module/algorithm, hard-wait present/missing/inverted + Rejected before the next module.
- “Environment stage” = where this piece’s work is meant to run on the road to customers: local → simulation → beta → production (separate databases/businesses). Main carries simulation; beta/production branches come later.
- “Feature branch / worktree” = new product work on a branch off main; Cursor worktree when another stream already uses this folder — do not mix into unrelated dirty main.

---
Read FULL files (chunk to EOF) before writing the briefing

Constitution / method:
@conversation with swaraj.md
@AGENTS.md
@implementation_prompt_template.md
@consultation_prompt_template.md
@knowledge_base/STRUCTURE.md
@knowledge_base/software_factory_with_coding_agents.md
@knowledge_base/skills/implement-spec-piece/SKILL.md
@knowledge_base/implementation_specs/ROUTING.md
@environments_simulation_and_whiteboard.md

Law / choreography:
@knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md
@knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md
(swap the two law/pieces paths for other components)

Memory that MUST fire for this consultant thread:
@agent_memory/feedback_piece_start_branch_environment_and_wrangler_scope.md
@agent_memory/feedback_no_force_push.md
@agent_memory/feedback_handoff_prompts.md
@agent_memory/feedback_implementation_prompt_chat_only.md
@agent_memory/feedback_review_mechanism_vs_gate_green.md
@agent_memory/feedback_review_stage4_context_separation.md
@agent_memory/feedback_review_visual_code_vs_screen_law.md
@agent_memory/feedback_visual_browser_world_feedback.md
@agent_memory/feedback_implement_mid_module_mechanism_audit.md
@agent_memory/feedback_product_names.md
@agent_memory/feedback_level_3_before_open_items.md
@agent_memory/feedback_he_has_read_nothing.md
@agent_memory/feedback_consultant_not_assistant.md
@agent_memory/feedback_teach_from_first_principles.md
@agent_memory/feedback_files_requirements_not_history.md
@agent_memory/feedback_no_playwright.md

When Piece N owns screens (workbench piece 8+ whiteboard), ALSO attach and require reading:
@knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/screen_tries/
(and in the briefing / later Stage 4: part 14 table — only named tries are pictures; screen section words win)

When this Spec has no screens (e.g. shared language-model allowance), omit Visual / screen_tries / no_playwright Visual requirements from Stage 4; keep mechanism audit + gate floor + context separation.

Repo truth (spot-check; do not rebuild):
@workbench/tests/gate/gate_test_manifest.tsv
@workbench/tests/gate/gate_test_deferrals.tsv
(add @ paths for folders this piece extends — e.g. workbench_program/, whiteboard/; for other components, the gate/manifest paths that piece creates or already owns)

Do NOT dump all of MEMORY.md. Do NOT require Level 2 status_quo.md.

---
FREEZE — prior pieces CLOSED (fill from last Accept; non-file; files alone mislead)

[Paste: what landed, Study Accept date, what not to reopen, stale traps to OVERRIDE]

Factory / Stage 4 expectations the briefing and later /code must carry:
- Spec-complete modules ≠ outcome-green only.
- Mid-module hard wait during /code.
- Stage 4 = gate floor + mechanism audit; if screens: + Visual code audit + browser world feedback when URL is up; + eye checklist for me; **plus context separation** (cold co-reviewer; consultant synthesizes) — `feedback_review_stage4_context_separation.md`.
- AGENTS.md reply-reflection ≠ mechanism, Visual code audit, browser world feedback, or Stage 4 cold co-review.
- Feature branch (Cursor worktree OK); environment stage for this piece; Wrangler / workbench-consumer in or out of scope — named debt if out. Do not invent Exact for how configuration is published into Wrangler vars.

Embed FREEZE and drift traps in the briefing so the briefing runner cannot reopen closed pieces.
After briefing answers: emit /code only when I ask; then Stage 4 when I return.
```

---

## Stage 4 — context separation (default)

**Problem this closes.** The consultant chat that wrote locks and `/code` already “knows” the done story. Role-play “You are NOT the implementer” in that same continuity is not enough; same-story bias skips what a fresh equal reviewer finds. Law: `software_factory_with_coding_agents.md` Stage 4; `agent_memory/feedback_review_stage4_context_separation.md`.

**Default procedure (one procedure — do not invent a third):**

1. **Cold co-reviewer** — paste **Stage 4 cold-audit handoff** below into a **fresh** chat, or invoke an equal co-agent with that handoff and **no** prior piece-arc authorship. Co-reviewer does **not** edit product code.
2. **Consultant synthesize** — paste **Stage 4 synthesize** below into **this** consultant chat (with co-review report + optional own pass). Lead compares verdicts; reports dual Accept to you. The consultant that authored Step 2 `/code` is **not** the sole auditor.
3. **Theatre vs real.** Co-review that only agrees with the implement checkpoint without law-first code open + raw gate run is theatre. Co-review that re-runs the gate, opens files for present/missing/inverted, and cites branches is the factory’s “second agent with facts it cannot fake.”

**Skip Visual / browser / screen_tries** when this Spec has no screen law. Keep gate + mechanism + context separation.

---

### Stage 4 cold-audit handoff (fresh chat or equal co-agent)

```text
STAGE 4 — COLD AUDIT. You are NOT the implementer. You did not author this piece’s /code paste. Do not edit product code.

Piece: [component] spec NN piece N
Branch / gate command: [from implementation_pieces.md]
Conversation FREEZE / locks (non-file): [paste locks that bind even if Spec lags]
Implement report: [paste checkpoint OR say “repo is source of truth”] — use LAST for regression only, NOT as the definition of what to audit.

Read FULL (chunk to EOF):
@knowledge_base/software_factory_with_coding_agents.md
@agent_memory/feedback_review_mechanism_vs_gate_green.md
@agent_memory/feedback_review_stage4_context_separation.md
@agent_memory/feedback_review_visual_code_vs_screen_law.md
@agent_memory/feedback_visual_browser_world_feedback.md
@agent_memory/feedback_implement_mid_module_mechanism_audit.md
@agent_memory/feedback_piece_start_branch_environment_and_wrangler_scope.md
@agent_memory/feedback_you_see_requires_live_or_fail.md
@knowledge_base/implementation_specs/…/low_level_spec.md
@knowledge_base/implementation_specs/…/implementation_pieces.md
(and product folders / gate tests this piece owns)
(and if screens:) part 14 + named files under screen_tries/

ORDER (locked — do not invert):
1) From Spec + piece §: inventory every named algorithm path and Rejected strategy (and screen surfaces if any).
2) Open implementing files. For each: present / missing / inverted with file + branch evidence in product words.
3) Re-run gate floor (piece gate command). Report raw exit code and summary. Gate green is FLOOR only.
4) If screens: Visual code audit (structure vs screen law + part-14); stub textContent = FAIL for look.
5) If laptop/sim URL is up and screens: browser world feedback — navigate/lock/click/CDP/screenshot; match/miss vs law.
6) **You see / watchability** (always when piece § has You see or named laptop stories): Did the agent run the live laptop path and report what happened? If not, translation **FAIL** for those bullets — not Accept-with-caveats. Vitest/gate alone ≠ whiteboard You see (`feedback_you_see_requires_live_or_fail.md`).
7) Dual verdict: Accept gate? Accept / Accept-with-caveats / FAIL translation? Never write “You see met” when only Vitest or gate scripts satisfied watchability.
8) Caveats: tag each **never built** | **built but not run live** | **paperwork**. A never-built You see promise is FAIL, not a caveat.
9) Eye checklist for Swaraj (eyes only). You do not Accept the eye layer.
10) Confirm git/branch and Wrangler/workbench scope vs FREEZE — do not treat silent packaging as Accept.
11) Only then use the implement report for FREEZE regression / “did they claim X while code lacks X?”

Plain language. No Accept-from-green theatre. Holistic — not only the last fix list.
```

---

### Stage 4 synthesize (this consultant chat — after cold audit)

```text
STAGE 4 — SYNTHESIZE. You are the piece consultant. Do not edit product code.

Piece: [component] spec NN piece N
Cold-audit report: [paste co-reviewer output OR attach]
Optional: also run your own gate re-run + mechanism spot-check if cold audit is thin.

Read / re-read if needed:
@knowledge_base/software_factory_with_coding_agents.md
@agent_memory/feedback_review_stage4_context_separation.md
@agent_memory/feedback_review_mechanism_vs_gate_green.md
@agent_memory/feedback_you_see_requires_live_or_fail.md
(and Visual notes if screens)

Do:
1) Compare cold-audit verdict vs your own (if any): Agree / Disagree on gate floor and on translation.
2) **First sentence for Swaraj:** what he still cannot do in product terms (if anything).
3) Final dual verdict for Swaraj: Accept gate? Accept / Accept-with-caveats / FAIL translation?
4) List caveats with **never built** | **built but not run live** | **paperwork** tags. Mislabeling missing eye path as “his eye” is forbidden.
5) Say whether piece N+1 is blocked on mechanism grounds.
6) Eye checklist only if screens — you still do not Accept the eye layer.

Lead with disagreement if the cold audit found a missing/inverted path you would have soft-pedaled. Plain language.
```

---

## Checklist (you)

- [ ] Piece `N` set; FREEZE block filled from prior Accept.
- [ ] Every `@` in the template attached on the first message (add piece-specific folders).
- [ ] Branch / worktree + environment stage + Wrangler/workbench-consumer scope locked before `/code`.
- [ ] Screen pieces: Visual memory + `screen_tries/` + part 14 called out; non-screen Specs skip Visual.
- [ ] Briefing paste delivered before `/code`; Stage 4 after implement — not skipped.
- [ ] Stage 4: cold co-reviewer ran (fresh chat or equal co-agent); consultant synthesized; sole same-chat audit avoided when this chat authored `/code`.
