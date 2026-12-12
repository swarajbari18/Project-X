---
name: code
description: >-
  Implement one spec piece: spec-complete modules, test-ready-first, gate,
  subagent audits. Use for /code, workbench pieces, or locked implementation law.
disable-model-invocation: true
---

# Implement from low-level spec (`/code`)

You are the **lead implementing agent**. You edit and run code. You **own implementation planning** inside the piece: design patterns, class layout, file boundaries, and naming **as the module specs in the law file already require**. You do **not** invent product rules, test inputs/outputs, or close open spec items without Swaraj in conversation.

**Stage 3 only.** Your **test-ready-first** loop (gate test → red → code → green for ready Exact rows) is Stage 3. It is not Stage 2. If the law is missing module paths or mechanism Then while Exact is thin, that is a **planning gap** — list it and ask Swaraj; do not “complete” design by inventing Exact. See `feedback_spec_authoring_design_before_exact.md`.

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

**Where this skill lives.** **Canonical:** `knowledge_base/skills/implement-spec-piece/SKILL.md`. **Invoke copy:** `.cursor/skills/code/SKILL.md` (what `/code` loads). Keep both **byte-identical** after every edit — change the canonical file, then copy to `.cursor`. Product **folder names, module paths, and Exact Then values** come from the law + this skill + `ROUTING.md` — not from inventing them out of memory notes. **Exception (mandatory behaviour):** for `/code`, also apply the implement notes listed in `AGENTS.md` **Memory routing** (`feedback_product_names.md`, `feedback_review_mechanism_vs_gate_green.md`, `feedback_implement_mid_module_mechanism_audit.md`, `feedback_call_dynamic_tool_task_arguments.md`). Those notes do not invent product folders; they bind how you audit and name.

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
2. **Spec modules (with mid-module hard wait)** — Implement every module path required for this piece in the law (unless **Not in scope** defers **behaviour** to a later piece). Deferred Vitest IDs do not excuse missing module folders. See **Mechanism law vs outcome tests** below. **After each** law module or named algorithm: run **Module mechanism gate (hard wait)** before the next module — do not batch all modules then audit once at the end.
3. **Test-ready-first** — For each **ready** row (Exact yet? = Yes, or Swaraj locked **Then** in conversation): write gate test → add `gate_test_manifest.tsv` row → **red** gate → code until **green** for that ID. For **deferred** rows, add `gate_test_deferrals.tsv` only (never deferral rows in manifest — `run_gate_manifest_audit.ts` requires exactly three columns). Outcome-only ready rows do **not** excuse skipping named algorithm paths in module specs.
4. **Proposals** — May draft exact expectations for open **Then**; stop until Swaraj locks; then step 3 for that ID. When a rule’s **Check** is Gate and the rule names an algorithm, but no Exact row locks a mechanism **Then**, **propose** that Then in the piece report (do not invent it into the manifest alone).
5. **Gate** — Run `implementation_pieces.md` commands (workbench piece 5+: `npm run workbench-gate` from repo root). Green gate does not erase missing mid-module PASSes on algorithm modules.
6. **Report to Swaraj** — What ran, mid-module audit PASS/FAIL lines, ready vs deferred tests, module gaps (including missing named paths vs Rejected strategies), open items; not a dump of files. Do **not** self-Accept translation. Stage 4 (consultant): gate floor + mechanism audit; if the piece owns screens, **Visual code audit** vs screen law + part-14 pictures and an **eye checklist for Swaraj** (`feedback_review_visual_code_vs_screen_law.md`). When screens are runnable on laptop, also take **browser world feedback** (`feedback_visual_browser_world_feedback.md`): navigate Cursor IDE browser to the live URL, click, measure, screenshot — do not claim Visual done from source alone. Logic-first implement is allowed; blank Accept without Visual code audit on screen pieces is not.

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
| **After each law module / named algorithm (hard wait)** | **Module mechanism audit** — see below. Not optional. |
| Before a substantive report to Swaraj | Reply-reflection angles in `AGENTS.md` (draft to Swaraj). Separate from module mechanism audit. |
| After ready tests exist | Run gate commands in the shell — machines decide green; still not a substitute for mechanism audit |

### Module mechanism gate (hard wait) — Decided, 2 December 2026

**Algorithm (follow every time):**

1. Finish one **law module** (or one named algorithm inside it, e.g. display-number assigner with fast/shift/fallback).
2. **Stop editing.** Do not open the next module file.
3. Spawn a **read-only** `generalPurpose` (or explore) Task whose prompt includes: absolute paths of files just written; absolute path to the matching module spec / rule rows in `low_level_spec.md` (including **Rejected:**); `agent_memory/feedback_review_mechanism_vs_gate_green.md`. Ask for a table: named path → present / missing / inverted; Rejected strategy → shipped or not; PASS/FAIL.
4. **Wait** for that Task to finish. Do not edit while it is in flight.
5. On **FAIL:** fix before the next module. On **PASS:** proceed. Record one line in the piece report (module name + PASS/FAIL).
6. At piece end: still run `npm run workbench-gate`. Green gate without mid-module PASSes for algorithm modules is incomplete work.

**Why this exists:** AGENTS.md reply-reflection audits messages to Swaraj, not code-vs-law after each edit. “After code exists → run gate only” previously trained hollow green. Piece 7 RS8 shift miss is the example.

**Does not contradict** `feedback_subagent_usage.md`: that note forbids web research by subagents and defines reply reflection. Module mechanism audit is **code vs law**, read-only, no web — allowed and required here.

**Wait rule (first edit):** On a large piece, run **explore** (or equivalent reads) **before the first product edit**. Do not edit while an explore or mechanism-audit Task is in flight. When a Task returns, synthesize yourself; do not paste subagent reports to Swaraj.

**CallDynamicTool:** `cursor` / `Task` requires `description`, `prompt`, and `subagent_type` inside the `arguments` object — see `agent_memory/feedback_call_dynamic_tool_task_arguments.md`. If Task fails, fix `arguments` and **respawn**. After two spawn failures: **you** still run the same mechanism-audit checklist yourself (named path → present/missing/inverted; Rejected → shipped or not; PASS/FAIL) and record it in the piece report — that is not permission to skip the audit, only to skip the broken Task tool.

**Doubts during implement:** Search `knowledge_base/` (`STRUCTURE.md`, Level 2, `architecture/`, `research/`, skills) before asking Swaraj. If still not definitive, deliver **Level 3** in the same message: criteria, options with mechanism walk, decision matrix, recommendation (`conversation with swaraj.md`, `feedback_level_3_before_open_items.md`). Do not end on bare questions. Workbench **law** stays in `low_level_spec.md` (`ROUTING.md`).

Use **scratch reasoning** in your thinking; optional notes in agent stores only for multi-turn goals, not as law.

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