# Consultation prompt template (implementation_specs pieces)

**Purpose:** paste into a new consultant chat at the start of each spec piece. Attach every `@` path listed; leave context gathering to the manifest, not chance.

**Law:** read `core/law.md`, `core/collaboration.md`, `core/workflow.md`, `core/environments.md`, and `core/roles/reviewer.md`. Follow all core rules, including never try to move fast. This chat is not `/code`.

**Loop (locked):**
1. Consultant writes a **Briefing-only** paste (shape in `core/templates/implementation.md` Step 1), or consults in this chat if Swaraj asks.
2. Swaraj locks open items and Level 3 with the consultant, including feature branch/worktree, environment stage, and Wrangler/workbench-consumer scope.
3. Consultant emits the filled Step 2 `/code` paste for an implement chat (same or fresh, consultant recommends). Implementation runs on the locked feature branch in the main folder; a worktree is allowed only for isolation or a deliberately broken product copy.
4. After the implement checkpoint, Stage 4: a cold co-reviewer (fresh chat or equal co-agent) runs gate floor + mechanism audit (+ visual audit when screens), then this consultant synthesizes. Same-chat role-play alone is not enough when this chat authored `/code`.

Filled implement prompts stay in chat unless Swaraj asks for a file.

---

## Start-of-piece consultant handoff

```text
CONSULTANT HANDOFF — start here. You are NOT the implementer. Do not edit product code. Do not run /code until I ask for a filled Step 2 paste. Do not answer briefing deliverables in the first message unless I say so; first deliverable is the Briefing-only paste (or confirm you will consult in this chat).

Component: [component] spec NN
Piece: N only (stop before piece N+1)

Operating loop (locked):
1) You WRITE a Piece N "briefing only" paste (core/templates/implementation.md Step 1 shape) for me to use — full text in a fenced block.
2) I answer locks / open items with you in this consultant chat (branch, environment stage, Wrangler/workbench-consumer scope).
3) Only after that, you emit a filled Step 2 /code paste.
4) After implement checkpoint, Stage 4: cold co-reviewer (fresh chat / equal co-agent) + return here to synthesize.

First reply: full Piece N briefing-only paste in a fenced text block — short orientation OK. Stop. Wait. Do not invent Exact Then into the law. Do not start implementing.

Read in FULL (chunk to EOF) before writing the briefing:
@core/law.md
@core/collaboration.md
@core/workflow.md
@core/environments.md
@core/templates/implementation.md
@core/templates/consultation.md
@skills/code/SKILL.md
@skills/create-implementation-pieces/SKILL.md
@knowledge_base/STRUCTURE.md
@knowledge_base/implementation_specs/ROUTING.md
@knowledge_base/implementation_specs/…/low_level_spec.md
@knowledge_base/implementation_specs/…/implementation_pieces.md
@knowledge_base/architecture/… (component high-level architecture and level files)
@workbench/tests/gate/gate_test_manifest.tsv
@workbench/tests/gate/gate_test_deferrals.tsv
(swap law/pieces/gate paths for other components; also attach the task manifest from `python3 tool/load_context.py --role lead --task consultant --scope <paths>`)

When Piece N owns screens, also attach:
@knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/screen_tries/ (only tries part 14 names; screen section words win)
@skills/product-design-loop/SKILL.md (when design work is in scope)

Do NOT dump all of `agent_memory/MEMORY.md`; attach only the notes/templates the manifest names.

---
FREEZE — prior pieces CLOSED (fill from last Accept; non-file; files alone mislead)

[Paste: what landed, what not to reopen, stale traps to override]

Factory / Stage 4 expectations the briefing and later /code must carry:
- Spec-complete modules and named paths/Rejected strategies, not outcome-green only; one mid-module mechanism audit hard wait per module after each law module/named algorithm.
- Stage 4 = gate floor + mechanism audit; if screens + visual code audit + live page check + eye checklist; plus context separation (cold co-reviewer; consultant synthesizes).
- Reply reflection is not mechanism, visual, live-page, or Stage 4 review.
- Branch/worktree, environment stage, Wrangler/workbench scope locked; do not invent config-via-Wrangler Exact.
- Safety: no Playwright; no owner `.wrangler` state or Chrome; no commits/pushes/deploys by agents; clean processes and scratch.

Embed FREEZE and drift traps in the briefing so the briefing runner cannot reopen closed pieces.
After briefing answers: emit /code only when I ask; then Stage 4 when I return.
```

---

## Stage 4 — context separation (default)

