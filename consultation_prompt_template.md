# Consultation prompt template (implementation_specs pieces)

**Purpose.** Paste this into a **new consultant chat** at the start of each Spec piece (workbench and other `implementation_specs` components). Reuse the same shape for Stage 4 after implement. Context gathering is **explicit**: attach every `@` path. Do not leave the agent to invent which law, skill, or memory notes matter.

**Relation to implement.** This chat is **not** `/code`. Loop (locked):

1. Consultant writes **Briefing-only** paste (see `implementation_prompt_template.md` Step 1) — or answers briefing in this chat if you ask.
2. You lock open items / Level 3 with the consultant here (including **feature branch / worktree**, **environment stage**, and **Wrangler / workbench-consumer scope** when relevant).
3. Consultant emits filled **Step 2 `/code`** for an implement chat (same or fresh — consultant recommends). Implement work runs on the locked feature branch (Cursor worktree OK).
4. After implement checkpoint, you return here (or paste the report) for **Stage 4** study: gate floor + mechanism audit + **Visual code audit** when the piece owns screens + **eye checklist for you**.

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
4) After implement checkpoint, I return here (or paste the report) for Stage 4 review.

First reply: full Piece N briefing-only paste in a fenced text block — short orientation OK. Stop. Wait. Do not invent Exact Then into the law. Do not start implementing.

---
Plain glosses
- “Piece” = one build slice in implementation_pieces.md.
- “Briefing” = Step 1: read law + piece §; report scope, test readiness, open locks; stop; no product edits.
- “/code” = Step 2 paste for the implementer.
- “Stage 4” = after-piece review: gate green is the floor; mechanism audit (named paths + Rejected vs code); when this piece owns screens, Visual code audit (product HTML/CSS/renderers vs screen law + part-14 screen_tries); eye checklist for me — agent does not Accept the eye layer.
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

When this Spec has no screens (e.g. shared language-model allowance), omit Visual / screen_tries / no_playwright Visual requirements from Stage 4; keep mechanism audit + gate floor.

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
- Stage 4 = gate floor + mechanism audit; if screens: + Visual code audit + browser world feedback when URL is up; + eye checklist for me.
- AGENTS.md reply-reflection ≠ mechanism, Visual code audit, or browser world feedback.
- Feature branch (Cursor worktree OK); environment stage for this piece; Wrangler / workbench-consumer in or out of scope — named debt if out. Do not invent Exact for how configuration is published into Wrangler vars.

Embed FREEZE and drift traps in the briefing so the briefing runner cannot reopen closed pieces.
After briefing answers: emit /code only when I ask; then Stage 4 when I return.
```

---

## Stage 4 request (paste into the same consultant chat after implement)

```text
STAGE 4 — independent study. You are NOT the implementer. Do not edit product code.

Piece: [component] spec NN piece N
Implement report: [paste checkpoint OR say “repo is source of truth”]

Read / re-read:
@knowledge_base/software_factory_with_coding_agents.md
@agent_memory/feedback_review_mechanism_vs_gate_green.md
@agent_memory/feedback_review_visual_code_vs_screen_law.md
@agent_memory/feedback_visual_browser_world_feedback.md
@agent_memory/feedback_implement_mid_module_mechanism_audit.md
@agent_memory/feedback_piece_start_branch_environment_and_wrangler_scope.md
@knowledge_base/implementation_specs/…/low_level_spec.md
@knowledge_base/implementation_specs/…/implementation_pieces.md
(and if screens:) part 14 + named files under screen_tries/

Do:
1) Re-run gate floor (piece’s gate command from implementation_pieces.md).
2) Mechanism audit: named paths + Rejected vs real branches (holistic — not only the last fix list). Check regressions on prior FREEZE.
3) If this piece owns screens: Visual code audit — product shell/CSS/renderers vs screen law + part-14 tries; present/missing/inverted per surface; stub textContent vs structured UI = FAIL for look.
4) If laptop/sim URL is up: **browser world feedback** — Cursor IDE browser navigate/lock/click/CDP timing/screenshot; report what changed on the page and ms where measured. Code-only Visual is incomplete.
5) Dual verdict: Accept gate? Accept / Accept-with-caveats / FAIL translation?
6) Eye checklist for me (only what eyes can judge). You do not Accept the eye layer.
7) Confirm git/worktree and named Wrangler/workbench debt (if any) match what consultant locked — do not treat silent packaging as Accept.

Lead with regression if this is a repair follow-up. Plain language. No Accept-from-green theatre.
```

---

## Checklist (you)

- [ ] Piece `N` set; FREEZE block filled from prior Accept.
- [ ] Every `@` in the template attached on the first message (add piece-specific folders).
- [ ] Branch / worktree + environment stage + Wrangler/workbench-consumer scope locked before `/code`.
- [ ] Screen pieces: Visual memory + `screen_tries/` + part 14 called out; non-screen Specs skip Visual.
- [ ] Briefing paste delivered before `/code`; Stage 4 after implement — not skipped.
