# Spec 01 send times and saved steps — implementation pieces

**Purpose.** This file is **Stage 3 choreography** for Spec 01 only. It does **not** change law. Law lives in `low_level_spec.md`. The implementing agent uses this file plus the `/code` skill to build **one piece at a time**, run the gate for that piece, and stop for a human checkpoint.

**Cut (locked in conversation):** three pieces aligned to the three Spec folders — (1) `send_time_counter`, (2) `gateway_worker`, (3) `ask_the_model`. One Spec; verify-sized pieces; integration tax accepted at piece 2 (fixture/stub counter) and piece 3 (live booking + Wait 2 + transports).

**Spec readiness (11 Dec 2026):** Spec 01 is **CLEAN TO BUILD** for residual deferrals only (open **h** / R99 production margin until measured; open **l** simulation live). Ask/continue, three-way wake, `not_ready`, `fail_kind`, and alarm re-point = **earliest remaining due (minimum, never max)** are Spec law. Do not reopen those in `/code`.

**Drift trap — alarm re-point:** After any wake (including early skip), set the one caller alarm to the **minimum** remaining due among rows that still need a wake. A formula that uses `max(this_row_send_time, other_due)` is **Rejected** — it can skip an earlier row. Exact **R114** owns this. Mid-module audit on piece 3 must fail that Rejected shape.

**Method:** `knowledge_base/software_factory_with_coding_agents.md` — Stage 3.

---

## What “piece N done” means (authoritative)

These rules bind humans, `/code`, and `/goal`:

1. **Done for piece N** is **only** the subsection **“Piece N — …”** under [Per-piece definitions](#per-piece-definitions) below (**Gate / machine**, **You see**, **Blocks piece N**, and **Not in scope**).
2. The [Build order](#build-order) table and **Rule families (orientation)** name which law you will eventually touch. They are **not** the definition of done for a single piece.
3. A **`/goal` objective** must **paste** the **Gate / machine** and **You see** bullets for that piece (or a tight paraphrase). Do **not** use the rule-family range alone as the completion checklist.
4. **`UpdateGoal complete`** (when using `/goal`) is allowed only when every **Gate / machine** command for that piece exits successfully and every **You see** item is true, or the piece text explicitly allows a documented stub until a later piece.
5. Finishing piece N does **not** allow starting piece N+1 until Swaraj says so or a new `/code` invocation names N+1.

---

## Implementation method (Stage 3 — binds `/code`)

**Spec-complete modules, test-ready-first.** Choreography schedules work; **`low_level_spec.md` is law.**

1. **Modules (always for this piece):** Implement every module folder and product job the law file assigns to piece N, unless **Not in scope** under that piece’s § explicitly defers it. Deferred **tests** do not defer required **module code**. Named algorithm paths and **Rejected:** lines in module specs are required code (see `/code` skill § **Mechanism law vs outcome tests**).
2. **Tests — ready:** A Spec Exact row is **test-ready** when **Exact yet? = Yes**. For each **ready** row this piece owns: write the gate test → gate must **fail** → implement until **green**. Outcome-only ready rows do not excuse omitting named paths or shipping a **Rejected** strategy.
3. **Tests — deferred:** When a row needs a later piece or **Exact yet? = No**, record in this component’s `gate_test_deferrals.tsv` (`test_id`, `deferred_until_piece_N`, `reason`). **Never** invent Then values for open items. When ready, remove deferral row, add manifest row, test-first.
4. **Open item h:** Production safety-margin number stays Exact yet? = No until measured (R99). Fixture margins only. Schema is Exact (N rows). Modules still ship.
5. **Anti-cheat:** Trivial assertions, invented test IDs, skipping module specs, or shipping a Rejected algorithm shape to get green are failures. Expectations come from **Spec or Swaraj lock**.
6. **Mid-module mechanism audit (hard wait):** After each law module or named algorithm (book formula, ring UPDATE, pause rule C, Wait 2 paths, envelope pass-through, map_provider_errors), run a read-only mechanism audit before the next module. End-of-piece gate green does not replace this.

**Gate runs on the laptop** for this Spec (local gate command below), not on a build server unless Swaraj later locks otherwise.

---

## Law, choreography, and where to read

| Need | Read |
|------|------|
| Rules, module specs, Exact tests, open items | `low_level_spec.md` (same folder) |
| Piece order, gate commands, human checkpoint | **This file** |
| Factory method | `knowledge_base/software_factory_with_coding_agents.md` — Stage 3 |
| Implement skill | `knowledge_base/skills/implement-spec-piece/SKILL.md` or `/code` |

---

## How to invoke

### `/code` (default)

```text
/code
Implement shared language-model allowance Spec 01 piece [N] only.
Law: knowledge_base/implementation_specs/shared_language_model_allowance/spec_01_send_times_and_saved_steps/low_level_spec.md
Pieces: knowledge_base/implementation_specs/shared_language_model_allowance/spec_01_send_times_and_saved_steps/implementation_pieces.md
```

If the piece number is missing, **stop** and ask which piece (1–3).

### Briefing first (recommended for a fresh chat)

Use root `consultation_prompt_template.md` / `implementation_prompt_template.md` with the law and pieces paths above. Briefing only — no product edits until Swaraj says go.

**One `/code` or one focused chat = one piece**, unless Swaraj names two pieces explicitly.

---

## Build order

| Order | Piece | What it is (product words) | Rule families (orientation only) | **Done (= § below)** |
|------:|------|----------------------------|----------------------------------|----------------------|
| 1 | Send-time counter | Durable Object class: N slots, book formula, ring UPDATE, output gate, limits read | R82–R100; also R4, R20, R21, R35, R39 | [Piece 1](#piece-1--send-time-counter) |
| 2 | Gateway worker | One Worker: allow-list, open counter by name, pause rule C, budgets, shared envelope emit | R64–R81; envelope/call-graph rows owned here | [Piece 2](#piece-2--gateway-worker) |
| 3 | Ask-the-model | Shared import: ask + continue, Wait 2, after-reply cloud work, transports, error map | R41–R63, R101–R113; multi-allowance + Wait 2 seam rows | [Piece 3](#piece-3--ask-the-model) |

**Prerequisite:** Piece N assumes pieces `1 … N−1` are at their checkpoints (machine gate green for each).

---

## Per-piece checkpoint (agent + human)

For **piece N**:

1. **Read** — `low_level_spec.md`: **Words used here**; folder mechanism + files + module law for paths you touch; Exact rows this piece owns; open items; this file’s piece §.
2. **Test-ready-first** — For each **ready** test ID in the piece §: write or extend gate tests; gate must fail before product code for that ID. For **deferred** IDs, record deferral; do not invent **Then** values.
3. **Implement modules** — All module paths for this piece per law. Prefer one ready test → code → green before the next. Mid-module mechanism audit after each named algorithm.
4. **Run gate** — Exact commands from **Gate / machine** for piece N.
5. **Human sees** — **You see** for piece N.
6. **Stop** — Report; wait for Swaraj before N+1.

---

## Gate command by piece

This Spec has no workbench gate. Piece 1 **creates** the local entry; later pieces grow what it runs.

| Pieces | Command (from repository root) | Notes |
|--------|-------------------------------|--------|
| **1** | `npm run allowance-gate` | Create this script in piece 1 if missing. Minimum: TypeScript check for `send_time_counter` + Exact tests this piece owns (Vitest or equivalent). |
| **2** | `npm run allowance-gate` | Same entry; must also run Exact tests piece 2 owns (gateway + envelope with stub/fixture counter). |
| **3** | `npm run allowance-gate` | Full Spec 01 gate for all Exact yet? = Yes rows that are not deferred open items; include ask_the_model + end-to-end paths. |

Manifest / deferral files for this component live beside the gate tests (path chosen in piece 1 briefing; document in the piece 1 report). Use `gate_test_manifest.tsv` (ready IDs) and `gate_test_deferrals.tsv` (deferred IDs) — same discipline as workbench, adapted to this component.

---

## Locked Exact IDs — ownership

From **Exact tests** in `low_level_spec.md` (**Exact yet? = Yes** only unless noted). Do not add other IDs without Spec or conversation lock.

| Piece | Owns (ready when that piece runs) |
|------:|-----------------------------------|
| **1** | R4, R20, R21, R35, R39, R82-a, R82-b, R83, R84-a, R84-b, R84-c, R85, R86-a, R86-b, R86-c, R87, R88-a, R88-b, R89-a, R89-b, R90, R91, R92, R93, R94-a, R94-b, R94-c, R95-a, R95-b, R95-c, R96-a, R96-b, R97, R98, R100-a, R100-b |
| **2** | R2-a, R2-b, R3, R8, R11, R18, R19, R28-b, R29, R30, R31, R32-a, R32-b, R34-a, R34-b, R36, R38, R40, R64, R65, R66, R67-a, R67-b, R67-c, R68, R69-a, R69-b, R70-a, R70-b, R70-c, R71-a, R71-b, R73, R74-a, R74-b, R74-c, R74-d, R75-a, R75-b, R76, R77, R78-a, R78-b, R79, R80, R81 |
| **3** | R1, R5, R6-a, R6-b, R7, R9, R10, R12, R13, R14, R15-a, R15-b, R16, R17, R22, R23-a, R23-b, R24, R25, R26, R27, R28-a, R33, R37, R41, R42, R43, R44, R45, R46, R47, R48, R49, R50, R51, R52, R53, R54, R55, R56, R57, R58, R59, R60, R61, R62, R63, R72, R101, R102, R103, R104, R105, R106, R107, R108, R109, R110, R111, R112, R113, R114, R115-a, R115-b, R116 |

**Exact yet? = No (never invent Then):** R99 (open item **h** — production safety-margin number until measured). Schema is Exact: N rows (R100-b).

---

## Test readiness and deferrals (summary)

| Test ID | Readiness | Notes |
|---------|-----------|--------|
| Piece 1 owned IDs above | **Ready in piece 1** | Counter unit / DO harness; fixture margin only; N-row schema Exact |
| Piece 2 owned IDs above | **Ready in piece 2** | May use piece 1 counter or a fixture double that obeys book envelope |
| Piece 3 owned IDs above | **Ready in piece 3** | Needs gateway binding (piece 2) + counter (piece 1); ask/continue Exact |
| R99 | **Deferred open** | Exact yet? = No — track in deferrals; do not fake production margin Then |

Cross-piece: IDs listed under a later piece are **Deferred → that piece** while earlier pieces run (record in `gate_test_deferrals.tsv`).

---

## Open items mapped to pieces (do not invent)

| Pin | Topic | Usually blocks |
|-----|--------|----------------|
| **h** | Production safety-margin numeric until measured | Faithful production Then (R99); modules and fixture Exact still ship |
| **l** | Simulation-stage live measurements | Not required for piece modules; paper scenes stay in Spec |

---

## Component root (placement)

Law locks **three folder names**: `send_time_counter`, `gateway_worker`, `ask_the_model`. Absolute repository parent path for those folders is **not** locked in the Spec. Piece 1 briefing **states** the parent path chosen (or existing), then implements under it. Do not invent a fourth product folder named `configuration/`.

---

## Per-piece definitions

### Piece 1 — Send-time counter

**Rule families (orientation):** R82–R100; also R4, R20, R21, R35, R39 (counter-side Exact). Full multi-allowance and gateway tables are **not** piece 1 done.

**Law to read:** Words used here; **send_time_counter: mechanism**; **send_time_counter: files**; module law per file; Rejected append-log / SQL-only formula / one-blob; Exact rows this piece owns; open item **h** (R99 only).

**Repo paths:** `{component_root}/send_time_counter/` — files per Spec file table (`book_one_send_time`, `last_n_send_times`, `read_allowance_limits`, DO orchestration / index). Gate script `allowance-gate` + test harness for this folder.

**Spec modules (required this piece):** Entire `send_time_counter` folder per Spec module law. Book formula pure function; fixed-N ring UPDATE on **N rows**; output gate; limits fail closed; N-resize pad 0 / keep newest.

**Test readiness:**

- **Ready now:** R4, R20, R21, R35, R39, R82-a, R82-b, R83, R84-a, R84-b, R84-c, R85, R86-a, R86-b, R86-c, R87, R88-a, R88-b, R89-a, R89-b, R90, R91, R92, R93, R94-a, R94-b, R94-c, R95-a, R95-b, R95-c, R96-a, R96-b, R97, R98, R100-a, R100-b
- **Deferred open:** R99
- **Deferred → piece 2 / 3:** All Exact IDs owned by pieces 2–3 (see ownership table)

**Gate / machine:**

- `npm run allowance-gate` from repository root (create if missing).
- Every **Ready now** ID for piece 1 green; flip check available for at least one mechanism Exact (prefer R86-* or R87).
- Mid-module mechanism audits PASS for book formula, ring UPDATE, N-row schema, output gate, N-resize, Rejected append-log / one-blob.

**You see:**

- `send_time_counter` folder exists with Spec file responsibilities.
- Quiet counter returns delay 0 for a quiet burst of N (fixture).
- Save-fail yields no ok timing triple.
- Store uses N rows `(slot_index, send_time_ms)`.
- Gate entry `allowance-gate` runs and exits 0 for this piece’s scope.

**Golden / Visual:** none for this piece.

**Not in scope:** `gateway_worker` product code; `ask_the_model` product code; production margin number.

**Blocks piece 1 “done”:** none for modules; open **h** blocks only production margin Then.

**/goal paste:** Spec 01 piece 1 only — send_time_counter modules + piece 1 Exact IDs green under `npm run allowance-gate`; stop before piece 2.

---

### Piece 2 — Gateway worker

**Rule families (orientation):** R64–R81; shared envelope emit and gateway-side call-graph Exact. ask_the_model Wait 2 is **not** piece 2 done.

**Law to read:** **gateway_worker: mechanism**; **gateway_worker: files**; pause rule C table; classify; budgets 12 / 20 s; Cross-folder contracts (envelope + save-fail → retryable); Exact rows this piece owns.

**Repo paths:** `{component_root}/gateway_worker/` — five files per Spec (`index`, `allowed_allowance_names`, `ask_send_time_counter`, `classify_counter_fault`, `pause_with_spread`). Wrangler / Durable Object binding to send-time counter class.

**Spec modules (required this piece):** Entire `gateway_worker` folder. Allow-list before DO open; absorb overloaded/retryable; pause C; fresh stub; emit shared envelope; never leak overloaded.

**Test readiness:**

- **Ready now:** R2-a, R2-b, R3, R8, R11, R18, R19, R28-b, R29, R30, R31, R32-a, R32-b, R34-a, R34-b, R36, R38, R40, R64, R65, R66, R67-a, R67-b, R67-c, R68, R69-a, R69-b, R70-a, R70-b, R70-c, R71-a, R71-b, R73, R74-a, R74-b, R74-c, R74-d, R75-a, R75-b, R76, R77, R78-a, R78-b, R79, R80, R81
- **Integration:** Book path may use piece 1 counter instance or a fixture double that returns Spec ok / no-ok-body / overloaded / retryable shapes
- **Deferred → piece 3:** R72 (thin ask_the_model client) and all piece 3 IDs

**Gate / machine:**

- `npm run allowance-gate` includes piece 1 + piece 2 Exact IDs.
- Mid-module mechanism audits PASS for pause C, classify precedence, budgets, Rejected stampede/floor-0/absorb-in-ATM.

**You see:**

- Five gateway files with Spec responsibilities.
- Unknown name → `refused_name` with zero counter book calls.
- Overloaded absorbed; outward envelope never uses overloaded kind.
- After budgets → `lasting_fault`.

**Golden / Visual:** none.

**Not in scope:** ask_the_model ask/continue / Wait 2 / transports; provider calls from gateway.

**Blocks piece 2 “done”:** piece 1 not at checkpoint.

**/goal paste:** Spec 01 piece 2 only — gateway_worker modules + piece 2 Exact IDs green; stop before piece 3.

---

### Piece 3 — Ask-the-model

**Rule families (orientation):** R41–R63; R101–R116; multi-allowance / who-writes / Wait 2 window Exact that need the shared import.

**Law to read:** **ask_the_model: mechanism**; **ask_the_model: files**; ask/continue paths; Cross-folder contracts (window from send_time + margin; kill refuse-sends); Exact rows this piece owns; open **h** / **l** only as deferrals.

**Repo paths:** `{component_root}/ask_the_model/` — files per Spec (`ask`, `continue`, gateway client, hold_wait, `run_provider_after_reply`, profiles, conversation, settings, transports, map_provider_errors, index). Caller fixture with service binding to gateway for integration Exact.

**Spec modules (required this piece):** Entire `ask_the_model` folder. Public `ask` + `continue`; every book writes a row; after-reply cloud work; sending before call; caps 20/16; 120 s limit; kill refuse-sends; map_provider_errors; serial due rows; thin gateway client (R72).

**Test readiness:**

- **Ready now:** R1, R5, R6-a, R6-b, R7, R9, R10, R12, R13, R14, R15-a, R15-b, R16, R17, R22, R23-a, R23-b, R24, R25, R26, R27, R28-a, R33, R37, R41–R63, R72, R101–R113, R114, R115-a, R115-b, R116
- **Deferred open:** R99 only
- **Not blocking modules:** open **l** (simulation live measure)

**Gate / machine:**

- `npm run allowance-gate` green for all Exact yet? = Yes rows in Spec 01 except deferred-open R99.
- Mid-module mechanism audits PASS for ask/continue, Wait 2 early/inside/late wake, alarm re-point **minimum** earliest remaining due (Rejected: max-with-later-due), not_ready continue, fail_kind park, after-reply scheduling, sending-before-call, double-send guards, map_provider_errors, Rejected invoke-returns-answer / delay-0-no-row / permission-only / LangChain / early-send.

**You see:**

- Step calls `ask` then `continue`; ask returns no model answer; every successful book writes a row (delay 0 → sending).
- Delay > 0 uses waiting + alarm with gateway send_time + margin; after-reply cloud work on every provider path.
- Early wake does not send; inside wake sends; late wake books again under cap 20; continue on waiting/sending returns not_ready; outstanding cap 16.
- End-to-end: two allowances do not share one counter line (R1 / R7 with real gateway + counters).

**Golden / Visual:** none for this Spec piece (no screen law).

**Not in scope:** Locking open item **h** production margin number; simulation live measure (**l**); caller situation-product logic beyond neighbour contracts named in Exact.

**Blocks piece 3 “done”:** pieces 1 and 2 not at checkpoint; open **h** does not block modules or fixture Exact.

**/goal paste:** Spec 01 piece 3 only — ask_the_model modules + remaining Exact yet? = Yes IDs green under `npm run allowance-gate`; stop; no Phase F product invent beyond Spec.

---

## What this choreography will not do

1. Change Spec Exact Then values or reopen Structure / Phase D.
2. Split this Spec into more Spec folders.
3. Treat outcome-only Exact green as enough when a named algorithm or Rejected path is missing.
4. Start piece N+1 inside the same `/code` without Swaraj naming it.