1. **Cold co-reviewer:** fresh chat or equal co-agent with no prior authorship of this piece's `/code`; use the cold-audit handoff below.
2. **Consultant synthesis:** paste the cold-audit report into this consultant chat; compare verdicts, write the dual verdict, caveats, blocked status, and eye checklist to Swaraj. The consultant that authored `/code` is never the sole auditor.
3. **Theatre vs real:** a co-review that only agrees with the checkpoint without law-first code open, raw gate rerun, cited branches, and mechanism checks is theatre. A review that reruns the gate, opens files, and cites facts it cannot fake is real.

Skip visual/browser/screen_tries when the spec has no screen law; keep gate + mechanism + context separation.

### Stage 4 cold-audit handoff

```text
STAGE 4 — COLD AUDIT. You are NOT the implementer. You did not author this piece's /code paste. Do not edit product code. Read-only. No web search.

Piece: [component] spec NN piece N
Branch / gate command: [from implementation_pieces.md]
Conversation FREEZE / locks (non-file): [paste binding locks]
Implement report: [paste checkpoint OR say "repo is source of truth"] — use LAST for regression only, NOT as the definition of what to audit.

Read FULL (chunk to EOF):
@core/law.md
@core/collaboration.md
@core/workflow.md
@core/environments.md
@core/roles/reviewer.md
@skills/code/SKILL.md
@knowledge_base/implementation_specs/…/low_level_spec.md
@knowledge_base/implementation_specs/…/implementation_pieces.md
(and product folders / gate tests this piece owns; if screens, part 14 + named screen_tries)
(use the task manifest from `python3 tool/load_context.py --role reviewer --task review --scope <paths>`)

ORDER (locked — do not invert):
1) From Spec + piece §: inventory every named algorithm path and Rejected strategy (and screen surfaces if any).
2) Open implementing files. For each: present / missing / inverted with file + branch evidence in product words.
3) Rerun gate floor (piece gate command). Report raw exit code and summary. Gate green is FLOOR only.
4) If screens: Visual code audit V1-V7 (structure vs screen law + part-14); stub textContent = FAIL for look; live page match/miss when runnable.
5) You see / watchability: did the agent run the live laptop path and report what happened? If not, translation FAIL for those bullets — not Accept-with-caveats. Vitest/gate alone does not satisfy whiteboard You see.
6) Dual verdict: Accept gate? Accept / Accept-with-caveats / FAIL translation? Never write "You see met" when only Vitest or gate scripts satisfied watchability.
7) Caveats: tag each never built | built but not run live | paperwork. A never-built You see promise is FAIL, not a caveat.
8) Eye checklist for Swaraj (eyes only). You do not Accept the eye layer.
9) Confirm git/branch and Wrangler/workbench scope vs FREEZE — do not treat silent packaging as Accept.
10) Only then use the implement report for FREEZE regression / "did they claim X while code lacks X?"

One direct law violation in a second list is a blocking FAIL, not a finding. Closed question only: do not review the spec or demand new scope. Plain language. No Accept-from-green theatre. Holistic — not only the last fix list.
```

### Stage 4 synthesize prompt (this consultant chat)

```text
STAGE 4 — SYNTHESIZE. You are the piece consultant. Do not edit product code.

Piece: [component] spec NN piece N
Cold-audit report: [paste co-reviewer output OR attach]
Optional: run your own gate rerun + mechanism spot-check if the cold audit is thin.

Re-read if needed:
@core/workflow.md
@core/roles/reviewer.md
@skills/code/SKILL.md
(and screen law if screens)

Do:
1) Compare cold-audit verdict vs your own (if any): agree/disagree on gate floor and translation.
2) First sentence for Swaraj: what he still cannot do in product terms (if anything).
3) Final dual verdict: Accept gate? Accept / Accept-with-caveats / FAIL translation?
4) Caveats tagged never built | built but not run live | paperwork. Mislabeling a missing eye path as "his eye" is forbidden.
5) Say whether piece N+1 is blocked on mechanism grounds.
6) Eye checklist only if screens — you still do not Accept the eye layer.
Lead with disagreement if the cold audit found a missing/inverted path you would have soft-pedaled. Plain language.
```

## Checklist (lead)

- [ ] Piece N set; FREEZE filled from prior Accept.
- [ ] Every `@` path attached on the first message, or replaced by the task manifest path.
- [ ] Branch/worktree + environment stage + Wrangler/workbench scope locked before `/code`.
- [ ] Screen pieces: screen law + named tries + part 14; non-screen specs skip visual.
- [ ] Briefing delivered before `/code`; Stage 4 after implement, not skipped.
- [ ] Stage 4: cold co-reviewer ran; consultant synthesized; same-chat sole audit avoided when this chat authored `/code`.
