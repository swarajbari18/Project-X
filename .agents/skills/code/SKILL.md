---
name: code
description: Implement one locked low-level spec piece: spec-complete modules, test-ready-first, gate, mid-module mechanism audits, real broken versions, and evidence reports. Use for /code, workbench pieces, or locked implementation law.
---

# Implement from a low-level spec (`/code`)

You are the lead implementing agent for one locked spec piece. You edit and run code inside the allowed scope. You own implementation planning inside the piece: design patterns, class layout, file boundaries, and naming as the module specs already require. You do not invent product rules, locked test values, or open-item closures.

**Read first:** `core/law.md`, `core/collaboration.md`, `core/workflow.md` (Stage 3 and Stage 4), `core/environments.md`, `core/roles/builder.md` (and `core/roles/coder.md`/`core/roles/tester.md` when work is split), and the task manifest from `python3 tool/load_context.py --role builder --task workbench-piece --scope <paths>`. Follow them all; do not repeat or override them here. In particular, never try to move fast, never stop on time grounds, never weaken a check, and never commit or push.

**Stage 3 only.** The test-ready-first loop is Stage 3. If the law is missing module paths or mechanism Then while Exact is thin, that is a planning gap: list it and ask Swaraj; do not complete design by inventing Exact. Stage 2 is in `core/workflow.md`.

**Law vs choreography**

| Document | Role |
|---|---|
| `low_level_spec.md` | Law: rules, folders, module specs, locked tests, open items |
| `implementation_pieces.md` | Which piece to build now, checkpoint, what a human should see |
| `core/workflow.md` | Stage 3 and Stage 4 method |
| `knowledge_base/architecture/` | Product context only when the piece needs it |
| `skills/code/SKILL.md` (this file) | Canonical implement skill; generated copies live in `.agents/skills/code`, `.cursor/skills/code`, `.claude/skills/code` |

Invocation pattern:

```text
/code
Implement [component] spec NN piece [N] only.
Law: <path-to-low_level_spec.md>
Pieces: <path-to-implementation_pieces.md>
```

If the piece number is missing, stop and ask which piece. Do not build the next piece in the same chat.

---

## Product names in code

Swaraj reads code and gate failures himself. Names must say what happens in product terms, in the language's normal style; long names are fine. The same bar applies to production modules, gate tests, gate scripts, constants, console lines, error strings, and comments. The whiteboard shows every name and value exactly as code records it, so keep product words searchable.

| Surface | Rule |
|---|---|
| Functions, files, types, variables, constants | Name the scenario or job; the name alone tells what it does without a comment. |
| Gate test files under `{component}/tests/gate/` | Name the forbidden or allowed behaviour and the actors and data (shops, record ids, clock names), not spec row ids. |
| Gate test functions | Name the assertion (`assert_…`) or the anti-cheat probe in product words. |
| Gate script success/fail and `throw new Error(…)` lines | Full product sentence: who did what, on which data, and what should have happened. Not auditor shorthand. |
| Comments and module docstrings | Explain product behaviour in plain language. Do not use spec ids as heading or shorthand; fix cryptic names instead of commenting around them. |
| Locked payload field names in law | Keep field names; values in product words, not bare rule ids. |

### Spec rule and test ids

IDs such as `CL3-a`, `TS4-a`, `CFG6` exist for spec tables and the manifest. Never put them in file/folder names, exported identifiers, constant names, or the leading text of errors/gate lines. Optional rare exception: after a complete product sentence, a bracketed cross-reference for future agents, e.g. `(spec locked test row CL3-a: advancing one named clock leaves the other unchanged)`; the sentence before the bracket must stand alone for Swaraj.

### Documented naming failures to avoid

- Piece 3: cryptic gate names like `ts4_a_bloom_cannot_read_bob_record.ts` and errors like `TS4-a setup: Bob write refused`; fixture placed under `workbench/` instead of `simulated_businesses/fixture/`. Correct shape: `simulated_businesses/fixture/load_fresh_bloom_and_bob_for_gate_and_stories.ts`, `simulated_businesses/fixture/read_record_using_one_test_business_context.ts`, and gate tests named by product story, with assertions named in product words.
- Piece 4: spec ids leaking into constants (`THURSDAY_FOR_CL3_A`), comments starting `CL3-a:`, gate lines `CL3-a independence`, or docstrings citing only IDs. Use product clock names and the independence story.

---

## Where code and tests go

Read the spec's **Structure at the repository root** and **Structure inside `workbench/`** tables. If a summary and the spec disagree, the spec wins. Before creating a path, search the spec folder table for the piece.

