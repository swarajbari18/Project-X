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

**Rule families (orientation):** R6, R12–R15, R34–R50, R72–R77. Save / freshness / delivery Exact are **not** piece 1 done.

**Law to read:** Words used here; Structure (outer door may be stub); Module specification — `write_checks/`; Data shapes (includes `causer_person_id`, `numbers_first_recorded`); Author, partner, and state tables; Change kind → hearer map (shapes/types only in piece 1 — pending-row build is piece 2); Error meanings; Exact Group 1–3 rows this piece owns; open items OI3 / OI5; companion `same_order_number_not_same_person.md`.

**Repo paths:** `{component_root}/write_checks/` — files per Spec (`run_write_checks`, `check_write_shape`, `check_writer_allowed`, `check_parts_saved_together`, `check_idempotency_replay`, `check_state_move_allowed`, `check_base_version`). Shared shape/create doors as Spec names. Tip/situation-store **Repository door** (fixture or real) outside the four-folder map. Gate script `registrar-gate` + harness.

**Spec modules (required this piece):** Entire `write_checks/` folder. Handwritten runtime shape; no Zod; plain-function pipeline; Rejected Strategies/Adapter/factory/mega-function/per-check SQLite.

**Test readiness:**

- **Ready now:** EX-R6, EX-R12 (checks-only stub OK), EX-R13, EX-R14, EX-R15, EX-R34, EX-R35, EX-R36, EX-R38, EX-R39, EX-R40, EX-R41, EX-R42, EX-R43, EX-R44, EX-R45, EX-R46, EX-R47, EX-R48, EX-R49, EX-R50, EX-R72, EX-R73, EX-R74, EX-R77; shape half of EX-R75 / EX-R76 as contract tests if split — else defer round-trip to piece 2
- **Deferred open:** OI3 full enum cells; OI5 display strings
- **Deferred → pieces 2–4:** All Exact IDs owned by pieces 2–4 (see ownership table)

**Gate / machine:**

- `npm run registrar-gate` from repository root (create if missing).
- Every **Ready now** ID for piece 1 green; flip check for at least one Mechanism Exact (prefer EX-R41 or EX-R43).
- Mid-module mechanism audits PASS for check order, idempotency short-circuit, base race refuse, Rejected checker designs, handwritten shape.

**You see:**

- `write_checks` folder exists with Spec file responsibilities.
- Stale built-on refuses `built_on_old_version` with nothing saved.
- Same completed `idempotency_key` returns existing version without save.
- Gate entry `registrar-gate` runs and exits 0 for this piece’s scope.

**Golden / Visual:** none for this piece.

**Not in scope:** `situation_save` product append; person-file / register writes; notice deliver; full `accept_situation_write` chain beyond checks stub.

