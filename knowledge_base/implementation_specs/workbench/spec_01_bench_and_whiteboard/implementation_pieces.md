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

**/code scope:** “Piece 1 done = `workbench-gate` green + ST1 layout + PR5 scripts + PR18 bin declared; stubs OK for on-laptop/story.”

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

**Spec modules (required this piece):** Full `dev_log_machinery/` (transformer + runtime + `dev_log_call`) and `dev_log_service/` per law module tables — including tier-2 scratch path, coordinator DO, tier-1 **append adapter** to run-store binding ( **`RUN_STORE` Durable Object implementation is piece 7** ; piece 6 wires the binding and adapter only). Pipeline **no longer DL31 skip-only**.

**Conversation locks (piece 6, December 2026):**

- **WR10 generator:** UUID version 7 only, in `mint_time_ordered_unique_string.ts` (tier-2 ephemeral keys in piece 6; tier-1 recording keys use the same module from starters in piece 7).
- **Tier-1 persistence:** no SQLite run store in piece 6; DL4-a gate stub uses **tier-2 scratch** so batches need not hit `RUN_STORE`.
- **Gate harness placement (open item 9 partial):** one mini consumer project per job under `workbench/tests/gate/harness/<product-purpose-name>/` (`wrangler.toml`, `workbench.toml`, `main` — not under `dev_log_machinery/`). DL4-a minimal watched stub; DL8-a reference consumer for production-shaped bundle scan.
- **Open item 7:** module spec tables in the law are the public contract for piece 6 exports; no separate contract doc required to start.

**Test readiness:**