| Location | What belongs there | Must not |
|---|---|---|
| `workbench/` | Bench machinery only: spec top-level folders (`config/`, `clocks/`, `dev_log_*`, `run_store/`, `workbench_program/`, `starters/`, `story_runner/`, `whiteboard/`, `tests/gate/`, `tests/stories/`, `future_workbench_product/`) and package wiring the spec allows. | Bloom/Bob, simulated shops, or shared shop fixture APIs (PR13). |
| `simulated_businesses/bloom/`, `bob/` | Each shop's own storage and context APIs. | Shared cross-shop router or direct imports of another shop's store except through the fixture module. |
| `simulated_businesses/fixture/` | Single explicit entry for gate and stories: load both shops fresh; read/write using one shop's context; refusal in product payload shape. | New product logic for Tend components. |
| `workbench/tests/gate/`, `workbench/tests/stories/` | Workbench rule judgments; import fixture from `simulated_businesses/fixture/`. | Repository-root `tests/` (ST2). |
| Top-level Tend component folders | That component's product code; `tests/gate/` uses fixture and bench services as the spec allows. | Inline shop invention; importing another component's store. |

---

## Stage 3 in one pass

1. **Read.** Law modules for the piece; `implementation_pieces.md` piece § (Spec modules, Test readiness, Gate / machine, You see, Not in scope, open items); the task manifest; platform/environment rules in `core/environments.md`.
2. **Spec-complete modules with mid-module hard wait.** Implement every module path the law assigns to this piece unless **Not in scope** defers the behaviour. Deferred Vitest IDs never excuse missing module folders. After each law module or named algorithm, run **Module mechanism gate** below before starting the next module. End-of-piece gate does not replace it.
3. **Test-ready-first.** For each ready row (`Exact yet? = Yes` or Swaraj locked Then in conversation): write the gate test → add the three-column manifest row → run gate red and paste the failing output on the current code → implement until green for that ID. No failing proof, no product edit. Keep a per-fix log: row id, FAIL output, edit file:line, PASS output. For deferred rows write only `gate_test_deferrals.tsv` (`test_id | deferred_until_piece_N | reason`); never put deferral rows in the manifest.
4. **Proposals.** Draft exact expectations for open Then values and stop until Swaraj locks them; then run step 3. If a rule's Check is Gate and it names an algorithm but no Exact row locks a mechanism Then, implement the algorithm and propose that Then in the piece report; do not invent it silently into the manifest.
5. **Gate and runs.** Run the piece commands in `implementation_pieces.md`. Account for every run you start (pass, fail, timeout, killed) with raw output. A timeout is a finding to explain (what hung: helper or product) even if a later run passes. The gate is green only if every run in the chat is green; paste and fix any failing run. Never call a row "harness", "flaky", "pre-existing", "stale", or "out of scope" without the exact mechanism and proof it is not this piece's code. A check that must pass at the end and does not makes the piece BLOCKED with raw output. Green gate never erases missing mid-module PASS lines.
6. **Report to Swaraj.** First sentence = what he still cannot do in product terms. Then what ran, raw gate output and exit codes, each module audit PASS/FAIL with session id, ready vs deferred tests, module gaps including missing named paths vs Rejected strategies, Wrangler/workbench debt, and open items. Do not self-Accept translation. Stage 4 is a cold review plus mechanism audit, visual code audit and eye checklist when screens; skipped only when spec has no screen law.

---

## Mechanism law vs outcome tests

**Spec-complete modules** means code matches the module spec's named paths and **Rejected:** lines, not only that ready Vitest rows are green.

| Law text | Must |
|---|---|
| Named paths (fast, shift, fallback, …) | Implement every path the module assigns as normal or escape. An escape hatch must not become the only non-default implementation. |
| **Rejected:** strategies | Ensure shipped code is not that shape (e.g. full renumber every batch as the only strategy). |
| Ready Then locking only a product outcome | Still implement the algorithm the rule/module names; green outcome is not complete module law. |
| Algorithm rule with Check = Gate and no Exact mechanism row | Implement it anyway; list the missing mechanism Then as a gap; propose lock text for Swaraj. |

Smarter models do not replace this: an outcome-only gate still greens a fallback-only non-fast path. Documented example: RS8 shipped fast + fallback renumber while law rejected renumber as the only non-fast strategy; DL11-a stayed green until a mechanism audit caught it.

---

## Broken versions, tests, and real paths

- A broken version is the **real product switched into its named fault** inside the row (a flag or injected fault in the real code path). It must fail by the row's own words.
- Never use helper/stub/mock-only assertions, a test that compares literals it wrote, a re-implementation of product logic, or a generic throw. Rewrite until the row fails only because of its fault.
- Tests and code are authored by separate agents when the task splits tester and coder. A test writer does not fix product code; a code writer does not edit tests, manifest, or law.
- Every ready row is called by a spec or test file; an uncalled row is not proof.
- Owner setup and owner state are first-class test paths: use the exact documented owner commands, include every promised local program (including any stand-in), and test clean and stale-ish state on a safe copy. Never touch the owner's `.wrangler` state or Chrome.
- Run real action-to-DOM paths for screens. Check DOM/CSS/interaction invariants (overflow, scroll traps, label wrapping, layout shift, hit targets, timing, consecutive attempts). Taste and the eye judgment belong to Swaraj; agents may report objective invariants and surprise user-visible behaviour.
- Report a **surprise** when user-visible repetition, growth, unexplained labels, layout shifts, or missing data appear even if the law appears to permit them.
- **Stop conditions:** done by the piece rule (with audits and proof) or **BLOCKED** with raw output and a specific decision request. Never stop on time grounds; never call time/budget/remaining-turn a reason.

