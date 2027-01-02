# Implementation prompt template (workbench and other `implementation_specs`)

**Purpose.** One **short** chat message you send to kick off an **implement** agent. Almost everything is **@ file references**; behaviour lives in the linked **skills** and **choreography**, not in this template.

**Consultant chat first.** Start each piece from root `consultation_prompt_template.md` (briefing → locks → `/code` paste → Stage 4). That template attaches the memory and skill files so context gathering is not left to chance. This file is the Briefing + `/code` shape the consultant fills.

**Two steps.** (1) **Briefing** — agent reads law + piece § + skills, reports scope and blockers, **stops for you** before editing product code. (2) **Execute** — you paste the small `/code` block (or ask the consultant to emit it after briefing).

**Do not** duplicate Stage 3 prose here. Method: `implementation_pieces.md` § **Implementation method**, factory Stage 3, `/code` skill. Screen pieces: Stage 4 Visual code audit is mandatory (factory Stage 4) even if implement was logic-first.

**Branch / environment / Wrangler.** Every briefing and filled `/code` must follow `agent_memory/feedback_piece_start_branch_environment_and_wrangler_scope.md`: feature branch in the main folder, NEVER A WORKTREE, environment stage for this piece, and explicit in/out of scope for Wrangler and workbench-consumer packaging. Do not invent Exact for how configuration is published into Wrangler vars.

---

## Step 1 — Briefing (copy, fill placeholders, attach @ files)

Replace component / `NN` / `N`. Attach **every** `@` path in the list (add or remove only when the spec says so). Swap law/pieces/gate paths for non-workbench components.

```text
Briefing only — do not edit product code yet.

Component: [component] spec NN
Piece: N only (stop before piece N+1)

Read fully, in order:
@knowledge_base/skills/implement-spec-piece/SKILL.md
@knowledge_base/implementation_specs/…/implementation_pieces.md
@knowledge_base/implementation_specs/…/low_level_spec.md
@knowledge_base/software_factory_with_coding_agents.md
@knowledge_base/implementation_specs/ROUTING.md
@environments_simulation_and_whiteboard.md
@agent_memory/feedback_piece_start_branch_environment_and_wrangler_scope.md
@agent_memory/feedback_you_see_requires_live_or_fail.md
@agent_memory/feedback_no_force_push.md
(and this component’s gate_test_deferrals.tsv / manifest if they exist)

Use implementation_pieces.md § Piece N (Spec modules, Test readiness, Gate / machine, You see, Not in scope) as the done definition — not the build-order rule-family column.

Deliver in chat (plain language, no rule-id jargon unless bracketed):
1. What this piece is for in product words (2–4 sentences).
2. Repo folders/files you will touch (from law module tables).
3. Test readiness: which IDs are ready now vs deferred (manifest vs gate_test_deferrals.tsv).
4. Open items that block faithful tests or need my lock (cite open item numbers from the spec).
5. Git: recommend feature branch off main in the main folder, NEVER A WORKTREE; do not mix into unrelated dirty main.
6. Environment stage for this piece (local / simulation / beta / production) and what “done” means at that stage.
7. Wrangler / workbench-consumer scope: in this piece, out of this piece (name the debt), or needs my Level 3 lock. Keep configuration-path product law separate from workbench Wrangler packaging — do not invent Exact for publish-into-Wrangler-vars.
8. Consultant verdict: can /code start tests-first for ready IDs in this session? What must I decide first?
9. If anything is ambiguous, ask me numbered questions — then stop.

After I answer, output Step 2 Execute block below (filled) for copy-paste.
```

**Optional @ when useful (uncomment in your message):**

- `@agent_memory/feedback_product_names.md` — naming gate tests and errors
- `@knowledge_base/architecture/constructed_architecture_from_section12/map.md` — Tend context only (not workbench folder law)
- `@knowledge_base/skills/create-implementation-pieces/SKILL.md` — only when regenerating choreography, not `/code`

**Other components:** swap law/pieces/gate paths; keep skill + factory + ROUTING + environments + branch/Wrangler-scope memory.

---

## Step 2 — Execute `/code` (after briefing and your go-ahead)

Minimal; skills and law carry the rest. Consultant fills placement locks, FREEZE, branch, stage, and Wrangler/workbench in/out lines from the consultant chat.

```text
/code

Implement [component] spec NN piece [N] only.

Law: knowledge_base/implementation_specs/…/low_level_spec.md
Pieces: knowledge_base/implementation_specs/…/implementation_pieces.md

Method: follow implement-spec-piece SKILL.md and implementation_pieces.md § Implementation method (spec-complete modules, test-ready-first).

Git: work only on the locked feature branch in the main folder, NEVER A WORKTREE. Do not commit unrelated dirty main files into this piece.

Environment stage for this piece: [local | simulation | …] per consultant lock.

Wrangler / workbench-consumer: [in scope as locked | out of scope — named debt: …]. Do not invent Exact Then for how configuration is published into Wrangler vars. Do not wire this component’s config into the workbench program’s Wrangler unless Spec or Swaraj locked that.

Before first product edit: confirm ready test IDs in chat; red gate; then modules.
Hard wait: after each law module / named algorithm, run Module mechanism gate (SKILL.md) before the next module — not only end-of-piece gate.
Stop at piece checkpoint; report to Swaraj with **first sentence = what he still cannot do** (product words), then gate output, mid-module audit PASS/FAIL lines, deferred tests, and any named Wrangler/workbench debt (`feedback_you_see_requires_live_or_fail.md`); do not start piece [N+1].
Do not self-Accept translation — Stage 4 returns to the consultant chat (mechanism + Visual code audit if screens + eye checklist for Swaraj; skip Visual when the Spec has no screen law).
```

**When Piece N owns screens**, add to the `/code` paste (or run a follow-up Visual `/code`): the path of every try the law names (part 14 in workbench spec 01); screen section words win; logic-first OK but piece not closed until Visual Stage 4. Require in the checkpoint the side-by-side matrix and the live-page check from the factory's **Visual code audit** (steps V5 and V6), reported on separate lines: Gate | Mechanism | Visual code (matrix) | Live page (try against product) | Eye list for Swaraj.

---

## Planner variant (like early piece 6 conversation)

Use when you want **discussion before any implement intent** (open items, factory vs spec, scope). No `/code` in the first message.

```text
Planning only — no code, no file writes unless I say.

Topic: [component] spec NN piece [N]

Read:
@knowledge_base/skills/create-implementation-pieces/SKILL.md
@knowledge_base/implementation_specs/…/implementation_pieces.md
@knowledge_base/implementation_specs/…/low_level_spec.md
@knowledge_base/software_factory_with_coding_agents.md
@environments_simulation_and_whiteboard.md
@agent_memory/feedback_piece_start_branch_environment_and_wrangler_scope.md

Walk: open items for piece N, test readiness, blocks, branch/stage/Wrangler scope, one end-to-end product path in plain words.
Then offer Step 1 Briefing template filled for piece N when I say go.
```

---

## Checklist (you)

- [ ] Piece number `N` set; not a range unless you explicitly want two pieces.
- [ ] All `@` files attached on the first message (including environments + branch/Wrangler-scope memory).
- [ ] Briefing completed; branch, environment stage, and Wrangler/workbench scope locked; you said go before Step 2.
- [ ] Gate command matches `implementation_pieces.md` for this component (workbench piece 5+: `npm run workbench-gate` from repository root).