- **Ready now (law Exact yet? = Yes):** DL4-a, DL8-a — test-first; see [Test readiness](#test-readiness-and-deferrals).
- **Deferred to piece 7:** DL1-a, DL11-a — rows in `gate_test_deferrals.tsv` only (not manifest) until piece 7 pickup.
- **Ready when sample paths exist:** RS3-a (6+).

**Gate / machine:**

- `npm run workbench-gate` (piece 5+ full gate).
- DL4-a and DL8-a green in manifest when ready tests pass; DL1-a and DL11-a remain deferred per `gate_test_deferrals.tsv`.
- Production-shaped bundle scan (DL8); dev log service Worker (DL3); instrumentation per DL31.

**You see:** batches, not printf (DL2); watched Worker → `env.DEV_LOG_SERVICE.fetch` only (DL35).

**Integration:** watched Worker batch append via service binding, not public HTTP.

**Not in scope:** tier-1 lines provably in SQLite (DL19 proof), starters ceremony (GT10), full DL11-a gate — **piece 7**, not “skip dev log modules.”

**Blocks piece 6 “done”:** none for **module** work if ready tests and modules above are met.

**Carry-forward to piece 7 (repository state after piece 6 translate — not law):**

- **Gate at piece 6 checkpoint:** `npm run workbench-gate` green with manifest rows **TS4-a**, **CL3-a**, **RS3-a**, **DL4-a**, **DL8-a**; **DL1-a** and **DL11-a** remain only in `workbench/tests/gate/gate_test_deferrals.tsv` (not manifest).
- **`workbench/run_store/`:** `tier_1_run_store_durable_object.ts` is a **binding placeholder** (accepts append POST, no SQLite). Piece 7 **replaces** this with law module specs (`initialize_run_store_sqlite_schema.ts`, `append_tier_1_line_rows_to_sqlite.ts`, `read_tier_1_lines_after_display_number.ts`, …). Do not add a second tier-1 store path.
- **`workbench/starters/`:** not built in piece 6; piece 7 owns all six starter modules and **GT10** gate harness ceremony before product code in tier-1 tests.
- **Tier-1 dev log path:** `dev_log_service/append_tier_1_batch_to_run_store.ts` and `RUN_STORE` binding in `dev_log_service/wrangler.toml` exist; real persistence waits on piece 7 run store.
- **Compile transformer:** `inject_went_in_and_came_out_calls.ts` implements a **first slice** of DL25 (e.g. `function_went_in` on function declarations). Full catalog hooks remain law work when consumers need them; piece 7 does not require completing every hook unless a piece-7 test or gate row demands it.
- **DL8-a machine path:** `scripts/run_gate_production_bundle_has_no_dev_log_runtime_symbols.ts` runs compile-pipeline skip (`whether_instrumentation_runs = false` / `WRANGLER_COMMAND=deploy`) then **esbuild** minified bundle of `tests/gate/harness/reference_consumer_for_production_shaped_bundle_scan/`. Wrangler `deploy --dry-run` on that harness failed (static-assets detection); gate uses emitted bundle text, not wrangler outdir alone.
- **DL4-a machine path:** Vitest pool + `gate_vitest_worker_entry.ts` routes; wrapped handler + tier-2 scratch; **mock** `DEV_LOG_SERVICE` healthy vs outage (no full multi-Worker dev log service required in pool for DL4-a).
- **WR10:** `mint_time_ordered_unique_string.ts` uses **UUID v7** (`uuid` package); tier-1 recording keys in starters must call the same module (open item 12 partial lock).

**/code scope:** Workbench spec 01 piece 6 only. Spec-complete dev log modules + test-ready-first; defer DL1-a/DL11-a to piece 7 per implementation_pieces.md. Harness under `tests/gate/harness/`; UUID v7; tier-1 store piece 7. Done = § Piece 6 (modules + ready tests + You see). Law + Pieces paths.

---

### Piece 7 — The run store

**Rule families (orientation):** RS1–RS8, WR1–WR11, GT10.

**Law to read:** **The run store (RS)**; **WR** rules; `workbench/starters/` module specs; open items 11–12 (tier-1 recording keys use same **UUID v7** generator locked in piece 6).

**Repo paths:** `workbench/run_store/`; `workbench/starters/` (six modules per law).

**Pickup from piece 6 (deferrals — mandatory):**

1. Read `workbench/tests/gate/gate_test_deferrals.tsv` for `deferred_until_piece` = **7** (today: **DL1-a**, **DL11-a**).
2. Lock any remaining **Then** values in conversation; update law test rows if needed (open items 2, 6).
3. **Test-first:** implement Vitest; add manifest rows; remove deferral rows; gate green for each id before piece 7 checkpoint.

**Assumes from piece 6 (read before `/code` — see piece 6 § Carry-forward):**

- Replace **placeholder** `run_store/tier_1_run_store_durable_object.ts` with SQLite-backed law modules; wire existing `append_tier_1_batch_to_run_store` to the real DO export.
- Build **`workbench/starters/`** (six modules); tier-1 gate tests use starters ceremony (GT10), not inline harness duplication.
- Pick up **DL1-a** and **DL11-a** from deferrals after **Then** locks; extend manifest and `locked_gate_manifest_correlation.ts` like piece 6 did for DL4-a / DL8-a.
- Do not assume tier-1 paths were exercised at piece 6 checkpoint (DL4-a used tier-2 scratch + mocked service binding).
- UUID **v7** generator already lives in `dev_log_machinery/dev_log_runtime/mint_time_ordered_unique_string.ts`.

**Gate / machine:**

- **RS4-a**, **RS6-a** on real SQLite-backed Durable Object.
- **DL1-a**, **DL11-a** from deferrals pickup above.
- **DL11-a** when fixtures named (open item 6).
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

### Piece 9 — Simulation deploy (extended)

**Rule families (orientation):** SD1–SD5; plus conversation-locked carry-ins below (open items **5**, **9**, **10**; GT11; DL25 injector beyond Phase A; coordinator dedupe durability).

**Law to read:** **The first deploy to the simulation (SD)**; open items **5**, **9**, **10**; DL25 / transformer inject; DL32 coordinator; GT11; story runner / `workbench-story`.

**Repo paths:** Wrangler deploy targets; tests tagged `requires_simulation` when SD2 locked; `workbench/story_runner/`; `workbench/tests/stories/`; `workbench/dev_log_machinery/dev_log_transformer/`; `workbench/dev_log_service/` (coordinator); gate scripts for GT11.

**Gate / machine (base SD):**

- **SD4-a** when deploy path exists; **SD2** when addresses locked (open item 10).
- Movable clocks still on simulation (SD3 — real alarm evidence open item 5).

**Gate / machine (EXTRA — required for piece 9 done, 2 December 2026 conversation):**

- **GT11** machine check present and green (instrumented-glob / production-shaped bundle vs law).
- Story runner / `workbench-story` no longer exit-stub; at least one story path runnable; `workbench/tests/stories/` not empty `.gitkeep`-only.
- Dev-log inject path past Phase A toward locked DL25 catalog when recording flags are on (mechanism audit, not “file exists”).
- Dev-log coordinator dedupe ledger durable per DL32 intent (not only an in-memory Set that dies with the isolate).
- Manifest / deferrals updated for any new ready Exact rows; mid-module mechanism audits on each EXTRA module.

**You see:** same code on Cloudflare simulation; clocks still movable in tests; laptop seed still works (`npm run workbench-seed-laptop-home-visual`); story can be started for golden.

**Golden:** one story on simulation whiteboard with notes; Hybrid D re-walk Home→run on simulation after deploy (piece 8 Visual try-fidelity already completed with Opus — this is regression/re-walk, not first Visual build).

**Not in scope:** WB19 live Start/Stop/agents (open item 8 — stub “not available yet” unless Swaraj unlocks); beta/production; load measurement (SD5); reopening piece 7 RS8/run_store numberer; second Visual rebuild of whiteboard painters.

**Blocks piece 9 “done”:** open items **5** and **10** until locked then tested; EXTRA bullets above until green + mechanism PASS; empty story stub left in place.

---

### Piece 10 — Laptop live watch with watched Tend consumers

**Completion:** this piece is done only when every **Gate / machine** line and every **You see** line below is true on the live programs. The "tight paraphrase" and "documented stub" allowances at the top of this file do not apply to this piece.

**Rule families (orientation):** **Laptop live watch** section in law (A–H, private door, live check); PR5; PR8b, DL31; DL9, DL11; WR7; ST5; GT10; screen §3.36–37.

**Law to read:** `low_level_spec.md` section **Laptop live watch with watched Tend consumers**, then the module specifications it names; `environments_simulation_and_whiteboard.md` local stage; `agent_memory/feedback_you_see_requires_live_or_fail.md`; Situation Registrar `implementation_pieces.md` piece 5.

**Depends on:** Pieces **6–8**; Situation Registrar pieces **1–4** and its piece 5 packaging files.

**Build order inside this piece.** Finish and check each step live before the next one.

| Step | Build | Files | Live proof |
|---|---|---|---|
| 1 | Logged copy loads: skip the output folder, remove stale copies, rewrite imports that leave the consumer root, `watch_dir`, `registrar-on-laptop` | `write_instrumented_source_tree.ts`; `inject_went_in_and_came_out_calls.ts`; `situation_registrar/wrangler.toml`, `package.json`; root `package.json` | LW1, LW2, LW3 |
| 2 | Lines leave the registrar Worker: flush inside the recording and batch scope; `/health` opens no recording | `wrap_worker_handler_for_watched_run.ts`; `registrar_watched_worker_entry.ts` | Dev log service accepts at least 1 line for one curl, and 0 for `/health` |
| 3 | One call tree across programs: id prefix, reserved crossing position, numbering kept across flushes, screen numbers from tree order | `maintain_call_tree_state_for_run.ts`; `hold_dev_log_lines_until_send.ts`; `assign_display_line_number_for_incoming_dev_log_rows.ts`; `build_call_tree_layout_from_dev_log_lines.ts` | LW6 after step 4 |
| 4 | The saving program logs: door wire, class wrapper, flush | `build_recording_door_wire.ts`; `call_durable_object_with_recording_door.ts`; `restore_recording_context_at_durable_object_door.ts`; `registrar_watched_worker_entry.ts`, which exports the wrapped class | LW5, LW6, LW14 |
| 5 | The whiteboard reads the right places: `RUN_STORE` with `script_name`, `DEV_LOG_SERVICE` binding, `workbench-on-laptop` starts both programs | `workbench_program/wrangler.toml`; `workbench/package.json`; `workbench/scripts/start_workbench_programs_on_laptop.mjs` | A tier 1 line accepted by the dev log service comes back from the workbench poll |
| 6 | The curl tab opens by itself: key discovery, poll fields, client opening, closed tabs. The poll reads the whole scratch bucket from display number 0 every poll, and the scratch tab draws the whole record the poll returns; the cursor decides nothing that is drawn. | `dev_log_service/`; `workbench_program/`; `whiteboard/` | LW4, LW7, LW8, LW9 |
| 7 | The story runs live: private door, story route, terminal command, "Run again", rows only after a run | `registrar_story_entrypoint_for_workbench.ts`; `run_component_story_through_private_door.ts`; `things_the_workbench_can_run_again.ts`; `filter_home_rows_for_shown_calendar_day_and_row_filter.ts`; `story_runner/` | LW10 to LW13 |
| 8 | `npm run laptop-live-check` holds LW1 to LW14 | `workbench/scripts/`; root `package.json` | The whole check passes twice in a row |

**Existing data.** `RUN_STORE` moves to the dev log service by binding only. Never delete `.wrangler/state`, seed data, or the old local run-store files. Keep the existing `v1` migration and the class export as they are: `wrangler dev` starts and polls the shared store with them in place. A `deleted_classes` migration is not allowed on the laptop.

**Gate / machine:**

- `npm run laptop-live-check` passes LW1 to LW14.
- `npm run workbench-gate`, `npm run registrar-gate` and `npm run registrar-story-checks` are green.
- Mechanism audit PASS for A to H and the private door, each against its **Rejected** line.

**You see (same wording as the law):**

DONE MEANS, with the three separate wrangler dev programs running:

- Story: Swaraj runs the Bloom write story, a new attempt appears on Home, and opening it shows the steps inside the registrar, including the save. Running it again shows the full steps again.
- Curl: Swaraj sends a curl request to the registrar, and a temporary scratch tab opens by itself showing the same steps.

Swaraj types `npm run workbench-on-laptop`, `npm run registrar-on-laptop`, then `npm run registrar-story`, then the locked curl command.

**Golden / Visual:** Browser look at the live whiteboard for both paths. The map of a run that crosses two programs is checked against the run-page screen law. An agent does not Accept the eye layer. Playwright is never used.

**Not in scope:** simulation deploy; WB19 live agents; Situation Registrar product rules; the Bloom read story on Home; stories of other components.

**Blocks "done":** any LW row failing or not run; evidence from Vitest only; an attempt left "running"; a registrar product module changed to make logging work.

**/code scope:** Workbench spec 01 **piece 10** only, including the named packaging files under `situation_registrar/`. Stop at the checkpoint.

---

## Records

Do **not** write `record.md` in this folder. Factory Stage 5 for implementation specs is teachings in `agent_memory/teachings/` only. Spec accept is Stage 4 in consultant chat; product law stays in `low_level_spec.md` and this `implementation_pieces.md`.

---

## Maintaining this file

To **regenerate or extend** choreography from a `low_level_spec.md`, use the skill **`knowledge_base/skills/create-implementation-pieces/SKILL.md`** (derive piece sections from build-order table, rules, tests, open items, and module folders — never replace law in the spec file).