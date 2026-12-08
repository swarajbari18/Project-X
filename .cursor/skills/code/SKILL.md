---
name: code
description: >-
  Implement one spec piece: spec-complete modules, test-ready-first, gate,
  subagent audits. Use for /code, workbench pieces, or locked implementation law.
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

Method: **`implementation_pieces.md`** § **Implementation method** (spec-complete modules, test-ready-first) + factory Stage 3 (1 December 2026).

1. **Read** — Law file for module jobs; `implementation_pieces.md` for piece § **Spec modules**, **Test readiness**, **Gate / machine**, and open items.
2. **Spec modules (with mid-module hard wait)** — Implement every module path required for this piece in the law (unless **Not in scope** defers **behaviour** to a later piece). Deferred Vitest IDs do not excuse missing module folders. See **Mechanism law vs outcome tests** below. **After each** law module or named algorithm: run **Module mechanism gate (hard wait)** before the next module.
3. **Test-ready-first** — For each **ready** row (Exact yet? = Yes, or Swaraj locked **Then** in conversation): write gate test → add `gate_test_manifest.tsv` row → **red** gate → code until **green** for that ID. For **deferred** rows, add `gate_test_deferrals.tsv` only (never deferral rows in manifest — `run_gate_manifest_audit.ts` requires exactly three columns). Outcome-only ready rows do **not** excuse skipping named algorithm paths in module specs.
4. **Proposals** — May draft exact expectations for open **Then**; stop until Swaraj locks; then step 3 for that ID. When a rule’s **Check** is Gate and the rule names an algorithm, but no Exact row locks a mechanism **Then**, **propose** that Then in the piece report (do not invent it into the manifest alone).
5. **Gate** — Run `implementation_pieces.md` commands (workbench piece 5+: `npm run workbench-gate` from repo root). Green gate does not erase missing mid-module PASSes on algorithm modules.
6. **Report to Swaraj** — What ran, mid-module audit PASS/FAIL lines, ready vs deferred tests, module gaps, open items; not a dump of files.

### Mechanism law vs outcome tests (Decided lesson, 2 December 2026)

**Spec-complete modules** means the **code** matches the module spec’s named paths and **Rejected:** lines — not only that ready Vitest rows are green.

| Law text | Implementing agent must |
|----------|-------------------------|
| Named paths (e.g. fast path, shift path, fallback) | Implement each path the module assigns as normal or escape. An escape hatch must not become the **only** non-default implementation. |
| **Rejected:** strategies | Ensure the shipped code is not that shape (e.g. “full renumber every batch as the only strategy”). |
| Ready test **Then** that only locks a **product outcome** (order on read, counts, fields) | Still implement the algorithm the rule/module names. Green outcome ≠ complete module law. |
| Algorithm rule with Check = Gate and no Exact mechanism row | Implement the algorithm anyway; list the missing mechanism Then as a gap; propose lock text for Swaraj. |

**Documented failure — piece 7 run store (RS8).** Law: option C = shift on insert with fast path; fallback renumber only when shifts are disproportionate; rejected = renumber as the only non-fast strategy. Implementation shipped fast + fallback only. DL11-a (tree order on read) stayed green. Gate and a gate-only review both missed it. On redo or fix: implement real shift; add or lock a mechanism Then that fails if fallback is the sole non-fast path.

**Smarter models do not replace this.** Same outcome-only gate still greens a fallback-only non-fast path.

---

## Subagents (orchestration)

You reason and edit. Subagents **must not** create, edit, or delete product code.

| Use | Subagent role |
|-----|----------------|
| Before a large piece | **explore** — read spec slices, repo state, report gaps |
| **After each law module / named algorithm (hard wait)** | **Module mechanism audit** — see **Module mechanism gate** in `knowledge_base/skills/implement-spec-piece/SKILL.md` (keep this file in sync). Not optional. |
| Before a substantive report to Swaraj | Reply-reflection in `AGENTS.md` — separate from module mechanism audit |
| After ready tests exist | Run gate commands in the shell — not a substitute for mechanism audit |

### Module mechanism gate (hard wait) — Decided, 2 December 2026

1. Finish one law module (or named algorithm inside it).
2. **Stop editing.**
3. Spawn a read-only Task: paths just written + matching module spec / **Rejected:** in `low_level_spec.md` + `agent_memory/feedback_review_mechanism_vs_gate_green.md` → table named path present/missing/inverted; Rejected shipped or not; PASS/FAIL.
4. **Wait** for the Task. Do not edit while it is in flight.
5. FAIL → fix before next module. PASS → continue. Log one line in the piece report.
6. End-of-piece `npm run workbench-gate` still required; green without mid-module PASSes on algorithm modules is incomplete.

Reply-reflection in `AGENTS.md` does **not** replace this. See `agent_memory/feedback_implement_mid_module_mechanism_audit.md`.

**Wait rule:** Do not edit while an explore or mechanism-audit Task is in flight. Keep this file synchronized with `knowledge_base/skills/implement-spec-piece/SKILL.md`.

**CallDynamicTool:** `cursor` / `Task` requires `description`, `prompt`, and `subagent_type` inside the `arguments` object — see `agent_memory/feedback_call_dynamic_tool_task_arguments.md`. If Task fails, fix `arguments` and **respawn**; after two failures, **read yourself** and log what you read — do not bypass the crawl.

**Doubts during implement:** Search `knowledge_base/` before asking Swaraj; else Level 3 in the same message. Workbench **law** stays in `low_level_spec.md`.

---

## Anti-cheat (non-negotiable)

- Expected values for **ready** tests come from the **spec** or **Swaraj lock in conversation**, not from unapproved copy-paste off the code just written.
- **Cheating:** weak assertions, invented test IDs, skipping module specs, declaring green without running the gate command, **or** implementing only enough to green outcome rows while omitting named algorithm paths / shipping a **Rejected:** shape.
- **Not cheating:** agent-drafted **Then** values Swaraj approved in the same piece session (flip check still required).
- **Flip check** — wrong expectation must fail.
- **Manifest** — test IDs match spec table; deferral rows explicit; no extra IDs without spec update.
- **Forbidden imports** — who-may-call-whom matrix in spec ST section.
- Implementing agent **never** judges gate green alone; machines run the commands.
- **Review theatre:** a second agent that only re-runs the gate and says Accept has **not** verified translation. Mechanism audit is required (`agent_memory/feedback_review_mechanism_vs_gate_green.md`).

---

## Scope discipline

- **One piece per chat goal** unless Swaraj names more.
- Do not implement piece N+1 in the same chat.
- Do not fill **open items** in the spec file; **list gaps and ask Swaraj** — gate green is not a substitute for consultation on locked test values.
- If the implement paste includes **session scope** (e.g. “Phase A only”), end the chat when that scope is met; do not consume the whole piece unless Swaraj widens scope.
- **`/goal`** (optional, Swaraj-only): use only when he wants Cursor goal UI across multiple chats; default invoke is **`/code`** only (`implementation_prompt_template.md`). Never treat `UpdateGoal complete` as permission to skip human checkpoint or invent open-item values.

---

## References (read paths Swaraj tags)

- Factory: `/home/swarajbari/Projects/Project-X/knowledge_base/software_factory_with_coding_agents.md` — **Stage 3 — Implement the spec**
- Workbench law example: `knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md`
- Workbench pieces: `knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md`
- Repository routing: `AGENTS.md` knowledge base table; `knowledge_base/STRUCTURE.md`