**Blocks piece 1 “done”:** none for modules; OI3 / OI5 block only full-enum / display Then. Author × hearer orphans do **not** block piece 1 (see [Post-audit build gates](#post-audit-build-gates-11-dec-2026)).

**/code scope:** Situation Registrar piece 1 only — write_checks + shapes modules + piece 1 Exact IDs green under `npm run registrar-gate`; stop before piece 2. Do not start piece 2 until author × hearer orphans are locked per Post-audit build gates.

---

### Piece 2 — Situation save

**Rule families (orientation):** R2, R4–R5 (build), R16, R20–R30, R51–R56. Delivery and freshness perform are **not** piece 2 done.

**Law to read:** Module specification — `situation_save/`; PA4 / PA17; Pending notice / version / wait shapes; Exact rows this piece owns; hearer table **and** change-kind → hearer map for pending-row build; [Post-audit build gates](#post-audit-build-gates-11-dec-2026); **[Stage 4 carry-forward](#stage-4-carry-forward-present-tense)** (orphan dispositions, EX-R1 → piece 4, Option 2 / H6 / erasure locks).

**Repo paths:** `{component_root}/situation_save/` — `run_situation_save`, `append_version_row`, `write_wait_rows_for_this_save`, `build_and_write_pending_notice_rows`. Situation Durable Object SQLite ownership as Spec. Component root: `situation_registrar/`.

**Spec modules (required this piece):** Entire `situation_save/` folder. One transaction; append-only; one pending-notice table with acting hearers + freshness destinations; omit writer as acting hearer; Rejected save-then-notice-outside-TX / writer broadcast / deliver-here / person-register-write-here. Conversation locks override lagging Spec paragraphs for Option 2 / H6 / erasure until Spec write.

**Test readiness:**

- **Ready now:** EX-R2, EX-R4, EX-R5, EX-R16, EX-R20, EX-R21, EX-R22, EX-R23, EX-R24, EX-R25, EX-R26, EX-R27, EX-R28, EX-R29, EX-R30, EX-R51, EX-R52, EX-R53, EX-R54, EX-R55, EX-R56; EX-R75 / EX-R76 round-trip
- **Integration:** Checked write from piece 1 pipeline (or fixture checked write that matches Spec)
- **Deferred → pieces 3–4:** Freshness perform Exact; deliver Exact; full outer-door Exact
- **Deferred → piece 4:** EX-R1 (correct deferral target — not piece 2)
- **Out of done bar:** Wrangler / workbench consumer packaging (Option A → piece 5)

**Gate / machine:**

- `npm run registrar-gate` includes piece 1 + piece 2 Exact IDs.
- Mid-module mechanism audits PASS for TX order, append-only, pending-row build (H-table + freshness destinations including Option 2 and H6 kinds), Rejected outside-TX notices.
- Stage 4 Accept-with-caveats is enough to leave piece 2 when Gate / machine and You see hold; caveats live in Stage 4 carry-forward.

**You see:**

- Commit lands version + waits + pending rows together; crash-before-commit leaves nothing; crash-after-commit leaves pending.
- Answered-from-holds pending rows name memory only; needs-work names worker + memory.
- `update_worth_telling` pending acting hearers name memory + conversation manager’s communication layer (not worker).
- `handoff` / `reply_with_wait_cancel` / `step_started_unknown` pending acting hearers name conversation manager + memory (outside-system wait mark also status-check).
- Erasure carry-out kinds refuse `author_not_allowed` on this path.
- Causer person-file / register freshness **rows** exist when required; perform is piece 3.

**Golden / Visual:** none.

**Not in scope:** `write_version_into_person_file` / register perform; `notice_delivery` drain; arming delivery-retry alarms; workbench packaging.

**Blocks piece 2 “done”:** piece 1 not at checkpoint; author × hearer orphans not locked (Post-audit + Stage 4 carry-forward). Tip-From unused / contract-create throws / Spec lag / workbench Option A do **not** block piece 2 done.

**/code scope:** Situation Registrar piece 2 only — situation_save modules + piece 2 Exact IDs green; orphans locked per Stage 4 carry-forward; EX-R1 deferred to piece 4; stop before piece 3.

---

### Piece 3 — Save-path freshness

**Rule families (orientation):** R7–R11, R17, R19, R33, R57–R63. Acting-hearer delivery is **not** piece 3 done.

**Law to read:** Module specification — `save_path_freshness/`; decision 45 / PA9–PA10 / PA16; Exact rows this piece owns; N10 / N11; [Post-audit build gates](#post-audit-build-gates-11-dec-2026); **[Stage 4 carry-forward — Address in piece 3](#address-in-piece-3-consultant-freeze--briefing--code-must-name-these)** (mandatory for consultant FREEZE, briefing, and `/code`).

**Repo paths:** `{component_root}/save_path_freshness/` — `run_save_path_freshness`, `write_version_into_person_file`, `write_new_number_into_register`. Person-file and register Durable Object doors (real or doubles that obey Spec no-op / fail shapes). Component root: `situation_registrar/`.

**Spec modules (required this piece):** Entire `save_path_freshness/` folder. Causer before work ends; first-time number before save-done; Rejected queue-wait / lag-merge / distributed TX / wait on index for save-done; told-before-send reuses person-file write; causer-only on save path. Do **not** “correct” piece 2 `situation_save` back to Spec paragraphs that omit Option 2 / H6 / erasure locks.

**Test readiness:**

- **Ready now:** EX-R7, EX-R8, EX-R9, EX-R10, EX-R11, EX-R17, EX-R19, EX-R33, EX-R57, EX-R58, EX-R59, EX-R60, EX-R61, EX-R62, EX-R63
- **Integration:** Committed situation + pending freshness rows from piece 2 (or fixture commit that matches Spec)
- **Deferred → piece 4:** Deliver Exact; leftover freshness drain via `notice_delivery` (EX-R61 deliver half may use piece 3 no-op + piece 4 drain)
- **Deferred open:** OI4 deeper first-time-register Exact families beyond EX-R8 / EX-R57
- **Out of done bar:** Wrangler / workbench consumer packaging (Option A → piece 5); tip-From / contract-create optional hygiene unless those files are already open

**Gate / machine:**

- `npm run registrar-gate` includes pieces 1–3 Exact IDs.
- Mid-module mechanism audits PASS for remold bans, save-done vs delivery split, retry-from-pending, told-before-send reuse.
- Consultant FREEZE / briefing / `/code` paste must name every bullet under Stage 4 carry-forward **Address in piece 3**.

**You see:**

- After commit, causer person file holds the version before save-done.
- First-time order number for **this** situation blocks save-done until this situation is listed under that number (append even if other situations already share the number). Do-not-block only when **this** situation is already listed — never skip append because the number exists elsewhere (EX-R8(b)).
- Public door `write_new_number_into_register` exists as Spec names it.
- Writer success can return while acting-hearer notices remain undelivered.

**Golden / Visual:** none.

**Not in scope:** `deliver_one_pending_notice` for worker/memory; full outer-door e2e; Level B door catalog Exact; workbench packaging.

**Blocks piece 3 “done”:** pieces 1–2 not at checkpoint. Spec lag (until Swaraj says write Spec), tip-From unused, contract-create throws, leftover freshness mark/drain (piece 4), and workbench Option A do **not** block piece 3 done.

**Stage 4 leave bar:** Accept-with-caveats (gate floor + mechanism) is enough to leave piece 3. Caveats live in [Stage 4 carry-forward](#stage-4-carry-forward-present-tense) → Address in piece 4 / piece 5 / Spec write. Do not reopen piece 3 as failed.

**/code scope:** Situation Registrar piece 3 only — save_path_freshness modules + piece 3 Exact IDs green; carry every Stage 4 carry-forward **Address in piece 3** bullet; stop before piece 4.

---

### Piece 4 — Notice delivery and outer door

**Rule families (orientation):** R1, R3, R18, R31–R32, R37, R64–R86. Completes the Spec path (workbench laptop packaging is piece 5).

**Law to read:** Module specification — `notice_delivery/`; Structure outer door / Writer success; Logging and review; Exact Group 1 / 4 rows this piece owns; open OI2; **[Stage 4 carry-forward — Address in piece 4](#address-in-piece-4-consultant-freeze--briefing--code-must-name-these)** (mandatory — includes leftover freshness drain, product writer path vs harness, do-not-correct situation_save).

**Repo paths:** `{component_root}/notice_delivery/` — `run_deliver_pending_notices`, `deliver_one_pending_notice`, `mark_notice_delivered`, `arm_retry_alarm`. Situation Durable Object `accept_situation_write` chaining all four folders. Hearer doubles (worker, memory, …) that support second-copy no-op. Component root: `situation_registrar/`.

**Spec modules (required this piece):** Entire `notice_delivery/` folder; outer door `accept_situation_write` as Spec Public contracts; Level A/B emit points for this Spec. At-least-once drain of acting-hearer **and** leftover freshness destination rows; alarm ≠ wait time-signal; Rejected exactly-once network / queue-required-day-one / re-judge hearer at deliver / separate Spec owns delivery. EX-R21/22 deliver half lives here (piece 2 owned destinations only). EX-R61 deliver half / leftover freshness mark lives here.

**Test readiness:**

- **Ready now:** EX-R1, EX-R3, EX-R18, EX-R31, EX-R32, EX-R37, EX-R64, EX-R65, EX-R66, EX-R67, EX-R68, EX-R69, EX-R70, EX-R78, EX-R79, EX-R81, EX-R82, EX-R83, EX-R84, EX-R85, EX-R86
- **Deferred open:** EX-R71 (OI2); OI3 / OI4 / OI5 as Spec open items
- **Integration:** Pieces 1–3 at checkpoint; end-to-end accept-write for needs-work, race, answered-from-holds, crash-after-commit — product path supplies person-file + register doors and starts delivery
- **Strengthen (from piece 2 / piece 3 Stage 4):** anti-cheat counters that always return 0; writer-omit under-exercised pairs; overlay Exact that asserts only the additive hearer; leftover freshness drain after piece-3 perform; do not green full-chain Exact on doorless save-only harness
- **Out of done bar until piece 5:** Wrangler / workbench consumer packaging (Option A)

**Gate / machine:**

- `npm run registrar-gate` green for all Exact yet? = Yes rows in this Spec except deferred-open EX-R71 / OI3–OI5.
- Mid-module mechanism audits PASS for outbox drain, second-copy no-op, alarm vs wait signal, outer-door chain, Rejected strategies, B-door enumeration.
- Before piece 4 closes as Spec-complete for product path, walk piece 5 (workbench) in full conversation — do not invent Exact for Wrangler packaging.

**You see:**

- Full `accept_situation_write` chains checks → save → freshness → start of delivery.
- Crash after commit still drains via alarm/restart; second deliver changes nothing.
- Writer success after required freshness while delivery may still run.

**Golden / Visual:** none for this Spec piece (no screen law). Golden narrative story string may wait until Swaraj locks a named walkthrough Exact. Whiteboard visibility of registrar stories waits for piece 5.

**Not in scope:** Locking OI2 backoff numbers; full change_kind enum freeze; deeper OI4 Exact families; display-string Exact; workbench packaging Exact invent.

**Blocks piece 4 “done”:** pieces 1–3 not at checkpoint; OI2 does not block modules or EX-R66. Workbench Option A does **not** block piece 4 module/Exact done — it blocks claiming laptop whiteboard readiness.

**/code scope:** Situation Registrar piece 4 only — notice_delivery + outer door + remaining Exact yet? = Yes IDs green under `npm run registrar-gate`; carry Stage 4 **Address in piece 4**; stop; no invent of OI2–OI5 Thens; no invent workbench Exact.

---

### Piece 5 — Watched workbench consumer (laptop)

**Completion:** this piece is done only when workbench spec 01 **piece 10** is done. The "tight paraphrase" and "documented stub" allowances at the top of this file do not apply to this piece.

**Rule families (orientation):** Workbench consumer packaging (PR8–PR12, PR18). Registrar product Exact stays pieces 1–4. This piece makes the product path **watchable** on the laptop — it does not reopen Spec folders or invent Exact Then for Wrangler vars.

**Law to read:** This file’s [Address in piece 5](#address-in-piece-5-workbench-packaging--present-tense); registrar `low_level_spec.md` Structure / outer door / public contracts (existing path only); workbench Spec consumer rules for `wrangler.toml`, `workbench.toml`, compile pipeline, tier 1 starters; `environments_simulation_and_whiteboard.md` local stage; `agent_memory/feedback_piece_start_branch_environment_and_wrangler_scope.md`. Pieces 1–4 CLOSED — do not rebuild.

**Repo paths:** Watched **consumer root** is **`situation_registrar/`** (locked — each Tend component keeps `wrangler.toml` and `workbench.toml` in its own tree; not a harness beside the component; not under `workbench/`). Files: `wrangler.toml` (Worker `main`, Durable Object bindings, `[build].command` → workbench compile pipeline bin); `workbench.toml` (instrument globs; Wrangler does not read this file); Worker entry exporting `fetch`; situation Durable Object class that calls existing `accept_situation_write` (pieces 1–4). Person-file / register / hearer **doors** wired to real in-isolate stores or Spec-shaped doubles. Bloom (and Bob when isolation stories need it) via `simulated_businesses/`. Registrar stories under `situation_registrar/tests/stories/` (and gate surface as needed — write path + read path). Reuse workbench program, dev log service, starters, profiles — do not re-implement workbench Spec 01.

**Spec modules (required this piece):** Packaging and story wiring only. Product modules `write_checks/`, `situation_save/`, `save_path_freshness/`, `notice_delivery/` already exist — wire them; do not rewrite hearer map / Option 2 / H6 / H7 / erasure refuse to lagging Spec. Rejected: invent Exact for publish-into-Wrangler-vars; treat `registrar-gate` green alone as whiteboard-ready; callers outside the situation object stitching the four folder doors; quiet-laptop multi-role impersonation UI as this piece’s done bar; shipping conversation manager outbound email or finished memory business-index as required neighbours.

**Test readiness:**

- **Ready now (packaging Gate / stories):** Consumer layout checks; local `wrangler dev` + workbench-on-laptop path documented; Bloom **write** story (checks → save → freshness → start of delivery) watchable as tier 1 recording; `npm run registrar-gate` still green for pieces 1–4 Exact.
- **Deferred open:** EX-R71 / OI2–OI5 unchanged — never invent Then.
- **Out of done bar:** Simulation Cloudflare deploy; `full_simulation` agents; beta/production; locking OI2 backoff numbers; Spec hearer/author prose write unless Swaraj separately says write Spec.

**Gate / machine:**

- `npm run registrar-gate` remains green (pieces 1–4 Exact; no regress).
- Documented commands from repository root run **three separate** `wrangler dev` programs on the laptop (workbench program, dev log service, situation registrar consumer) with profile `laptop_quiet` on the workbench side.
- Consumer exposes **`RegistrarStoryEntrypoint`**, the private door the workbench program calls to run a story (**rejected:** Host or header as proof of tier‑1 recording context).
- Development-shaped `wrangler dev` on the registrar consumer uses the **instrumented** bundle (PR8b/DL31) — **required**, not optional.
- Situation Durable Object uses **WR7** door: restore `WatchedRecordingContext` and flush DO dev log batches (save steps must be recordable).
- Packaging mechanism audit PASS: consumer owns `wrangler.toml` + `workbench.toml` + `main` outside workbench package source; situation Durable Object still owns `accept_situation_write` chain; no invent publish-into-Wrangler Exact; doubles named as doubles.
- **Laptop watchability acceptance** for Bloom write story and registrar curl scratch path is **workbench spec 01 piece 10** **You see** (DONE MEANS there). This piece 5 gate proves packaging wiring exists; it does **not** Accept eye watchability without piece 10.
- `npm run registrar-story` runs the Bloom write story live. The Vitest registrar stories run under `npm run registrar-story-checks` and stay green.

**You see:**

- Packaging and stories are wired so workbench **piece 10** can be exercised: registrar consumer under instrumented `wrangler dev`, situation DO door, WorkerEntrypoint export, `DEV_LOG_SERVICE` append path.
- **Watchability (Bloom write + curl)** is judged only by workbench piece 10 **DONE MEANS** with three `wrangler dev` programs — not by `registrar-gate` green and not by Vitest monolith pools.
- After workbench piece 10 is done, Swaraj’s bar matches that DONE MEANS (story on Home with full registrar steps including save, repeat run full steps again; curl opens scratch tab by itself with same steps).
- The Bloom read story (tip and/or person-file hold for that version) is a packaging goal for a later eye bar when locked. It is not watched in this piece, is not on Home, and is not a substitute for piece 10 DONE MEANS.
- `registrar-gate` green alone is **not** described as whiteboard-ready.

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
