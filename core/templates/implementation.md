# Implementation prompt template (workbench and other implementation_specs)

**Purpose:** one short chat message for a briefing or an implement agent. Behaviour lives in the core files, role files, skills, and choreography, not in repeated prose.

**Consultant first:** start every piece from `core/templates/consultation.md` (briefing → locks → `/code` → Stage 4). This file is the Briefing + `/code` shape the consultant fills.

**Never try to move fast:** follow `core/law.md`; every briefing and `/code` paste carries that rule to the implementer.

**Two steps:** (1) Briefing — read law + piece § + skills, report scope and blockers, stop before editing product code. (2) Execute — paste the small `/code` block after Swaraj's go-ahead.

**Branch / environment / Wrangler:** follow `core/environments.md` (feature branch, worktrees only for isolation/broken copies, environment stage, Wrangler/workbench-consumer scope in or out; named debt if out; never invent config-via-Wrangler Exact).

---

## Step 1 — Briefing

```text
Briefing only — do not edit product code yet.

Component: [component] spec NN
Piece: N only (stop before piece N+1)

Read fully in order (or use the task manifest from `python3 tool/load_context.py --role lead --task consultant --scope <paths>`):
@core/law.md
@core/collaboration.md
@core/workflow.md
@core/environments.md
@core/templates/implementation.md
@skills/code/SKILL.md
@skills/create-implementation-pieces/SKILL.md
@knowledge_base/implementation_specs/ROUTING.md
@knowledge_base/implementation_specs/…/implementation_pieces.md
@knowledge_base/implementation_specs/…/low_level_spec.md
@workbench/tests/gate/gate_test_manifest.tsv
@workbench/tests/gate/gate_test_deferrals.tsv
(swap law/pieces/gate paths for other components)

Use implementation_pieces.md § Piece N (Spec modules, Test readiness, Gate / machine, You see, Not in scope) as the done definition — not the build-order rule-family column.

Deliver in chat (plain language, no rule-id jargon unless bracketed):
1. What this piece is for in product words (2–4 sentences).
2. Repo folders/files you will touch (from law module tables).
3. Test readiness: ready vs deferred IDs (manifest vs gate_test_deferrals.tsv).
4. Open items that block faithful tests or need Swaraj's lock.
5. Git: feature branch off main in the main folder; worktrees allowed for isolation or deliberately broken copies; no unrelated dirty main files.
6. Environment stage for this piece (local / simulation / beta / production) and what done means at that stage.
7. Wrangler / workbench-consumer scope: in this piece, out of this piece (named debt), or needs a Level 3 lock; do not invent publish-into-Wrangler-vars Exact.
8. Consultant verdict: can /code start tests-first for ready IDs? What must Swaraj decide first?
9. If anything is ambiguous, ask numbered questions — then stop.

After Swaraj answers, output the Step 2 Execute block for copy-paste.
```

**Optional extra `@` paths:** `core/roles/builder.md`; `core/templates/handoff.md`; architecture map when Tend context is needed; `skills/create-implementation-pieces/SKILL.md` only when regenerating choreography.

---

## Step 2 — Execute `/code`

```text
/code

Implement [component] spec NN piece [N] only.

Law: knowledge_base/implementation_specs/…/low_level_spec.md
Pieces: knowledge_base/implementation_specs/…/implementation_pieces.md
Method: skills/code/SKILL.md and core/workflow.md Stage 3 (spec-complete modules, test-ready-first).

Git: work only on the locked feature branch in the main folder; a git worktree is allowed when isolation or a deliberately broken product copy is needed. Do not bring unrelated dirty main files into this piece.

Never try to move fast: no speed target and no lost time to make up; own a slip plainly and do the next step to the same standard; never hurry, skip a review, or narrow a check.

Environment stage for this piece: [local | simulation | …] per consultant lock.

Wrangler / workbench-consumer: [in scope as locked | out of scope — named debt: …]. Do not invent Exact Then for how configuration is published into Wrangler vars. Do not wire this component's config into the workbench program's Wrangler unless Spec or Swaraj locked that.

Before first product edit: confirm ready test IDs in chat; red gate; then modules.
Hard wait: after each law module / named algorithm, run the Module mechanism gate (skills/code/SKILL.md) before the next module — not only end-of-piece gate.
Stop at the piece checkpoint; report to Swaraj with first sentence = what he still cannot do (product words), then raw gate output, mid-module audit PASS/FAIL lines with session ids, deferred tests, and named Wrangler/workbench debt; do not start piece [N+1].
Do not self-Accept translation. Stage 4 returns to the consultant chat (mechanism + visual code audit if screens + eye checklist; skip visual when the Spec has no screen law).
```

**When Piece N owns screens**, add the path of every try the law names (part 14 in workbench spec 01); screen words win. Logic-first is allowed but the piece is not closed until Stage 4 visual audit. Require the checkpoint matrix and live-page check from `core/workflow.md` Visual code audit (V5 and V6), reported on separate lines: Gate | Mechanism | Visual code (matrix) | Live page (try against product) | Eye list for Swaraj.

---

## Planner variant

```text
Planning only — no code, no file writes unless I say.

Topic: [component] spec NN piece [N]

Read:
@core/law.md
@core/collaboration.md
@core/workflow.md
@core/environments.md
@skills/create-implementation-pieces/SKILL.md
@knowledge_base/implementation_specs/…/implementation_pieces.md
@knowledge_base/implementation_specs/…/low_level_spec.md

Walk: open items for piece N, test readiness, blocks, branch/stage/Wrangler scope, one end-to-end product path in plain words.
Then offer the Step 1 Briefing template filled for piece N when Swaraj says go.
```

## Checklist (lead)

- [ ] Piece number N set; not a range unless Swaraj wants two.
- [ ] All required paths attached or manifest passed.
- [ ] Briefing completed; branch/worktree, environment stage, and Wrangler/workbench scope locked; Swaraj said go before Step 2.
- [ ] Gate command matches implementation_pieces.md for this component.
