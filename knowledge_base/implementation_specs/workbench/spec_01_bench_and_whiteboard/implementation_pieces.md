# Workbench spec 01 — implementation pieces

**Purpose.** This file is **translation choreography** for spec 01 only. It does **not** change law. Law lives in `low_level_spec.md`. The implementing agent uses this file plus the `/code` skill (`knowledge_base/skills/implement-spec-piece/SKILL.md` or `.cursor/skills/code/SKILL.md`) to build **one piece at a time**, run the gate for that piece, and stop for a human checkpoint.

**Method:** `knowledge_base/software_factory_with_coding_agents.md` — Stage 3 (implement the spec).

---

## What “piece N done” means (authoritative)

These rules bind humans and `/code`:

1. **Done for piece N** is **only** the subsection **“Piece N — …”** under [Per-piece definitions](#per-piece-definitions) below.
2. The [Build order](#build-order-from-low_level_specmd) table and the **Rule families (orientation)** column name **which law IDs you will eventually touch** across the whole plan. They are **not** the definition of done for a single piece.
3. A **`/code` paste** (and the human checkpoint) must treat **Gate / machine**, **What the owner sees**, and **Tests due now** as the completion checklist (or a tight paraphrase). Do **not** use the rule-family range alone (for example “PR1–PR18”) as the completion checklist.
4. Piece N is **done** only when every **Gate / machine** command for that piece exits successfully and every **What the owner sees** item is true, or the piece text explicitly allows a documented stub until a later piece.
5. Finishing piece N does **not** allow starting the next piece until Swaraj says so or a new `/code` invocation names that piece.
6. No agent judges how a screen looks. Every screen test is either a machine check on the page code and the poll answers, or an **EYE CHECK** line for the owner, saying the action and exactly what to look at.

---

## Implementation method (Stage 3 — binds `/code`)

**Spec-complete modules, test-ready-first.** Choreography schedules work; **`low_level_spec.md` is law.**

1. **Modules (always for this piece):** Implement every module folder and product job the law file assigns to piece N, unless **What it must not build** under that piece’s § explicitly defers it. Deferred **tests** do not defer required **module code**. Named algorithm paths and **Rejected:** lines in module specs are required code (see `/code` skill § **Mechanism law vs outcome tests**).
2. **Tests — ready:** A spec test row is **test-ready** when **Exact yet? = Yes**. For each **ready** row this piece owns: write the test → the test must **fail** on the named broken version → implement until **green** (factory Stage 3, flip check, manifest). Every test measures the effect itself: the stored row, the sent request, the drawn page, or the built file. It never believes a label the code reports about itself.
3. **Tests — deferred:** When a row needs a later piece, record in `workbench/tests/gate/gate_test_deferrals.tsv` (`test_id`, `deferred_until_piece_N`, `reason`). **Never** in `gate_test_manifest.tsv` (GT1/GT4: three columns only). No silent drops. When ready, remove deferral row, add manifest row, test-first.
4. **Open item 2:** Missing **Then** blocks a **faithful** test for that ID until the spec locks values. It does **not** block building modules in the current piece.
5. **Anti-cheat:** Trivial assertions, invented test IDs, skipping module specs, or shipping a Rejected algorithm shape to get green are failures. Expectations come from **spec**, not from unapproved copy-paste off the code just written.
6. **Stand-ins:** A stand-in in the law names the piece that replaces it and a test that fails until then. A piece that replaces a stand-in removes the old path in the same piece.

**Plan 1 gate runs on the laptop** (`npm run workbench-gate`), not on a build server (law non-goal). Live rows run from the scripts in `workbench/scripts/laptop_live_check/`. Piece 10.1 runs `npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_the_curl_tab.ts` and `npx tsx workbench/scripts/laptop_live_check/run_the_page_checks_for_the_curl_tab_without_a_browser.ts`. Playwright is never used.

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

If the piece number is missing, **stop** and ask which piece (1–9, or 10.1–10.8).

### Multi-turn piece

Use when one piece may span several chats. Re-invoke **`/code`** with the same piece number; done remains **Gate / machine**, **What the owner sees**, and **Tests due now** for that piece §.

**One focused chat = one piece**, unless Swaraj names two pieces explicitly.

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
| 6 | The dev log | Machinery, transformer pipeline, dev log service | DL, PR8, PR18 | [Piece 6](#piece-6--the-dev-log) |
| 7 | The run store | Tier 1 SQLite DO, starters ceremony | RS, WR, GT10 | [Piece 7](#piece-7--the-run-store) |
| 8 | The whiteboard | Program facade, pages, polls | WB, PR2, ST5, CFG2-a | [Piece 8](#piece-8--the-whiteboard) |
| 9 | Simulation deploy | Real Cloudflare simulation targets | SD1–SD5 | [Piece 9](#piece-9--simulation-deploy) |
| 10.1 | The curl tab | Temporary runs found and opened; both workbench programs started by one command | Laptop live watch F, G; LW4, LW7, LW8, LW9 | [Piece 10.1](#piece-101--the-curl-tab) |
| 10.2 | What went in, what came out | New path for temporary runs and the new run store; map readability | DL36, DL37, DL11, DL30; MK1–MK5, MK24, MK27; T3, T4, T7, T8, T11, T12, T14, T15, T17; MAP1–MAP4 | [Piece 10.2](#piece-102--what-went-in-what-came-out) |
| 10.3 | Stories on Home | Story door, `registrar-story`, endings; old saved runs stay readable | Laptop live watch E, H; LW10–LW13; T16 | [Piece 10.3](#piece-103--stories-on-home) |
| 10.4 | The code beside it | Code record, the card, marked lines | DL38, WB21; MK28 | [Piece 10.4](#piece-104--the-code-beside-it) |
| 10.5 | What changed | Objects, fields, variables, getters, setters, saves, refusals | DL12, DL37, PR17; MK6–MK14, MK23, MK25; T22 | [Piece 10.5](#piece-105--what-changed) |
| 10.6 | How it decided, repeated, waited and failed | The other kinds, and the limits | DL25, DL29; MK15–MK22, MK26; T5, T6, T18 | [Piece 10.6](#piece-106--how-it-decided-repeated-waited-and-failed) |
| 10.7 | When something goes wrong | Missing lines, full memory, stop, alarms | DL18, DL39, DL40, DL42, DL43, WR11, WR12, RS10; T9, T10, T13, T19, T20, T23; S1–S11 | [Piece 10.7](#piece-107--when-something-goes-wrong) |
| 10.8 | Simulation and production | Stage, dry-run builds, production test; real deploy is the owner's last step | DL8, DL31, SD; T1, T2, T21 | [Piece 10.8](#piece-108--simulation-and-production) |

**Prerequisite:** Piece 1 assumes nothing earlier. Pieces 2–9 assume pieces `1 … N−1` at their checkpoints. Piece 10.1 assumes pieces 6–8. Piece 10.N assumes piece 10.(N−1).

**Order.** Piece 10.1 comes first because it uses what already works, and none of it depends on the new line shape. Pieces 10.2 to 10.6 rebuild one path at a time and remove the old code of that path in the same piece. Piece 10.2 is one path and is not split across two line shapes.

---

## Per-piece checkpoint (agent + human)

For **piece N**:

1. **Read** — `low_level_spec.md`: **Words used here**; rules in the piece’s **Law lines** list; folder and module spec tables for paths you touch; **What the conversation has not locked**; this file’s piece §.
2. **Test-ready-first** — For each **Tests due now** ID: write or extend the test; the test must fail on the named broken version before product code for that ID. For **Tests due later**, record deferral; do not invent **Then** values.
3. **Implement modules** — All module paths for this piece per law. Minimal increments: prefer one ready test → code → green before the next. Paths and binding names match module specs.
4. **Run gate** — Exact commands from **Gate / machine** for piece N.
5. **Human sees** — **What the owner sees**, and every **EYE CHECK** for that piece.
6. **Stop** — Report; wait for Swaraj before the next piece.

**Subagents (lead orchestrates):** exploration and read-only audits before large edits; cohesion vs `low_level_spec.md`; test runners after code exists. Subagents **do not** edit product code.

---

## Gate command by piece

| Pieces | Command (from repository root) | Notes |
|--------|-------------------------------|--------|
| **1** | `npm run workbench-gate` | Runs `@project-x/workbench` `gate` → `tsc --noEmit` + piece-1 layout script until piece 5 replaces it |
| **2–4** | `npm run workbench-gate` | Same entry; `workbench` `gate` script grows per piece |
| **5–9** | `npm run workbench-gate` | Full gate: manifest audit, flip check, forbidden imports, Vitest Workers pool (GT6, GT9) |
| **10.1** | the piece 10.1 live scripts, then `npm run workbench-gate` | Live rows LW4, LW7, LW8, LW9 and the 10.1 page checks. No Vitest for the live rows |
| **10.2–10.7** | `npm run workbench-gate` plus that piece’s live rows | Gate for locked Exact rows. Live rows start the three `wrangler dev` programs |
| **10.8 laptop part** | `npm run workbench-gate`, T1 dry-run, T21 stage builds | Everything that can be proved on the laptop |
| **10.8 owner step** | real simulation deploy, started only by the owner | Not a gate command. The agent does not start it |

Root scripts (PR5) stay named `workbench-on-laptop`, `registrar-on-laptop`, `registrar-story`, `workbench-gate`, `workbench-story`.

---

## Locked test IDs — when each piece may use them

From **The tests of this plan** in the law file (`Exact yet? = Yes` only). Do not add other IDs without a spec lock.

| Test ID | Rules | First piece that may implement |
|---------|-------|--------------------------------|
| — | (none) | **1** — machine checks only |
| — | CFG profiles load | **2** — add machine or Vitest when loader exists; **CFG2-a** needs whiteboard → **8** |
| TS4-a | TS4 | **3** when cross-business read API exists |
| CL3-a | CL3 | **4** |
| RS3-a | RS3 | **5+** (needs sample paths; **6+** for real bundles) |
| RS4-a, RS6-a | RS4, RS6 | **7** |
| WB13-a | WB13 | **8** |
| CFG2-a | CFG2, WB19 | **8** (profile → page visibility) |
| SD4-a | DL6 deploy | **9** (partial; open item 10) |
| LW4, LW7, LW8, LW9 | Laptop live watch G | **10.1** |
| MK1, MK2, MK3, MK4, MK5, MK24, MK27 | DL36, DL22, WR7, DL11 | **10.2** |
| T3, T4, T7, T8, T11, T12, T14, T15 | DL30, DL11, RS6, RS8, DL15, DL4, DL35, WR7 | **10.2** |
| T17 | RS9 | **10.2** |
| MAP1, MAP2, MAP3, MAP4 | screen §6, §7, §8 | **10.2** |
| LW10, LW11, LW12, LW13 | Laptop live watch H | **10.3** |
| T16 | DL18, RS10 | **10.3** |
| MK28 | DL38 | **10.4** |
| MK6–MK14, MK23, MK25, T22 | DL12, DL37, PR17 | **10.5** |
| MK15–MK22, MK26 | DL25 | **10.6** |
| T5, T6, T18 | DL29, DL41 | **10.6** |
| T9, T10, T13, T19, T20, T23 | DL39, DL36, DL4, DL40, WR11, DL42 | **10.7** |
| S1–S11 | DL18, DL43, WR12, RS10 | **10.7** |
| T1, T2, T21 | DL8, DL31 | **10.8** laptop part |
| LW2, LW3, LW6, LW14 | Laptop live watch A–C, D | **6–8** (true on the tree those pieces built; re-run at 10.1) |
| LW5 | Laptop live watch D | **10.2** (re-proved on the new line-making path) |
| LW1 | Laptop live watch D | **10.2** (first passes on the new line-making path) |

---

## Test readiness and deferrals

| Test ID | Readiness | Notes |
|---------|-----------|--------|
| RS4-a, RS6-a, CL3-a, TS4-a, WB13-a, CFG2-a, ST5-a | Ready | Pieces 3–8 |
| CL3-b, CL2-a, CL6-a, CL6-b, RS4-b, WB10-a, SD4-a | Not Exact yet? = Yes where the law says so | Open items 2 and 10 |
| LW4, LW7, LW8, LW9 | Ready at 10.1 | Live rows |
| MK1–MK28, T1–T23, S1–S11, MAP1–MAP4 | Ready at the piece named in **Locked test IDs** | Each names its broken version |
| MK and T rows of a later piece | Deferred → that piece | `gate_test_deferrals.tsv` |

Deferral tracking (piece 5+): `gate_test_deferrals.tsv` until the test is added to `gate_test_manifest.tsv` and green.

---

## Manifest growth

After **piece 5**:

- Add manifest rows only when the spec row is **Exact yet? = Yes**.
- Track not-yet-ready IDs in `gate_test_deferrals.tsv`.
- Never add test IDs without spec law.
- Live rows LW1–LW14 stay out of the Vitest manifest. They run on the three live programs.

---

## Open items mapped to pieces (do not invent)

| Open item | Topic | Usually blocks |
|-----------|--------|----------------|
| 1 | Tests for rules that still have no Exact row | Expanding the manifest before an ID is locked. MK, T, S and MAP rows are locked |
| 2 | Exact test values | Blocks a **faithful test** for that ID until lock; does **not** block module implementation in the current piece |
| 3 | Refusal copy | CL6-a, profile missing, clock not set, empty batch, a poll without its time zone |
| 4 | Two timers at the same instant | First story that needs the order |
| 5 | SD3 alarms on real Cloudflare | **10.8** owner step |
| 6 | RS8 fallback path fixture | **10.2** when the new store writes |
| 7 | Public contracts | Machinery contracts are the module tables |
| 8 | WB19 backends | **8** phase 2 |
| 9 | Story target for components other than the Situation Registrar | That component's own piece |
| 10 | SD2 deploy gate | **10.8** |
| 11 | Starter binding route path strings | **7**, **10.3** |
| 12 | Name and place of the pre-Registrar stub Worker | **5** |

---

## Per-piece definitions

### Piece 1 — The project

**Rule families (orientation):** PR1–PR18, ST1 (full PR table is **not** piece 1 done).

**Law lines:** Words used here; **Structure inside `workbench/`**; **Structure at the repository root**; **PR1–PR7**, **PR13–PR18**, **ST1**; **Stack appendix**.

**Files created:** Repository root `package.json` workspaces and PR5 scripts; `workbench/package.json`, `workbench/tsconfig.json`; locked top-level folders under `workbench/`; `workbench/future_workbench_product/` scope file; `workbench/scripts/piece_1_gate_checks.mjs` (or successor with the same ST1 and folder checks); `simulated_businesses/{bloom,bob}/package.json` workspace stubs.

**Files changed:** none outside those paths.

**Files forbidden:** Bloom and Bob product code (piece 3); Tend component product files.

**Gate / machine:**

- `npm run workbench-gate` from repository root → `tsc --noEmit` (PR6) + ST1 + required folder table + root scripts of PR5 + workbench bin name `run_workbench_compile_pipeline_before_wrangler` (PR18).
- Compile pipeline entry may skip transform until piece 6.

**What the owner sees:**

- `workbench/` at repository root (PR1).
- Bloom/Bob **not** inside `workbench/` (PR13).
- Three root npm scripts delegate to `@project-x/workbench`.

**Tests due now:** machine layout checks of this piece.

**Tests due later:** CFG2-a at piece 8; live rows at 10.1 and 10.3.

**What it must not build:** PR2 one working address; PR8–PR12 consumer wiring; PR4 profiles; Vitest manifest; working story runner; full instrumentation.

---

### Piece 2 — The config

**Rule families (orientation):** CFG1–CFG6, PR4.

**Law lines:** **The config (CFG)** including profile file paths, config key table, `WORKBENCH_ACTIVE_PROFILE`.

**Files created:** `workbench/config/profiles/profile_for_laptop_with_quiet_simulation.jsonc`; `workbench/config/profiles/profile_for_full_simulation_on_laptop_or_cloud.jsonc`; loader module(s) under `workbench/config/`.

**Files changed:** `workbench/config/` as the loaders need.

**Files forbidden:** consumer `workbench.toml` of a Tend component, except as a fixture the loader tests name.

**Gate / machine:**

- Profiles load and validate; keys match the law table (CFG3, CFG5, CFG6).
- `tsc --noEmit` still required via `npm run workbench-gate`.
- **CFG2-a** is **not** required until piece 8.

**What the owner sees:** two `.jsonc` profile files under `workbench/config/profiles/` with comments (CFG3).

**Tests due now:** profile load and key checks.

**Tests due later:** CFG2-a at piece 8. The recording settings of the new config table land with piece 10.2.

**What it must not build:** CFG2 golden on simulation controls; whiteboard profile API (piece 8).

---

### Piece 3 — The test businesses

**Rule families (orientation):** TS1–TS5, ST2, PR13.

**Law lines:** **The test businesses (TS)**; **Structure at the repository root** (ST2); TS4-a.

**Files created:** `simulated_businesses/bloom/`, `simulated_businesses/bob/`.

**Files changed:** workspace wiring those folders need.

**Files forbidden:** placing Bloom or Bob under `workbench/`.

**Gate / machine:**

- TS1 harness loads both businesses.
- **TS4-a** when the cross-business read API exists.

**What the owner sees:** Bloom and Bob beside workbench at repo root (ST2); no repository root `tests/` folder (ST2).

**Tests due now:** TS4-a.

**Tests due later:** story NEW-13 when the Registrar exists.

**What it must not build:** full refusal copy for all cases (open item 3).

---

### Piece 4 — The clocks

**Rule families (orientation):** CL1–CL6.

**Law lines:** **The clocks (CL)** including identifiers and helpers; CL3-a.

**Files created:** `workbench/clocks/`.

**Files changed:** none outside `workbench/clocks/` except tests that call the helpers.

**Files forbidden:** business logic that reads the wall clock.

**Gate / machine:**

- **CL3-a**.
- Tests use movable clocks only (CL1).

**What the owner sees:** clock helpers used in tests; CL3-a green when present in the gate.

**Tests due now:** CL3-a.

**Tests due later:** CL6-a exact refusal words (open item 3); SD3 alarm mechanism (open item 5).

**What it must not build:** a wall-clock path in tests.

---

### Piece 5 — The gate

**Rule families (orientation):** GT1–GT11, ST3.

**Law lines:** **The gate (GT)**; forbidden import matrix; **The tests of this plan**; manifest rules GT2–GT4.

**Files created:** `workbench/tests/gate/`, manifest tooling.

**Files changed:** `workbench/package.json` `gate` script so root `npm run workbench-gate` is GT9.

**Files forbidden:** Playwright; a gate on a build server.

**Gate / machine:**

- Manifest audit, flip check, forbidden-folder/import scan, Vitest with Cloudflare Workers integration (GT6).
- TS1 / CL1 hooks as law requires.

**What the owner sees:** one documented root command runs the whole workbench gate (GT9).

**Tests due now:** GT1–GT11 machine checks that this piece owns.

**Tests due later:** product test IDs of pieces 6–10.8.

**What it must not build:** tests whose **Exact yet?** is still **No**.

---

### Piece 6 — The dev log

**Rule families (orientation):** DL, PR8, PR8a–PR8b, PR18.

**Law lines:** **The dev log (DL)** as it stood for this piece; machinery folder tables; **Wrangler binding names**. Pieces 10.2 onward replace the line shape, the marks, the private door and the coordinator (10.2-scratch-key-not-saved). This piece’s code is the stand-in those pieces remove.

**Files created:** `workbench/dev_log_machinery/`, `workbench/dev_log_service/`.

**Files changed:** consumer `[build].command` uses the bin (PR8).

**Files forbidden:** Tend product files importing the workbench.

**Gate / machine:**

- `npm run workbench-gate`.
- Production-shaped bundle scan and the dev log service Worker of this piece.

**What the owner sees:** batches, not printf (DL2); a watched Worker reaches the log service through `DEV_LOG_SERVICE`.

**Tests due now:** this piece’s locked rows that the later base rebuild does not replace.

**Tests due later:** MK1–MK28, T1–T23 and the new delivery shape at pieces 10.2–10.8.

**What it must not build:** the new line shape, `moment_kinds/`, the private receive door, or removal of the coordinator (10.2-scratch-key-not-saved). Those belong to piece 10.2.

---

### Piece 7 — The run store

**Rule families (orientation):** RS, WR, GT10.

**Law lines:** **The run store (RS)**; **WR**; `workbench/starters/` module specs. Piece 10.2 replaces the table with `schema_version` 2 and keeps old runs readable.

**Files created:** `workbench/run_store/`; `workbench/starters/`.

**Files changed:** log-service append path to the real Durable Object.

**Files forbidden:** a second tier-1 store path.

**Gate / machine:**

- **RS4-a**, **RS6-a** on the SQLite-backed Durable Object.
- Gate harness uses starters ceremony (GT10).

**What the owner sees:** tier 1 lines after display number N on the poll path (RS4).

**Tests due now:** RS4-a, RS6-a.

**Tests due later:** T7, T8, T17 at piece 10.2; T16 at piece 10.3.

**What it must not build:** the shared laptop store of point E or the story door (piece 10.3); `schema_version` 2 belongs to piece 10.2.

---

### Piece 8 — The whiteboard

**Rule families (orientation):** WB1–WB21, PR2, ST5, CFG2-a.

**Law lines:** **The whiteboard (WB)**; **The screens: what they do**; poll JSON tables; `workbench_program/` module specs. Calendar days that had no runs, future days, and the not-today date follow screen §3 points 4, 10, 11 and 15 as the law now writes them.

**Files created:** `workbench/whiteboard/`, `workbench/workbench_program/`.

**Files changed:** none outside those folders except the page bundle script.

**Files forbidden:** the page calling the run store or the log service (ST5); Playwright.

**Gate / machine:**

- **WB13-a**, **CFG2-a**.
- ST5 poll facade.

**What the owner sees:** home and run page via the **workbench program** only.

**Tests due now:** WB13-a, CFG2-a.

| ID | Kind | Check |
|---|---|---|
| 8-calendar | machine | Today's day line shows `· today`, and the `›` button is faint and does nothing; a past day with `run_count` 0 can be picked; a future day cannot; a day with runs has the stronger look; a day that is not today has an underlined date, and clicking it returns to today; the calendar legend is exactly `A day in a box had runs. Past days with no runs can still be opened. Future days cannot be picked.` Broken version: a past empty day cannot be picked, a future day can, the date is not underlined, or the legend words differ. |

**EYE CHECK:** Open Home. Look at the day line: today shows “· today”. Pick a past day with no runs: that day opens. Look at a future day: it cannot be picked. On a day that is not today, look at the date: it is underlined, and clicking it returns to today. There is no “This is not today.” sentence and no “Back to today” button. Look at the legend under the calendar: “A day in a box had runs. Past days with no runs can still be opened. Future days cannot be picked.”

**Tests due later:** map readability MAP1–MAP4 at piece 10.2; Stop at piece 10.7.

**What it must not build:** WB19 live Start/Stop/agents (open item 8); the curl tab (piece 10.1); map readability of piece 10.2.

---

### Piece 9 — Simulation deploy

**Rule families (orientation):** SD1–SD5; GT11; story runner.

**Law lines:** **The first deploy to the simulation (SD)**; open items **5**, **9**, **10**; GT11.

**Files created:** Wrangler deploy targets; `workbench/story_runner/`; `workbench/tests/stories/`.

**Files changed:** gate scripts for GT11.

**Files forbidden:** beta or production deploy; Playwright.

**Gate / machine:**

- **SD4-a** when the deploy path exists; **SD2** when addresses are locked (open item 10).
- GT11 machine check.
- Story runner no longer an exit stub.

**What the owner sees:** the same code on Cloudflare simulation, when a deploy has been made. Piece 10.8 rebuilds stage, dry-run and the production test, and leaves the real deploy as the owner’s last step.

**Tests due now:** the SD rows this piece locked.

**Tests due later:** T1, T2, T21 at piece 10.8.

**What it must not build:** WB19 live agents; load measurement (SD5).

---

### Piece 10.1 — The curl tab

The code of this piece is on the tree. The law below is what that code does.

**Rule families (orientation):** Laptop live watch F, G; PR5; ST5; WR11; screen §2, §3, §6.

**Law lines:** Laptop live watch F, G and poll discovery; LW4, LW7, LW8, LW9 word for word; screen §2 points 2, 9 and 10; screen §3 points 4, 10, 11, 15, 40 and 41; screen §6 temporary-run strip; log-service 10.1 stand-in on the open address; launcher under **What Swaraj types**.

**What the owner sees:** He types `npm run workbench-on-laptop`, `npm run registrar-on-laptop`, then the locked curl. A striped tab named `scratch` opens by itself, about a second later. He clicks it and sees the map of every function that ran, names only (145 boxes in a trial run). The strip says the state word, then `scratch`, then `unknown trigger`, then the walking controls.

**Files this piece created:**

- `workbench/dev_log_service/record_ephemeral_watch_key_for_poll_discovery.ts`
- `workbench/dev_log_service/list_new_ephemeral_watch_keys_for_poll_since_generation.ts`
- `workbench/workbench_program/fetch_new_ephemeral_scratch_keys_for_poll_from_dev_log_service.ts`
- `workbench/scripts/start_workbench_programs_on_laptop.mjs`
- `workbench/scripts/laptop_live_check/run_the_live_rows_for_the_curl_tab.ts`
- `workbench/scripts/laptop_live_check/run_the_page_checks_for_the_curl_tab_without_a_browser.ts`

**Files this piece changed:**

- `workbench/dev_log_service/serve_dev_log_service_worker.ts`
- `workbench/dev_log_service/receive_dev_log_batch_from_watched_worker.ts`
- `workbench/dev_log_service/ephemeral_scratch_buffer/delete_ephemeral_scratch_bucket_by_watch_key.ts`
- `workbench/dev_log_service/wrangler.toml` (`[dev]` port 8788)
- `workbench/workbench_program/wrangler.toml` (`[dev]` port 8787 and the `DEV_LOG_SERVICE` binding; `RUN_STORE` stays with no `script_name`)
- `workbench/workbench_program/assemble_poll_tick_response_for_browser.ts`
- `workbench/workbench_program/build_home_bar_run_and_compare_screen_payloads.ts`
- `workbench/workbench_program/home_day_line_for_poll_and_home_screen.ts`
- `workbench/whiteboard/boot_whiteboard_client_on_first_load.ts`
- `workbench/whiteboard/hold_open_tabs_and_poll_cursor_state.ts`
- `workbench/whiteboard/run_poll_loop_against_workbench_program.ts`
- `workbench/whiteboard/apply_poll_tick_json_to_screen.ts`
- `workbench/whiteboard/render_top_bar_from_tick_payload.ts`
- `workbench/whiteboard/render_run_strip_from_tick_payload.ts`
- `workbench/whiteboard/send_scratch_tab_close_to_workbench_program.ts`
- `workbench/whiteboard/paint_run_map_from_layout_payload.ts`
- `workbench/whiteboard/whiteboard_layout.css`
- `workbench/whiteboard/whiteboard_static_shell_bytes.ts`
- `workbench/whiteboard/whiteboard_client_boot_bundle_bytes.ts`
- `workbench/package.json` (`on-laptop`)
- root `package.json` (`workbench-on-laptop`)
- `situation_registrar/wrangler.toml` (`[dev]` port 8789)

**Files forbidden:**

- `situation_registrar/accept_situation_write.ts`
- `situation_registrar/write_checks/`
- `situation_registrar/situation_save/`
- `situation_registrar/save_path_freshness/`
- `situation_registrar/notice_delivery/`
- `situation_registrar/situation_durable_object.ts`
- `situation_registrar/packaging/`
- `workbench/dev_log_machinery/`
- `workbench/run_store/`

**Gate / machine:**

- Live rows LW4, LW7, LW8, LW9 on the three `wrangler dev` programs, and the three launcher rows.
- An unknown workbench operation answers 400. A malformed workbench operation answers 400. Neither falls through to batch receive.
- `npm run workbench-gate`.
- LW2, LW3, LW6 and LW14 stay true on this tree; LW5 is re-proved at piece 10.2 on the new line-making path. LW1 first passes at piece 10.2, on the new line-making path.

**Tests due now:**

| ID | Kind | Check |
|---|---|---|
| LW4 | live | Send the locked curl. The answer is `situation_write_save_done`. The next poll with no open tabs returns exactly one new scratch key. Broken version: register a key on every delivery, or never register it. |
| LW7 | live | `GET /health` on the registrar. No new scratch key. Broken version: `/health` opens a recording. |
| LW8 | live | Poll with the LW4 key in the closed list; then delete its bucket and poll from generation 0 with an empty closed list. The key is not returned either time. Broken version: do not forget the key on delete. |
| LW9 | live | Restart the dev log service, send the curl again, poll with the old generation and start id. Exactly one new scratch key. Broken version: do not compare start ids. |
| 10.1-bar | machine | Page CSS: opened tabs sit in `.opened-tabs-group` with sideways scroll; `html` and `body` hide sideways page scroll; an opened tab's words stay on one line. Poll bar slice: “nothing running” or the running count is in the running group. Page check: the group can scroll sideways, the words `scratch` and `unknown trigger` stay whole, and the screen already showing does not change. Broken version: the page scrolls sideways, a tab's words wrap, or the new tab switches the screen. |
| 10.1-strip | machine | Drawn strip HTML of an opened scratch tab, left to right: state word, `scratch`, `unknown trigger` in fixed-width type, then the walking controls when no call is open, or `last record N s ago` while a call is open. Not shown: Story/Test/File, an attempt number, the two attempt buttons, Notes, Compare with…. Input card has no editor and no “Run with this input”; the same card for a kept run does. Broken version: the strip says Story, attempt, Notes or Compare, or shows an attempt button, or shows the walking controls while a call is open. |
| 10.1-gone | machine | After the log service restarts, the open scratch tab stays. Strip text is exactly `This temporary run's lines are gone. Close the tab.`, with no walking controls, no running word and no last-record words. Map HTML has no boxes. Watching that key stops: its read cursor stays 0. The page still asks for new keys: the poll still carries a numeric generation. Broken version: the tab vanishes, the strip stays on the old words, or the page stops asking for new keys. |
| 10.1-close | machine | Close waits for the delete. A failed delete keeps the tab and the page says exactly `The close did not finish.` Broken version: the tab leaves before the delete answers, or a failed delete removes the tab. |
| 10.1-day | machine | Poll request carries `laptop_time_zone_for_civil_day`. Home day keys use that zone. Broken version: the day is taken from UTC with no zone. |
| 10.1-down | machine | Measures two of the four reachability cases. Log service only down: poll words exactly `The log service cannot be reached, so this screen may be missing temporary runs. It is not saying that nothing ran.` Page cannot reach the workbench program: `Poll to the workbench program failed; try again when the bench is up.` The run store only down and both down cases are measured at piece 10.3 by 10.3-run-store-down and 10.3-both-down. Broken version: one shared “could not reach” sentence, or an empty screen that reads as “nothing ran”. |
| 10.1-draw | machine | The page sends the looked-at tab first. The poll answer’s map slice is that tab only. With a kept tab open and a scratch tab looked at, the strip key is the scratch key and the map holds `accept_situation_write`. Broken version: the program draws every open run or scratch tab, or draws the kept run under the scratch tab. |
| 10.1-400 | live | Unknown operation → 400. Malformed operation → 400. Broken version: the body falls through to batch receive. |
| 10.1-one-curl | machine | One curl adds exactly one striped scratch tab to the bar by itself, and the screen stays on Home. Broken version: the tab does not appear, two tabs appear, or the screen switches to it. |
| 10.1-second-curl | machine | A second curl adds a second tab without switching away from the tab being looked at; opening the second tab draws the second run, not the first. Broken version: the second tab takes over the screen, or the first run is drawn under the second tab. |
| 10.1-repeat-key | machine | The program is made to offer the same key again (polls sent from generation 0 with an empty closed list): still one tab held and one painted. Broken version: a second tab for the same key. |
| 10.1-poll-fields | machine | Every poll the page sends carries a numeric generation of 1 or more, a string start id, and the closed list. Broken version: a poll omits one, or sends generation 0 after an answer was applied. |
| 10.1-closed-tab | machine | With the delete held back, a closed tab stays closed over ordinary polls and over polls that ask as if the page knew nothing; a third curl then adds a new tab. Broken version: the closed key comes back, or the new tab does not appear. |
| 10.1-map | machine | The 10.1 map: a long finished run fits the window at its real scale, with no minimum-zoom floor; a long function name makes its box taller; names wrap; far type stays large; a temporary-run input hover says only `Click the node to pin this.` Piece 10.2 replaces this row with MAP1 to MAP4. Broken version: a floor, a fixed box height, a cut name, shrunken far type, or `and change it` in the hover. |
| 10.1-launch-port | live | The log service port is taken: the launcher says in its own words which port, starts nothing, leaves no wrangler process, and exits 1. Broken version: it starts anyway, or exits 0. |
| 10.1-launch-start | live | The launcher starts the log service and then the workbench program, prints both addresses, the program reaches the log service, and Ctrl+C stops both. Broken version: one address missing, the program cannot reach the log service, or a port stays open after Ctrl+C. |
| 10.1-launch-crash | live | Kill the workbench program: the launcher stops the log service, says in its own words that the workbench program stopped, and exits 1. Broken version: the log service is left running, or the exit code is 0. |
| 10.1-calendar | machine | Today and a past day with `run_count` 0 are pickable. A future day is not. A day with `run_count` > 0 has the stronger look. Legend words are those of screen §3.15. Broken version: a past empty day cannot be picked, or a future day can. |

**EYE CHECK — 10.1:**

- Start the three programs. Send the locked curl. Look at the bar: a striped tab reading `scratch` and `unknown trigger` appears without taking over the screen. “nothing running” stays at the right edge.
- Click that tab. Look at the strip: state word, then `scratch`, then `unknown trigger`, then the walking controls. Look at the map: one column of named boxes.
- Open many tabs. Look at the bar: the opened tabs scroll sideways inside their group, and a newly opened tab is in view; the page itself does not scroll sideways.
- Restart the log service. Look at the open scratch tab: it stays, and the strip says exactly `This temporary run's lines are gone. Close the tab.` The map shows no boxes.
- Stop the log service. Look at the page words: `The log service cannot be reached, so this screen may be missing temporary runs. It is not saying that nothing ran.`

**Tests due later:**

- MK1 and the new line shape → 10.2
- MAP1–MAP4 → 10.2
- T14 private door → 10.2
- LW10–LW13, point E → 10.3
- Stop, missing lines, full memory, alarms → 10.7

**What it must not build:** data in the boxes; any change to what a line holds; the story door; `registrar-story`; “Run again” for the registrar; a Stop button; alarms; point E; settings; changes to `dev_log_machinery/` or `run_store/`; the owner's map decisions (MAP1–MAP4) of piece 10.2.

**/code scope:** Workbench spec 01 **piece 10** only, including the named packaging files under `situation_registrar/`. Stop at the checkpoint.

---

## Records

Do **not** write `record.md` in this folder. Factory Stage 5 for implementation specs is teachings in `agent_memory/teachings/` only. Spec accept is Stage 4 in consultant chat; product law stays in `low_level_spec.md` and this `implementation_pieces.md`.

---

## Maintaining this file

To **regenerate or extend** choreography from a `low_level_spec.md`, use the skill **`knowledge_base/skills/create-implementation-pieces/SKILL.md`** (derive piece sections from build-order table, rules, tests, open items, and module folders — never replace law in the spec file).