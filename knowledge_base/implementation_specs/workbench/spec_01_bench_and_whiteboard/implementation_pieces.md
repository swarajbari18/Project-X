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

**Live-row ports.** Live rows take their ports from `WORKBENCH_LIVE_CHECK_PORT_BASE` and the next three: default 18787 on the workbench side, 38787 for the registrar side's runs of the workbench gate and live rows, and 28787 to 28790 reserved for the registrar's own restart check. The scripts' port constants read from that variable, so nothing hard-codes these ports. The same variable gives each run its own wrangler dev registry folder (`WRANGLER_REGISTRY_PATH` under that run's scratch folder), because programs with the same names find each other through the registry: separate ports alone would still let one run's workbench dev log service bind to another's.

**Live-run storage.** Each `wrangler dev` program of a live run gets its own `--persist-to` folder under that run's folder. Programs reach each other through ports and the registry, never through files.

**A live row fails loudly on a port fault.** A `wrangler dev` program that logs `Address already in use`, or never prints its own ready line, fails the row loudly with that raw line.

**A live row proves the answering program is its own** before it judges either half, so a shared port never lets the broken half pass. The false pass is made to happen first, by holding the registrar copy's live-check port with a stand-in program.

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

**What the owner sees:** He types `npm run workbench-on-laptop`, `npm run registrar-on-laptop`, then the locked curl. A striped tab named `scratch` opens by itself, about a second later, already showing its known trigger words on the first paint. He clicks it and sees the map of every function that ran, names only (145 boxes in a trial run). The strip says the state word, then `scratch`, then the trigger (for the curl `POST /situation/accept_write`; for a retry alarm that no story started the component's declared words and situation id, such as `notice delivery retry · S-bloom-...`), then the walking controls.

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
| 10.1-bar | machine | Page CSS: opened tabs sit in `.opened-tabs-group` inside `.opened-tabs-holder` with sideways scroll; the native scrollbar is hidden and a thin absolute `.tabs-scroll-indicator` sits on the bar's bottom border without taking layout space; `html` and `body` hide sideways page scroll; the bar's `overflow` is visible so the `+N more` list is not clipped; an opened tab's words stay on one line. Poll bar slice: “nothing running” or the running count is in the running group. Page check: the group can scroll sideways, Home stays fixed left, the words `scratch`, the trigger and `unknown trigger` stay whole, and the screen already showing does not change. Broken version: the page scrolls sideways, a tab's words wrap, a native scrollbar shifts the bar, the more list is clipped, or the new tab switches the screen. |
| 10.1-strip | machine | Drawn strip HTML of an opened scratch tab, left to right: state word, `scratch`, the trigger in fixed-width type (method and path for a request, or the component alarm words and situation id for a retry alarm), then the walking controls when no call is open, or `last record N s ago` while a call is open. Not shown: Story/Test/File, an attempt number, the two attempt buttons, Notes, Compare with…. Input card has no editor and no “Run with this input”; the same card for a kept run does. Broken version: the strip says Story, attempt, Notes or Compare, or shows an attempt button, or shows the walking controls while a call is open. |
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
| 10.1-map | machine | The 10.1 map: a long finished run fits the window at its real scale, with no minimum-zoom floor; a long function name makes its box taller; names wrap; far type stays large; a temporary-run input hover says only `Click the node to open this card.` Piece 10.2 replaces this row with MAP1 to MAP4. Broken version: a floor, a fixed box height, a cut name, shrunken far type, or `and change it` in the hover. |
| 10.1-launch-port | live | The log service port is taken: the launcher says in its own words which port, starts nothing, leaves no wrangler process, and exits 1. Broken version: it starts anyway, or exits 0. |
| 10.1-launch-start | live | The launcher starts the log service and then the workbench program, prints both addresses, the program reaches the log service, and Ctrl+C stops both. Broken version: one address missing, the program cannot reach the log service, or a port stays open after Ctrl+C. |
| 10.1-launch-crash | live | Kill the workbench program: the launcher stops the log service, says in its own words that the workbench program stopped, and exits 1. Broken version: the log service is left running, or the exit code is 0. |
| 10.1-calendar | machine | Today and a past day with `run_count` 0 are pickable. A future day is not. A day with `run_count` > 0 has the stronger look. Legend words are those of screen §3.15. Broken version: a past empty day cannot be picked, or a future day can. |

**EYE CHECK — 10.1:**

- Start the three programs. Send the locked curl. Look at the bar: a striped tab reading `scratch` and `POST /situation/accept_write` (and for a retry alarm that no story started the component's declared alarm words and situation id) appears without taking over the screen. “nothing running” stays at the right edge.
- Click that tab. Look at the strip: state word, then `scratch`, then the real trigger (`POST /situation/accept_write`, or the retry alarm words and situation id), then the walking controls. Look at the map: one column of named boxes.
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

---

### Piece 10.2 — What went in, what came out

**Rule families (orientation):** DL1, DL4, DL7, DL11, DL15, DL30, DL35, DL36, DL37, PR11, WR7, WR10; RS1, RS6, RS7, RS8, RS9; screen §6, §7, §8.

**Law lines:** tables 1.2, 1.3, 1.4 for functions, callbacks and outside calls; `moment_kinds/` for those kinds; transformer and runtime files of 10.2; log-service answers; DL32 store uniqueness; the run store's new form (`schema_version` 2) and the old table read-only (RS9); the delivery, places and stored values; secret names and values (DL30); the poll time-zone refusal and the `client_known_line_identities` poll field; the program prefix's start id; screen §2 point 9 and the temporary-run strip of screen §6; map points of screen §6.9, §6.14, §6.16, §7.4, §8.14.

**What the owner sees:** The same curl tab. Each box shows what it was given and what it answered. A made-up key shows as hidden. The tab and the strip show `POST /situation/accept_write` for the locked curl. A run opens at 100 percent zoom. Names wrap on three lines. The small whole-run picture is wider.

**Files created:**

Product and runtime:

- `workbench/dev_log_machinery/moment_kinds/list_of_moment_kinds.ts` (new)
- `workbench/dev_log_machinery/moment_kinds/function_went_in/` with `what_this_kind_records.ts`, `mark_this_kind_in_source.ts`, `make_this_line.ts`, `example_and_check.ts` (new)
- the same four files under `function_came_out/`, `outside_call_went_in/`, `outside_call_came_out/`, `run_ended/` (the kind string stays `run ended`) (new)
- `workbench/dev_log_machinery/dev_log_transformer/mark_every_moment_in_one_source_file.ts` (new)
- `workbench/dev_log_machinery/dev_log_transformer/wrap_what_the_entry_file_exports.ts` (new)
- `workbench/dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line.ts` (new)
- `workbench/dev_log_machinery/dev_log_runtime/hide_secrets_while_copying.ts` (new)
- `workbench/dev_log_machinery/dev_log_runtime/make_one_line.ts` (new)
- `workbench/dev_log_machinery/dev_log_runtime/recording_door.ts` (new)
- `workbench/dev_log_machinery/dev_log_runtime/watch_a_program_entry.ts` (new)

Gate and live checks:

- `workbench/scripts/run_gate_moment_kinds_have_examples.ts` (new; replaces the old injector catalog script)
- one spec per due row plus one helper of the same name where the row needs a fixture (the existing pattern, e.g. `read_after_display_number_returns_changed_then_came_out.spec.ts` and `.ts`). The 19 law rows: MK1, MK2, MK3, MK4, MK5, MK24, MK27, T3, T4, T7, T8, T11, T12, T14, T15, MAP1, MAP2, MAP3, MAP4. The piece rows: 10.2-trigger, 10.2-boxes-only, 10.2-inside-not-resent, 10.2-dedupe-after-a-display-shift, 10.2-pile, 10.2-flip-inside, 10.2-day, 10.2-drop-after-retry, 10.2-scratch-key-not-saved, 10.2-value-pieces, 10.2-long-value-on-the-page, 10.2-long-value-the-whole-way, 10.2-came-out-the-whole-way, 10.2-error-the-whole-way, 10.2-text-before-its-line, 10.2-text-given-up, 10.2-level, 10.2-kind-folders, 10.2-this-method-is-watched, 10.2-method-on, 10.2-callback-name, 10.2-secret-names, 10.2-safe-name, 10.2-settings-into-copy, 10.2-coordinator-gone, 10.2-private-door, 10.2-private-fields, 10.2-toml-watched, 10.2-start-id-after-restart, 10.2-places-after-restart, 10.2-storage-folders, 10.2-nothing-left-running. T17 is due here too.

**Files changed:**

Runtime and transformer:

- `workbench/dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope.ts` (line, delivery and snapshot shapes; trigger words)
- `workbench/dev_log_machinery/dev_log_runtime/read_watched_recording_context.ts` (trigger words field and `create` rules)
- `workbench/dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run.ts` (position for every line, level, owner)
- `workbench/dev_log_machinery/dev_log_runtime/run_call_inside_its_frame.ts` (values, outside calls, drop the hand-made refused line)
- `workbench/dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send.ts` (new envelope, 2 MiB split, values)
- `workbench/dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service.ts` (absorbs the split job, private door, two tries, drop and report)
- `workbench/dev_log_machinery/dev_log_runtime/assign_display_line_number_for_incoming_dev_log_rows.ts` (identity `(program, number)`, DL11 order)
- `workbench/dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts`
- `workbench/dev_log_machinery/dev_log_transformer/read_workbench_toml_for_watch_globs.ts` (three new keys)
- `workbench/dev_log_machinery/dev_log_transformer/write_instrumented_source_tree.ts`

Dev log service:

- `workbench/dev_log_service/serve_dev_log_service_worker.ts`
- `workbench/dev_log_service/receive_dev_log_batch_from_watched_worker.ts`
- `workbench/dev_log_service/validate_batch_envelope_against_rules.ts`
- `workbench/dev_log_service/append_tier_1_batch_to_run_store.ts` (places and values)
- `workbench/dev_log_service/ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket.ts`
- `workbench/dev_log_service/ephemeral_scratch_buffer/read_ephemeral_scratch_lines_after_display_number.ts` (returns trigger words and places)

Run store:

- `workbench/run_store/initialize_run_store_sqlite_schema.ts`
- `workbench/run_store/append_tier_1_line_rows_to_sqlite.ts`
- `workbench/run_store/read_tier_1_lines_after_display_number.ts`
- `workbench/run_store/tier_1_run_store_durable_object.ts`

Workbench program and page:

- `workbench/workbench_program/call_run_store_binding_for_tier_1_read_after_n.ts` (inside-call read, value pieces, places)
- `workbench/workbench_program/call_dev_log_service_binding_for_tier_2_read_or_delete.ts`
- `workbench/workbench_program/read_tier_1_or_tier_2_watch_lines_for_page.ts`
- `workbench/workbench_program/dedupe_watch_line_fragments_after_display_shift.ts` (key `(program, number)`)
- `workbench/workbench_program/build_call_tree_layout_from_dev_log_lines.ts` (fixed box size, reading `data`)
- `workbench/workbench_program/assemble_poll_tick_response_for_browser.ts`
- `workbench/workbench_program/build_home_bar_run_and_compare_screen_payloads.ts` (trigger words on the tab and strip; box-only map slice)
- `workbench/workbench_program/serve_workbench_program_worker.ts` (the poll 400 for the missing time zone)
- `workbench/workbench_program/join_the_fragments_of_each_dev_log_line_into_one_line.ts` (old runs only, no removed imports)
- `workbench/workbench_program/filter_dev_log_lines_for_whiteboard_view_depth.ts` (reads the list's depths)
- `workbench/workbench_program/seed_one_finished_tier_1_attempt_for_laptop_home_visual.ts` (drops the hand-written changed/refused lines; 10.5 adds the real kinds)
- `workbench/whiteboard/hold_open_tabs_and_poll_cursor_state.ts`
- `workbench/whiteboard/run_poll_loop_against_workbench_program.ts`
- `workbench/whiteboard/apply_poll_tick_json_to_screen.ts`
- `workbench/whiteboard/render_run_strip_from_tick_payload.ts`
- `workbench/whiteboard/paint_run_map_from_layout_payload.ts` (open at 100 percent, follow at 100 percent, fixed boxes, wider minimap)
- `workbench/whiteboard/whiteboard_client_boot_bundle_bytes.ts` (only by running the bundle script)

Starters and configuration:

- `workbench/starters/end_tier_1_watched_recording_with_outcome.ts` (uses `make_one_line`)
- `workbench/config/profiles/profile_for_laptop_with_quiet_simulation.jsonc`
- `workbench/config/profiles/profile_for_full_simulation_on_laptop_or_cloud.jsonc`
- `workbench/config/list_workbench_profile_config_keys.ts`
- `workbench/config/validate_workbench_profile_object.ts`
- `workbench/config/profile_configs_bundled_beside_jsonc_for_worker.ts`
- `workbench/package.json` (the gate script line)

Wrangler:

- `workbench/dev_log_service/wrangler.toml`
- `workbench/workbench_program/wrangler.toml` (entrypoint)
- `workbench/tests/gate/wrangler_for_gate_vitest.toml`
- `workbench/simulation_deploy/wrangler.simulation.dev_log_service.toml` (deleted_classes)
- `workbench/simulation_deploy/wrangler.simulation.workbench_program.toml` (entrypoint)
- `situation_registrar/wrangler.toml` (entrypoint; add `workbench.toml` to `watch_dir`)

The Registrar and its story harness:

- `situation_registrar/registrar_watched_worker_entry.ts` (plain product code)
- `situation_registrar/workbench.toml` (paths_never_watched, names_that_are_not_secrets)
- `situation_registrar/tests/stories/registrar_stories_worker_entry.ts`
- `situation_registrar/tests/stories/wrangler_for_registrar_stories.toml`
- `situation_registrar/cloudflare_vitest_story_ambient_types.d.ts`
- `situation_registrar/scripts/run_piece_5_packaging_layout_checks.ts` (it now requires the new wrap name)

Gate files and harnesses:

- `workbench/tests/gate/gate_vitest_worker_entry.ts`
- `workbench/tests/gate/watched_call_lines_land_in_run_store_with_core_fields.spec.ts`
- `workbench/tests/gate/read_after_display_number_returns_changed_then_came_out.spec.ts` and `.ts`
- `workbench/tests/gate/mid_rank_child_insert_shifts_later_display_numbers_not_fallback_only.spec.ts` and `.ts`
- `workbench/tests/gate/child_lines_arriving_first_still_display_in_tree_order.spec.ts` and `.ts`
- `workbench/tests/gate/three_hundred_sent_lines_are_stored_once_each.spec.ts` and `.ts`
- `workbench/tests/gate/development_shaped_bundle_has_instrumentation_for_watched_functions.ts`
- `workbench/tests/gate/locked_gate_manifest_correlation.ts`
- `workbench/tests/gate/gate_test_manifest.tsv`
- `workbench/tests/gate/gate_test_deferrals.tsv`
- `workbench/cloudflare_vitest_gate_ambient_types.d.ts`
- `workbench/scripts/run_gate_manifest_audit.ts`
- `workbench/scripts/run_gate_flip_checks.ts`
- `workbench/scripts/run_gate_production_bundle_has_no_dev_log_runtime_symbols.ts`
- `workbench/scripts/run_gate_development_shaped_bundle_has_watched_instrumentation.ts`
- `workbench/tests/stories/harness/sample_watched_entry_for_hand_stories/sample_watched_entry_worker.ts`
- `workbench/tests/stories/hand_story_one_finished_watched_call_on_sample_entry.ts` (reads `line.run`, which is now on the delivery)

Live checks (all build or read the old line shape):

- `support_for_offline_checks_that_run_the_real_dev_log_service_in_process.ts`
- `support_for_offline_checks_that_run_instrumented_samples.ts`
- `run_offline_checks_that_a_wrap_inside_an_open_recording_joins_it_and_the_story_end_waits_for_open_work_then_writes_run_ended_last_and_closes.ts`
- `run_offline_checks_that_work_still_open_after_the_answer_is_sent_before_the_recording_closes_and_dropped_after_it_closes.ts`
- `run_offline_checks_that_instrumenting_never_changes_what_a_function_computes_for_redeclared_parameters_super_in_generators_and_assignment_values.ts`
- `run_offline_checks_that_watching_a_program_never_changes_what_it_returns_throws_or_finishes_first_and_logging_never_changes_the_answer.ts`
- `run_offline_checks_that_the_wrapped_registrar_handler_sends_its_lines_and_skips_health.ts`
- `run_offline_checks_that_a_line_with_no_open_call_in_a_door_program_belongs_to_the_calling_call.ts`
- `row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev.ts`
- `run_offline_checks_that_the_logged_copy_has_every_file_once_and_every_import_reaches_its_file.ts`
- `run_offline_checks_that_a_large_line_is_split_into_fragments_sent_in_deliveries_within_the_budget_stored_once_and_read_back_whole.ts`
- `run_offline_checks_that_the_saving_program_logs_under_the_calling_call_through_the_recording_door.ts`
- `run_offline_checks_that_the_workbench_toml_reader_returns_component_name_and_ignore_lists_exactly_and_ignored_files_are_copied_not_instrumented.ts`
- `run_offline_checks_that_the_seed_stories_and_the_hand_story_sample_open_and_close_every_call_only_through_the_frame_helper.ts`
- `row_the_registrar_copy_starts_from_no_logged_tree_and_its_bundle_names_only_logged_files.ts`
- `rows_for_what_the_registrar_and_its_saving_program_log_for_one_curl.ts`
- `run_offline_checks_that_a_dev_log_push_is_tried_once_more_after_any_failure_and_then_gives_up_without_throwing.ts`
- `run_offline_checks_that_calls_in_two_programs_hang_in_one_tree_and_numbers_follow_tree_order.ts`
- `run_offline_checks_that_display_numbers_follow_the_whole_tree_whatever_order_lines_arrive_in_and_the_map_draws_every_call.ts`
- `run_offline_checks_that_stored_display_numbers_change_only_the_rows_the_law_allows_measured_on_a_real_sqlite_and_in_the_scratch_bucket.ts`
- `run_the_live_rows_for_the_curl_tab.ts`

**Files forbidden:** the same registrar product files as piece 10.1; `.wrangler/state`; old saved run data.

**Removed in this piece:**

Runtime and service:

- `workbench/dev_log_machinery/dev_log_call.ts`
- `workbench/dev_log_machinery/dev_log_runtime/apply_dev_log_depth_and_stage_gate.ts`
- `workbench/dev_log_machinery/dev_log_runtime/build_recording_door_wire.ts`
- `workbench/dev_log_machinery/dev_log_runtime/call_durable_object_with_recording_door.ts`
- `workbench/dev_log_machinery/dev_log_runtime/cut_one_dev_log_line_into_fragments_that_each_fit.ts`
- `workbench/dev_log_machinery/dev_log_runtime/derive_the_columns_kept_beside_a_line_payload.ts`
- `workbench/dev_log_machinery/dev_log_runtime/record_dev_log_moment.ts`
- `workbench/dev_log_machinery/dev_log_runtime/record_semantic_dev_log_line.ts`
- `workbench/dev_log_machinery/dev_log_runtime/restore_recording_context_at_durable_object_door.ts`
- `workbench/dev_log_machinery/dev_log_runtime/sizes_one_dev_log_fragment_and_one_delivery_must_stay_within.ts`
- `workbench/dev_log_machinery/dev_log_runtime/split_a_dev_log_batch_into_deliveries_that_each_fit.ts`
- `workbench/dev_log_machinery/dev_log_runtime/wrap_worker_handler_for_watched_run.ts`
- `workbench/dev_log_service/dedupe_lines_before_append.ts`
- `workbench/dev_log_service/dev_log_service_coordinator.ts`
- `workbench/dev_log_machinery/dev_log_transformer/inject_went_in_and_came_out_calls.ts`

Gate files:

- `workbench/scripts/laptop_live_check/flip_check_copies/` (the whole folder, 55 files)
- `workbench/scripts/run_gate_development_injector_emits_full_moment_catalog.ts`
- `workbench/tests/gate/development_injector_emits_non_phase_a_moment_kinds.ts`
- `workbench/tests/gate/coordinator_dedupe_ledger_survives_new_isolate_and_replay.ts`
- the `DL32-a` and `DL25-a` rows of `gate_test_manifest.tsv` and their entries in `locked_gate_manifest_correlation.ts`

**Module order:**

1. **The line and delivery types** - `types_for_dev_log_line_and_envelope.ts`. Everything below speaks this shape; `tsc` is the map of what breaks.
2. **The copy and the hiding** - `copy_a_value_for_a_line.ts`, `hide_secrets_while_copying.ts`. Pure and testable alone (T3, T4, T11 with the line maker).
3. **The line maker and the context** - `read_watched_recording_context.ts` (trigger words), then `make_one_line.ts`.
4. **The call tree and the frame** - `maintain_call_tree_state_for_run.ts` (position on every line, level, owner), `run_call_inside_its_frame.ts` (values, outside calls, no hand-made refused line).
5. **The moment kinds** - `list_of_moment_kinds.ts`, then one folder at a time: function_went_in, function_came_out, outside_call_went_in, outside_call_came_out, run_ended. Each folder's example and broken version runs before the next folder. MK1-MK5, MK24, MK27 after this step.
6. **The mark step** - `mark_every_moment_in_one_source_file.ts`, which asks each kind to mark its own syntax.
7. **The door, the entry wrap and the export wrap** - `recording_door.ts`, then `watch_a_program_entry.ts`, then `wrap_what_the_entry_file_exports.ts`.
8. **The build path** - `read_workbench_toml_for_watch_globs.ts`, `write_instrumented_source_tree.ts`, `compile_pipeline_command_entry.ts`; switch `registrar_watched_worker_entry.ts` to plain product code and delete the old injector. LW1 runs here.
9. **The send path** - `hold_dev_log_lines_until_send.ts`, then `push_dev_log_batch_to_dev_log_service.ts` (absorbs the split).
10. **The run store** - schema, append, read, then the DO door (new tables; old table read-only).
11. **The log service** - `validate_batch_envelope_against_rules.ts`, `receive_dev_log_batch_from_watched_worker.ts`, `serve_dev_log_service_worker.ts` (entrypoint), scratch append and read, then remove the coordinator and its bindings.
12. **The workbench program** - both binding adapters, the dedupe, `read_tier_1_or_tier_2_watch_lines_for_page.ts`, `assemble_poll_tick_response_for_browser.ts` (with the poll 400), `build_home_bar_run_and_compare_screen_payloads.ts`, `serve_workbench_program_worker.ts`.
13. **The page** - `hold_open_tabs_and_poll_cursor_state.ts`, `run_poll_loop_against_workbench_program.ts`, `apply_poll_tick_json_to_screen.ts`, `render_run_strip_from_tick_payload.ts`, `paint_run_map_from_layout_payload.ts`; then rebuild the bundle.
14. **The profiles and the Registrar files** - both profiles, the key list, the validator, the bundled map, `situation_registrar/workbench.toml`, both wrangler files.
15. **The gate and the live checks** - replace the old-path scripts and helpers, write the due rows with their in-test broken versions, update the manifest and deferrals, run `npm run workbench-gate` until green, then run LW1 and LW5.

The order is forced by the data: the types before every reader and writer; the copy before the frame, because the frame copies values; the kinds before the mark step, because the mark step asks them to mark; the door before the wrap, because the wrap restores through it; the run store before the service tests that append to it; the program before the page, because the page renders its payloads.

**Gate / machine:** `npm run workbench-gate` with this piece’s rows; live curl still opens a tab. LW1 becomes true on the new path, and LW5 is re-proved there. LW2, LW3, LW6 and LW14 stay true. LW4, LW7, LW8 and LW9 stay true. The harness `dist-bundle/worker.mjs` is regenerated before any scan reads it; it is gitignored and stale. The work happens in the main project folder, never a worktree or a second copy, and the repair-round files are not the base.

**Tests due now:** MK1, MK2, MK3, MK4, MK5, MK24, MK27, T3, T4, T7, T8, T11, T12, T14, T15, T17, MAP1, MAP2, MAP3, MAP4, and the piece rows in the table below. Each measures the stored row, the sent request, the built file, or the drawn page, and fails on its named broken version. In piece 10.2 the three offline check files `run_offline_checks_that_constructors_open_no_frame_and_this_arguments_new_target_and_default_parameters_behave_as_written.ts`, `run_offline_checks_that_a_generator_is_one_call_made_when_the_generator_function_is_called_and_finishes_when_the_generator_finishes.ts` and `run_offline_checks_that_a_call_finishes_when_its_work_has_settled_and_the_product_gets_back_the_same_promise.ts` check an error answer as one `function_came_out` with `left_by_error`, and hold no check of a later piece's kind.

| ID | Kind | Check |
|---|---|---|
| 10.2-trigger | machine | Send the locked curl and open the scratch tab. The drawn tab and the drawn strip show `POST /situation/accept_write` in fixed-width type. Broken version: the tab or the strip still says `unknown trigger`. A retry alarm that no story started is checked by the rows `10.7-retry-trigger` and `10.2-first-tick-trigger`. |
| 10.2-boxes-only | machine | Open a run with nested calls. Read one poll answer: its map slice carries the boxes, and no line of the inside of a call that is not opened. Poll again with `call_id_whose_inside_is_open` set and `highest_display_line_number_page_holds_inside_the_open_call` 0: the map slice carries that call's lines only. Broken version: the poll carries every line inside every call. |
| 10.2-inside-not-resent | machine | With a call open, poll twice: the first poll sends the highest number the page holds as 0; the second sends the highest number of the first answer. Read both answers: the second holds no line the first already sent. Broken version: the inside of the call is re-sent whole on every tick. |
| 10.2-dedupe-after-a-display-shift | machine | The page holds some lines; a later delivery makes a DL11 correction that shifts their display numbers past the number the page last asked for; the page polls again and names the lines it holds in `client_known_line_identities` as `{ program, number }`. Read the answer: every line whose display number is above N and that the page does not hold is there, and no line it holds comes a second time. Broken version: the product sends a line the page already holds. |
| 10.2-pile | machine | One caller calls one function twice. Read the drawn map: one pile holding both calls. Broken version: a pile needs more than 5 calls in a row. |
| 10.2-flip-inside | machine | No test reads a file under `workbench/scripts/laptop_live_check/flip_check_copies/`; each flip check switches its broken version on inside the test, and the row fails then. Broken version: a test loads a saved copy, so switching the fault on changes nothing. |
| 10.2-day | machine | Send a poll without `laptop_time_zone_for_civil_day`. Read the answer: 400, and no day is drawn. Broken version: a poll without the zone is answered with a day. |
| 10.2-drop-after-retry | machine | Make the service fail twice for one delivery. Read the requests the service received: that delivery is sent exactly twice, then dropped, and the next delivery is still sent in order. Broken version: the failed delivery is sent a third time. |
| 10.2-scratch-key-not-saved | machine | Send a scratch delivery and close its tab, with the check on its own `--persist-to` folder. Read the log service's persisted storage: the scratch tab's ephemeral watch key is in no saved state. Broken version: the scratch tab's ephemeral watch key is saved. |
| 10.2-value-pieces | machine | A line holds a stored value (a text over 200 characters). Read the poll answer: the line's field holds `{"$stored_value": 7}`, not the text. Poll with that `{ program, value_number }` in `value_numbers_the_page_does_not_hold`: the answer holds every piece, and they join to the text byte for byte. A function name of 3 MB and a place of 3 MB: read the measured bytes of every delivery and the name and place read back. Every delivery is at most 2 MiB, and both read back equal, byte for byte. A value with a lone surrogate, and a value with a surrogate pair at a cut boundary: read the value back. It equals the original code unit for code unit. Broken version: the line holds the text inline, a piece is missing, the 3 MB name or place is pushed uncut, or the value is encoded through TextEncoder before the cut. |
| 10.2-long-value-on-the-page | machine | For a kept run and a temporary run, open a box and a card of a call that was given a text over 200 characters. Read the drawn box and the drawn card before and after the poll answer that carries the text. Poll again with the line at or below N while the text is still not held: the next poll request asks for the value again. Two programs of the run each hold a value with the same number and different texts: each box and card shows its own. A product text and a product object that read like a mark are drawn as they are, one of them inside a long text. A long text inside another value is shown in its place. Broken versions, each alone: the workbench program does not read the top-level list; the mark is drawn as it came; only lines after N are searched for marks; the text is looked up by number without its program. |
| 10.2-long-value-the-whole-way | machine | One really marked call is given a text over 200 characters. Follow that one text through the mark, the copy, the delivery, the store, the poll answer and the page's state to the words of the drawn card, every step made by the product and none by hand. Broken versions, one for each joint, each alone: the mark, the copy, the delivery, the store, the poll answer, the page's state, the card. |
| 10.2-came-out-the-whole-way | machine | One really marked call answers a short value, another answers a text over 200 characters. Follow both through the copy, the delivery, the store, the poll answer and the page's state to the words of the drawn card and the drawn box, every step made by the product and none by hand. Broken versions, one for each joint, each alone: the short value's copy, the mark, the copy, the delivery, the store, the poll answer, the page's state, the box, the card. |
| 10.2-error-the-whole-way | machine | One really marked call ends by an error: a watched function throws a SyntaxError with its message (MK5's case, for a watched function). Follow the error's name and message through the copy, the delivery, the store, the poll answer and the page's state to the words of the drawn card and the drawn box, every step made by the product and none by hand. Broken versions, one for each joint, each alone: the error's name, the error's message, the copy, the delivery, the store, the poll answer, the page's state, the box, the card. |
| 10.2-text-before-its-line | machine | Make many lines with long texts, in several deliveries and in two pushes that overlap: the program starts its second push while the service has not yet answered a delivery of the first. Read the requests in the order the service received them: no line arrives before the last piece of its text. Broken version: lines first, texts after. |
| 10.2-text-given-up | machine | Make the service refuse twice the delivery that carries a text. Read the stored rows, the box and the card: the line that points to the text is stored, the later lines are stored, and box and card say: `This text was not saved.` A second case: the answer that carries the text is slow, and the page says `…` until it has come, then shows the text. A third case: one piece of several is given up, and the text counts as not saved. Broken versions, each alone: the push stops at the delivery that was given up; the page goes on showing `…`; a text with a piece missing is shown as if it were whole. |
| 10.2-level | machine | A function calls itself three deep, then a second function is called. Read the stored `function_went_in` rows: levels 1, 2 and 3 for the recursive function, and 1 for the second function. Broken version: no level, or a level counted across different functions. |
| 10.2-kind-folders | machine | Read the moment kinds folder: one folder per entry in `list_of_moment_kinds.ts`, each with `what_this_kind_records.ts`, `mark_this_kind_in_source.ts`, `make_this_line.ts`, `example_and_check.ts`. `run_ended/` exists, its kind string is `run ended`, and its `mark_this_kind_in_source.ts` marks nothing and says so. `run_gate_moment_kinds_have_examples.ts` passes. Broken version: a kind has no folder, a folder has no example, or `run ended` has no folder. |
| 10.2-this-method-is-watched | machine | A method of a watched class calls another method of the same class through `this`. Read the stored lines: the inner call is a `function_went_in` and a `function_came_out` of that method, under the caller, and no outside-call line stands for it. A call the compiler cannot resolve is stored as an outside call. Broken version: the product treats the call on `this` as outside code. |
| 10.2-method-on | machine | A watched object method is called. Read the stored `function_went_in` row: `given` holds only the parameters, and `on` holds the receiver copied by table 1.3. A watched plain function's row has no `on`. Broken version: the receiver is in `given`, or `on` is missing for a method. |
| 10.2-callback-name | machine | A watched call `orders.map((o) => ...)` and a watched call `retry(a, () => ..., () => ...)`. Read the stored place rows and the drawn boxes: `callback of orders.map`, `callback 2 of retry`, `callback 3 of retry`. Broken version: the product names the callback from its argument text. |
| 10.2-secret-names | machine | Copy fields named `x-api-key`, `refresh_token` and `token_holder`. Read the stored rows: the first two values are hidden, and the third is not hidden by name. Read both profiles' key lists: the same list. Broken version: the two profiles differ, `x-api-key` is not hidden, or `token_holder` is hidden by name. |
| 10.2-safe-name | machine | The registrar's `token` variable holds the NUL-joined row key. Read the stored line: its value is shown, because `situation_registrar/workbench.toml` lists `token` in `names_that_are_not_secrets`. Broken version: the value is hidden, or the safe list matches by suffix so another name ending in `_token` is shown. |
| 10.2-settings-into-copy | machine | Build the registrar with each profile. Read the entry file of the copy: one literal settings object handed to `watch_a_program_entry` holds exactly `whether_all_moment_kinds_are_recorded`, `maximum_moment_lines_per_watched_call`, `maximum_loop_iterations_logged_per_loop`, `maximum_unsent_bytes_held_by_one_program`, `known_secret_field_names_for_redaction`, `names_that_are_not_secrets`, `paths_never_watched` and `alarm_trigger_words`, with that profile's and toml's values. It holds no view depth and no simulation control. Broken version: a setting is read at runtime instead, or a view depth enters the copy. |
| 10.2-coordinator-gone | machine | Read the built tree and the wrangler files: no `DEV_LOG_COORDINATOR` binding, no `DevLogServiceCoordinator` class, no coordinator migration entry, and no `DL32-a` row in the gate. Send one delivery twice. Read the stored rows: each line once, decided by the store in the same transaction. Broken version: the coordinator class or binding is still there, or a saved ledger holds a temporary run's key. |
| 10.2-private-door | machine | Read the five wrangler files that declare `DEV_LOG_SERVICE`: every binding sets `entrypoint = "ReceiveDevLogLines"`. Send a delivery through one binding: it is accepted. Broken version: one entrypoint line is missing, so the binding reaches the default export and the delivery quietly 404s. |
| 10.2-private-fields | machine | Copy an object of a watched class with a `#private` field; one whose parent class has a `#private` field too; one of a watched class that extends a built-in map, set, list, date, error or promise and has its own fields, one of them `#private`; and a Proxy. Read the copied text: class, number, every field, private and inherited ones too, beside the built-in's own content; the Proxy shows its class name and number and none of its traps runs. Broken versions, each on its own: private fields left out; a built-in subclass's own fields left out; the Proxy copied as a plain object. A watched class's text is `ClassName #N{fields}`, a map `Map{key=>value}`, a set `Set{item}`, a list `[item,item]`, a date `Date(ISO text)`, an error `Name: message{fields}`, a promise `[promise #12]`, and a Proxy `ClassName #N`. |
| 10.2-toml-watched | machine | With the registrar running, edit `situation_registrar/workbench.toml`. Read the rebuilds: exactly one, and the running program shows the edit. Broken version: no rebuild, because `workbench.toml` is not in `watch_dir`. |
| 10.2-start-id-after-restart | machine | Run a watched program, restart its isolate mid-run, and let it make more lines whose numbers repeat the first isolate's. Read the stored rows: all are kept, and the two isolates' program prefixes differ by their start ids. Broken version: the prefix is the same after the restart, so the store's unique (`program`, `number`) drops the new lines as duplicates. |
| 10.2-places-after-restart | machine | Run the Bloom story, open the attempt and read the drawn map; restart the log service, then open the attempt again and read the drawn map. Read the drawn map: every box still shows its function name, and its class name when it has one; names are identical box by box before and after the restart. Broken version: the names come only from the log service's memory, so the boxes are nameless after the restart. |
| 10.2-storage-folders | live | Start every program of one run in the same second, over at least 10 rounds. Read each round's own logs after its programs stopped: every round started, each program had its own `--persist-to` folder, and no round holds `SQLITE_BUSY`. Broken version (`all_programs_on_one_folder`): every program of the run shares one folder, and it must hit `SQLITE_BUSY` at least once in its rounds, or the row proves nothing. |
| 10.2-nothing-left-running | live | End a run each way: a normal stop, a start that fails, a wait that times out, and Ctrl+C on a child live-row script. Read the real `ps` list after each: nothing the run started survives. Broken version (`leave_one_program_running`): one stop leaves its program's group running on purpose, and the exit proof must find it, kill it and print it from `ps`. A process of the real run left behind fails the command, and a command whose every row passed exits 0. |

**EYE CHECK — 10.2:**

- Open a finished run whose whole picture is wider than the map. Look at the zoom: it reads 100 percent, step 1's box is at the top left, and the run is not a shrunk whole-run stick.
- Click “follow the run”. Look at the strip: the walk is at step 1. Look at the zoom: it reads 100 percent. The same holds for the F key.
- Click a box: a following card opens, not pinned. Click its pin control: the pinned card stays while the step moves or another box opens; a following card follows the step, shows that call's state at this step, minimizes/restores, and Escape closes following then pinned. A tall card scrolls vertically when the pointer is over its code block.
- Find a function name that needs three lines. Look at every box: they have the same width and height, the name wraps, and no name is cut off.
- Look at the small whole-run picture at the bottom left: it is wider than the picture piece 10.1 draws. The whole shape of the run is visible there.
- Open one box. Look at the given values and the answer.
- Send the locked curl. Look at the scratch tab and its strip: both show `POST /situation/accept_write` on the first paint, not `unknown trigger`. A retry alarm that no story started shows `notice delivery retry · <situation id>` in both the tab and the strip.

**Tests due later:** MK6–MK14, MK23, MK25, T22 → 10.5; MK15–MK22, MK26, T5, T6, T18 → 10.6; MK28 → 10.4; stories, T16, LW10–LW13 → 10.3; T9, T10, T13, T19, T20, T23, S1–S11 → 10.7; T1, T2, T21 → 10.8.

**What it must not build:** the story door; `registrar-story`; the code card; object and field kinds; branch, loop, wait and error kinds; Stop; alarms; simulation deploy.

**Stand-ins this piece ends:** old line fields and names-only boxes (MK1); the open batch POST (T14); the coordinator (10.2-scratch-key-not-saved); the old run store table for new runs (T8, T17); the log service's memory as a kept run's source of names (10.2-places-after-restart); whole-run opening fit and the 10.1 map fit and box sizes (MAP1, MAP3; the 10.1-map row is replaced by MAP1 to MAP4); 10.1 small-picture width (MAP4); `unknown trigger` on the curl tab (10.2-trigger); the bar's native-scrollbar shift and clipped `+N more` list; box moments spilling outside the fixed box; card compact JSON and escaped stored-value marks; the static pinned-card click; the follow action that only moved the viewport; the next-step whole-map rebuild and unchanged-poll repaint; the code-block scroll trap; missing-line counts that assumed numbers start at 1 for every run.

---

### Piece 10.3 — Stories on Home

**Rule families (orientation):** RS1, RS7, RS8, RS9, RS10, WR1–WR6, WR10, DL18, GT10; Laptop live watch E, H; private door.

**Law lines:** point E; story run H; LW10–LW13 word for word; RS9 old runs stay readable; screen §3.1, §3.36 and §3.42 (the filter line and Run again).

**What the owner sees:** Two attempts of the Bloom story on Home, kept after a restart. His old saved runs still open with their maps. Run again on the story's Home row starts the same run again.

**Files created:**

- `situation_registrar/registrar_story_entrypoint_for_workbench.ts` (the private story door).
- `workbench/workbench_program/run_component_story_through_private_door.ts` (the story run's open, door call, answer wait and close).
- `workbench/scripts/run_registrar_story_from_terminal.ts` (the sender behind `npm run registrar-story`).
- `workbench/scripts/laptop_live_check/run_the_live_rows_for_stories_on_home.ts` (the live-check ports, its own `--persist-to` folder for each program and `WRANGLER_REGISTRY_PATH`, built from the 10.1 world helpers).

**Files changed:**

- `workbench/workbench_program/wrangler.toml` (`RUN_STORE` gets `script_name = "workbench-dev-log-service"`; `OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM` is added with no `script_name`; the story binding is added)
- `workbench/workbench_program/serve_workbench_program_worker.ts`
- `workbench/workbench_program/build_home_bar_run_and_compare_screen_payloads.ts`
- `workbench/workbench_program/apply_run_ended_outcome_to_attempt_metadata.ts`
- `workbench/workbench_program/read_tier_1_or_tier_2_watch_lines_for_page.ts`
- `workbench/workbench_program/join_the_fragments_of_each_dev_log_line_into_one_line.ts` (kept for old runs only)
- `workbench/workbench_program/start_tier_1_thing_again_from_workbench.ts`
- `workbench/workbench_program/things_the_workbench_can_run_again.ts`
- `workbench/workbench_program/seed_one_finished_tier_1_attempt_for_laptop_home_visual.ts`
- `workbench/workbench_program/initialize_workbench_home_catalog_sqlite_schema.ts` (the attempt row gains `terminal_start_id` and `run_kept_in`; an existing catalog is migrated in place, and no row and no state is deleted)
- `workbench/workbench_program/record_tier_1_attempt_metadata_from_starter.ts` (writes both columns on a new attempt row)
- `workbench/workbench_program/workbench_home_catalog_durable_object.ts` (passes them through its door, and stores the terminal id after the recording opens)
- `workbench/dev_log_machinery/dev_log_transformer/wrap_what_the_entry_file_exports.ts` (the story door adapter export)
- `workbench/dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts`
- `situation_registrar/workbench.toml` (`story_door_file = "registrar_story_entrypoint_for_workbench.ts"`)
- root `package.json` (`registrar-story`, `registrar-story-checks`)

**The story from the terminal.** `npm run registrar-story` runs `run_registrar_story_from_terminal.ts`. It mints a `terminal_start_id` (UUID version 7) and POSTs `{ component: "situation_registrar", story_id, terminal_start_id }` to `/workbench/run_component_story`. An optional story id follows `--` (default `bloom_write_story_checks_save_freshness_then_starts_delivery`); `--workbench-port` sets the port (default 8787; the live rows pass the workbench program's live-check port). It prints the answer's thing name, attempt number and outcome, and error message when there is one, and exits 0 only on `finished`. If the workbench program cannot be reached, it says so, names `npm run workbench-on-laptop`, and exits 1. The program stores `terminal_start_id` on the attempt row. The stop route, Ctrl+C handling and the `stopped · attempt N · waiting in <function>` print stay in piece 10.7: until then Ctrl+C ends only the terminal command, the attempt stays running, no clock ends it, and the S1 to S11 rows fail.

**The seed.** A seed story attempt is ordinary watched code: its lines travel through `DEV_LOG_SERVICE` like any watched program's, and it never passes `stopped` to the starter. In this piece the seed makes attempt 1 of each seed story, ending `finished`. The waiting (`stopped`) seed shape belongs to piece 10.7 with S11.

**Files forbidden:** the same registrar product files as piece 10.1, except the story entrypoint the law names; never delete `.wrangler/state`, seed data, or the old local run-store files.

**Gate / machine:** LW10, LW11, LW12, LW13; T16; `npm run workbench-gate`; `npm run registrar-story` twice; `npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_stories_on_home.ts` (LW12 first on its fresh folder, then LW10, LW11, LW13, 10.3-run-again, 10.3-seed-runs-end and 10.3-story-keeps-every-call; it always stops what it started).

**Tests due now:** LW10–LW13, T16, 10.3-run-store-down, 10.3-both-down, 10.3-run-kept-in, 10.3-seed-runs-end, 10.3-run-again, 10.3-story-ids-match, 10.3-files-filter and 10.3-story-keeps-every-call.

| ID | Kind | Check |
|---|---|---|
| 10.3-seed-runs-end | machine | Seed attempt 1 of each seed story, then open Home. Each attempt shows its ending word, never `running`, and the stored run's last line is `run ended` with outcome `finished`. The seed's lines came through `DEV_LOG_SERVICE` as any watched program's do, and the starter was never given `stopped`. Broken version: an attempt shows running forever, the stored run has no ending, or the seed passes `stopped`. |
| 10.3-run-store-down | machine | Run store only down: poll words exactly `The workbench could not reach where runs are kept, so this screen may be missing runs. It is not saying that nothing ran.` Broken version: one shared “could not reach” sentence, or an empty screen that reads as “nothing ran”. |
| 10.3-both-down | machine | Both down: poll words exactly `The log service cannot be reached, and the workbench could not reach where runs are kept, so this screen may be missing runs. It is not saying that nothing ran.` Broken version: one shared “could not reach” sentence, or an empty screen that reads as “nothing ran”. |
| 10.3-run-kept-in | machine | Make one attempt row with `run_kept_in = "shared run store"` whose lines are in `RUN_STORE`, and one row without the mark whose lines are in `OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM`; poll each; each answer holds the lines of its own store only, and the marked row's first poll, before any line has arrived, reads no line from the old store. Broken version: the product is switched inside the test to read the old store for a marked row whose shared store answered empty. |
| 10.3-run-again | machine | Run the Bloom story once. Press Run again on its Home row. Read Home and the catalog: a new running attempt appears, and it is attempt 2 with a new recording key. Broken version: Run again starts nothing, or reuses the first attempt's recording key. |
| 10.3-story-ids-match | machine | Read the workbench's list for `situation_registrar` and the door's list; they hold the same ids. Broken version: the product's workbench list is switched inside the test to hold one id the door does not know, and the row fails. |
| 10.3-files-filter | machine | Open Home. Read the filter line: exactly three choices, `what ran today`, `all stories` and `other tests`. Broken version: a `files` choice is drawn. |
| 10.3-story-keeps-every-call | live | Run the Bloom write story through the real private door, `npm run registrar-story`. Read the stored lines of that attempt and its drawn map. Every crossing into another program hangs under an open watched call, never under call 0, except the workbench program's own call that starts the story. No two calls share a call id. The map draws one box, or a place in a pile, for every call in the store. Broken version: two calls of the story get one id, and the map draws one box for both. |

T17, due in piece 10.2, opens a run saved before the new form and reads the same boxes. Broken version: the old table is not read, or a new run is read through the old-run join. `join_the_fragments_of_each_dev_log_line_into_one_line.ts` reads old runs only.

**EYE CHECK — 10.3:** Run `npm run registrar-story`. Look at Home: a new attempt appears. Open it: the steps inside the registrar, including the save. Run it again: a second attempt with the full steps again. Stop all three programs and start them again. Look at Home: both attempts are there, and both open with their maps. Open an attempt saved before piece 10.3 (the seed attempt `laptop_home_visual_seed_story`): it still opens with its map.

**Tests due later:** MK28 → 10.4; change kinds → 10.5; other kinds → 10.6; Stop and alarms → 10.7.

**What it must not build:** the code card; object kinds; Stop; the stop route; alarms; deploy; writing `no ending record`. Point E belongs here, not in 10.1.

---

### Piece 10.4 — The code beside it

**Prerequisite:** the 10.3 story door, terminal sender and live runner exist.

**Rule families (orientation):** DL38, WB21.

**Law lines:** place record; `CodeOfOneBuildDurableObject`; DL15, DL30, DL38; the poll request and response fields for the card; the who-may-call-whom matrix; screen §11 card code.

**What the owner sees:** Opening a box shows its code as it ran, with the lines that called and answered.

**Files created:**

- `workbench/dev_log_machinery/dev_log_transformer/build_the_code_record.ts`, which writes the code record into the copy as a generated module.
- `workbench/run_store/code_of_one_build_durable_object.ts`, the SQLite code-record store that the dev log service Worker owns and exports.
- `workbench/scripts/laptop_live_check/run_the_live_rows_for_the_code_card.ts`, the live-check ports, its own `--persist-to` folder for each program and `WRANGLER_REGISTRY_PATH`, built from the 10.1 world helpers.

**Files changed:**

- `workbench/dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts` (the build id is minted and written into the copy as `THE_BUILD_ID`; the code record is built before the copy is written)
- `workbench/dev_log_machinery/dev_log_transformer/mark_every_moment_in_one_source_file.ts` (the start-up value call)
- `workbench/dev_log_machinery/moment_kinds/function_went_in/mark_this_kind_in_source.ts` (`called_at_line`)
- `workbench/dev_log_machinery/moment_kinds/function_came_out/mark_this_kind_in_source.ts` (`left_from_line`)
- `workbench/dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service.ts` (the code record's own deliveries)
- `workbench/dev_log_service/wrangler.toml` (`CODE_RECORD_OF_ONE_BUILD` binding and `new_sqlite_classes` migration)
- `workbench/workbench_program/wrangler.toml` (`CODE_RECORD_OF_ONE_BUILD` binding with `script_name = "workbench-dev-log-service"`)
- `workbench/tests/gate/wrangler_for_gate_vitest.toml` (`CODE_RECORD_OF_ONE_BUILD` binding and migration)
- `workbench/simulation_deploy/wrangler.simulation.dev_log_service.toml` (`CODE_RECORD_OF_ONE_BUILD` binding and migration)
- `workbench/simulation_deploy/wrangler.simulation.workbench_program.toml` (`CODE_RECORD_OF_ONE_BUILD` binding with the simulation service's `script_name`)
- `workbench/workbench_program/build_call_tree_layout_from_dev_log_lines.ts` (the card's code block and bands)
- `workbench/workbench_program/build_home_bar_run_and_compare_screen_payloads.ts` (card payload)
- `workbench/whiteboard/paint_run_map_from_layout_payload.ts` (the card)
- `workbench/whiteboard/whiteboard_layout.css` (the card's code style)

The code record keeps the places of each build beside its file texts, functions and start-up values. The run store's copy of the places stays the source for the lines of a recording (Place, under table 1.2).

**Files forbidden:** registrar product files of piece 10.1.

**Gate / machine:** `npm run workbench-gate`; MK28; 10.4-card; 10.4-card-no-record; `npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_the_code_card.ts` (10.4-card-live).

**Tests due now:** MK28 (its broken version switches the product's start-up value capture off inside the test), 10.4-card, 10.4-card-no-record and 10.4-card-live.

| ID | Kind | Check |
|---|---|---|
| 10.4-card | machine | Given one kept attempt of the Bloom story from one build. When the card of box 1 is drawn from a poll with `call_id_whose_card_is_shown`. Then the drawn card's code block holds that build's stored file text for the function, every line numbered, and one band for each recorded moment of that call. Broken version: the product is switched inside the test to read the file text as it is now on disk instead of the stored build, and the row fails because the test edits the file after the build. |
| 10.4-card-no-record | machine | Open the card of a box in a run saved before piece 10.4. The drawn card holds exactly `This attempt ran before the workbench kept its code.` and no code block. Broken version: the product is switched inside the test to show the "file has changed" sentence or an empty code block for such a run. |
| 10.4-card-live | live | Run the Bloom story with the 10.3 terminal sender, then poll attempt 1 with box 1's card shown. The poll's `code_of_the_card_shown` holds the stored text of `handle_registrar_watched_request`'s file lines and at least one "◂ calls" band. The runner always stops what it started. |

**EYE CHECK — 10.4:** Open a box. Look at the card: the code of that function, as it ran, and the marked lines.

**Tests due later:** MK6–MK14, MK23, MK25, T22 → 10.5; MK15–MK22, MK26, T5, T6, T18 → 10.6; T9, T10, T13, T19, T20, T23, S1–S11 → 10.7; T1, T2, T21 → 10.8.

**What it must not build:** object kinds; Stop; deploy; an AI-call test.

---

### Piece 10.5 — What changed

**Prerequisite:** piece 10.4's code record and card exist.

**Rule families (orientation):** DL12, DL37; kinds of objects, fields, variables, getters, setters, saves, refusals.

**Law lines:** table 1.4 for those kinds; table 1.3 object copy; PR17 `create` for data-only classes.

**What the owner sees:** Old and new values on their lines. “Order #1” and “Order #2” told apart.

**Files created:** one `moment_kinds/` folder for each of the five kinds this piece adds: `constructor_born`, `getter_read`, `setter_write`, `field_changed`, `local_changed`; one gate spec plus its helper of the same name under `workbench/tests/gate/` for each of MK6–MK14, MK23 and MK25; `refuse_a_product_data_class_with_a_public_constructor.spec.ts` and its helper, holding the PR17 scan over every product data class and the fixture class with a public constructor that its broken version uses, for T22.

**Files changed:** `workbench/dev_log_machinery/moment_kinds/list_of_moment_kinds.ts`; `workbench/whiteboard/paint_run_map_from_layout_payload.ts` (card and box moments); `workbench/workbench_program/build_call_tree_layout_from_dev_log_lines.ts` (the new kinds' box lines, card blocks and bands); `workbench/workbench_program/seed_one_finished_tier_1_attempt_for_laptop_home_visual.ts`.

**Files forbidden:** registrar product files of piece 10.1.

**Gate / machine:** MK6–MK14, MK23, MK25, T22. The rows are invoked from the runner the gate script already calls (`workbench/package.json`). Each new kind's broken version is made in memory as GT3 says; no test-only fault switch is built.

**Tests due now:** those IDs, and 10.5-seed-watched, 10.5-one-mark-per-record, 10.5-empty-change-entry-refused, 10.5-drawn-change-line, 10.5-changed-the-whole-way and 10.5-refused-the-whole-way. The offline check file `run_offline_checks_that_constructors_open_no_frame_and_this_arguments_new_target_and_default_parameters_behave_as_written.ts` gains its check that `constructor_born` is recorded for both constructors and attaches to the call that ran `new`: one line per object, written when the outermost constructor is done, carrying every constructor's arguments in chain order, in this piece, when the `constructor_born` kind exists. The gate specs also read: one syntax node is marked by exactly one kind; the drawn box line and the card block carry each new kind's `words_for_the_screen`; and a band's line number equals its moment's place row's line.

| ID | Kind | Check |
|---|---|---|
| 10.5-seed-watched | machine | The seed story's watched sample makes an object and changes it, so the row is not vacuous and its broken version can be switched on. Run one attempt of each seed story. Every stored change is a table 1.4 kind with the new fields, every refusal is a mark on its line, and no moment is written by hand. Broken version: the seed still writes a moment by hand. |
| 10.5-one-mark-per-record | machine | A watched save returns `changes_saved`, and its caller returns the same answer on. Read the stored lines: exactly one `saved` mark, on the innermost function's `function_came_out` line. Broken version: the runtime forgets the records it has marked (the `WeakSet` is not consulted), so the caller's line gets a second `saved` mark. |
| 10.5-empty-change-entry-refused | machine | A watched save returns `changes_saved` holding one entry with neither `old` nor `new`. Read the stored line and the drawn box: the stored mark's `reason_kind` is `change_entry_has_neither_old_nor_new`, and the drawn words are `a saved change had no old or new value`. Broken version: the entry is dropped silently. |
| 10.5-drawn-change-line | machine | A watched save changes one row's `price` from 10 to 12, and the box of that call is drawn. The drawn box line for the change reads `price: 10 → 12`, the field, the old value, an arrow and the new value. Broken version: the box line shows only the new value (the old-value copy is switched off in the product). |
| 10.5-changed-the-whole-way | machine | One watched save changes a field from an old value to a new one, one of them over 200 characters. Follow both values through the saved mark, the copy, the delivery, the store, the poll answer and the page's state to the words of the drawn card and the drawn box, every step made by the product and none by hand. Broken versions, one for each joint, each alone: the saved mark, the old value, the new value, the copy, the delivery, the store, the poll answer, the page's state, the box, the card. |
| 10.5-refused-the-whole-way | machine | One watched call answers with a refusal. Follow the refusal kind through the refused mark, the copy, the delivery, the store, the poll answer and the page's state to the words of the drawn card and the drawn box, every step made by the product and none by hand. Broken versions, one for each joint, each alone: the refused mark, the refusal kind, the copy, the delivery, the store, the poll answer, the page's state, the box, the card. |

**EYE CHECK — 10.5:** Open a run that changes an object. Look at the lines: old and new values; two objects of the same class carry two numbers.

**Tests due later:** 10.6–10.8 rows; the live row that reads the real registrar save's change record, after registrar piece 6.2.

**What it must not build:** branch, loop, wait and error kinds; Stop; deploy.

---

### Piece 10.6 — How it decided, repeated, waited and failed

**Rule families (orientation):** DL25, DL29; remaining kinds; limits.

**Law lines:** table 1.4 remaining kinds; DL29 limits; screen §10 step is every recorded moment.

**What the owner sees:** The path taken, rounds of a loop, waits, an error from where it was thrown to where it was caught.

**Files created:** one `moment_kinds/` folder per remaining kind; `workbench/dev_log_machinery/dev_log_runtime/keep_within_the_limits.ts`.

**Files changed:** `workbench/dev_log_machinery/moment_kinds/list_of_moment_kinds.ts`; `workbench/whiteboard/paint_run_map_from_layout_payload.ts` (walk steps); `workbench/whiteboard/handle_walk_and_map_keyboard.ts`.

**Files forbidden:** registrar product files of piece 10.1.

**Gate / machine:** MK15–MK22, MK26, T5, T6, T18.

**Tests due now:** those IDs. The offline check files `run_offline_checks_that_a_generator_is_one_call_made_when_the_generator_function_is_called_and_finishes_when_the_generator_finishes.ts` and `run_offline_checks_that_a_call_finishes_when_its_work_has_settled_and_the_product_gets_back_the_same_promise.ts` gain, once each, a check that `threw` is recorded before `function_came_out`, in this piece, when the `threw` kind exists.

**EYE CHECK — 10.6:** Walk a finished run. Look at a branch: the path taken. Look at a loop: the rounds. Look at an error: from the throw to the catch.

**Tests due later:** 10.7 and 10.8 rows.

**What it must not build:** Stop; alarms; deploy.

---

### Piece 10.7 — When something goes wrong

**Rule families (orientation):** DL18, DL39, DL40, DL42, DL43, WR11, WR12, RS10.

**Law lines:** stop text and cases; send while running; missing-line words; memory full; alarm option that gives the late alarm its own kept run joined to the story; T23.

**What the owner sees:** He stops the log service during a story, and the page says how many lines are missing. A stuck story stops from the terminal or from Stop on the page. No clock stops it. An alarm that rings after its story has ended is its own kept run.

**Files created:** none beyond the modules the law names.

**Files changed:** `workbench/workbench_program/serve_workbench_program_worker.ts` (the stop route); `workbench/dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope.ts` (the alarm join fields); `workbench/dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send.ts` and `push_dev_log_batch_to_dev_log_service.ts` (DL43); `workbench/run_store/tier_1_run_store_durable_object.ts` (RS10); `workbench/whiteboard/render_run_strip_from_tick_payload.ts` (the Stop button); `workbench/whiteboard/apply_poll_tick_json_to_screen.ts` (page words for missing lines and full memory).

**Files forbidden:** registrar product files of piece 10.1; a clock that writes `stopped`.

**Gate / machine:** T9, T10, T13, T19, T20, T23, S1–S11, 10.7-no-ending-record. The sending order T9 needs is built in piece 10.2, by 10.2-text-given-up.

**Tests due now:** those IDs and 10.7-no-ending-record. S10 leaves a stuck story for 10 minutes and reads that it is still `running`. Broken version: a clock ends it. S11 restarts the workbench program while a story runs, presses Stop on the old run, and reads one `stopped` ending. Broken version: the restarted program cannot stop it, or a second run is opened. T23 reads the finished attempt unchanged and the alarm’s own kept run. Broken version: only `fetch` is wrapped, or the alarm’s lines are appended to the finished attempt.

| ID | Kind | Check |
|---|---|---|
| 10.7-no-ending-record | machine | An attempt row whose recording key has no run-store object after the component's door has answered shows `no ending record`; an attempt whose workbench program restarted mid-run still shows `running`. Broken version: the product is switched inside the test to write `no ending record` at the program's start, and the restarted attempt shows it. |

**EYE CHECK — 10.7:**

- Start a story that waits. Look at the strip: Stop is left of Notes. Press Stop. Look at the page: “Stopping…”, then “stopped”, and the open call shows “never came out”.
- Let a story set an alarm and end. Look at the finished attempt: it shows `set an alarm · it rang 30 s later · open`. Open that line. Look at the alarm run: it says `set by attempt 3`. Look back at the finished attempt: its map has not grown.
- Stop the log service during a story. Look at the page: it names how many lines are missing.

**Tests due later:** T1, T2, T21 → 10.8.

**What it must not build:** simulation deploy; a clock that stops a story; putting a late alarm’s lines into the finished attempt.

---

### Piece 10.8 — Simulation and production

**Rule families (orientation):** DL8, DL31, SD1–SD5.

**Law lines:** DL8, DL31; T1, T2, T21; SD rows.

**What the owner sees, laptop part:** A production dry-run of the registrar holds 0 workbench files. A deploy with no stage uses no copy. A deploy with `WORKBENCH_STAGE=simulation` uses the copy. A deploy with `beta` fails the build.

**What the owner sees, last step:** A story recorded on real Cloudflare. Only the owner starts that deploy.

**Files created:** none new; the production check grows.

**Files changed:** `workbench/dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts` (DL31 stage handling); `workbench/scripts/run_gate_production_bundle_has_no_dev_log_runtime_symbols.ts` (T1, T2); `workbench/scripts/deploy_workbench_to_simulation.mjs`; `workbench/tests/gate/gate_test_manifest.tsv` (T1, T2, T21).

**Files forbidden:** a production deploy made from the instrumented copy; the agent starting the real Cloudflare deploy.

**Gate / machine, laptop part:** T1, T2, T21; dry-run builds; `npm run workbench-gate`. Everything in this piece that can be proved on the laptop belongs to this part.

**Gate / machine, owner step:** real simulation deploy and SD rows that need real Cloudflare. The agent does not start it.

**Tests due now, laptop part:** T1, T2, T21.

**EYE CHECK — 10.8 laptop part:** none required beyond the built files the tests read.

**EYE CHECK — 10.8 owner step, after the owner has deployed:** Run one story on the simulation whiteboard. Look at Home and the run page: the steps are there.

**Tests due later:** SD3 alarm evidence on real Cloudflare remains open item 5, and belongs to the owner step.

**What it must not build:** beta or production watching; load measurement; a deploy the owner did not start.

---

## Records

Do **not** write `record.md` in this folder. Factory Stage 5 for implementation specs is teachings in `agent_memory/teachings/` only. Spec accept is Stage 4 in consultant chat; product law stays in `low_level_spec.md` and this `implementation_pieces.md`.

---

## Maintaining this file

To **regenerate or extend** choreography from a `low_level_spec.md`, use the skill **`knowledge_base/skills/create-implementation-pieces/SKILL.md`** (derive piece sections from build-order table, rules, tests, open items, and module folders — never replace law in the spec file).


---

## Workbench feedback checks (24 Dec 2026)

The rows below are in the plan table and the gate manifest; each names its broken version and measures the effect itself.

| Row | Kind | What it checks |
|---|---|---|
| 10.7-retry-trigger | machine | An alarm no story started runs as temporary work; the delivery context, bar tab and strip show the component's declared alarm trigger words and situation id (fallback `alarm retry`), never `unknown trigger`. Broken version: the alarm origin renders no words or drops the id. |
| 10.2-first-tick-trigger | machine | New scratch-key discovery carries trigger words, and the first painted striped tab and strip show them with no `unknown trigger` flash. Broken version: discovery drops the words. |
| 10.2-bar-overlay | machine | Many opened tabs and `+N more` overflow: a thin absolute overlay indicator sits on the bar's bottom border, native scrollbar hidden, Home stays fixed, the more list is not clipped. Broken versions: bar clips or native scrollbar shows, proved with the product CSS option. |
| MAP5-box-overflow-hint | machine | Fixed 300×144 boxes clip moments inside an inner wrapper with one-line labels; only overflowing boxes show `… more`; clicking opens the full card. Broken version: overflow never reported. |
| 10.5-card-readability | machine | Card blocks indent nested values two spaces (also inside copied given text) and never escape a stored-value mark. Broken version: compact card blocks. |
| 10.5-card-step-data | machine | New-kind moments, saved changes and refusals appear in boxes and cards only from their recorded step. |
| 10.6-card-follow-pin-step | machine | Click opens an unpinned following card that follows the step and shows exact step state; pin keeps a dedicated card; another following card opens beside it; minimize/restore, scroll preservation and Escape order hold. Broken version: box click opens no following card. |
| 10.6-follow-sets-step-one | machine | Real follow click and F key set the walk to step 1, hide the follow button and return to 100 percent zoom. Broken version: follow only moves the viewport. |
| 10.6-card-scroll | machine | Code block does not trap vertical scroll, keeps horizontal scroll, card allows touch panning, repaint preserves scroll. Broken version proved with the product CSS option. |
| 10.7-missing-lines-baseline | machine | A later run in one alive worker reports 0 missing lines from its own baseline; a real gap is counted. Broken version: count assumes numbering starts at 1. |
| 10.6-unchanged-poll-skip | machine | An unchanged poll repaints nothing and keeps the kept map slice; a changed payload repaints. Broken version: every poll repaints. |
| 10.6-arrow-repeat-guard | machine | Held arrow repeats do not step; each real press steps once. Broken version: repeat steps. |
