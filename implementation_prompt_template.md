# Implementation prompt template (workbench and other `implementation_specs`)

**Purpose.** One **short** chat message you send to kick off an **implement** agent. Almost everything is **@ file references**; behaviour lives in the linked **skills** and **choreography**, not in this template.

**Consultant chat first.** Start each piece from root `consultation_prompt_template.md` (briefing → locks → `/code` paste → Stage 4). That template attaches the memory and skill files so context gathering is not left to chance. This file is the Briefing + `/code` shape the consultant fills.

**Two steps.** (1) **Briefing** — agent reads law + piece § + skills, reports scope and blockers, **stops for you** before editing product code. (2) **Execute** — you paste the small `/code` block (or ask the consultant to emit it after briefing).

**Do not** duplicate Stage 3 prose here. Method: `implementation_pieces.md` § **Implementation method**, factory Stage 3, `/code` skill. Screen pieces: Stage 4 Visual code audit is mandatory (`feedback_review_visual_code_vs_screen_law.md`) even if implement was logic-first.

---

## Step 1 — Briefing (copy, fill placeholders, attach @ files)

Replace `NN` (spec id) and `N` (piece number). Attach **every** `@` path in the list (add or remove only when the spec says so).

```text
Briefing only — do not edit product code yet.

Component: workbench spec NN
Piece: N only (stop before piece N+1)

Read fully, in order:
@knowledge_base/skills/implement-spec-piece/SKILL.md
@knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md
@knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md
@knowledge_base/software_factory_with_coding_agents.md
@knowledge_base/implementation_specs/ROUTING.md
@workbench/tests/gate/gate_test_deferrals.tsv

Use implementation_pieces.md § Piece N (Spec modules, Test readiness, Gate / machine, You see, Not in scope) as the done definition — not the build-order rule-family column.

Deliver in chat (plain language, no rule-id jargon unless bracketed):
1. What this piece is for in product words (2–4 sentences).
2. Repo folders/files you will touch (from law module tables).
3. Test readiness: which IDs are ready now vs deferred (manifest vs gate_test_deferrals.tsv).
4. Open items that block faithful tests or need my lock (cite open item numbers from the spec).
5. Consultant verdict: can /code start tests-first for ready IDs in this session? What must I decide first?
6. If anything is ambiguous, ask me numbered questions — then stop.

After I answer, output Step 2 Execute block below (filled) for copy-paste.
```

**Optional @ when useful (uncomment in your message):**

- `@agent_memory/feedback_product_names.md` — naming gate tests and errors
- `@knowledge_base/architecture/constructed_architecture_from_section12/map.md` — Tend context only (not workbench folder law)
- `@knowledge_base/skills/create-implementation-pieces/SKILL.md` — only when regenerating choreography, not `/code`

**Other components** (future): swap law/pieces paths; keep the same skill + factory + ROUTING pattern.

---

## Step 2 — Execute `/code` (after briefing and your go-ahead)

Minimal; skills and law carry the rest.

```text
/code

Implement workbench spec 01 piece [N] only.

Law: knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md
Pieces: knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md

Method: follow implement-spec-piece SKILL.md and implementation_pieces.md § Implementation method (spec-complete modules, test-ready-first).

Before first product edit: confirm ready test IDs in chat; red gate; then modules.
Hard wait: after each law module / named algorithm, run Module mechanism gate (SKILL.md) before the next module — not only end-of-piece gate.
Stop at piece checkpoint; report gate output, mid-module audit PASS/FAIL lines, and deferred tests; do not start piece [N+1].
Do not self-Accept translation — Stage 4 returns to the consultant chat (mechanism + Visual code audit if screens + eye checklist for Swaraj).
```

**When Piece N owns screens**, add to the `/code` paste (or run a follow-up Visual `/code`): part-14 try → product CSS/DOM mapping; screen section words win; logic-first OK but piece not closed until Visual Stage 4.

---

## Planner variant (like early piece 6 conversation)

Use when you want **discussion before any implement intent** (open items, factory vs spec, scope). No `/code` in the first message.

```text
Planning only — no code, no file writes unless I say.

Topic: workbench spec 01 piece [N]

Read:
@knowledge_base/skills/create-implementation-pieces/SKILL.md
@knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md
@knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md
@knowledge_base/software_factory_with_coding_agents.md

Walk: open items for piece N, test readiness, blocks, one end-to-end product path in plain words.
Then offer Step 1 Briefing template filled for piece N when I say go.
```

---

## Checklist (you)

- [ ] Piece number `N` set; not a range unless you explicitly want two pieces.
- [ ] All `@` files attached on the first message.
- [ ] Briefing completed; you said go before Step 2.
- [ ] For piece 5+: gate is `npm run workbench-gate` from repository root.