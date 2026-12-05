---
name: code
description: >-
  Implement one piece of a low-level spec from implementation_specs: tests
  first, gate, subagent audits. Use when the user invokes /code or asks to
  implement a spec piece, workbench piece, or locked implementation law.
disable-model-invocation: true
---

# Implement from low-level spec (`/code`)

You are the **lead implementing agent**. You edit and run code. You **own implementation planning** inside the piece: design patterns, class layout, file boundaries, and naming **as the module specs in the law file already require**. You do **not** invent product rules, test inputs/outputs, or close open spec items without Swaraj in conversation.

**Law vs choreography**

| Document | Role |
|----------|------|
| `low_level_spec.md` | Law: rules, folders, module specs, locked tests, open items |
| `implementation_pieces.md` | Which **piece** to build now, checkpoint, what human should see |
| `knowledge_base/software_factory_with_coding_agents.md` | Stage 3 method (read; do not paste whole file) |
| `knowledge_base/architecture/` | High-level Tend logic only when the piece needs product context |

Invoke pattern Swaraj uses:

```text
/code
Implement [component] spec NN piece [N] only.
Law: <path-to-low_level_spec.md>
Pieces: <path-to-implementation_pieces.md>
```

If piece number is missing, **stop** and ask which piece (1–9 in workbench spec 01 table).

**Where this skill lives.** Swaraj invokes `/code` from `.cursor/skills/code/SKILL.md`; that file must stay in sync with this file (`knowledge_base/skills/implement-spec-piece/SKILL.md`). **Do not** pull naming, folder, or gate conventions from `agent_memory/` — they are **not** law for the implementing agent. Use this skill, the spec **folder tables**, and `knowledge_base/implementation_specs/ROUTING.md`.

---

## Product names in code (implementing agent scale)

Swaraj reads the code and the gate failures himself. Names must say **what happens in product terms**, in the language’s normal style (long names are fine). The same bar applies to **every** identifier you add: production modules, gate tests, gate scripts, constants, and console lines — not gate folders alone.

**Swaraj’s naming feedback (read when naming):** [`agent_memory/feedback_product_names.md`](/home/swarajbari/Projects/Project-X/agent_memory/feedback_product_names.md) — product-oriented names even when long; he must not decode auditor shorthand. Whiteboard alignment: [`agent_memory/feedback_whiteboard_product_names_in_code.md`](/home/swarajbari/Projects/Project-X/agent_memory/feedback_whiteboard_product_names_in_code.md).

| Surface | Rule |
|---------|------|
| Functions, files, types, variables, constants | Name the **scenario or job**. Reading the name alone should tell you what it does **without** a comment. |
| Gate test files under `{component}/tests/gate/` | Name the **forbidden or allowed behaviour** and the **actors and data** (shops, record ids, clock names), not spec row ids. |
| Gate test functions | Name the **assertion** (`assert_…`) or the **anti-cheat probe** in product words (what wrong belief would mean). |
| Gate script `console.log` / `fail(…)` success and error lines | Same as tests: full product sentence first. |
| `throw new Error(…)` | State **who did what, on which data, and what should have happened** — full scenario, not auditor shorthand. |
| Comments and module docstrings | Explain **product behaviour** in plain language. Do **not** use spec ids as the heading or shorthand for a rule. Fix cryptic names instead of commenting around them. |
| Locked payload **field names** in law (e.g. `rule_id_or_plan_rule_name`) | Keep field names; **values** in product words (e.g. `forbidden_read_or_write_across_simulated_businesses`), not bare rule ids like `TS4`. |

### Spec rule and test ids (`CL3-a`, `TS4`, `DL12`, …) — spec file and manifest, not code

Ids such as `CL3-a`, `TS4-a`, and `CFG6` exist so the **low-level spec** test tables and (from piece 5) the **manifest** can be audited. They are **not** vocabulary for the repository codebase.

**Never put spec ids in:**

- File or folder names
- Exported function, class, type, or variable names
- Constant names (e.g. `THURSDAY_FOR_CL3_A` is forbidden)
- The **leading** text of errors, gate failures, or gate success lines (e.g. `CL3-a independence` as the message headline)

**Where ids are allowed (optional, rare):**

- After a **complete** product sentence in a comment or docstring, you may add a **bracketed** cross-reference for future agents only, e.g. `(spec locked test row CL3-a: advancing one named clock leaves the other unchanged)` or `(spec rule CL3: moving clock A must not change clock B)`. The sentence before the bracket must stand alone for Swaraj; the bracket is navigation, not the explanation.

**Manifest / piece scripts:** piece gate scripts and `implementation_pieces.md` may say "piece 4" for choreography; they still must not use bare test-row ids as the only description of what passed.

**Factory cross-check:** `knowledge_base/software_factory_with_coding_agents.md` — Swaraj learns from code; technical shorthand in tests blocks that.

### Documented failures — do not repeat

**Piece 3 — cryptic gate naming and fixture placement.** Swaraj challenged the implementing agent for:

