# Situation Registrar — four stores, versions and notices — implementation pieces

**Purpose.** This file is **Stage 3 choreography** for the rolling Spec in this folder only. It does **not** change law. Law lives in `low_level_spec.md`. The implementing agent uses this file plus `/code` to build **one piece at a time**, run the gate for that piece, and stop for a human checkpoint.

**Cut.** Pieces 1 to 5 are the save path and its laptop packaging. Pieces 6.1 to 6.5 are the repair cut that makes the decided data model real: four stores, the save as one flow, telling other parts with a real alarm, evidence and two stop switches, and all failures. A piece 6.x rule replaces a piece 1–5 rule where they disagree; the Spec wins over both.

**Method:** `knowledge_base/software_factory_with_coding_agents.md` — Stage 3.

---

## What “piece N done” means (authoritative)

These rules bind humans and `/code`:

1. **Done for piece N** is **only** the subsection **“Piece N — …”** under [Per-piece definitions](#per-piece-definitions) below (**Gate / machine**, **You see**, **Blocks piece N**, and **Not in scope**).
2. The [Build order](#build-order) table and **Rule families (orientation)** name which law you will eventually touch. They are **not** the definition of done for a single piece.
3. A **`/code` paste** (and the human checkpoint) must treat **Gate / machine** and **You see** as the completion checklist (or a tight paraphrase). Do **not** use the rule-family range alone as the completion checklist.
4. Piece N is **done** only when every **Gate / machine** command for that piece exits successfully and every **You see** item is true, or the piece text explicitly allows a documented stub until a later piece.
5. Finishing piece N does **not** allow starting piece N+1 until Swaraj says so or a new `/code` invocation names N+1.
6. For pieces 6.1 to 6.5, a test that only checks a label, a name, or a constant is not a test. Each test in the piece text measures the effect itself: a stored row read back after a real restart, a request actually sent, a refusal actually returned with its rule number, an alarm actually scheduled.

---

## Implementation method (Stage 3 — binds `/code`)

**Spec-complete modules, test-ready-first.** Choreography schedules work; **`low_level_spec.md` is law.**

1. **Modules (always for this piece):** Implement every module folder and product job the law file assigns to piece N, unless **Not in scope** under that piece’s § explicitly defers it. Deferred **tests** do not defer required **module code**. Named algorithm paths and **Rejected:** lines in module specs are required code.
2. **Tests — ready:** A Spec Exact row is **test-ready** when **Exact yet? = Yes**. For each **ready** row this piece owns: write the gate test → gate must **fail** → implement until **green**. Outcome-only ready rows do not excuse omitting named paths or shipping a **Rejected** strategy.
3. **Tests — deferred:** When a row needs a later piece or remains an open-item Deferral (OI3–OI5), record in this component’s `gate_test_deferrals.tsv` (`test_id`, `deferred_until_piece_N` or `open_item`, `reason`). **Never** invent Then values for open items.
4. **Open items OI3–OI5:** Block faithful Then where named. Modules and locked Exact still ship.
5. **Anti-cheat:** Trivial assertions, invented test IDs, skipping module specs, or shipping a Rejected algorithm shape to get green are failures. Expectations come from **Spec or Swaraj lock**.
6. **Mid-module mechanism audit (hard wait):** After each law module or named algorithm (check pipeline, TX co-save, pending-row build, freshness remolds, outbox drain, alarm ≠ wait signal, Rejected strategies), run a read-only mechanism audit before the next module. End-of-piece gate green does not replace this.
7. **A repair removes the old path and writes it again as one flow.** It never patches on top. Each piece below names what it removes.

The gate runs on the laptop for this Spec (`npm run registrar-gate`), and the live checks run the real program under `wrangler dev`.

---

## Law, choreography, and where to read

| Need | Read |
|------|------|
| Rules, module specs, Exact tests, open items | `low_level_spec.md` (same folder) |
| Piece order, gate commands, human checkpoint | **This file** |
| Factory method | `knowledge_base/software_factory_with_coding_agents.md` — Stage 3 |
| Implement skill | `knowledge_base/skills/implement-spec-piece/SKILL.md` or `/code` |
| One Spec vs pieces | `agent_memory/feedback_one_spec_many_implementation_pieces.md` |
| Piece 5 consumer packaging pattern | Workbench Spec `PR8`–`PR12` / `PR18` — packaging only; does not override registrar Exact |

Do **not** use workbench folder law or `ROUTING.md` workbench trees for this Spec’s **product** paths. Piece 5 reads workbench consumer rules for packaging only.

---

## How to invoke

### `/code` (default)

```text
/code
Implement Situation Registrar four stores, versions+notices Spec piece [N] only.
Law: knowledge_base/implementation_specs/situation_registrar/low_level_spec.md
Pieces: knowledge_base/implementation_specs/situation_registrar/implementation_pieces.md
```

If the piece number is missing, **stop** and ask which piece (1–5, 6.1–6.5).

### Briefing first (recommended for a fresh chat)

Use root `consultation_prompt_template.md` / `implementation_prompt_template.md` with the law and pieces paths above. Briefing only — no product edits until Swaraj says go.

**One `/code` or one focused chat = one piece**, unless Swaraj names two pieces explicitly.

---

## Build order

| Order | Piece | What it is (product words) | Rule families (orientation only) | **Done (= § below)** |
|------:|------|----------------------------|----------------------------------|----------------------|
| 1 | Write checks and shapes | Runtime shapes, refuse contract, check pipeline before any save | R41–R52, R81–R88; EX check/shape rows | [Piece 1](#piece-1--write-checks-and-shapes) |
| 2 | Situation save | Same-transaction version + waits + pending rows | R22, R53–R60, R84–R85 | [Piece 2](#piece-2--situation-save) |
| 3 | Save-path freshness | Person file; first-time register; save-done after required writes | R21, R61–R70 | [Piece 3](#piece-3--save-path-freshness) |
| 4 | Notice delivery and outer door | Deliver / retry / second-copy; full `accept_situation_write` chain; Level A/B points | R23, R33, R71–R80, R86–R90 | [Piece 4](#piece-4--notice-delivery-and-outer-door) |
| 5 | Watched workbench consumer (laptop) | Registrar under `wrangler dev` + `workbench.toml`; Bloom write + read stories on whiteboard | Workbench consumer PR8–PR12 / PR18; packaging Gate only | [Piece 5](#piece-5--watched-workbench-consumer-laptop) |
| 6 | Four real stores, with a restart proof | The four classes are real Durable Objects with their own SQLite, kept apart by shop, and a saved situation survives a restart | R1, R6–R7, R28–R30, R35, R37–R39, R63, R81–R82, R84, R97, R101, R103; EX-R1, EX-R6, EX-R6b, EX-R7, EX-R28–R30, EX-R35, EX-R37–R39, EX-R63, EX-R81–R82, EX-R84b, EX-R97, EX-R101, EX-R103 | [Piece 6.1](#piece-61--four-real-stores-with-a-restart-proof) |
| 7 | The save as one flow | One uninterrupted save, owed writes finished before the answer, saved-not-finished when they are not, same-key retry finishes first | R2–R5, R8–R21, R24–R27, R34, R41–R52, R53–R62, R64–R69, R81–R84, R105; EX-R2–R5, EX-R3b, EX-R8–R15, EX-R12b, EX-R12c, EX-R12d, EX-R18–R20, EX-R21b, EX-R24–R27, EX-R26b, EX-R34, EX-R43, EX-R46b, EX-R52, EX-R60, EX-R105 | [Piece 6.2](#piece-62--the-save-as-one-flow) |
| 8 | Telling other parts, with a real alarm | The object wakes itself and retries; a stopped hearer gets its notice after restart with no new save; tries are counted and readable; sends are budgeted and asks withdrawn and returned | R16–R17, R23, R40, R71–R80, R104; EX-R16–R17, EX-R23, EX-R40, EX-R71–R80, EX-R71b, EX-R80b, EX-R80c | [Piece 6.3](#piece-63--telling-other-parts-with-a-real-alarm) |
| 9 | Evidence and the two stop switches | A refusal can be read after a restart with its rule number; Bloom can be stopped while Bob continues; telling can be paused while saving continues; the folder map is checked | R31–R32, R89–R94; EX-R31–R32, EX-R89–R94, EX-R90b | [Piece 6.4](#piece-64--evidence-and-the-two-stop-switches) |
| 10 | All failures | Every refusal and fault has its rule number and a tested result; no test switch remains in product code; the register’s rows match what the situations say | R25, R34–R36, R41–R52, R70, R86, R95–R100; EX-R70, EX-R95–R96, EX-R98–R100; the refusal half of every Exact row | [Piece 6.5](#piece-65--all-failures) |

**Prerequisite:** Piece N assumes pieces `1 … N−1` are at their checkpoints (machine gate green for each).

---

## Per-piece checkpoint (agent + human)

For **piece N**:

1. **Read** — `low_level_spec.md`: Words; Structure; module law for paths you touch; Exact rows this piece owns; open items; this file’s piece §.
2. **Test-ready-first** — For each **ready** Exact ID in the piece §: write or extend gate tests; gate must fail before product code for that ID. For **deferred** IDs, record deferral; do not invent **Then** values.
3. **Implement modules** — All module paths for this piece per law. Prefer one ready test → code → green before the next. Mid-module mechanism audit after each named algorithm.
4. **Run gate** — Exact commands from **Gate / machine** for piece N.
5. **Human sees** — **You see** for piece N.
6. **Stop** — Report; wait for Swaraj before N+1.

---

## Gate command by piece

| Pieces | Command (from repository root) | Notes |
|--------|-------------------------------|-------|
| **1** | `npm run registrar-gate` | Create this script in piece 1 if missing. |
| **2** | `npm run registrar-gate` | Also piece 2 Exact (`situation_save`). |
| **3** | `npm run registrar-gate` | Also piece 3 Exact (freshness). |
| **4** | `npm run registrar-gate` | Full Spec gate for all Exact yet? = Yes rows not deferred. |
| **5** | `npm run registrar-gate` **and** piece 5 packaging checks | Packaging only; never treat `workbench-gate` as this Spec’s product Exact gate. |
| **6.1** | `npm run registrar-gate` **and** `npx tsx situation_registrar/scripts/run_the_restart_check_for_four_stores.ts` **and** the workbench LW4 row | The live check starts `wrangler dev` with its own `--persist-to` folder and `WRANGLER_REGISTRY_PATH`, saves, stops, checks the port is closed, starts again, reads back, and stops. It never touches Swaraj’s saved state. LW4 sends the locked curl, now shape 3. |
| **6.2** | `npm run registrar-gate` **and** `npx tsx situation_registrar/scripts/run_the_save_flow_check.ts` | Same live pattern: two situations, one number, one failed register write, one same-key retry. The one register failure is injected by the live check’s own test entry (`tests/gate/save_flow_check_entry.ts`, `tests/gate/wrangler_for_save_flow_check.toml`); product code has no switch and imports nothing from it (R96). |
| **6.3** | `npm run registrar-gate` **and** `npx tsx situation_registrar/scripts/run_the_alarm_check.ts` | A hearer stand-in program that can be stopped; save; restart both; the notice arrives with no new save. |
| **6.4** | `npm run registrar-gate` **and** `npx tsx situation_registrar/scripts/run_the_switches_and_evidence_check.ts` | Reads a refusal back after a restart; throws each switch for Bloom and checks Bob. |
| **6.5** | `npm run registrar-gate` **and** every live check above | All of them run again; plus the no-test-switch search over product code. |

Manifest / deferral files for this component live beside the gate tests: `situation_registrar/tests/gate/gate_test_manifest.tsv` and `gate_test_deferrals.tsv`.

---

## Locked Exact IDs — ownership

From **Exact** in `low_level_spec.md` (**Exact yet? = Yes** unless noted). Do not add other IDs without Spec or conversation lock.

| Piece | Owns (ready when that piece runs) |
|------:|-----------------------------------|
| **1** | EX-R36, EX-R41–R42, EX-R44–R51, EX-R83, EX-R86, EX-R88 |
| **2** | EX-R22, EX-R53–R59, EX-R84–R85 |
| **3** | EX-R21, EX-R61–R62, EX-R64–R69 |
| **4** | EX-R33, EX-R87 |
| **5** | No Exact IDs from `low_level_spec.md` Exact tables. Packaging Gate / stories only. |
| **6.1** | EX-R1, EX-R6, EX-R6b, EX-R7, EX-R28–R30, EX-R35, EX-R37–R39, EX-R63, EX-R81–R82, EX-R84b, EX-R97, EX-R101, EX-R103 |
| **6.2** | EX-R2–R5, EX-R3b, EX-R8–R15, EX-R12b, EX-R12c, EX-R12d, EX-R18–R20, EX-R21b, EX-R24–R27, EX-R26b, EX-R34, EX-R43, EX-R46b, EX-R46c, EX-R46d, EX-R52, EX-R60, EX-R79a, EX-R105 |
| **6.3** | EX-R16–R17, EX-R23, EX-R40, EX-R71–R80, EX-R71b, EX-R80b, EX-R80c |
| **6.4** | EX-R31–R32, EX-R89–R94, EX-R90b |
| **6.5** | EX-R70, EX-R95–R96, EX-R98–R100; and it tests the refusal half of every Exact row without owning those rows |

Each Exact row has exactly one owner. A 6.x piece keeps every earlier Exact green.

**Deferred open (never invent Then):** OI3 full enums; OI4 deeper optional-hearer Exact families; OI5 display strings.

---

## Test readiness and deferrals (summary)

| Test ID | Readiness | Notes |
|---------|-----------|--------|
| Piece 1 owned IDs above | **Ready in piece 1** | Tip/store from the real situation store once 6.1 lands; before that, the fixture is removed by 6.1 |
| Piece 2 owned IDs above | **Ready in piece 2** | Needs piece 1 checks |
| Piece 3 owned IDs above | **Ready in piece 3** | Needs committed situation + pending rows |
| Piece 4 owned IDs above | **Ready in piece 4** | Needs pending acting rows; hearer stand-ins |
| Piece 5 packaging Gate / stories | **Ready in piece 5** | No new Spec Exact IDs |
| Pieces 6.1–6.5 IDs | **Ready when 6.x lands** | 6.1 first; each later piece keeps earlier Exact green |
| EX-R71 | **Ready in 6.3** | Its own Then holds no number; the numeric half is EX-R80b |
| EX-R80_full_enum, OI3/OI4/OI5 | **Deferred open** | Track in deferrals; do not fake production Then |

Cross-piece: IDs listed under a later piece are **Deferred → that piece** while earlier pieces run.

---

## Open items mapped to pieces (do not invent)

| Pin | Topic | Usually blocks |
|-----|--------|----------------|
| **OI3** | Full change_kind enum / partner map cells | Full freeze Exact; partitioning + Spec examples Exact still ship |
| **OI4** | Deeper consent / status-check / owner-alert / link / first-time-register Exact families | Beyond hearer-named / meeting-point Exact already locked |
| **OI5** | Refusal display strings | Faithful display Then; `reason_kind` Exact still ships |

---

## Component root (placement)

Law locks the folder names of `low_level_spec.md` Structure: `write_checks`, `situation_save`, `save_path_freshness`, `notice_delivery`, `situation_store`, `person_file_store`, `address_entry_store`, `business_register_store`, `shapes`, `review_evidence`, `stop_switches`, `neighbour_stand_ins`, plus outer door `accept_situation_write` on the situation Durable Object. Absolute repository parent path: **`situation_registrar/`** at the repository root. Gate harness: `situation_registrar/tests/gate/` with `gate_test_manifest.tsv` and `gate_test_deferrals.tsv`; root script `npm run registrar-gate`.

---

## Per-piece definitions

### Piece 1 — Write checks and shapes

**Rule families (orientation):** R41–R52, R81–R88.

**Law to read:** Words used here; Structure (outer door may be stub); Module specification — `write_checks/`; Data shapes; Author, partner, and state tables; Change kind → hearer map (shapes/types only); Error meanings; Exact rows this piece owns; open items OI3 / OI5; companion `same_order_number_not_same_person.md`.

**Repo paths:** `{component_root}/write_checks/` — files per Spec. Shared shape/create doors as Spec names. Tip/situation-store **Repository door** outside the four-folder map. Gate script `registrar-gate` + harness.

**Spec modules (required this piece):** Entire `write_checks/` folder. Handwritten runtime shape; no Zod; plain-function pipeline; Rejected Strategies/Adapter/factory/mega-function/per-check SQLite.

**Test readiness:**

- **Ready now:** EX-R36, EX-R41–R42, EX-R44–R51, EX-R83, EX-R86, EX-R88
- **Deferred open:** OI3 full enum cells; OI5 display strings
- **Deferred → pieces 2–6.5:** All Exact IDs owned by later pieces

**Gate / machine:**

- `npm run registrar-gate` from repository root.
- Every **Ready now** ID for piece 1 green; flip check for at least one Mechanism Exact (prefer EX-R42).
- EX-R42 asserts the check order shape → parts → writer → tip → idempotency → person → state → base; `assert_write_checks_piece_1_exact_rows.ts` and `write_checks_and_shapes_piece_1.spec.ts` expect the person step.
- Mid-module mechanism audits PASS for check order, idempotency short-circuit, base race refuse, Rejected checker designs, handwritten shape.

**You see:**

- `write_checks` folder exists with Spec file responsibilities.
- Stale built-on refuses `built_on_old_version` with nothing saved.
- Same finished `idempotency_key` returns existing version without save.
- Gate entry `registrar-gate` runs and exits 0 for this piece’s scope.

**Golden / Visual:** none for this piece.

**Not in scope:** `situation_save` product append; person-file / register writes; notice deliver; full `accept_situation_write` chain beyond checks stub.

**/code scope:** Situation Registrar piece 1 only. Do not start piece 2 inside it.

---

### Piece 2 — Situation save

**Rule families (orientation):** R22, R53–R60, R84–R85.

**Law to read:** Module specification — `situation_save/`; Data shapes (version, wait, pending); Exact rows this piece owns; hearer table **and** change-kind → hearer map.

**Repo paths:** `{component_root}/situation_save/` — `run_situation_save`, `append_version_row`, `write_wait_rows_for_this_save`, `build_and_write_pending_notice_rows`. Situation Durable Object SQLite ownership as Spec. Component root: `situation_registrar/`.

**Spec modules (required this piece):** Entire `situation_save/` folder. One transaction; append-only; one pending table with acting hearers + owed writes; omit writer as acting hearer; Rejected save-then-notice-outside-TX / writer broadcast / deliver-here / store-write-here.

**Test readiness:**

- **Ready now:** EX-R22, EX-R53–R59, EX-R84–R85
- **Integration:** Checked write from piece 1 pipeline
- **Deferred → pieces 3–6.5:** Freshness perform Exact; deliver Exact; full outer-door Exact

**Gate / machine:**

- `npm run registrar-gate` includes piece 1 + piece 2 Exact IDs.
- Mid-module mechanism audits PASS for TX order, append-only, pending-row build (hearer table + owed writes), Rejected outside-TX notices.

**You see:**

- Commit lands version + waits + pending rows together; crash-before-commit leaves nothing; crash-after-commit leaves pending.
- Answered-from-holds pending rows name memory only; needs-work names worker + memory.
- Owed-write rows exist for the person file, the created row, the number row, and the link row when each is required.

**Golden / Visual:** none.

**Not in scope:** store-copy perform; `notice_delivery` drain; arming delivery-retry alarms; workbench packaging.

**/code scope:** Situation Registrar piece 2 only.

---

### Piece 3 — Save-path freshness

**Rule families (orientation):** R21, R61–R69.

**Law to read:** Module specification — `save_path_freshness/`; Exact rows this piece owns; N10 / N11.

**Repo paths:** `{component_root}/save_path_freshness/` — `run_save_path_freshness`, `write_version_into_person_file`, `write_new_number_into_register`. Person-file and register Durable Object doors. Component root: `situation_registrar/`.

**Spec modules (required this piece):** Entire `save_path_freshness/` folder. Person file before save-done; first-time number before save-done; Rejected queue-wait / lag-merge / distributed TX / wait on index for save-done; told-before-send reuses person-file write; highest version wins.

**Test readiness:**

- **Ready now:** EX-R21, EX-R61–R62, EX-R64–R69
- **Integration:** Committed situation + pending rows from piece 2
- **Deferred → piece 4:** Deliver Exact; leftover row drain
- **Deferred open:** OI4 deeper first-time-register Exact families

**Gate / machine:**

- `npm run registrar-gate` includes pieces 1–3 Exact IDs.
- Mid-module mechanism audits PASS for remold bans, save-done vs delivery split, retry-from-pending, told-before-send reuse.

**You see:**

- After commit, the situation’s person file holds the version before save-done.
- First-time order number for **this** situation blocks save-done until this situation is listed under that number (append even if other situations already share the number).
- Writer success can return while acting-hearer notices remain undelivered.

**Golden / Visual:** none.

**Not in scope:** `deliver_one_pending_notice` for worker/memory; full outer-door e2e; workbench packaging.

**/code scope:** Situation Registrar piece 3 only.

---

### Piece 4 — Notice delivery and outer door

**Rule families (orientation):** R33, R87.

**Law to read:** Module specification — `notice_delivery/`; Structure outer door / Writer success; Logging, evidence and stopping; Exact rows this piece owns; open OI3–OI5.

**Repo paths:** `{component_root}/notice_delivery/` and `accept_situation_write` on the situation object. Hearer stand-in programs that support second-copy no-op. Component root: `situation_registrar/`.

**Spec modules (required this piece):** Entire `notice_delivery/` folder; outer door chain; evidence points for this Spec. At-least-once drain of acting-hearer **and** leftover owed-write rows; alarm ≠ wait time-signal; Rejected exactly-once network / queue-required-day-one / re-judge hearer at deliver / separate Spec owns delivery.

**Test readiness:**

- **Ready now:** EX-R33, EX-R87
- **Deferred open:** OI3 / OI4 / OI5
- **Integration:** Pieces 1–3 at checkpoint; end-to-end accept-write
- **Strengthen (from earlier Stage 4):** counters that always return 0; writer-omit under-exercised pairs; overlay Exact that asserts only the additive hearer; leftover row drain

**Gate / machine:**

- `npm run registrar-gate` green for all Exact yet? = Yes rows except deferred-open
- Mid-module mechanism audits PASS for outbox drain, second-copy no-op, alarm vs wait signal, outer-door chain, Rejected strategies, builder-door enumeration.

**You see:**

- Full `accept_situation_write` chains checks → save → freshness → start of delivery.
- A committed version with an undelivered notice is drained on retry; second deliver changes nothing.
- Writer success after required writes while delivery may still run.

**Golden / Visual:** none for this Spec piece (no screen law).

**Not in scope:** Locking retry numbers (R80 sets them); full enum freeze; deeper OI4 families; display strings; workbench packaging.

**/code scope:** Situation Registrar piece 4 only.

---

### Piece 5 — Watched workbench consumer (laptop)

**Completion:** this piece is done only when workbench spec 01 **piece 10** is done. The "tight paraphrase" and "documented stub" allowances at the top of this file do not apply to this piece.

**Rule families (orientation):** Workbench consumer packaging (PR8–PR12, PR18). Registrar product Exact stays with the Spec. This piece makes the product path **watchable** on the laptop.

**Law to read:** registrar `low_level_spec.md` Structure / outer door / public contracts; workbench Spec consumer rules for `wrangler.toml`, `workbench.toml`, compile pipeline, tier 1 starters; `environments_simulation_and_whiteboard.md` local stage; `agent_memory/feedback_piece_start_branch_environment_and_wrangler_scope.md`.

**Repo paths:** Watched **consumer root** is **`situation_registrar/`**. Files: `wrangler.toml`; `workbench.toml`; Worker entry exporting `fetch`; situation Durable Object class that calls `accept_situation_write`; person-file / register / hearer **doors**; Bloom via `simulated_businesses/`; registrar stories under `situation_registrar/tests/stories/`.

**Spec modules (required this piece):** Packaging and story wiring only. Do not rewrite hearer map / tables to lagging Spec. Rejected: invent Exact for publish-into-Wrangler-vars; treat `registrar-gate` green alone as whiteboard-ready; callers outside the situation object stitching the folder doors; quiet-laptop multi-role impersonation UI as this piece’s done bar.

**Test readiness:**

- **Ready now (packaging Gate / stories):** Consumer layout checks; local `wrangler dev` + workbench-on-laptop path documented; Bloom **write** story watchable as tier 1 recording; `npm run registrar-gate` still green.
- **Deferred open:** OI3–OI5 unchanged.
- **Out of done bar:** Simulation Cloudflare deploy; `full_simulation` agents; beta/production.

**Gate / machine:**

- `npm run registrar-gate` remains green.
- Documented commands run **three separate** `wrangler dev` programs on the laptop with profile `laptop_quiet`.
- Consumer exposes **`RegistrarStoryEntrypoint`**, the private door the workbench program calls to run a story.
- Development-shaped `wrangler dev` on the registrar consumer uses the **instrumented** bundle.
- Situation Durable Object uses the WR7 door: restore `WatchedRecordingContext` and flush DO dev log batches.
- Packaging mechanism audit PASS; doubles named as doubles.
- **Laptop watchability acceptance** is workbench spec 01 piece 10 **You see**.

**You see:**

- Packaging and stories are wired so workbench **piece 10** can be exercised.
- **Watchability** is judged only by workbench piece 10 **DONE MEANS**, not by `registrar-gate` green.
- `registrar-gate` green alone is **not** whiteboard-ready.

**Golden / Visual:** no registrar screen law. Swaraj’s eye bar is workbench piece 10 DONE MEANS only.

**Not in scope:** Simulation deploy; fake agents; impersonation UI; outbound email; finished memory business index; inventing OI3–OI5 Then; reopening earlier product modules.

**/code scope:** Situation Registrar piece 5 only.

---

### Piece 6.1 — Four real stores, with a restart proof

**Rule families (orientation):** R1, R6–R7, R28–R30, R35, R37–R39, R63, R81–R82, R84, R97, R101, R103.

**What the owner sees:** Save a change on a situation, stop the program, start it again, and read the same situation back with its history, waits and unsent notices still there. Bloom’s saves are not visible through Bob’s door, and Bob cannot write into Bloom’s object. The locked workbench curl saves with the new write shape.

**Law lines it must satisfy:** R1, R6, R7, R28, R29, R30, R35, R37, R38, R39, R63, R81, R82, R84, R97, R101, R103. Exact: EX-R1, EX-R6, EX-R6b, EX-R7, EX-R28–R30, EX-R35, EX-R37–R39, EX-R63, EX-R81–R82, EX-R84b, EX-R97, EX-R101, EX-R103.

**Files created**

- `situation_registrar/the_private_doors_settings.ts` (the settings shape, the two names, the reader from props or vars, never mixed, the header name, its writer and reader)
- `situation_registrar/situation_store/situation_store_sqlite.ts` (the Situation class’s SQLite-backed door)
- `situation_registrar/person_file_store/person_file_store_sqlite.ts`
- `situation_registrar/address_entry_store/address_entry_store_sqlite.ts`
- `situation_registrar/business_register_store/business_register_store_sqlite.ts`
- `situation_registrar/packaging/wire_situation_doors_for_running_consumer.ts` (replaces the doubles wiring; `situation_registrar/packaging/wire_situation_doors_as_named_doubles_for_watched_consumer.ts` is deleted)
- `situation_registrar/scripts/run_the_restart_check_for_four_stores.ts`
- `situation_registrar/scripts/run_the_ready_for_a_real_business_check.ts`
- `situation_registrar/tests/gate/four_stores_restart.spec.ts`
- `situation_registrar/tests/gate/assert_four_stores_restart_exact_rows.ts`

**Files changed**

- `situation_registrar/wrangler.toml` (replace lines 36–42; `[vars]` `TEND_SHOP = "bloom"`, `TEND_AUTHOR = "conversation_manager"`; `watch_dir` gains `the_private_doors_settings.ts`):

  ```toml
  [[durable_objects.bindings]]
  name = "SITUATION_STORE"
  class_name = "SituationStoreDurableObject"

  [[durable_objects.bindings]]
  name = "PERSON_FILE_STORE"
  class_name = "PersonFileStoreDurableObject"

  [[durable_objects.bindings]]
  name = "ADDRESS_ENTRY_STORE"
  class_name = "AddressEntryStoreDurableObject"

  [[durable_objects.bindings]]
  name = "BUSINESS_REGISTER_STORE"
  class_name = "BusinessRegisterStoreDurableObject"

  [[migrations]]
  tag = "v2-four-sqlite-stores"
  new_sqlite_classes = [ "SituationStoreDurableObject", "PersonFileStoreDurableObject", "AddressEntryStoreDurableObject", "BusinessRegisterStoreDurableObject" ]
  ```

  The old class is neither deleted nor renamed, and `situation_registrar/.wrangler/state/` is not wiped: the new classes start their own storage in the same persist folder.
- `situation_registrar/situation_durable_object.ts` — the constructor keeps `state` and `env`; routes for the four classes; the object-name check reads the settings header only, in this order: the object’s own name split at its first `:` (an empty part refuses `id_shape_wrong`); the settings header present and complete (else `private_door_settings_missing`); the settings’ shop equals the object’s own shop (else `object_name_is_not_this_shops`); the id in the message is one bare token (else `id_shape_wrong`); the settings’ shop plus the id equals the object’s own name (else `object_name_is_not_this_shops`); then the belongs-to row: a different shop refuses `object_name_is_not_this_shops`, and an absent row is written at first use
- `situation_registrar/registrar_watched_worker_entry.ts` — exports the four classes; reads the settings from exactly one source (props when the binding supplies them, else vars; never mixed), forms the object name `<shop>:<situation_id>` from `TEND_SHOP` and the bare message id, addresses by the id the object will check (body for a write, query for a read), not `x-situation-id`, and always writes the `x-tend-private-door-settings` header, overwriting an incoming one
- `situation_registrar/situation_store/situation_store_for_save.ts` — test hooks leave product code
- `situation_registrar/save_path_freshness/person_file_door.ts` and `business_register_door.ts` — doors to the real classes
- `situation_registrar/shapes/situation_write_request.ts`, `write_shape_versions.ts` and `version_row_contract.ts` — the write body becomes shape 3 (previous 2): `belongs_to_person_id` and `caused_by`; a body carrying `causer_person_id` refuses `shape_wrong`
- every file the grep for `causer_person_id` finds besides the shapes and the files already listed: `situation_registrar/situation_save/append_version_row.ts`; `situation_registrar/notice_delivery/deliver_one_pending_notice.ts`; `situation_registrar/save_path_freshness/run_save_path_freshness.ts`; `situation_registrar/tests/gate/assert_write_checks_piece_1_exact_rows.ts`; `situation_registrar/tests/gate/write_checks_and_shapes_piece_1.spec.ts`; `situation_registrar/tests/gate/assert_situation_save_piece_2_exact_rows.ts`; `situation_registrar/tests/gate/assert_save_path_freshness_piece_3_exact_rows.ts`; `situation_registrar/tests/gate/assert_notice_delivery_piece_4_exact_rows.ts`; `situation_registrar/tests/gate/build_fixture_situation_write_body.ts`
- `situation_registrar/tests/stories/bloom_write_story_checks_save_freshness_then_starts_delivery.ts`, `bloom_read_story_tip_and_person_file_hold_for_version.ts` (address `bloom:<id>` and send the settings header from env; drop `causer_person_id`)
- `situation_registrar/tests/stories/wrangler_for_registrar_stories.toml` (delete `v1-registrar-stories-situation` with `new_classes = ["SituationDurableObject"]`; add `[[migrations]] tag = "v2-four-sqlite-stores"` with the four classes under `new_sqlite_classes`; bindings `SITUATION_STORE`, `PERSON_FILE_STORE`, `ADDRESS_ENTRY_STORE`, `BUSINESS_REGISTER_STORE`; `[vars]` `TEND_SHOP = "bloom"`, `TEND_AUTHOR = "conversation_manager"`)
- `situation_registrar/tests/stories/registrar_stories_worker_entry.ts` (export the four classes; type the four bindings)
- `situation_registrar/cloudflare_vitest_story_ambient_types.d.ts` (the four bindings; `TEND_SHOP`, `TEND_AUTHOR`)
- `situation_registrar/scripts/run_piece_5_packaging_layout_checks.ts` (the old class name `SituationDurableObject` → the four new class names it must check)
- `situation_registrar/scripts/run_registrar_structure_and_manifest_checks.ts` (`READY_EXACT_IDS` is exactly the manifest’s id set and the deferrals’ complement)
- `situation_registrar/situation_store/tip_snapshot.ts`, `read_tip_snapshot_for_situation.ts` (`belongs_to_person_id` in the tip and its copy)
- `situation_registrar/notice_delivery/hearer_door.ts` (`apply_pending_notice: (payload: TypedNoticePayload) => Promise<HearerApplyResult>`)
- `situation_registrar/notice_delivery/run_deliver_pending_notices.ts` (awaits each delivery)
- `situation_registrar/situation_save/change_kind_hearer_map.ts`
- `situation_registrar/save_path_freshness/write_version_into_person_file.ts`, `write_new_number_into_register.ts` (the asynchronous store writes)
- `situation_registrar/tests/gate/gate_test_manifest.tsv`, `situation_registrar/tests/gate/gate_test_deferrals.tsv`

**Files forbidden**

- every path under `knowledge_base/`
- `workbench/` (the workbench's piece 10.2 sends the shape-3 locked curl)
- `situation_registrar/write_checks/` (piece 6.2)
- `situation_registrar/situation_save/` except the files named under Files changed (its own piece is 6.2)
- `situation_registrar/notice_delivery/` except `deliver_one_pending_notice.ts`, `run_deliver_pending_notices.ts` and `hearer_door.ts`
- `situation_registrar/tests/stories/` except the two story files and the story harness toml and entry named under Files changed
- `situation_registrar/accept_situation_write.ts` beyond what the real store doors need

**Classes, bindings and create doors.** Classes: `SituationStoreDurableObject`, `PersonFileStoreDurableObject`, `AddressEntryStoreDurableObject`, `BusinessRegisterStoreDurableObject`. Bindings: `SITUATION_STORE`, `PERSON_FILE_STORE`, `ADDRESS_ENTRY_STORE`, `BUSINESS_REGISTER_STORE`. Create doors: `create_situation_store_object` makes `<shop>:<situation_id>`; `create_person_file_store_object` makes `<shop>:person:<person_id>`; `create_address_entry_store_object` makes `<shop>:address:<address>`; `create_business_register_store_object` makes `<shop>:register`. A name or constructor not made by the door is refused `id_shape_wrong`. Every refusal site it builds passes its rule id: the create doors’ `id_shape_wrong` (R30), the object-name refusals (R35), and the missing settings (`private_door_settings_missing`, R103).

**Read routes.** `/read_tip` returns the newest version, its state and the stored person id; `read_open_waits` returns waits; `/read_undelivered_notice_rows` returns each undelivered notice row with its hearer, attempt count, last try time, last failure reason and next try time (R104, `read_undelivered_notice_rows`), or the typed cannot-read when the store cannot answer, never an empty list.

**Tests due now** (each with the broken version that proves it fails)

1. **Restart proof (EX-R1, EX-R84b):** each of the four classes writes a row through its own door; save two versions and a wait on s-50 with its stored person id; stop `wrangler dev`; check the port is closed; start again with the same `--persist-to`; each row reads back from its own object, and the tip shows the newest version, its state, its waits and the stored person id. **Broken version:** today’s JS Map store — after restart the newest version is 0 and no row survives. The test must fail on it.
2. **Quiet pause (EX-R84b):** save, wait quietly with no requests, read. **Broken version:** today’s object forgets after about 15 seconds. The test must fail on it.
3. **Shops kept apart (EX-R6, EX-R7, EX-R35):** the same situation id in Bloom and Bob, each door with its own settings; Bob’s id sent with Bloom’s settings; a forged shop in the body; a saved register row is read. **Broken version:** today’s object is named by situation id only and takes the id from the address, and a shop column sits on the row instead of the one-row “belongs to” table. The test must fail on it.
4. **Highest version wins (EX-R63):** person file holds 7; write 6. **Broken version:** `person_file_door.ts:66` stores the last number. The test must fail on it.
5. **Create doors (EX-R30):** each of the four classes is created through its named door; a raw constructor is refused. **Broken version:** the address entry class does not exist. The test must fail on it.
6. **Wake check (EX-R28):** an object with saved tables wakes for a request; a request that needs an unreadable table gets a typed failure, not a wrong answer. **Broken version:** a store that answers from an unread cache. The test must fail on it.
7. **Late version (EX-R29):** the person file holds 7 for s-50; a write of 6 arrives late. **Broken version:** a copy that takes the last version to arrive. The test must fail on it.
8. **Read doors and half-save (EX-R37, EX-R38):** each read door answers after a restart; a read during a save shows the state before or after, never half. **Broken version:** reads from separate Maps that can be caught half-updated, and a down store that returns an empty list. The test must fail on it.
9. **Address entry (EX-R39):** an inbound asks the address entry: an unknown address answers no person; one bind makes Meera the owner once and a second bind with Kabir answers Meera; a down lookup answers a typed cannot read, never unknown. **Broken version:** a lookup that answers unknown when the store is down (so the caller creates a second person), and a bind that takes the last person to arrive. The test must fail on it.

   Deferral row: `EX-R39_webhook_half  front_door_part_not_built  The front door program is not built; R39's hold is its own Spec's. This Spec proves the address entry's answers.`
10. **Doors answer late (EX-R97):** a store door and a hearer door each settle only after a delay (a promise settled by a later call); the caller has not continued before; the late answer is not treated as failed. `deliver_one_pending_notice` awaits the hearer door and the two store writes; `run_deliver_pending_notices` awaits each delivery; `accept_situation_write` awaits freshness and the delivery start. **Broken version:** a synchronous hearer door that returns `{ok:true}` before applying, so the notice is marked delivered while nothing was applied. The test must fail on it.
11. **Wrangler declarations (EX-R101):** parse `situation_registrar/wrangler.toml`; refuse when a data class is missing from `new_sqlite_classes` or present in `new_classes`. **Broken version:** today’s file with `new_classes = ["SituationDurableObject"]`. The test must fail on it.
12. **The write body is shape 3 (EX-R81, EX-R82, EX-R84b):** LW4 sends the locked curl; the answer is `situation_write_save_done`; restart; the stored version reads back its `belongs_to_person_id`. A body with every Write request field (including `team`, which `build_fixture_situation_write_body.ts` carries) is accepted with `shape_version` 3 and with 2, and the version row records the number sent; a body with `causer_person_id` refuses `shape_wrong` at both. `create_situation_write_request_as_old_code` reads `PREVIOUS_SITUATION_WRITE_SHAPE_VERSION` (2), not a local `PREVIOUS_FOR_OLD_CODE = 1`. **Broken version:** the shape-2 text (its answer is a refusal, not `situation_write_save_done`), and a body with `causer_person_id` accepted. The test must fail on it.
13. **Story harness:** `npm run registrar-story` green after the doubles wiring file is deleted. **Broken version:** today’s story toml and entry after the doubles file is deleted. The test must fail on it.
14. **Manifest ids:** `npx tsx situation_registrar/scripts/run_registrar_structure_and_manifest_checks.ts`. The manifest’s ids are the Spec’s ids: every row is renumbered to the Spec Exact id of the test it describes; rows that hold two ids are split (for example today’s EX-R2 holds EX-R22 and EX-R53); rows that hold one are merged (old EX-R1 and old EX-R37 both describe EX-R33). `READY_EXACT_IDS` is exactly the manifest’s id set and the deferrals’ complement: pieces 1–4’s Spec ids plus 6.1’s (EX-R1, EX-R6, EX-R6b, EX-R7, EX-R28–R30, EX-R35, EX-R37–R39, EX-R63, EX-R81–R82, EX-R84b, EX-R97, EX-R101, EX-R103); every other Spec id is in `gate_test_deferrals.tsv` with its piece. Verified examples: manifest EX-R6 → EX-R25, EX-R1 → EX-R33, EX-R72 → EX-R81, EX-R73 → EX-R82. **Broken version:** today’s manifest, where EX-R6 describes EX-R25’s test and two tests share one Spec id. The test must fail on it.
15. **The caller’s settings header never reaches the object (EX-R6b):** a caller sends its own `x-tend-private-door-settings` header naming Bob; it calls Bloom’s laptop door; the object sees Bloom’s settings, the caller’s header never reaches the object, and the write is saved in `bloom:<id>` only. **Broken version:** the entry forwards the caller’s header unchanged. The test must fail on it.
16. **No settings, no save (EX-R103):** a request reaches the object with no settings header; it refuses `private_door_settings_missing` with rule id R103 and nothing is saved. **Broken version:** the object falls back to a default shop. The test must fail on it.

**Tests due later**

- Link row written with the save → **piece 6.2**
- Real alarm after restart → **piece 6.3**
- Refusal read back with its rule number → **piece 6.4**
- Every failure kind → **piece 6.5**

**Ready for a real business check.** `npx tsx situation_registrar/scripts/run_the_ready_for_a_real_business_check.ts` reads every connection the registrar uses and lists each stand-in still in place with the piece that replaces it; every binding into `neighbour_stand_ins/` is listed as a stand-in with the neighbour that replaces it. It is red while any stand-in remains, and it is not part of `registrar-gate`.

**What this piece must NOT build**

- Notice delivery, the alarm, stop switches, evidence changes.
- The person-join path, erasure, or the business-wide waits copy.
- Workbench changes: the workbench's piece 10.2 changes the locked curl text, the curl script and the workbench spec's curl line and LW4 row.
- Any test switch in product code.
- The person check on `belongs_to_person_id` (`person_mismatch` is 6.2’s): 6.1 stores the column, it does not check it.
- A deploy to Cloudflare: 6.1 changes the laptop consumer only.
- The front door program, the webhook, the hold, or person creation: those belong to the front door and the conversation manager. The person-file copy and the created Person row are owed writes of the first save (6.2).
- A new persist folder, a wiped state folder, or a deleted or renamed old class.

---

### Piece 6.2 — The save as one flow

**Rule families (orientation):** R2–R5, R8–R15, R18–R21, R24–R27, R34, R41–R52, R53–R62, R64–R69, R81–R84.

**What the owner sees:** Meera’s second message a second later finds the first situation. Order 8830 shows both situations. A save whose register write fails answers “saved, not finished”, and retrying the same request finishes it and answers “done”.

**Law lines it must satisfy:** R2, R3, R4, R5, R8–R15, R18–R21, R24–R27, R34, R41–R52, R53–R62, R64–R69, R81–R84. Exact: EX-R2–R5, EX-R3b, EX-R8–R15, EX-R12b, EX-R12c, EX-R12d, EX-R18–R20, EX-R21b, EX-R24–R27, EX-R26b, EX-R34, EX-R43, EX-R46b, EX-R46c, EX-R46d, EX-R52, EX-R60, EX-R79a.

**Files created**

- `situation_registrar/write_checks/check_person_allowed.ts`
- `situation_registrar/shapes/the_registrar_clock.ts` (the clock door: the one place that reads the platform’s time by default, handed in at the object)
- `situation_registrar/shapes/saved_change_record.ts` (the change record’s entry, list and create door; imports nothing from the workbench)
- `situation_registrar/situation_store/look_at_another_situation.ts` (internal to `situation_store/`; reached from outside only through `situation_store_sqlite.ts`)
- `situation_registrar/situation_store/read_where_an_arrival_should_go.ts` (internal to `situation_store/`; reached from outside only through `situation_store_sqlite.ts`)
- `situation_registrar/save_path_freshness/write_created_row_into_register.ts`
- `situation_registrar/save_path_freshness/write_link_rows_into_register.ts`
- `situation_registrar/business_register_store/link_door.ts` (the register’s link and unlink door)
- `situation_registrar/scripts/run_the_save_flow_check.ts`
- `situation_registrar/tests/gate/save_flow_check_entry.ts` (the live check’s own entry; product code imports nothing from it)
- `situation_registrar/tests/gate/wrangler_for_save_flow_check.toml`
- `situation_registrar/tests/gate/the_save_as_one_flow.spec.ts`
- `situation_registrar/tests/gate/assert_the_save_as_one_flow_exact_rows.ts`

**Files changed**

- `situation_registrar/accept_situation_write.ts` (one flow; saved-not-finished; retry finishes first; receives the clock door and passes `changes_saved` on in its answer)
- `situation_registrar/notice_delivery/deliver_one_pending_notice.ts`, `notice_delivery/hearer_door.ts` (only the per-person door lookup, its no-person guard, deciding the person-file row by its hearer, and the H9 intake row’s door through the central situation’s present person, with its own no-person guard)
- `situation_registrar/scripts/run_registrar_structure_and_manifest_checks.ts`, `situation_registrar/scripts/run_registrar_gate_flip_checks.ts`
- `situation_registrar/situation_durable_object.ts` (the look route; the settings author; passes the clock door in; the routes for the read of a situation’s present person id (`read_present_person_for_situation`) and the read of a situation’s stored opened-for; on 6.1’s version)
- `situation_registrar/situation_save/run_situation_save.ts`, `append_version_row.ts`, `write_wait_rows_for_this_save.ts`, `build_and_write_pending_notice_rows.ts`, `change_kind_hearer_map.ts`
- `situation_registrar/save_path_freshness/run_save_path_freshness.ts`, `write_version_into_person_file.ts`, `write_new_number_into_register.ts`
- `situation_registrar/situation_store/situation_store_sqlite.ts` (on 6.1’s version; the transaction’s commit returns the change record; the read of a situation’s present person id (`read_present_person_for_situation`) and the read of a situation’s stored opened-for), `read_tip_snapshot_for_situation.ts` (also the current-understanding and pass-on reads), `tip_snapshot.ts`
- `situation_registrar/shapes/store_sql_executor.ts` (the executor keeps each statement’s result so the commit can record what it wrote)
- `situation_registrar/business_register_store/business_register_store_sqlite.ts` (the team’s unassigned read door; the number-with-source read; `count_open_problems`; the `mark_number_row_wrong` door beside unlink; on 6.1’s version)
- `situation_registrar/save_path_freshness/business_register_door.ts` (the mark-wrong door on the register door)
- `situation_registrar/registrar_watched_worker_entry.ts` (passes the author props; on 6.1’s version)
- `situation_registrar/write_checks/run_write_checks.ts` (R42’s order, with the person step), `check_idempotency_replay.ts`, `check_parts_saved_together.ts`, `check_state_move_allowed.ts`, `check_base_version.ts`, `author_change_kind_allow_table.ts`, `partner_fields_required_table.ts`, `where_the_work_stands_move_table.ts`
- `situation_registrar/write_checks/check_write_shape.ts` (the team rules of R5: a first version with neither `team` nor `belongs_to_person_id` refuses `shape_wrong`, and a later version carrying `team` refuses `shape_wrong`)
- `situation_registrar/write_checks/check_writer_allowed.ts` (compares the body’s `written_by` with the door settings’ author, R34)
- `situation_registrar/shapes/situation_write_request.ts`, `version_row_contract.ts`, `situation_wait_row.ts`, `refuse_and_fault_result.ts`
- `situation_registrar/tests/gate/assert_write_checks_piece_1_exact_rows.ts` (EX-R42’s assert gains the person step and the order; EX-R42 stays owned by piece 1, and 6.2 keeps it green)
- `situation_registrar/tests/gate/gate_test_manifest.tsv`, `gate_test_deferrals.tsv`

**Files forbidden**

- every path under `knowledge_base/` and `workbench/`
- `situation_registrar/notice_delivery/` (6.3), except `deliver_one_pending_notice.ts` and `hearer_door.ts` for exactly the per-person door lookup, its no-person guard, deciding the person-file row by its hearer, and the H9 intake row’s door through the central situation’s present person, with its own no-person guard
- `situation_registrar/review_evidence/` (6.4)
- `situation_registrar/tests/stories/`

Every refusal site it builds passes its rule id: the person check `person_mismatch` (R52), the opened-for checks (R46), the link reason (R9), the number source (R12), and the look refusal (R13).

**Tests due now**

The eleven rows EX-R61, EX-R69, EX-R64, EX-R65, EX-R56, EX-R57, EX-R50, EX-R44, EX-R51, EX-R21 and EX-R47 keep the owners the ownership table names: `implementation_pieces.md:133` “**1** | EX-R36, EX-R41–R42, EX-R44–R51, EX-R83, EX-R86, EX-R88”, `implementation_pieces.md:134` “**2** | EX-R22, EX-R53–R59, EX-R84–R85”, `implementation_pieces.md:135` “**3** | EX-R21, EX-R61–R62, EX-R64–R69”. Piece 6.2 makes EX-R50, EX-R56, EX-R57, EX-R64, EX-R65, EX-R44 and EX-R51 ready: their tests are written, seen failing, then pass, and they move from `gate_test_deferrals.tsv` into `gate_test_manifest.tsv`. Piece 6.2 keeps EX-R61, EX-R69, EX-R21 and EX-R47 green: `implementation_pieces.md:144` “A 6.x piece keeps every earlier Exact green”.

1. **Second message finds the first (EX-R61):** two saves on one situation; the person file holds the newest before save-done. **Broken version:** each situation has its own private person-file double, so Meera’s second message opens a second situation. The test must fail on it.
2. **Both situations under one number (EX-R69):** two situations record 8830 in the same second. **Broken version:** today’s register double is per situation; s-50 sees [s-50] and s-51 sees [s-51]. The test must fail on it.
3. **Saved-not-finished, then the retry finishes (EX-R64, EX-R65):** make the register write fail once; the first answer is saved-not-finished with the version and the missing row; the same-key retry writes it and answers done. **Broken version:** today’s first answer is `store_unavailable` (“nothing saved”) and the retry answers `already_saved` while the number is still missing. The test must fail on it.
4. **Finished key appends nothing (EX-R43):** retry a finished key. **Broken version:** the in-memory tip loses the key after restart. With 6.1’s store the test fails if the tip does not keep finished keys.
5. **Cancelled wait keeps its description (EX-R56):** cancel a wait. **Broken version:** today’s cancel writes “cancelled_by_this_save” over the description and drops the due time. The test must fail on it.
6. **Declared wait is saved (EX-R57):** a step started with an unknown refund. **Broken version:** today’s wait writer reads only `wait_add_set`, so the declared wait is dropped. The test must fail on it.
7. **Wait refusals (EX-R50):** unknown cancel; reused id; malformed wait. **Broken version:** today an unknown cancel creates an ended row, a reused id silently replaces, and a malformed wait gives `store_unavailable`. The test must fail on it.
8. **One version per person file (EX-R21):** a save writes exactly one person file. **Broken version:** today the pending builder writes a row for the person who caused the change, not for the person this situation belongs to, and no row for anyone else. The test asserts exactly one file holds it.
9. **Links add no version (EX-R8, EX-R10):** the register link door writes a row; the situation’s version count does not change; a link row removed by an employee keeps removed_by, removed_at and the removal reason. **Broken version:** today a link save appends a version and makes the worker’s in-flight write stale, and a removal deletes the row instead of marking it. The test must fail on it.
10. **Completed moves only by its author, reopened only with the mark (EX-R47):** **Broken version:** today a completed write with no state saves as running, and a worker reopens with a plain plan. The test must fail on it.
11. **Person checks (EX-R2, EX-R52):** s-50 belongs to Meera; (a) a later version of s-50 omits `belongs_to_person_id` → it saves and the version row records Meera; (b) a later version names Kabir → `person_mismatch`; (c) an unassigned s-60 accepts Kabir, and his file copy lands before save-done. **Broken version:** no person check exists (`person_mismatch` is nowhere in `situation_registrar/`), a shape check that refuses (a) with `shape_wrong`, a version row that records the empty body value over the tip’s person, and an accept write that stores no person. The test must fail on it.
12. **Person file and unassigned situations (EX-R4, EX-R5, EX-R21b):** Meera’s file holds only her own situations; s-60 with no person is created with team “Bloom support” on its first version, shows its team and “unassigned”, writes no person file, its created row marks it unassigned with its team, and the register read door lists it for the team; the accept writes Kabir’s copy with the stored current understanding; a first version with neither team nor person refuses `shape_wrong`, and a later version carrying a team refuses `shape_wrong`. **Broken version:** a file that holds every situation the person is “on”, a created row without the unassigned mark, a read door that lists every unassigned situation whatever its team, a copy whose understanding is empty, a first version with neither a person nor a team that is accepted, and a later version carrying a team that is accepted. The test must fail on it.
13. **Continues-in reopens (EX-R3, EX-R3b):** s-58 closes as “continues in s-50”: its closing version records outcome continues_in s-50, every open wait of s-58 is ended in that version with description and due time kept, one “continues in” link row reads back, and the pass-on read answers s-50; a later arrival addressed to s-58 passes on; s-58 reopens; the pass-on read answers s-58, the outcome is empty, the arrival stays with s-58, and its waits are its own again. **Broken version:** a situation that stays a pass-on shell after reopening, a close that leaves waits open, and a pass-on read that ignores the reopen. The test must fail on it.
14. **Links and numbers (EX-R8–R12, EX-R12b):** the register link door writes “opened for” and “same order”; the version count does not change; removing “same order” keeps “opened for”; a typed number lists but links nothing; a better source raises the row with who raised it and when, adds no version, adds no pending hearer row and invokes no hearer. **Broken version:** a link save that appends a version, a number write that passes no source so none can be raised, a raise that adds a memory pending row, a removed link that still answers the lookup, a link removal that deletes the row, and a typed-only number that makes a link. The test must fail on it.
15. **The look rule (EX-R13):** a shared person, a shared tied number, and an opened-for pair each allow a look; a situation with none is refused; the allowed answer holds no free text, payload or current understanding. **Broken version:** a look rule that allows only a shared person, and a look that returns the other situation’s current understanding. The test must fail on it.
16. **Arrivals and three paths (EX-R14, EX-R15):** only intake saves arrivals; only a worker ends its own waits; news crosses only by the three paths. **Broken version:** a link that carries a change, or another situation ending a wait. The test must fail on it.
17. **Approvals, handoff, links with the save (EX-R18–R20):** an approval opens the approver’s own situation; a handoff opens one linked to both; the tool-call link is written with the save; the opened-for id is `of:<asking>:<request>` and repeats; the open-problem count skips opened-for situations, does not count a completed one and counts a reopened one. **Broken version:** an approval saved into the asking situation, an id from the request id alone (two asking situations collide), a count that includes the opened-for situation, and a request id of another shape that opens a situation. The test must fail on it.
18. **Hearers (EX-R24–R26):** an answered-from-holds save wakes memory only; an update notice reaches Meera’s conversation manager, not Kabir’s; no merit refuse and no AI runs. **Broken version:** a map that wakes the situation worker for answered-from-holds and sends every update to memory. The test must fail on it.
19. **Clock and settings (EX-R27, EX-R34):** a caller sends its own time and a claimed author; the saved time is the registrar’s clock door, handed in at the object, and the author and shop come from the door settings; a body author that differs from the settings is refused `author_not_allowed`; the check order is R42’s, shape → parts → writer → tip read → idempotency → person → state → base, and EX-R42’s assert in `assert_write_checks_piece_1_exact_rows.ts` gains the person step and the order. **Broken version:** a version that takes the caller’s time and the body’s author. The test must fail on it. The same row’s typecheck half: a save call that leaves the clock out is held in test code marked `// @ts-expect-error`, and the gate’s typecheck step runs it. **Broken version:** the clock is optional or defaulted below the object (the object is the one place that passes the platform’s clock, R27). The test must fail on it.
20. **Owed writes stay (EX-R60):** a save with owed rows and slow stores; the stores come back; the rows are retried and a restart keeps them. **Broken version:** owed rows dropped when the first write fails. The test must fail on it.
21. **Opened-for refusals (EX-R46b, EX-R46c, EX-R46d):** the asking situation is not in the register → `opened_for_situation_unknown`; it names itself → `opened_for_itself`; no reason → `parts_missing` with R46; an unknown reason → `link_reason_unknown` with R9; a later write carrying another opened-for → `opened_for_mismatch` with R46, nothing saved; a later write repeating the same opened-for is saved and the stored opened-for is unchanged. **Broken versions:** no opened-for check exists in `write_checks/`; the reason is not required or any reason is accepted; the comparison with the stored opened-for is skipped, so another opened-for saves; a repeated opened-for is refused as a change. The test must fail on each. Piece 6.2 owns all three rows.
22. **Marking a number row wrong (EX-R11):** number row 8830 → s-50 with source business_system is marked wrong through the register door’s `mark_number_row_wrong`; the row stays, marked wrong with who and when, and a lookup by 8830 reports it marked. **Broken version:** a mark that deletes the row, or a lookup by the number that does not report it marked. The test must fail on it.
23. **Where a number entry’s source is checked (EX-R12c, EX-R12d):** a number entry with no source, and one with an empty source, refuses `number_source_missing` with rule R12 from the parts check; a number entry’s source “my_guess” refuses `shape_wrong` from the shape check. **Broken version:** the shape check refuses a missing source first as `shape_wrong`, and “my_guess” refuses as `number_source_missing`. The test must fail on it.
24. **The save’s change record (EX-R105):** one save of a version with a wait added, a number and a pending notice; the answer’s `changes_saved` holds an entry for every field written in every row, a new row’s entries carry no old, and the same list object reaches `run_situation_save`’s and `accept_situation_write`’s answers. **Broken version:** the save returns a record that omits a changed field. The test must fail on it.
25. **A used key with different content (EX-R44):** key K finished at version 6; a write with K and different content arrives. **Broken version:** a replay that compares no content, so the second write is answered as a replay of K and appends nothing while reporting success. The test must fail on it: it refuses `idempotency_key_reused_with_different_content` and appends nothing.
26. **Version 1’s writer and state (EX-R51):** the conversation manager writes version 1 of a new situation, the worker tries to write version 1 elsewhere, the conversation manager writes a version 1 that proposes no state and one that proposes another state, and on a later version of the same situation the conversation manager proposes running. (i) the version 1 that proposes no state is saved running, and the one that proposes any other state refuses `state_move_not_allowed`; (ii) the later version refuses `state_move_not_allowed`. **Broken version** for (ii): the exception applies whenever the conversation manager proposes running, whatever the version. **Broken version** for the present half: the writer check has no version-1 rule, so the worker writes version 1. The test must fail on each.

27. **The code’s names equal the law’s (the structure check):** the structure check reads the law’s tables and refuses any difference, in either direction, between the law and the code for: the change kinds in the author table; the change kinds in the hearer map; the reason kinds (`LOCKED_WRITE_REASON_KINDS` against the `reason_kind` table); and the owed notice kinds (the two that 6.3 builds are allowed to be absent until 6.3). `run_registrar_structure_and_manifest_checks.ts` carries this check, beside its existing manifest, deferral and store-door checks. **Broken version:** one old name is put back (`split_merge_reroute`). A stored version that carries a change kind the law does not name still answers every read; no stored row is rewritten. The test must fail on it.
28. **Reroute in, old names out (EX-R45):** the row is EX-R45 in the Exact table: the author table allows and denies by author × change kind, `split_reroute` is the situation worker’s and wakes the H6 hearers, and the old names are refused. **Broken version:** today’s author table. The test must fail on it.
29. **H9 comes from the stored opened-for (EX-R15):** Meera’s situation opened with reason central gives intake one arrival for the central situation, typed fields only, on version 1 and on version 2 whose write carries no opened-for, and each version’s whole hearer set is its change kind’s own set plus intake; the same situation opened with reason “opened for” gives intake none. It goes through the real write door. The row goes to the conversation manager door of the central situation’s present person, read at every attempt: (i) the owner holds the central situation, and the owner’s door gets the row; (ii) the central situation passes to a second person before the delivery, and that person’s door gets it; (iii) nobody holds it, the row stays undelivered with its reason, then somebody accepts, and the row arrives once at that person’s door. **Broken versions:** H9 reads only the present write; H9 replaces the change kind’s hearers; the row goes to the saved version’s person; the row goes to one shared door by name; the person is read once and kept in the row. The test must fail on each. EX-R15 already owns H9; this item does not change its owner, and piece 6.2 owns the row. Files it needs, all already in this piece’s changed list: `notice_delivery/deliver_one_pending_notice.ts`, `notice_delivery/hearer_door.ts`, `situation_store/situation_store_sqlite.ts`, `situation_durable_object.ts`.
30. **A deferral id is a Spec Exact id or a named half:** a deferral that is not a Spec Exact id passes only when it is written word for word in `implementation_pieces.md` and its base row is a Spec Exact id; no id is named in the check’s code. **Broken version:** the check accepts any id that starts with a Spec Exact id. The test must fail on it with an invented half id.
31. **An old kind name still delivers (the person-file row):** a person-file row stored under an earlier kind name and undelivered is delivered and marked, on the real SQLite store; a retry of the same key finishes that stored row and writes no second one. **Broken version:** the delivery accepts the person-file row only under today’s kind name. The test must fail on it.
32. **The save path marks only a row it wrote (EX-R79a):** an owed register row whose writer is missing is never marked and the save is not done; an owed row whose own write lands is marked only after it answered. **Broken version:** the writer is missing and the row is marked anyway. The test must fail on it.

Deferral rows to record in `gate_test_deferrals.tsv`:

- `EX-R3_pass_on_half  conversation_manager_part_not_built  The conversation manager’s intake is not built; R3’s pass-on is its own Spec’s. This Spec proves the close, the link row, the read door and the reopen.`
- `EX-R3_send_what_it_holds_half  situation_worker_part_not_built  The situation worker is not built; R3’s send-what-it-holds is its own Spec’s. This Spec proves the close record it reads.`
- `EX-R18_open_half  conversation_manager_part_not_built  The conversation manager’s approval and handoff opening is not built; its own Spec owns opening. This Spec proves the opened-for save, the link rows, the id and the count.`

**Tests due later**

- Alarm and retry after restart → **piece 6.3**
- Refusal read back with its rule number → **piece 6.4**
- Remaining failure kinds → **piece 6.5**

**What this piece must NOT build**

- The alarm, the stop switches, or Level A storage.
- The send-budget counter and the withdrawn and return arrivals (6.3).
- Address/person join, erasure, business-wide waits.

---

### Piece 6.3 — Telling other parts, with a real alarm

**Rule families (orientation):** R16–R17, R23, R40, R71–R80.

**What the owner sees:** Stop the hearer program, save a change, restart both programs, and the notice arrives with no new save. A failed try is counted and can be read back with its hearer, its try count, when it last tried, why it failed and when it tries next. The object wakes itself. A fourth send to the same situation is refused, and an ended ask is withdrawn or returned by itself.

**Law lines it must satisfy:** R16, R17, R23, R40, R71–R80, R104. Exact: EX-R16–R17, EX-R23, EX-R40, EX-R71–R80, EX-R71b, EX-R80b, EX-R80c.

**LW5, rewritten.** Once delivery runs from the alarm, its steps are outside the curl’s recording. The workbench’s late-alarm rule gives an alarm that rings after its run ended its own run, joined to that run (workbench piece 10.7, built before the registrar pieces, so 6.3 relies on it). The curl’s recording holds `handle_registrar_watched_request`, `accept_situation_write`, at least one function from each of `write_checks`, `situation_save` and `save_path_freshness`, plus the step that stores the owed notice and sets the alarm; the alarm’s joined run holds the `notice_delivery` functions. The workbench LW5 and LW10 rows are changed to this in this piece.

**The hearer stand-in program.** It is a second local Worker, `hearer-stand-in-program`, in `situation_registrar/neighbour_stand_ins/hearer_stand_in_program/` with its own `wrangler_for_the_hearer_stand_in.toml`, its own `--persist-to` folder and the same `WRANGLER_REGISTRY_PATH` as the registrar. It listens on port 8790 on the owner’s laptop. That port is set only in the stand-in’s own wrangler file. The per-person conversation manager lookup exists from 6.2, and the stand-in is reached through it. A check run by a building agent passes another port in place of it (its runs use 28791) and never uses 8787-8790 of the owner: 8787-8789 are the workbench’s ports on the owner’s laptop, and one fixed home for the port keeps the stand-in and the alarm check in step. 28791 lies outside every port range reserved for a building agent’s other live runs: 28787-28790 for the registrar’s own live checks, and 38787 upward for the workbench gate it runs. The alarm check runs the registrar and the stand-in at the same time (“restart both”), so the two never share a port. It exports one SQLite Durable Object, `HearerStandInDurableObject`: `apply_pending_notice(payload)` stores the four-part notice key and answers `{ok:true, already_applied}`; `/set_behaviour` makes it slow or failing. The registrar binds it with `[[services]] binding = "HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN" service = "hearer-stand-in-program"` in `situation_registrar/wrangler.toml`, and `hearer_door.ts` resolves `memory_and_knowledge` to that binding. In local development each Worker runs its own `wrangler dev`, and the binding shows connected or not connected. Stop = kill the stand-in’s process; the call throws; the door returns `{ok:false, reason:"hearer_apply_failed"}`; the try is counted and the alarm armed. Restart = start it again; the persisted alarm fires and the drain applies the notice and marks it delivered. No new save.

**Files created**

- `situation_registrar/notice_delivery/next_delivery_try_schedule.ts` (stored next-try time and gaps; the gap R80 sets)
- `situation_registrar/situation_store/count_a_send_against_the_budget.ts` (internal to `situation_store/`; reached from outside only through `situation_store_sqlite.ts`)
- `situation_registrar/situation_store/store_an_owed_arrival.ts` (internal to `situation_store/`; reached from outside only through `situation_store_sqlite.ts`)
- `situation_registrar/neighbour_stand_ins/hearer_stand_in_program/hearer_stand_in_program.ts`
- `situation_registrar/neighbour_stand_ins/hearer_stand_in_program/wrangler_for_the_hearer_stand_in.toml`
- `situation_registrar/scripts/run_the_alarm_check.ts`
- `situation_registrar/tests/gate/a_real_alarm.spec.ts`
- `situation_registrar/tests/gate/assert_a_real_alarm_exact_rows.ts`

**Files changed**

- `situation_registrar/notice_delivery/arm_retry_alarm.ts` (calls `setAlarm`; the only caller)
- `situation_registrar/notice_delivery/delivery_retry_alarm_door.ts` (the real door; no Set)
- `situation_registrar/notice_delivery/run_deliver_pending_notices.ts`, `deliver_one_pending_notice.ts`, `mark_notice_delivered.ts`, `hearer_door.ts` (asynchronous)
- `situation_registrar/situation_durable_object.ts` (the `alarm()` handler drains and re-arms; the `/read_undelivered_notice_rows` route that calls the Situation store’s read door; on 6.2’s version)
- `situation_registrar/situation_store/situation_store_sqlite.ts` (next-try time row; attempt count; the last try’s time and failure reason; the send rows the budget counts; the `read_undelivered_notice_rows` read door; on 6.2’s version)
- `situation_registrar/situation_save/build_and_write_pending_notice_rows.ts` (the owed withdrawn and return arrivals; on 6.2’s version)
- `situation_registrar/accept_situation_write.ts` (start delivery by calling `arm_retry_alarm` for the current time and returning; count a send against the receiving situation’s budget)
- `situation_registrar/wrangler.toml` (the hearer stand-in service binding; on 6.1’s version)
- `situation_registrar/shapes/pending_notice_row.ts`, `pending_notice_uniqueness_contract.ts` (the `from_situation_id` field and the five-part key)
- `situation_registrar/scripts/run_the_ready_for_a_real_business_check.ts` (names the hearer stand-in and what replaces it)
- `situation_registrar/tests/gate/assert_situation_save_piece_2_exact_rows.ts` (EX-R85 follows the five-part key)
- `situation_registrar/tests/gate/assert_notice_delivery_piece_4_exact_rows.ts` (EX-R17’s new Then)
- `situation_registrar/tests/gate/gate_test_manifest.tsv`, `gate_test_deferrals.tsv`

**Files forbidden**

- every path under `knowledge_base/` except the two workbench spec rows named in the LW5 paragraph, and every path under `workbench/`
- `situation_registrar/save_path_freshness/` and `write_checks/` beyond what delivery needs
- `situation_registrar/review_evidence/` (6.4)

The send-budget refusal passes its rule id: `send_budget_spent` (R16).

**Tests due now**

1. **Alarm is real (EX-R73):** after a failed delivery, the object has an alarm set for a future time; when it fires, the drain runs again. **Broken version:** today `armed.add(situation_id)` on a Set; no `setAlarm`, no `alarm()`. The test must fail on it.
2. **Restart re-arms from the stored time (EX-R74):** save with undelivered rows; restart; the alarm exists again. **Broken version:** the Set is empty after restart. The test must fail on it.
3. **Hearer stopped, then back (EX-R71):** a stand-in hearer program is stopped; save; restart both; the notice is applied with no new save. **Broken version:** today the hearer always succeeds and nothing wakes. The test must fail on it.
4. **Failed tries are counted (EX-R80):** fail three times, then succeed. **Broken version:** today `attempt_count` rises only on success. The test must fail on it.
5. **Writer does not wait (EX-R76):** a hearer that answers after two seconds; the writer’s answer time does not depend on it. **Broken version:** today accept runs the whole delivery before returning. The test must fail on it.
6. **Failed mark stays pending (EX-R72):** the mark fails; the row is pending. **Broken version:** today the runner counts it delivered anyway. The test must fail on it.
7. **The send budget (EX-R16):** s-50 sends to s-61 three times; a fourth in 24 hours is refused `send_budget_spent`; the refusal is stored in s-61’s SQLite as a `refused_send_budget_spent` send row, and a different pair is not affected; each send is saved on s-61’s own object and no call from s-50’s object writes s-61’s SQLite; the central update and the withdrawn and return arrivals add no send row. **Broken version:** no send rows and no budget check exist, or the counter is kept in s-50’s store (it passes a shallow test and fails the s-61 read-back), or the door counts every write including a return. The test must fail on it.
8. **Withdrawal and return (EX-R17):** s-50 waits on s-61’s answer r-1 and ends the wait early; s-61 gets a stored “withdrawn” arrival. s-61 ends the asked situation; s-50 gets a stored return arrival. Neither counts against the budget, and the alarm delivers both; after delivery s-61’s pending table holds one row for its worker with `withdrawn_arrival` from s-50, s-50’s holds the return from s-61, and both send tables stay empty. **Broken version:** no owed arrivals are built, or the arrival stays only in the sender’s table and is delivered to the sender’s own worker, so nothing is stored for s-61. The test must fail on it.
9. **Second delivery changes nothing (EX-R23):** an undelivered notice for version 6 to memory is delivered twice. **Broken version:** the second delivery appends again. The test must fail on it.
10. **Exact truth, not the lagging copy (EX-R40):** a business-wide index stand-in lags; a hearer needs exact truth. **Broken version:** the hearer reads the index copy. The test must fail on it.
11. **No useless alarm (EX-R75):** (a) undelivered rows remain; (b) all delivered. **Broken version:** an alarm left armed after the last delivery. The test must fail on it.
12. **A hearer answers later (EX-R77):** a stand-in hearer answers after a delay. **Broken version:** a synchronous hearer call that treats the late answer as a failure. The test must fail on it.
13. **Only the row’s hearer (EX-R78):** a pending row for memory, version 3. **Broken version:** delivery rebuilds the table and calls the situation worker too. The test must fail on it.
14. **The mark path (EX-R79):** a successful hearer apply. The save path’s half is EX-R79a (6.2). **Broken version:** the mark appends a version or sets a wait due time. The test must fail on it.
15. **The 10-second limit (EX-R71b):** a hearer that never answers. **Broken version:** the attempt waits forever, so no next try is scheduled. The test must fail on it.
16. **LW5’s two runs (EX-R73):** poll both runs, read the join, find the delivery lines in the alarm’s run. **Broken version:** delivery still runs inside the writer’s request. The test must fail on it.
17. **The retry gap (EX-R80b):** a hearer that keeps failing, the random fraction fixed at 0.5; after k failures for k = 1, 2, 3 and 9 the stored next-try gaps are 1 500, 3 000, 6 000 and 225 000 ms (at fraction 0: 1 000, 2 000, 4 000 and 150 000 ms); no gap exceeds 300 000 ms; the ninth and twentieth failures still arm exactly one alarm and the row is still pending; after a restart the stored time is re-armed exactly. **Broken version:** a fixed short gap, so the gap never grows and the cap is never reached, or a try limit that drops the row. The test must fail on it.
18. **A failed try is readable (EX-R80c):** a hearer refuses twice; `read_undelivered_notice_rows` lists the row with attempt_count 2, the last failure reason and a next try time, and the same after a restart. **Broken version:** a failed try that leaves no readable trace (the row reads attempt_count 0 or no reason). The test must fail on it.

Deferral row to record in `gate_test_deferrals.tsv`:

- `EX-R17_worker_reaction  situation_worker_part_not_built  The situation worker is not built; this Spec proves the arrival is stored for the destination, delivered to its worker door stand-in, and never counted.`

**Tests due later**

- Refusal and switch evidence → **piece 6.4**
- Remaining failure kinds → **piece 6.5**

**What this piece must NOT build**

- Stop switches, Level A storage, or the person file / register modules.
- Wait due-time alarms (the situation worker owns those).

---

### Piece 6.4 — Evidence and the two stop switches

**Rule families (orientation):** R31–R32, R89–R94.

**What the owner sees:** After a refused save, restart, and read why it was refused, with its rule number. Stop saving for Bloom and Bloom refuses while Bob continues. Pause telling and the unsent notices stay while saves continue.

**Law lines it must satisfy:** R31, R32, R89–R94. Exact: EX-R31–R32, EX-R89–R94, EX-R90b.

**Files created**

- `situation_registrar/review_evidence/product_evidence_store.ts` (Level A beside the situation, in the situation’s SQLite)
- `situation_registrar/stop_switches/the_two_stop_switches.ts` (the switch state in the business register object)
- `situation_registrar/shapes/shapes_door.ts` (re-exports every shared shape and create door)
- `situation_registrar/scripts/run_the_switches_and_evidence_check.ts`
- `situation_registrar/tests/gate/evidence_and_two_switches.spec.ts`
- `situation_registrar/tests/gate/assert_evidence_and_two_switches_exact_rows.ts`

**Files changed**

- `situation_registrar/review_evidence/product_review_recorder.ts` (Level B methods get product names: `record_builder_door`, `record_builder_refusal`, `record_builder_change`, `record_builder_crossing`; stage from configuration)
- `situation_registrar/packaging/wire_situation_doors_for_running_consumer.ts` (the stage comes from configuration, not a fixed value)
- `situation_registrar/save_path_freshness/run_save_path_freshness.ts` (the Level A owed-write point: each owed write landing or still missing)
- `situation_registrar/accept_situation_write.ts` (switch check; evidence with rule id)
- `situation_registrar/notice_delivery/run_deliver_pending_notices.ts` (pause check)
- `situation_registrar/notice_delivery/mark_notice_delivered.ts`, `deliver_one_pending_notice.ts` (old Level B names become product names)
- `situation_registrar/tests/gate/assert_notice_delivery_piece_4_exact_rows.ts`, `tests/gate/notice_delivery_piece_4.spec.ts` (old Level B names become product names; the generated `.workbench-instrumented/` copies follow their sources)
- `situation_registrar/business_register_store/business_register_store_sqlite.ts` (switch rows; on 6.2’s version)
- `situation_registrar/situation_store/situation_store_sqlite.ts` (the Level A table, append and read; the shapes door re-exports; on 6.3’s version)
- `situation_registrar/situation_durable_object.ts` (`/read_product_evidence`, `/throw_stop_switch`, `/read_stop_switches`; passes `env`; on 6.3’s version)
- `situation_registrar/registrar_watched_worker_entry.ts` (the routes; `TEND_STAGE` in the env type; on 6.2’s version)
- `situation_registrar/wrangler.toml` (`[vars] TEND_STAGE`; on 6.3’s version)
- `situation_registrar/notice_delivery/arm_retry_alarm.ts` (the pause check inside it; on 6.3’s version)
- `situation_registrar/save_path_freshness/business_register_door.ts` (the switch doors on the register door type)
- `situation_registrar/tests/stories/wrangler_for_registrar_stories.toml`, `tests/stories/registrar_stories_worker_entry.ts` (the stage var where the stories run the wiring; on 6.1’s version)
- The import rewrites the named-door rule forces, in every product module that imports across a folder boundary: `situation_save/append_version_row.ts`, `write_wait_rows_for_this_save.ts`, `build_and_write_pending_notice_rows.ts`, `run_situation_save.ts`; `notice_delivery/deliver_one_pending_notice.ts`, `run_deliver_pending_notices.ts`, `mark_notice_delivered.ts`, `arm_retry_alarm.ts`; `save_path_freshness/run_save_path_freshness.ts`, `write_new_number_into_register.ts`, `write_version_into_person_file.ts`; `situation_store/situation_store_for_save.ts`, `read_tip_snapshot_for_situation.ts`, `tip_snapshot.ts`; `accept_situation_write.ts`; `packaging/wire_situation_doors_for_running_consumer.ts`
- `situation_registrar/tests/gate/gate_test_manifest.tsv`, `gate_test_deferrals.tsv`

**Files forbidden**

- every path under `knowledge_base/` and `workbench/`
- `situation_registrar/write_checks/`, `situation_registrar/situation_save/` beyond passing the rule id

Every switch refusal passes its rule id: a third switch name `shape_wrong` (R91), a wrong role `author_not_allowed` (R92), a missing or same second person `parts_missing` (R92); each refusal is recorded in Level A with it.

**Tests due now**

1. **Refusal read back after restart (EX-R89):** refuse a stale write; restart; read Level A. The Then compares the recorded `rule_id` with the `rule_id` the refusal returned, never a literal guess. The `send_budget_spent` refusal is also recorded in Level A with rule id R16 and read back after a restart; the send row is the receipt and stays. **Broken version:** today Level A is an in-memory array nobody reads, and the refusal carries no rule id. The test must fail on it.
2. **Stage from configuration (EX-R90):** run with stage `beta`; no Level B lines. **Broken version:** today the stage is fixed `"local"`. The test must fail on it.
3. **Stop saving for Bloom only (EX-R91, EX-R92, EX-R93):** throw the switch for Bloom; Bloom refuses `stopped`; Bob saves; reads answer; a save already in flight finishes; a per-folder switch is refused. **Broken version:** no switch exists. The test must fail on it.
4. **Pause telling (EX-R91, EX-R94):** pause; save; the rows stay and no new alarm is armed; saving continues. **Broken version:** no pause exists. The test must fail on it.
5. **The import check (EX-R31, EX-R32):** a module outside a folder imports only that folder’s named door; a fixture caller that stitches two folder doors and a fixture folder tree with a separate notices folder are refused. **Broken version:** a module that imports another folder’s internal file and is not refused. The test must fail on it.
6. **Owed write evidence (EX-R89, the A-owed-write point):** an owed write is recorded in Level A and read back after a restart. **Broken version:** `run_save_path_freshness` writes no Level A line, so nothing is read back. The test must fail on it.
7. **The stage variable (EX-R90b):** TEND_STAGE missing, then an unknown name, then “beta”, then “local”; Level B records in none of the first three and in the last only; a fallback to “local” is refused. **Broken version:** the fixed `stage: "local"` lets beta record. The test must fail on it.

Deferral rows to record in `gate_test_deferrals.tsv`:

- `EX-R92_identity_half  configuration_surface_not_built  The owner, configurator and product-team identities are proved by the configuration surface, which is not built; it also carries an all-businesses throw to each business’s register. This Spec proves the registrar’s half: the matrix on what the private door settings name, that each register accepts an all-businesses throw only from the product team with a second, different product-team person, and every use recorded.`
- `EX-R94_resume_half  configuration_surface_not_built  The surface that lifts a pause and drains each situation is not built. This Spec proves the registrar’s half: no alarm is armed while paused, and a drain after the lift arms again.`
- `EX-R89_erasure_half  erasure_not_built  Erasure is out of this Spec; the erasure tool is a neighbour not built, with its plan in starting_point.md section 7. This Spec proves the rest of EX-R89: the refusal with its rule id, the delivery status and the owed-write landing read after a restart.`

**Tests due later**

- The no-test-switch search and the remaining failures → **piece 6.5**

**What this piece must NOT build**

- Per-folder switches (there are exactly two).
- A switch that needs a code change or a deploy.
- Workbench UI for the switches.

---

### Piece 6.5 — All failures

**Rule families (orientation):** R25, R34–R36, R41–R52, R70, R86, R91–R100.

**What the owner sees:** Every wrong request gets its rule number and nothing is half-saved. A broken body is refused, not a server error. No test switch sits in the product code. The register’s rows match what the situations say.

**Law lines it must satisfy:** every refusal in the Spec: R25, R34–R36, R41–R52, R86, R91–R96; and the checks R70, R98–R100. Exact: EX-R70, EX-R95–R96, EX-R98–R100.

**Files created**

- `situation_registrar/tests/gate/all_failures.spec.ts`
- `situation_registrar/tests/gate/assert_all_failures_exact_rows.ts`
- `situation_registrar/tests/gate/fixture_situation_store_with_test_controls.ts` (test-only)
- `situation_registrar/scripts/run_the_no_test_switch_search.ts`

**Files changed**

- `situation_registrar/accept_situation_write.ts` (every refusal path carries `rule_id`)
- `situation_registrar/write_checks/` files (the refuse rows of the Spec)
- `situation_registrar/situation_save/` files (rollback rows)
- `situation_registrar/situation_store/situation_store_sqlite.ts` (remove every remaining test hook: seed, set tip, fail next, fixed counters; on 6.4’s version)
- `situation_registrar/shapes/refuse_and_fault_result.ts` (`rule_id` field; factories require it)
- `situation_registrar/shapes/situation_write_request.ts` (shape refusals carry R36/R81/R82)
- `situation_registrar/shapes/version_row_contract.ts` (EX-R100 deep copy)
- `situation_registrar/situation_durable_object.ts` (the accept-write route: parse in a try/catch; a body that is not JSON, is `null`, or is not a plain object returns the normal write envelope with `result` = `create_refused_write_result("shape_wrong", "R36", "The request body is not JSON or is null.")`, `outer_chain_steps: []`, empty pending lists, `delivery_retry_alarm_armed: false`, `tip_newest_version: null`; HTTP 200, never 500, and no tip read or save; on 6.4’s version)
- `situation_registrar/business_register_store/business_register_store_sqlite.ts` (the created-rows read door; on 6.4’s version)
- `situation_registrar/tests/gate/assert_write_checks_piece_1_exact_rows.ts`
- `situation_registrar/tests/gate/assert_situation_save_piece_2_exact_rows.ts`
- `situation_registrar/tests/gate/assert_save_path_freshness_piece_3_exact_rows.ts`
- `situation_registrar/tests/gate/assert_notice_delivery_piece_4_exact_rows.ts`
- `situation_registrar/tests/gate/gate_test_manifest.tsv`, `gate_test_deferrals.tsv`

**Files forbidden**

- every path under `knowledge_base/` and `workbench/`
- any new product folder

**Tests due now**

1. **Bad body (EX-R36):** not JSON, null. **Broken version:** today HTTP 500. The test must fail on it.
2. **Every reason kind (EX-R86):** one request per refusal returns its `reason_kind` and rule id. `assert_all_failures_exact_rows.ts` holds a test-side table of reason_kind and site → rule id, written from the Spec’s table and not shared with product code, and asserts the exact value. **Broken version:** today several failures return `store_unavailable` or `shape_wrong` with no rule id, and a refusal carrying another site’s rule id (for example `stopped` carrying R91) passes a presence-only check. The test must fail on each.
3. **No test switch in product code (EX-R96):** search product files for seed, tip set, fail next, and fixed counters. **Broken version:** today `situation_store_for_save.ts` has them. The test must fail on it.
4. **Half-save never (EX-R22):** `fixture.fail_next_pending_notice_insert()`; `run_situation_save` runs; measure tip unchanged, no version row, no wait row, no pending row, staged pending count 0. **Broken version:** a rollback that does not clear the staged pending rows (staged pending count after the fault is not 0). The test must fail on it.
5. **Arrival held while stopped (EX-R95):** throw stop saving for Bloom; send an arrival write; measure the answer (`stopped`, rule id R93, tip unchanged, no version, wait or pending row); unstop; send the same write with the same key; measure it saves. **Broken version:** no switch (the write saves while stopped). The test must fail on it.
6. **The register matches the situations (EX-R70):** read every situation in the register’s created rows; derive its person-file copy and number rows from its versions, including the current understanding from the highest version carrying `payload.current_understanding`; compare with the live ones. **Broken version:** a number row left in the register after its situation’s version moved it, and a stale copy whose held version is one behind. The test must fail on it. This is a check, not a replay.
7. **No delivered hearer listed as pending (EX-R98):** deliver a notice; read the save’s reply. **Broken version:** `situation_durable_object.ts:114-127` lists it, because `list_pending_acting_hearers_for_version` does not skip delivered rows. The test must fail on it.
8. **A mark is present only when exactly true (EX-R99):** marks `true`, `"false"`, `0`, `null`, `""`, missing. **Broken version:** `partner_mark_is_present` (`change_kind_hearer_map.ts:113-128`) reads `"false"` and `0` as present. The test must fail on it.
9. **The stored version is a deep copy (EX-R100):** save a write with nested partners and payload; change the caller’s nested objects. **Broken version:** `version_row_contract.ts:68-69` spreads only the top level, so the stored version changes. The test must fail on it.

Deferral rows to record in `gate_test_deferrals.tsv`:

- `EX-R95_front_door_half  front_door_part_not_built  The front door program and the conversation manager are not built; R95’s hold is their own Spec’s. This Spec proves the stopped refusal is typed, leaves nothing half-saved, and the same arrival saves after unstop.`
- `EX-R70_understanding_half  open_item  OI3 leaves the payload map open; the copy’s questions asked of this person have no derivation from version rows.`

**Tests due later**

- None. Piece 6.5 is the last repair piece. A simulation-stage run is a separate package check when Swaraj names it.

**What this piece must NOT build**

- New rules, new fields, or new features beyond the Spec.
- Workbench changes.

---

## What this choreography will not do

1. Change Spec Exact Then values or reopen Structure.
2. Split this Spec into more Spec folders.
3. Treat outcome-only Exact green as enough when a named algorithm or Rejected path is missing.
4. Start piece N+1 inside the same `/code` without Swaraj naming it.
5. Invent production numbers, full enums, or display strings for open items.
6. Invent Exact Then for publish-into-Wrangler-vars or treat `registrar-gate` green alone as whiteboard-ready.
7. Accept a test that checks only a label or a name instead of the effect.
