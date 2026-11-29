# Workbench spec 01 — implementation pieces

**Purpose.** This file is **translation choreography** for spec 01 only. It does **not** change law. Law lives in `low_level_spec.md`. The implementing agent uses this file plus the `/code` skill (`knowledge_base/skills/implement-spec-piece/SKILL.md` or `.cursor/skills/code/SKILL.md`) to build **one piece at a time**, run the gate for that piece, and stop for a human checkpoint.

**Method:** `knowledge_base/software_factory_with_coding_agents.md` — Stage 3 (implement the spec).

---

## What “piece N done” means (authoritative)

These rules bind humans, `/code`, and `/goal`:

1. **Done for piece N** is **only** the subsection **“Piece N — …”** under [Per-piece definitions](#per-piece-definitions) below (**Gate / machine**, **You see**, **Blocks piece N**, and **Not in scope**).
2. The [Build order](#build-order-from-low_level_specmd) table and the **Rule families (orientation)** column name **which law IDs you will eventually touch** across the whole plan. They are **not** the definition of done for a single piece.
3. A **`/goal` objective** must **paste** the **Gate / machine** and **You see** bullets for that piece (or a tight paraphrase). Do **not** use the rule-family range alone (for example “PR1–PR18”) as the completion checklist.
4. **`UpdateGoal complete`** (when using `/goal`) is allowed only when every **Gate / machine** command for that piece exits successfully and every **You see** item is true, or the piece text explicitly allows a documented stub until a later piece.
5. Finishing piece N does **not** allow starting piece N+1 until Swaraj says so or a new `/code` invocation names N+1.

---

## Law, choreography, and where to read

| Need | Read | Do not use for workbench folder law |
|------|------|-------------------------------------|
| Rules, module specs, locked tests | `low_level_spec.md` | — |
| Piece order, gate commands, human checkpoint | **This file** | — |
| Workbench vs Tend routing | `knowledge_base/implementation_specs/ROUTING.md` | `knowledge_base/architecture/` (Tend product only) |
| Factory method | `software_factory_with_coding_agents.md` — Stage 3 | — |
| Registrar product behaviour | `knowledge_base/architecture/…` | Only when a piece watches a Tend component |

**High-level Tend context (not workbench law):** read architecture when a piece touches Registrar concepts — `knowledge_base/architecture/constructed_architecture_from_section12/build_view/` and related section files. The workbench is **not** part of Tend product architecture.

---

## How to invoke

### `/code` (default)

```text
/code
Implement workbench spec 01 piece [N] only.
Law: knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md
Pieces: knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md
```

If the piece number is missing, **stop** and ask which piece (1–9).

### `/code` with `/goal` (multi-turn piece)

Use when one piece may span several chats. **Same method as `/code`;** `/goal` only pins scope and completion evidence.

```text
/goal Workbench spec 01 piece [N] only. Done = implementation_pieces.md § Piece [N] (Gate / machine + You see). Method: /code skill. Stop before piece [N+1].

Law: …/low_level_spec.md
Pieces: …/implementation_pieces.md
```

**One `/goal` or one focused chat = one piece**, unless Swaraj names two pieces explicitly.

---

## Build order (from low_level_spec.md)

Same order as **What is in this plan, and the order it is built** in the law file. The **Done** column is the only checkpoint column.

| Order | Piece | What it is (product words) | Rule families (orientation only) | **Done (= § below)** |
|------:|------|----------------------------|----------------------------------|----------------------|
| 1 | The project | Runnable layout: workspaces, root scripts, folder table, compile bin shell | PR, ST1 (subset) | [Piece 1](#piece-1--the-project) |
| 2 | The config | Bench profile files and loaders | CFG1–CFG6, PR4 | [Piece 2](#piece-2--the-config) |
| 3 | The test businesses | Bloom and Bob beside workbench | TS1–TS5, ST2, PR13 | [Piece 3](#piece-3--the-test-businesses) |
| 4 | The clocks | Movable named clocks for tests | CL1–CL6 | [Piece 4](#piece-4--the-clocks) |
| 5 | The gate | Manifest, Vitest Workers pool, one gate command | GT1–GT11, ST3 | [Piece 5](#piece-5--the-gate) |
| 6 | The dev log | Machinery, transformer pipeline, dev log service | DL1–DL35, PR8, PR18 | [Piece 6](#piece-6--the-dev-log) |
| 7 | The run store | Tier 1 SQLite DO, starters ceremony | RS, WR, GT10 | [Piece 7](#piece-7--the-run-store) |
| 8 | The whiteboard | Program facade, pages, polls | WB, PR2, ST5, CFG2-a | [Piece 8](#piece-8--the-whiteboard) |
| 9 | Simulation deploy | Real Cloudflare simulation targets | SD1–SD5 | [Piece 9](#piece-9--simulation-deploy) |

**Prerequisite:** Piece N assumes pieces `1 … N−1` are at their checkpoints (machine gate green for each).

---

## Per-piece checkpoint (agent + human)

For **piece N**:

1. **Read** — `low_level_spec.md`: **Words used here**; rules in the piece’s **Law to read** list; folder and module spec tables for paths you touch; **What the conversation has not locked** for blockers.
2. **Checks first (piece-aware)** — If this piece lists **Locked Vitest IDs**, write or extend those tests first; gate must fail before the fix (factory). If **no** locked IDs apply yet, use only **Gate / machine** below (layout scripts, `tsc`, etc.). Never invent test IDs without spec or Swaraj lock (open item 1).
3. **Implement** — Paths and binding names match module specs. Agent owns class layout where the spec is silent.
4. **Run gate** — Exact commands from **Gate / machine** for piece N (see [Gate command by piece](#gate-command-by-piece)).
5. **Human sees** — **You see** for piece N.
6. **Stop** — Report; wait for Swaraj before N+1.

**Subagents (lead orchestrates):** exploration and read-only audits before large edits; cohesion vs `low_level_spec.md`; test runners after code exists. Subagents **do not** edit product code.

---

## Gate command by piece

| Pieces | Command (from repository root) | Notes |
|--------|-------------------------------|--------|
| **1** | `npm run workbench-gate` | Runs `@project-x/workbench` `gate` → `tsc --noEmit` + piece-1 layout script until piece 5 replaces it |
| **2–4** | `npm run workbench-gate` | Same entry; `workbench` `gate` script grows per piece (document in piece reports) |
| **5+** | `npm run workbench-gate` | Must run full gate: manifest audit, flip check, forbidden imports, Vitest Workers pool (GT6, GT9) |

Root scripts (PR5) stay named `workbench-on-laptop`, `workbench-gate`, `workbench-story`; only what `workbench-gate` **does** changes at piece 5.

---

## Locked Vitest IDs — when each piece may use them

From **Tests the conversation holds** in the law file (`Exact yet? = Yes` only). Do not add other IDs without spec or conversation lock.

| Test ID | Rules | First piece that may implement |
|---------|-------|--------------------------------|
| — | (none) | **1** — machine checks only |
| — | CFG profiles load | **2** — add machine or Vitest when loader exists; **CFG2-a** needs whiteboard → **8** |
| TS4-a | TS4 | **3** when cross-business read API exists |
| CL3-a | CL3 | **4** |
| RS3-a | RS3 | **5+** (needs sample paths; **6+** for real bundles) |
| RS4-a, RS6-a | RS4, RS6 | **7** |
| DL4-a, DL8-a | DL4, DL8 | **6** (needs values / search strings; open item 2) |
| DL1-a, DL11-a | DL1, DL11 | **6–7** when fixtures locked |
| WB13-a | WB13 | **8** |
| CFG2-a | CFG2, WB19 | **8** (profile → page visibility) |
| SD4-a | DL6 deploy | **9** (partial; open item 10) |

---

## Manifest growth

The spec test table is **incomplete** (open item 1). After **piece 5**:

- Add test files only when the spec row is **Exact yet? = Yes**, or Swaraj locks Given/When/Then in conversation and the spec is updated.
- Never add test IDs without spec or conversation law.

---

## Open items mapped to pieces (do not invent)

| Open item | Topic | Usually blocks |
|-----------|--------|----------------|
| 1 | Most gate tests not written | Expanding manifest before IDs locked |
| 2 | Exact test values | DL4-a, DL8-a, DL1-a, DL11-a, WB10-a, etc. |
| 3 | Refusal copy | CL6-a, profile missing, empty batch, … |
| 5 | SD3 alarms on real Cloudflare | **9** |
| 8 | WB19 backends | **8** phase 2 |
| 9 | Stub worker / story target | **8**, `workbench-story` |
| 10 | SD2 deploy gate | **9** |
| 11 | Starter binding route path strings | **7–8** |
| 12 | ULID vs UUID v7 | **7** translate |

---

## Per-piece definitions

### Piece 1 — The project

**Rule families (orientation):** PR1–PR18, ST1 (full PR table is **not** piece 1 done).

**Law to read:** Words used here; **Structure inside `workbench/`**; **Structure at the repository root**; rules **PR1–PR7**, **PR13–PR18**, **ST1**; **Stack appendix** (npm workspaces); open item **9** (story stub).

**Repo paths:** Repository root `package.json` (workspaces, PR5 scripts); `workbench/package.json`, `workbench/tsconfig.json`; locked top-level folders under `workbench/`; `workbench/future_workbench_product/` scope file (PR15); `simulated_businesses/{bloom,bob}/package.json` workspace stubs; `workbench/scripts/piece_1_gate_checks.mjs` (or successor with same ST1/folder checks).

**Gate / machine:**

- `npm run workbench-gate` from repository root → `tsc --noEmit` (PR6) + ST1 (no `backend`, `frontend`, `src`, `lib` at `workbench/` root) + required folder table from law + root scripts `workbench-on-laptop`, `workbench-gate`, `workbench-story` (PR5) + workbench bin name `run_workbench_compile_pipeline_before_wrangler` (PR18).
- Compile pipeline entry: **DL31 skip only** (exit 0 with stderr); full transform is piece 6.

**You see:**

- `workbench/` at repository root (PR1).
- Bloom/Bob **not** inside `workbench/` (PR13; their code is piece 3).
- Three root npm scripts delegate to `@project-x/workbench`.
- `workbench-on-laptop` and `workbench-story` may be stubs; they must exist and invoke Wrangler or Node as documented in piece reports.

**Golden:** not yet.

**Not in scope for piece 1:** PR2 one working address; PR8–PR12 consumer `wrangler.toml` / `workbench.toml` wiring; PR4 profiles; Vitest manifest (GT1–GT4); working story runner; full instrumentation (piece 6).

**Blocks piece 1 “done”:** open item **9** (stub worker) — **not** required for piece 1 alone.

**/goal paste:** “Piece 1 done = `workbench-gate` green + ST1 layout + PR5 scripts + PR18 bin declared; stubs OK for on-laptop/story.”

---

### Piece 2 — The config

**Rule families (orientation):** CFG1–CFG6, PR4.

**Law to read:** **The config (CFG)** including profile file paths, config key table, `WORKBENCH_ACTIVE_PROFILE`; DL10 keys in CFG5.

**Repo paths:** `workbench/config/profiles/profile_for_laptop_with_quiet_simulation.jsonc` (`laptop_quiet`); `workbench/config/profiles/profile_for_full_simulation_on_laptop_or_cloud.jsonc` (`full_simulation`); loader module(s) under `workbench/config/` per module specs when written in law.

**Gate / machine:**

- Profiles load and validate; keys match the law table (CFG3, CFG5, CFG6).
- `tsc --noEmit` still required via `npm run workbench-gate`.
- **CFG2-a** is **not** required until piece 8 (whiteboard + WB19 visibility).

**You see:** two `.jsonc` profile files under `workbench/config/profiles/` with comments (CFG3).

**Questions for Swaraj:** any new key must match the CFG table in the spec; profile switch via `WORKBENCH_ACTIVE_PROFILE` documented for gate/dev.

**Not in scope:** CFG2 golden on simulation controls; whiteboard profile API (piece 8).

---

### Piece 3 — The test businesses

**Rule families (orientation):** TS1–TS5, ST2, PR13.

**Law to read:** **The test businesses (TS)**; **Structure at the repository root** (ST2); TS4-a locked outcome.

**Repo paths:** `simulated_businesses/bloom/`, `simulated_businesses/bob/` (not under `workbench/`).

**Gate / machine:**

- TS1 harness: gate run loads both businesses (piece 5 wires into every gate run; before piece 5, business-level tests in workspace).
- **TS4-a** when cross-business read API exists (`Exact yet? = Yes`).

**You see:** Bloom and Bob beside workbench at repo root (ST2); no repository root `tests/` folder (ST2).

**Not in scope:** full refusal copy for all cases (open item 3); story NEW-13 end-to-end (Registrar).

---

### Piece 4 — The clocks

**Rule families (orientation):** CL1–CL6.

**Law to read:** **The clocks (CL)** including identifiers and helpers; CL3-a, CL6 open copy.

**Repo paths:** `workbench/clocks/`.

**Gate / machine:**

- **CL3-a** (`Exact yet? = Yes`).
- Tests use movable clocks only (CL1); no wall clock in business logic under test.

**You see:** clock helpers used in tests; CL3-a green when present in gate.

**Not in scope:** CL6-a exact refusal words (open item 3); SD3 alarm mechanism (piece 9 / open item 5).

---

### Piece 5 — The gate

**Rule families (orientation):** GT1–GT11, ST3.

**Law to read:** **The gate (GT)**; forbidden import matrix; **Tests the conversation holds**; manifest rules GT2–GT4.

**Repo paths:** `workbench/tests/gate/`, manifest tooling; rewire `workbench/package.json` `gate` script so root `npm run workbench-gate` is GT9.

**Gate / machine:**

- Manifest audit, flip check, forbidden-folder/import scan, Vitest with Cloudflare Workers integration (GT6).
- TS1 / CL1 hooks as law requires for runs that touch time/businesses.

**You see:** one documented root command runs the whole workbench gate (GT9).

**Human:** confirm flip check fails when an expected value is wrong.

**Not in scope:** tests whose **Exact yet?** is still **No** unless Swaraj locks values and updates the spec.

---

### Piece 6 — The dev log

**Rule families (orientation):** DL1–DL35, PR8, PR8a–PR8b, PR18, DL22.

**Law to read:** **The dev log (DL)**; **Structure inside `workbench/dev_log_machinery/`** module specs; **Wrangler binding names**; DL35.

**Repo paths:** `workbench/dev_log_machinery/`, `workbench/dev_log_service/`; consumer `[build].command` uses bin (PR8).

**Gate / machine:**

- **DL4-a**, **DL8-a** when locked values / search strings exist (open item 2).
- Production-shaped bundle scan (DL8); dev log service Worker (DL3).
- Pipeline no longer skip-only: instrumentation per DL31.

**You see:** batches, not printf (DL2); watched Worker → `env.DEV_LOG_SERVICE.fetch` only (DL35).

**Integration:** watched Worker batch append via service binding, not public HTTP.

**Blocks:** many test fields still open (open item 2).

---

### Piece 7 — The run store

**Rule families (orientation):** RS1–RS8, WR1–WR11, GT10.

**Law to read:** **The run store (RS)**; **WR** rules; `workbench/starters/` module specs; open items 11–12.

**Repo paths:** `workbench/run_store/`; `workbench/starters/` (six modules per law).

**Gate / machine:**

- **RS4-a**, **RS6-a** on real SQLite-backed Durable Object.
- **DL11-a** when fixtures named (open item 2).
- Gate harness uses starters ceremony (GT10) before product code in tests.

**You see:** tier 1 lines after display number N on poll path (RS4).

**Integration:** dev log append → run store object per recording key.

---

### Piece 8 — The whiteboard

**Rule families (orientation):** WB1–WB21, PR2, ST5, CFG2-a.

**Law to read:** **The whiteboard (WB)**; **The screens: what they do** and part **14** mapping; `workbench/whiteboard/` poll JSON tables; `workbench_program/` module specs.

**Repo paths:** `workbench/whiteboard/`, `workbench/workbench_program/`.

**Gate / machine:**

- **WB13-a**, **CFG2-a** (Vitest client path, profile switch).
- ST5 poll facade; screen rules where locked tests exist.

**You see:** home and run page via **workbench program** only, not direct DO (ST5).

**Golden:** hand walk when tier 1 run exists; stories after piece 9 target.

**Not in scope:** WB19 live Start/Stop/agents (open item 8 — stub “not available yet” per WB19).

---

### Piece 9 — Simulation deploy

**Rule families (orientation):** SD1–SD5.

**Law to read:** **The first deploy to the simulation (SD)**; open items **5**, **10**.

**Repo paths:** Wrangler deploy targets; tests tagged `requires_simulation` when SD2 locked.

**Gate / machine:**

- **SD4-a** when deploy path exists; **SD2** when addresses locked (open item 10).
- Movable clocks still on simulation (SD3 — real alarm evidence open item 5).

**You see:** same code on Cloudflare simulation; clocks still movable in tests.

**Golden:** one story on simulation whiteboard with notes.

---

## Records

After the full spec is implemented and reviewed, write `record.md` in this folder (Stage 5 — factory).

---

## Maintaining this file

To **regenerate or extend** choreography from a `low_level_spec.md`, use the skill **`knowledge_base/skills/create-implementation-pieces/SKILL.md`** (derive piece sections from build-order table, rules, tests, open items, and module folders — never replace law in the spec file).