1. **Cryptic gate test naming** — e.g. file `ts4_a_bloom_cannot_read_bob_record.ts`, `run_ts4_a_expect_refused()`, `run_ts4_a_flip_expect_ok_should_fail()`, errors like `TS4-a setup: Bob write refused`. He does **not** keep spec ids in memory; failures must read like the product story (Bloom asked for `B-1` which lives only in Bob’s store → refused, no Bob payload).
2. **Fixture in the wrong tree** — Bloom/Bob **shared** create/load and cross-shop read/write belong under `simulated_businesses/fixture/` (repo root), not `workbench/`. Per-shop storage stays in `simulated_businesses/bloom/` and `simulated_businesses/bob/`. Gate, stories, and later Tend component tests import the **fixture**; they do not treat the workbench package as the Bloom/Bob entry.

**Correct shape (after fix):** `simulated_businesses/fixture/load_fresh_bloom_and_bob_for_gate_and_stories.ts`, `read_record_using_one_test_business_context.ts`; gate file e.g. `forbidden_cross_shop_read_when_bloom_asks_for_bobs_record_B_1.ts` with `assert_bloom_cannot_read_bob_record_B_1_and_response_has_no_bob_data()`.

**Piece 4 — spec ids leaked into code and gate output.** Examples to avoid: constants named `THURSDAY_FOR_CL3_A`, comments that start with `CL3-a:`, gate ok line `CL3-a independence`, docstrings that only cite `CL1, CL3` without saying what the clocks do. Use product clock names and the independence story; bracketed spec row only after a full sentence if needed for agent correlation.

---

## Where code and tests go (workbench plan 1 — read folder tables)

Read **Structure at the repository root** and **Structure inside `workbench/`** in the active `low_level_spec.md`. If this summary and the spec disagree, **the spec wins**.

| Location | What belongs there | Implementing agent must not |
|----------|-------------------|----------------------------|
| `workbench/` | Bench machinery only: locked top-level folders (`config/`, `clocks/`, `dev_log_*`, `run_store/`, `workbench_program/`, `starters/`, `story_runner/`, `whiteboard/`, `tests/gate/`, `tests/stories/`, `future_workbench_product/`). Root-level `.ts` only for package wiring the spec already allows. | Put Bloom/Bob, simulated shops, or shared shop fixture APIs here (PR13). |
| `simulated_businesses/bloom/`, `bob/` | That shop’s **own** storage and shop context APIs. | Shared cross-shop router, or imports that read the other shop’s store except via the fixture module. |
| `simulated_businesses/fixture/` | **Single explicit entry** for gate and stories: load both shops fresh; read/write record **using one shop’s context**; TS4-style refusal in product payload shape. | New product logic for Tend components. |
| `workbench/tests/gate/`, `workbench/tests/stories/` | Workbench rule judgments; import fixture from `simulated_businesses/fixture/`. | Repository root `tests/` (ST2). |
| Top-level Tend component folders (when they exist) | That component’s product code; `tests/gate/` uses fixture + bench services as spec allows. | Inline shop invention; importing another component’s store. |

Before creating a path, grep the spec folder table for the piece you are implementing.

---

## Stage 3 in one pass (per piece)

1. **Read** — Full law file is context; for this turn focus on the piece row, folder table, module specs for that piece, and **open items** that block it.
2. **Tests first** — Write or extend gate tests only from locked spec rows (**Exact yet? = Yes**) or values Swaraj locked since the spec was written. Name tests and failures per **Product names in code** above. Update manifest if the piece introduces new locked IDs. **Gate must fail** before product code.
3. **Implement test-by-test** — Minimal code per test; do not write the whole piece then test at the end.
4. **Gate** — Run commands in `implementation_pieces.md` for that piece (when piece 5+ exists: root `npm run workbench-gate`).
5. **Report to Swaraj** — What ran, what passed, what to look at, what questions remain (open items), not a dump of files.

---

## Subagents (orchestration)

You reason and edit. Subagents **must not** create, edit, or delete product code.

| Use | Subagent role |
|-----|----------------|
| Before a large piece | **explore** — read spec slices, repo state, report gaps |
| After your draft / before send | **generalPurpose** — cohesion vs `low_level_spec.md`, factory Stage 3, vocabulary |
| Same | Second angle — steelman a wrong implementation order; what breaks |
| After code exists | Run tests in shell or task prompt **run gate only** — no edits |

Parallelize independent audits. Synthesize yourself; do not paste subagent reports to Swaraj.

Use **scratch reasoning** in your thinking; optional notes in agent stores only for multi-turn goals, not as law.

---

## Anti-cheat (non-negotiable)

- Locked expected values come from the **spec**, not from the code you just wrote.
- **Flip check** — wrong expectation must fail.
- **Manifest** — test IDs match spec table; no extra IDs without spec update.
- **Forbidden imports** — who-may-call-whom matrix in spec ST section.
- Implementing agent **never** judges gate green alone; machines run the commands.

---

## Scope discipline

- **One piece per goal** unless Swaraj names more.
- Do not implement piece N+1 in the same goal.
- Do not fill **open items** in the spec file; list them and stop.
- **`/goal`** — if used, objective must name the piece explicitly (e.g. "workbench spec 01 piece 3 only").

---

## References (read paths Swaraj tags)

- Factory: `/home/swarajbari/Projects/Project-X/knowledge_base/software_factory_with_coding_agents.md` — **Stage 3 — Implement the spec**
- Workbench law example: `knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md`
- Workbench pieces: `knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md`
- Repository routing: `AGENTS.md` knowledge base table; `knowledge_base/STRUCTURE.md`