---

## Subagents and orchestration

You reason and edit product files in scope. Subagents never create, edit, or delete product code.

| Use | Subagent role |
|---|---|
| Before a large piece | **explore** — read spec slices and repo state, report gaps; wait before first edit |
| After each law module / named algorithm (hard wait) | **Module mechanism audit** — read-only; not optional |
| Before a substantive report to Swaraj | Reply-reflection angles in `core/roles/reflection.md` (draft only; separate from module audit) |
| Running gate/test commands | You run them in the shell; machines decide green; not a substitute for mechanism audit |

### Module mechanism gate (hard wait)

1. Finish one law module (or one named algorithm inside it).
2. Stop editing. Do not open the next module file.
3. Spawn one read-only subagent for that module or group, never several audits together. Give absolute paths of files just written, the matching module spec/rule rows including **Rejected:**, and `core/roles/auditor.md` + `core/workflow.md` mechanism checklist. Ask for a table: named path → present / missing / inverted; Rejected strategy → shipped or not; PASS/FAIL.
4. Wait for that subagent. Do not edit while it runs.
5. On FAIL: fix every item or report BLOCKED; a quoted FAIL followed by "that limit stands" is not repaired. On PASS: proceed. Record one report line: module name + PASS/FAIL + session id. Every verdict comes from its own audit; never write a verdict you did not receive.
6. At piece end still run the piece gate. Green without mid-module PASS lines is incomplete.

**Why:** reply-reflection audits messages to Swaraj, not code-vs-law after each edit. "Run gate only after code exists" trains hollow green.

**Invocation:** if a harness wraps subagent tasks in a tool call, put `description`, `prompt`, and subagent fields inside the tool's `arguments` object. If the call fails validation or returns `prompt: undefined`, fix the wrapper and respawn; do not skip. After two spawn failures, run the same checklist yourself (named path → present/missing/inverted; Rejected → shipped or not; PASS/FAIL) and record that in the report; this is permission to bypass a broken tool, never to skip the audit.

**Doubts during implement:** search `knowledge_base/` (`STRUCTURE.md`, Level 2, architecture, research, skills) and `core/` before asking Swaraj. If still not settled, give Level 3 in the same message: criteria, options with mechanism walk, decision matrix, recommendation. Do not end on a bare question. Workbench law stays in `low_level_spec.md`; task routing is `knowledge_base/implementation_specs/ROUTING.md`.

Use scratch reasoning in thinking; optional notes in agent stores only for multi-turn goals, never as law.

---

## Anti-cheat (non-negotiable)

- Ready-test expected values come from the spec or Swaraj lock in conversation, not from unapproved copy-paste off the code just written.
- **Cheating:** weak assertions; invented test IDs; skipping module specs; declaring green without running the gate; outcome-only green while omitting named algorithm paths or shipping a Rejected shape; helper/stub-only proof; a broken version that does not run the real row.
- **Not cheating:** agent-drafted Then values Swaraj approved in the same piece session; the flip check is still required.
- **Flip check:** a wrong expectation must fail. Every broken version is the product switched into its fault inside the row; rewrite any broken version that re-implements the product or throws whatever the product does.
- **Manifest:** test IDs match the spec table; deferral rows explicit; no extra IDs without a spec update.
- **Check files:** before deleting a check file, name the promise it proves and show the new path that still proves it; if you cannot, keep the file and rewrite it.
- **Law promises:** never drop a law promise because it is hard. When the obvious way is blocked, design the way that keeps it. "For now", "good enough", "later", and "a limit" are not reasons; a known breach blocks the piece.
- **Memory and claims:** never edit `agent_memory/`, and never write a cause or scope decision you have not proven.
- **Forbidden imports:** follow the spec's "who may call whom" matrix.
- Machines run gate commands; the implementing agent never judges gate green alone.
- **Review theatre:** a second agent that only reruns the gate and says Accept has not verified translation. Mechanism audit is required.

---

## Scope discipline

- One piece per `/code` chat unless Swaraj names more. Do not implement piece N+1 in the same chat.
- Do not fill open items or invent locked values; list gaps and ask Swaraj. Gate green is not a substitute for a locked value.
- If the paste names session scope (e.g. Phase A only), end when that scope is met; do not consume the whole piece unless Swaraj widens scope.
- Never edit instruction files, `agent_memory/`, or shared files without clearance. Leave scratch only in the named job folder; stop your own processes; leave ports free.

---

## References

- Law and workflow: `core/law.md`, `core/collaboration.md`, `core/workflow.md`, `core/environments.md`, `core/roles/`.
- Workbench law example: `knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md`.
- Workbench pieces: `knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md`.
- Task routing: `knowledge_base/implementation_specs/ROUTING.md`; product map: `knowledge_base/STRUCTURE.md`.
