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
| 6 | Four real stores, with a restart proof | The four classes are real Durable Objects with their own SQLite, kept apart by shop, and a saved situation survives a restart | R1, R6–R7, R28–R30, R35, R37–R39, R63, R81–R82, R84, R97, R101; EX-R1, EX-R6–R7, EX-R28–R30, EX-R35, EX-R37–R39, EX-R63, EX-R81–R82, EX-R84b, EX-R97, EX-R101 | [Piece 6.1](#piece-61--four-real-stores-with-a-restart-proof) |
| 7 | The save as one flow | One uninterrupted save, owed writes finished before the answer, saved-not-finished when they are not, same-key retry finishes first | R2–R5, R8–R21, R24–R27, R34, R41–R52, R53–R62, R64–R69, R81–R84; EX-R2–R5, EX-R3b, EX-R8–R15, EX-R12b, EX-R18–R20, EX-R21b, EX-R24–R27, EX-R34, EX-R43, EX-R46b, EX-R52, EX-R60 | [Piece 6.2](#piece-62--the-save-as-one-flow) |
| 8 | Telling other parts, with a real alarm | The object wakes itself and retries; a stopped hearer gets its notice after restart with no new save; tries are counted; sends are budgeted and asks withdrawn and returned | R16–R17, R23, R40, R71–R80; EX-R16–R17, EX-R23, EX-R40, EX-R71–R80, EX-R71b, EX-R80b | [Piece 6.3](#piece-63--telling-other-parts-with-a-real-alarm) |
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
| **6.1** | EX-R1, EX-R6–R7, EX-R28–R30, EX-R35, EX-R37–R39, EX-R63, EX-R81–R82, EX-R84b, EX-R97, EX-R101 |
| **6.2** | EX-R2–R5, EX-R3b, EX-R8–R15, EX-R12b, EX-R18–R20, EX-R21b, EX-R24–R27, EX-R34, EX-R43, EX-R46b, EX-R52, EX-R60 |
| **6.3** | EX-R16–R17, EX-R23, EX-R40, EX-R71–R80, EX-R71b, EX-R80b |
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


**Golden / Visual:** no registrar screen law in this Spec. Whiteboard is the workbench’s existing UI — piece 5 does not invent new whiteboard screens; it wires the consumer so workbench **piece 10** can show registrar stories. Swaraj’s eye bar for Bloom write + curl is **workbench piece 10 DONE MEANS** only (agent does not Accept the eye layer).

**Not in scope:** Simulation deploy; fake customer/staff agents; quiet-laptop multi-role impersonation UI; conversation manager outbound email; finished memory business-index module; inventing OI2–OI5 Then; inventing Exact for how configuration is published into Wrangler vars; reopening pieces 1–4 product modules; treating this piece as workbench Spec 01 “piece 5 — the gate.”

**Blocks piece 5 “done”:** pieces 1–4 not at checkpoint; workbench not runnable on the laptop for watching.

**/code scope:** Situation Registrar piece 5 only — watched consumer packaging + Bloom write story under local `wrangler dev`; keep `registrar-gate` green; stop; no invent of OI2–OI5 or Wrangler-vars Exact; do not start simulation deploy or agent wiring inside this `/code`.

---

## What this choreography will not do

1. Change Spec Exact Then values or reopen Structure / Phase D.
2. Split this Spec into more Spec folders (versions vs notices).
3. Treat outcome-only Exact green as enough when a named algorithm or Rejected path is missing.
4. Start piece N+1 inside the same `/code` without Swaraj naming it.
5. Invent production backoff numbers, full enums, or display strings for open items.
6. Invent Exact Then for publish-into-Wrangler-vars or treat `registrar-gate` green alone as whiteboard-ready.
