# Situation Registrar — four stores, versions and notices

**Component:** the Situation Registrar.  
**This Spec:** the four stores and the versions-and-notices path as one Spec. <!-- SR-SPEC-SCOPE -->

This file is law for the coding agent. <!-- feedback_plan_file_is_for_the_coding_agent; feedback_files_requirements_not_history -->

---

## Words used here

- **Tend** is the product. It helps a business handle customer problems on channels such as WhatsApp, Telegram, email, and website chat.
- A **situation** is one business problem Tend is handling for one person, such as Meera’s late parcel. It belongs to exactly one person.
- The **Situation Registrar** keeps each situation’s official history, checks that a write is in the right form (never whether it is wise), keeps the four stores, and tells other parts of Tend when something changed. It decides nothing about the business.
- A **version** is one saved snapshot of a situation after a change. An old version never changes. A correction is a new version. Each version can be read on its own.
- A **notice** is a short internal signal that a new version happened. People never see notices.
- An **arrival** is anything that comes in from outside: a person’s message, or an outside system’s answer. Between situations, an owed arrival is a withdrawal or a return.
- A **Durable Object** is a small Cloudflare program with its own private store. One class can have many objects; each object has its own name and its own data, and answers one request at a time.
- **SQLite** is the small database inside a Durable Object. Each object’s SQLite is its own; no object reads another’s.
- A **transaction** is a group of writes to one store that all land, or none do.
- An **alarm** is a wake-up the Durable Object sets for itself with `setAlarm`, which runs its `alarm()` handler at that time. One alarm exists per object.
- A **tip** is the newest saved state of one situation: its newest version number, its where-the-work-stands, its recent finished keys, and its unfinished owed writes.
- A **pending row** (also **owed write**) is a row saved with a version that says what still must be finished: a hearer still to be told, or a store copy still to be written.
- A **hearer** is a Tend part that is told about a version.
- **Freshness** means a copy is up to date for the part that asks next: a person’s file holds the version before their work ends, and a new number is in the register before the save counts as done.
- **Save-done** is the answer that a save is finished: the version, its waits, and every required copy have landed.
- **Saved, not finished** is the answer that the version is saved but a required copy still is owed. It names the version and what is missing.
- An **idempotency key** is the unique string a writer sends with one write intent. A retry with the same key never appends a second version.
- The **person this situation belongs to** is the one person whose file holds this situation and whose conversation manager hears for it.
- What **caused a version** is recorded separately: a person, an outside system, a time, a rule, or a claim from another situation. An outside system’s event has no causing person.
- An **opened-for situation** is a situation opened for another one: by a tool run, an approval, or a handoff. Its id is worked out from the asking situation and the request id, so a repeat finds the same one.
- A **central situation** is the one situation of an outreach that every person’s own situation in it updates, automatically. It belongs to the person who gave the instruction.
- A **link** is a recorded connection between two situations. It lives in the business register. It never changes either situation’s versions and never wakes a part that acts.
- A **number row** in the register says which situation carries an order or incident number, and where that number came from.
- A **send budget** is the cap on sends between two situations. Its starting value is three sends per pair in 24 hours.
- The **front door program** (a Cloudflare Worker) is the small Cloudflare program that receives each business’s channel webhook.
- The **conversation manager** is one Durable Object per person. It owns that person’s arrivals. It holds intake, its arrival and update loops, and the communication layer. The situation worker is a separate part, outside the conversation manager.
- **Intake** is the conversation manager’s first fixed step: save the arrival, drop a repeat, fix business and sender from what can be checked.
- The **situation worker** reasons about one situation and writes what Tend concludes. One pass is a **run**.
- **Memory and knowledge** hands each reasoning step a **package** (context to use, or an explicit empty answer). It sees the whole business through the register and the links. It does not decide the next business step.
- The **communication layer** checks and sends messages. It sits **inside** the conversation manager.
- The **status-check service** waits on a slow outside system for waits that outlast a run.
- The **owner view** builds the screens the business owner opens.
- The **tool layer** is the only way Tend calls an outside system.
- A **person file** holds one person’s record and that person’s **own** situations, open and closed, each with the version it holds and its current understanding. It holds no other person’s situations.
- An **address entry** says which person owns one phone number or email address.
- The **business register** holds every link, every situation and person ever created, and which situations carry each order or incident number.
- A **wait** is a pause until one named thing happens. Waits that may outlast a run are saved with the situation’s version. A wait on another situation names that situation and the request.
- A **platform rule** is a channel platform’s standing rule that Tend must obey. When such a rule changes, the conversation manager writes one version into each situation that has a step pending on that channel.
- An **owner alert** is a change the owner view may surface at once.
- A **stand-in** is a temporary replacement for a part that does not exist yet. Product code names it as a stand-in, and a named piece replaces it.
- The **gate** is the set of automated checks (`npm run registrar-gate`) that prove this Spec’s Exact rows.
- An **Exact** row is one locked test: Given, When, Then.
- An **open item** (OI) is a point this Spec deliberately leaves unlocked. Module law still holds around it.
- **Bloom** is a made-up shop used in walks and tests. **Bob** is a second made-up shop. **Meera** and **Kabir** are made-up people.

<!-- Words: build_view/situation_registrar.md; build_view/conversation_manager.md; decisions 43–47 -->

---

## What this Spec is for

This Spec is the law for how the Situation Registrar:

1. accepts a write to a situation through one door;
2. saves a new **version**, any **wait rows** that belong with that save, and the **pending rows** (hearer notices and owed writes), **together**;
3. finishes the owed writes to the person file and the business register before it answers save-done;
4. delivers each notice, retries with a real alarm, and makes a second delivery do nothing;
5. keeps the four stores: **Situation** (one object per situation), **Person file** (one per person), **Address entry** (one per address), **Business register** (one per business).

It does not own workbench tooling. It does not judge business merit. It never calls an AI on the save path. It is the one writer of all four stores, and no other part writes them. <!-- decide 43 -->

**Out of scope for this Spec:** the business-wide book-of-waits copy and lookup, which memory and knowledge’s indexer keeps; joining two person records into one; erasure and ageing; the full replay. Address entries in this Spec serve the front door’s lookup and the person-creation owed writes. <!-- later slices keep their own Spec files -->

---

## Structure

Top-level folders under the Situation Registrar component. The four path folders follow the save call chain. The four store folders hold the four classes of the data model, each with its own SQLite. <!-- ST-FOLDER-MAP -->

| Folder | Product job |
|---|---|
| `write_checks/` | Before anything is saved: shape, parts saved together, author, person, state move, and base version — fixed tables only |
| `situation_save/` | Save version + wait rows for this save + pending rows (hearer notices and owed writes) together on the situation’s store |
| `save_path_freshness/` | On this save path: finish the owed writes (person file copy, created row, number row, link row) before save-done |
| `notice_delivery/` | Deliver pending notices, retry with the object’s alarm, second delivery does nothing; uses the hearer table |
| `situation_store/` | The Situation class: one object per situation, one per shop-named id; versions, waits, pending rows, its own person, state |
| `person_file_store/` | The Person file class: one object per person; the person’s record and that person’s own situations |
| `address_entry_store/` | The Address entry class: one object per phone number or email address; which person owns it |
| `business_register_store/` | The Business register class: one object per business; created list, number rows, link rows |
| `shapes/` | Shared runtime shapes, create doors and fixed tables; holds no data |
| `review_evidence/` | The code that records and reads Level A product evidence and Level B builder lines |
| `stop_switches/` | The two stop switches: stop saving; pause notice delivery |
| `neighbour_stand_ins/` | Stand-in programs for neighbours that are not built; each binding into it is listed by the ready-for-a-real-business check as a stand-in with the neighbour that replaces it |

**Named door per folder.** Each top folder's door file (R102).

| Folder | Named door |
|---|---|
| `write_checks/` | `run_write_checks.ts` |
| `situation_save/` | `run_situation_save.ts` |
| `save_path_freshness/` | `run_save_path_freshness.ts` |
| `notice_delivery/` | `run_deliver_pending_notices.ts` |
| `situation_store/` | `situation_store_sqlite.ts` |
| `person_file_store/` | `person_file_store_sqlite.ts` |
| `address_entry_store/` | `address_entry_store_sqlite.ts` |
| `business_register_store/` | `business_register_store_sqlite.ts` |
| `shapes/` | `shapes_door.ts` (re-exports every shared shape and create door) |
| `review_evidence/` | `product_review_recorder.ts` |
| `stop_switches/` | `the_two_stop_switches.ts` |
| `neighbour_stand_ins/` | none; each program is bound, never imported |

**Outer door.** Writers call one door on this situation’s Durable Object: `accept_situation_write`. That door alone chains `write_checks` → `situation_save` → `save_path_freshness` → start of `notice_delivery`. Callers do not stitch the folders themselves. <!-- ST-OUTER-DOOR -->

**Call order for one successful write:** `accept_situation_write` → `write_checks` → `situation_save` → `save_path_freshness` → `notice_delivery`.

**Writer success.** `{ ok: true, outcome: "situation_write_save_done", … }` returns after required save-path freshness has landed. Notice delivery may still run or may retry later. Success does not wait for every hearer to finish.

**Rejected as the top map.** A versions folder versus a notices folder. Store folders in place of the save call chain. Callers stitching the folder doors themselves.

---

## Module specification — `write_checks/`

**Folder Given.** A Tend part (conversation manager, situation worker, or memory and knowledge’s link keeper) has sent a write through its private door. Nothing is saved yet. Refusals use fixed tables only — never whether a step is wise, and never the meaning of a message. The registrar does not refuse a reply that fails to cancel the wait it answers.

**Refuse and early-success rows this folder covers.**

| When | Handled by | Outcome |
|---|---|---|
| Shape wrong | `check_write_shape` | Refuse `shape_wrong` |
| Shape version newer than this code knows | `check_write_shape` | Refuse `unknown_shape_version` |
| This author may not make this kind of change | `check_writer_allowed` | Refuse `author_not_allowed` |
| Something that must be saved together is missing | `check_parts_saved_together` | Refuse `parts_missing` |
| This retry key already finished successfully | `check_idempotency_replay` | Success with existing version; no save |
| This retry key is saved but unfinished | `check_idempotency_replay` | Hand to save-path freshness; no append |
| Same key, different content | `check_idempotency_replay` | Refuse `idempotency_key_reused_with_different_content` |
| The body names a different person than the situation belongs to | `check_person_allowed` | Refuse `person_mismatch` |
| This move between states is not allowed | `check_state_move_allowed` | Refuse `state_move_not_allowed` |
| The save is built on an old version | `check_base_version` | Refuse `built_on_old_version` |
| The base version does not exist | `check_base_version` | Refuse `base_version_missing` |
| A wait to cancel is unknown, or a wait id is reused, or a wait is malformed | `check_parts_saved_together` | Refuse `wait_unknown`, `wait_id_reused`, or `parts_missing` |
| A number is recorded with no source, or an empty one | `check_parts_saved_together` | Refuse `number_source_missing` |
| A link is made with no known reason | `check_parts_saved_together` | Refuse `link_reason_unknown` |
| An opened-for write gives no reason | `check_parts_saved_together` | Refuse `parts_missing` |
| An opened-for write gives a reason that is not “opened for”, “handed on from” or “central” | `check_parts_saved_together` | Refuse `link_reason_unknown` |
| A later version carries another opened-for than the situation’s stored one | `check_parts_saved_together` | Refuse `opened_for_mismatch` |

**Check order inside the runner.** shape → parts → writer → one tip read through the situation store’s only door → idempotency replay → person → state move → base version. First refuse wins; later checks do not run. If idempotency finds a finished key, return success immediately and do not run person, state or base checks and do not append. If it finds an unfinished key, do not append either; finish its owed writes first.

**Where a number entry’s source is checked.** The parts check owns that each number entry has a source: a missing or empty source refuses `number_source_missing` (R12). The shape check owns the source’s type: a non-empty source that is not one of `business_system`, `person_confirmed`, `typed_only` refuses `shape_wrong`, and a missing or empty source is left to the parts check. The refusal reason is what the writer sees, so it says exactly what to fix, and every reason in the reasons table is reachable by some input.

**Functions, not checker classes.** Each check is a plain function: write (and tip snapshot when needed) in, pass or refuse out. The runner is a plain function. No object in this folder keeps “last write” or “last refuse” across calls. Named TypeScript `type` shapes describe the write and the refuse; runtime shape is still checked in code because types disappear when the code runs.

**Rejected in this folder.** One mega-function of all ifs. Strategy plug-ins per change kind (author and partners are fixed tables, not channel-style strategies). Adapter for an outside API. Object factory of checkers. Each check opening storage on its own. A `WriteChecker` class that carries mutable state across calls.

**Patterns (product check).** Pipeline of fixed checks in order (stop at first refuse). State machine with a table inside `check_state_move_allowed`. Repository: only the situation store module reads or writes situation SQLite; this folder’s tip read goes through that door.

**Who may call whom.** Outside the folder, only `run_write_checks` is called (from `accept_situation_write`). Only the runner calls the check functions. Checks never call `situation_save`, `notice_delivery`, or each other. Checks never open SQLite.

**Security (six questions).** Branches touched: application security (shape, extra fields), isolation between businesses, identity of which Tend part is author, AI/agent (no AI call; text is never an order), logging/audit of refuses, hardening (checks cannot write). Actors: Tend writers for one business fixed by the private door settings — not a shop field in the body. Cross-shop failure: a write must not read another business’s tip; the situation id resolves only inside this business’s object. AI-as-attacker: CRM notes never reach these functions as instructions. Kill switch: stop saving at the registrar entry before this folder; unknown shape fails closed. New reach: none.

**Compliance.** One business per object; no shop column. Refuse reason returned to the writer and recorded with its rule id. No erasure or history rewrite here. No AI on this path.

**Negative preparation.** Same new intent twice with a new key must re-check (including base). Same `idempotency_key` after a finished commit returns existing version success — not a second append. Same key after a commit whose owed writes are unfinished finishes those writes first. Never a half-save (this folder never saves). Tip read unavailable → typed fault, no save. After deploy, unknown or old shapes refuse. Never refuse “reply did not cancel wait.” Stale built-on after another writer committed → refuse `built_on_old_version`; nothing saved for that attempt.

### Files

| File | Product job |
|---|---|
| `run_write_checks` | Run checks in order; return refuse, already-saved success, unfinished-key hand-off, or a checked write toward save |
| `check_write_shape` | Required fields present; runtime shape OK; unknown extras refuse |
| `check_parts_saved_together` | Fixed table: change kind → required partner fields; wait and number checks |
| `check_writer_allowed` | Fixed table: author × change kind → allow or deny |
| `check_idempotency_replay` | After tip: finished same key → success with existing version; unfinished → finish owed writes; same key different content → refuse |
| `check_person_allowed` | Fixed rule: a present person must equal the situation’s, or set it when the situation has none |
| `check_state_move_allowed` | Fixed table of allowed moves of where_the_work_stands, using the tip snapshot |
| `check_base_version` | Built-on version equals newest in the tip snapshot; missing base refuses |

### Module specification per file

**`run_write_checks`**

| Topic | Rule |
|---|---|
| Product job | One door for `write_checks/`. |
| Shape | Plain function; takes the write and `author_from_settings` from the private door. |
| Calls | `check_write_shape` → `check_parts_saved_together` → `check_writer_allowed` → tip read via situation store door → `check_idempotency_replay` → `check_person_allowed` → `check_state_move_allowed` → `check_base_version`. |
| On pass | Hands the checked write to `situation_save` (via the outer door). |
| On already saved | Returns success with existing `version_number`; does not append. |
| On saved but unfinished | Hands the version number to the outer door so owed writes finish before any answer. |
| On refuse | Returns refuse with reason kind; nothing is saved. |
| Does not | Save versions, waits, or notices; deliver notices; call AI; judge merit. |
| On failure | Tip read failure → typed fault to the writer; nothing saved. |

**`check_write_shape`**

| Topic | Rule |
|---|---|
| Product job | Refuse when the write’s shape is wrong. |
| Shape | Plain function; lean runtime checks Tend owns. |
| Algorithm | Required fields present; types/shapes match the named write type; unknown extra fields refuse; `causer_person_id` is an unknown extra and refuses `shape_wrong`; `shape_version` accepted only for current and previous; `team`, when present, requires `built_on_version` 0; on the first version at least one of `team` and `belongs_to_person_id` is present. It holds the team rules of R5: a first version with neither `team` nor `belongs_to_person_id` refuses `shape_wrong`, and a later version carrying `team` refuses `shape_wrong`. A number entry’s source, when it is not empty, is one of `business_system`, `person_confirmed`, `typed_only`, else `shape_wrong`; a missing or empty source is left to the parts check. |
| Does not | Author table; version race; state moves. |
| On failure | Refuse `shape_wrong` or `unknown_shape_version`. |

**`check_parts_saved_together`**

| Topic | Rule |
|---|---|
| Product job | Refuse when something that must be saved together is missing or malformed. |
| Shape | Plain function. |
| Algorithm | Lookup fixed table: change kind → required partner fields. Check each wait add (id, description, end condition) and each cancel (the wait exists on this situation). Check each number entry has a source: a missing or empty source refuses `number_source_missing`. Check each link has a known reason. Check each opened-for write: its reason is one of “opened for”, “handed on from” and “central” (none refuses `parts_missing`; any other refuses `link_reason_unknown`), the asking situation is listed in this shop’s register, it is not this situation, and the request id matches `^[A-Za-z0-9_.-]{1,64}$`. On a later version, the opened-for fields either repeat the situation’s stored opened-for exactly or are absent; another opened-for refuses `opened_for_mismatch`. |
| Does not | Infer which wait a reply cancels; decide business merit. |
| On failure | Refuse `parts_missing`, `wait_unknown`, `wait_id_reused`, `number_source_missing`, `link_reason_unknown`, `opened_for_situation_unknown`, `opened_for_itself`, `opened_for_mismatch`, or `id_shape_wrong` (a request id of another shape, R19). |

**`check_writer_allowed`**

| Topic | Rule |
|---|---|
| Product job | Refuse when this author may not make this kind of change. |
| Shape | Plain function. |
| Algorithm | First compare the body’s `written_by` with the door settings’ author; a difference refuses `author_not_allowed` (R34). Then lookup fixed table (author × change kind) with the settings’ author. Example: situation worker + completed → deny. `link` and `unlink` are not situation writes. Erasure carry-out is refused on this path. |
| Does not | Read message meaning; decide business merit. |
| On failure | Refuse `author_not_allowed`. |

**`check_idempotency_replay`**

| Topic | Rule |
|---|---|
| Product job | Treat a retry of a finished write as success without appending again, and a retry of an unfinished one as a finish-first hand-off. |
| Shape | Plain function; runs after the tip read. |
| Algorithm | If the tip shows this `idempotency_key` finished, return success with that `version_number`. If it shows the key saved with owed writes unfinished, return the hand-off with that version number. If the key exists with different content, refuse. Otherwise continue. |
| Does not | Compare built-on to newest (that is `check_base_version`); save; deliver. |
| On failure | Miss means continue; store fault surfaces as tip unavailable. |

**`check_person_allowed`**

| Topic | Rule |
|---|---|
| Product job | Refuse a body that names a different person than the situation belongs to. |
| Shape | Plain function; runs after the tip read and idempotency, before the state move. |
| Algorithm | No `belongs_to_person_id` → pass. Tip has none → pass (it sets the person: the first version or the accept). Equal → pass. Else refuse `person_mismatch`. |
| Does not | Compare built-on to newest; save; deliver. |
| On failure | Refuse `person_mismatch`. |

**`check_state_move_allowed`**

| Topic | Rule |
|---|---|
| Product job | Refuse when the move of where_the_work_stands is not allowed. |
| Shape | Plain function. |
| Algorithm | State machine with a table: current value from tip snapshot × proposed value × author → allow or deny. A move out of `completed` requires the `reopened` mark. |
| Does not | Choose completed (the conversation manager decides that upstream); open storage itself. |
| On failure | Refuse `state_move_not_allowed`. |

**`check_base_version`**

| Topic | Rule |
|---|---|
| Product job | Refuse when the write is built on an old or missing version. |
| Shape | Plain function. |
| Algorithm | Compare built-on version to newest in tip snapshot; if newest is newer, refuse; if base does not exist, refuse. |
| Does not | Write the new version; open storage itself. |
| On failure | Refuse `built_on_old_version`, or `base_version_missing`. |

---

## Module specification — `situation_save/`

**Folder Given.** A checked write has passed `write_checks`. This code runs inside one situation’s Durable Object (own private SQLite; one request at a time for this situation). Delivery of notices is not this folder’s job.

**Save order inside one transaction.** Append version N+1 → write wait-row changes for this save → build and write pending rows (acting hearers from the hearer table, and the owed writes: person file copy, created row, number rows, link rows, owed arrivals) → arm the retry wake through `arm_retry_alarm` if any pending row exists → commit. Crash before commit → nothing new. Crash after commit → pending rows exist for retry.

**Functions under the Durable Object.** The Durable Object class owns the SQLite handle and the one-at-a-time line. Save steps are plain functions the object calls. They do not keep “last save” across requests.

**Rejected.** Save the version, then write notices outside the transaction. Writer calls every hearer itself. Rewrite an old version row. Call AI. Write person file or register outside the pending rows. Deliver notices here. Strategy/Adapter plug-ins for this folder. A save class that carries mutable save state across requests.

**Patterns (product check).** Transaction (all or none). Pending rows with the version (outbox). Repository: only the situation store path writes version, wait, and pending-notice tables. Append-only versions.

**Who may call whom.** Outside the folder, only `run_situation_save` (after `write_checks`). Only the runner calls the three writers. Only these functions write version / wait / pending tables. `notice_delivery` reads pending rows later; it does not write versions.

**Security (six questions).** Branches: application security (checked writes only), isolation (this object = one business’s situation), data (append-only history), logging (who / why / when on the version), hardening (no network deliver from here). Actors: Tend writers; shop fixed by which Durable Object runs — not a shop field in the body. Cross-shop: Bloom’s object must not write Bob’s SQLite. AI-as-attacker: no AI in this folder; payload stored as data, not run as instructions. Kill switch: stop saving at the registrar entry or at the runner. New reach: none; new columns need Spec + migration.

**Compliance.** Append-only supports later audit reconstruction. Erasure is not a silent rewrite in this folder. Isolation = per-business objects.

**Negative preparation.** Crash after commit → delivery and owed writes retry from pending rows. Crash before commit → no new version. A second call after a committed save is a new write and must pass checks again (including base). The hearer table names hearers for each change kind. An unknown wait is never created by a cancel. A wait id is never silently replaced.

### Files

| File | Product job |
|---|---|
| `run_situation_save` | Begin transaction; run the three writers; arm the wake; commit or roll back; continue the call chain |
| `append_version_row` | Insert version N+1 only; never update an old version |
| `write_wait_rows_for_this_save` | Apply wait adds/cancels for this save in the same transaction, keeping a closed wait’s description |
| `build_and_write_pending_notice_rows` | From hearer table + typed marks + owed writes, insert pending rows; skip the writer as hearer |

### Module specification per file

**`run_situation_save`**

| Topic | Rule |
|---|---|
| Product job | One door for `situation_save/`. |
| Shape | Plain function called from the situation Durable Object. |
| Calls | Begin transaction → `append_version_row` → `write_wait_rows_for_this_save` → `build_and_write_pending_notice_rows` → arm the retry wake through `arm_retry_alarm` if pending rows exist → commit. |
| On success | Hands off toward `save_path_freshness`, then `notice_delivery`. |
| On failure | Roll back; nothing new lands; typed fault to the writer. |
| Does not | Deliver notices; write store copies; re-run write_checks; call AI. |

**`append_version_row`**

| Topic | Rule |
|---|---|
| Product job | Append the new version so it is readable on its own. |
| Shape | Plain function; writes only inside the open transaction. |
| Algorithm | Insert version N+1 with who wrote it, why, when, what caused it, the person it belongs to, and payload fields the Spec names; never UPDATE an older version row. State is the proposed value, or the tip’s, and never an invented default: a version 1 that proposes no state is saved `running`, because R51 fixes a new situation’s first state; no later version gets a default. |
| Does not | Write waits or notices; deliver. |
| On failure | Abort the transaction (runner rolls back). |

**`write_wait_rows_for_this_save`**

| Topic | Rule |
|---|---|
| Product job | Apply this save’s wait changes with the version. |
| Shape | Plain function; same transaction. |
| Algorithm | Add wait rows the checked write names (including a wait the tool declared); end a cancelled wait by marking it ended, keeping its description, end condition and due time, and naming the ending version. An add with an existing wait id refuses; a cancel of an unknown wait refuses. |
| Does not | Update memory and knowledge’s business-wide waits copy; set alarms for wait due times (the situation worker sets those). |
| On failure | Abort the transaction. |

**`build_and_write_pending_notice_rows`**

| Topic | Rule |
|---|---|
| Product job | Record who must hear this version and which writes are owed, before delivery. |
| Shape | Plain function; same transaction. |
| Algorithm | Insert pending rows into **one** pending table: (1) acting hearers from the change-kind → hearer map and typed marks, plus intake when the situation’s stored opened-for reason is “central” (H9, typed fields only); (2) owed writes — the person-file copy always (when the situation has a person), the created Situation or Person row, the number rows when `numbers_first_recorded` is non-empty, and the link rows made by this save; (3) the owed arrivals this save owes: a withdrawal when it ends a wait on another situation, a return when it ends an asked situation. An owed arrival is an owed write with hearer `situation_store:<destination_situation_id>`, notice kind `withdrawn_arrival` or `return_arrival`, and `from_situation_id` the sender, with the version that owes it. Omit the writer as an acting hearer. A conversation manager row is written only when the situation has a person at the version being saved; the change’s other hearers keep their rows. The accept version (the tip exists, has no person, and this version names one; a first version that already names its person is not an accept) always has one conversation manager row for the person it assigns, whoever wrote it and whatever its change kind, with notice_kind that version’s own change kind; the writer omission does not apply to that row. Hearers are decided as a set before inserting, so H6 and the accept make one row, not two (R85). H1 to H5 and the writer omission are unchanged for every other version. |
| Does not | Send the notice; mark delivered; call hearers’ code; invent a second pending table. |
| On failure | Abort the transaction. |

---

## Module specification — `save_path_freshness/`

**Folder Given.** `situation_save` has committed: version N+1, wait rows, and pending rows exist on the situation store. The four stores are separate Durable Objects. They cannot share one transaction with the situation store.

**Problem this folder prevents.** Meera’s second message one second later must find the situation her first message started (her person file is fresh). When this version first records an order or incident number for this situation, this situation’s id is listed under that number in the register before this save counts as done. Two situations may correctly share one number. Remolding this to “wait for a business-wide queue or index” is forbidden. Lag-and-merge of duplicates is forbidden.

**Scope.** Meeting points on this save path only: the situation’s person file before save-done; the created row; the number rows; the link rows made by this save. An unassigned situation has no person-file copy: its created row carries its team and the unassigned mark. Told-before-send reuses the person-file write on the send path. Full address and person-join law is out of scope.

**Mechanism.** After the situation commit, this folder performs the cross-object writes named by pending rows. Pending rows already saved with the version drive retry if a write fails or the process crashes; `notice_delivery` may also drain leftover rows. “Save done” for the writer waits until required writes have landed; it does not wait for acting-hearer delivery to finish.

**Functions to other Durable Objects.** Person file, address entry, and register are Durable Object classes (each owns its SQLite). This folder’s steps are plain functions that write through those doors. Each copy keeps the highest version it has seen.

**Rejected.** Wait for business-wide queue/index. Lag and merge duplicates. One distributed transaction across situation + person file + register. Designing the full person-join Spec here. Calling AI. Delivering worker/memory hearer notices here (that is `notice_delivery/`).

**Patterns (product check).** Fresh for the asker (person file / told-before-send / new number). Pending row + retry across objects. Repository doors on person file, address entry, and register. Highest version wins.

**Who may call whom.** Registrar write path calls `run_save_path_freshness` after situation commit. Send path may call `write_version_into_person_file` for told-before-send. Only these functions perform these meeting-point writes. They do not open situation version tables for append.

**Security (six questions).** Branches: isolation, application security (only after checked save), data privacy (person-scoped file), hardening. Actors: same business binding; person id and numbers from the checked write. Cross-shop: must not write Bloom’s version into Bob’s person file or register. AI-as-attacker: no AI here. Kill switch: stop the write path before freshness, or pause these writers. New reach: only existing Tend store objects.

**Compliance.** Supports “person sees what they did”; register supports find-by-number without full scan. Erasure of person file / register is not invented here.

**Negative preparation.** Person file succeeds and register fails → the number row stays owed; save is not done until it lands. Crash after situation commit → pending rows remain; retry. Second application of the same row → no-op if already applied. Late version 6 after 7 → 7 stays. Must not wait on business index or meaning vectors.

### Files

| File | Product job |
|---|---|
| `run_save_path_freshness` | After situation commit: finish owed writes; answer save-done only when they land |
| `write_version_into_person_file` | Write this version into the situation’s person file (save path; told-before-send on send path) |
| `write_new_number_into_register` | When this version first records a number, write the register row before save counts as done |
| `write_created_row_into_register` | Write the created Situation or Person row before save counts as done |
| `write_link_rows_into_register` | Write the links made during this save, one row per pair and reason |

### Module specification per file

**`run_save_path_freshness`**

| Topic | Rule |
|---|---|
| Product job | One door for save-path freshness after situation commit. |
| Shape | Plain function. |
| Calls | Load this version’s pending rows → write the person file → write the register rows (created, numbers, links) → mark each landed → if all landed, allow save-done; otherwise answer saved-not-finished and arm the wake → then continue toward `notice_delivery`. |
| On failure | Retry from pending rows until required writes land; do not report save-done while they are missing. |
| Does not | Append situation versions; deliver worker/memory notices; wait on business index; call AI. |

**`write_version_into_person_file`**

| Topic | Rule |
|---|---|
| Product job | Put this version into the person’s file so their next question or a told-before-send check can see it. |
| Shape | Plain function; writes through the person-file Durable Object door. |
| Algorithm | Write the copy row for this situation: version held, kind, status, last movement, numbers, waits, questions asked of this person, current understanding, closed or open. The current understanding in the copy is the situation’s stored current understanding. When an unassigned situation is first accepted, the accept version writes a copy carrying the situation’s current understanding. The copy keeps the highest version it has seen; an older version arriving late changes nothing. Second write of the same version is harmless. |
| Does not | Write any other person’s file; open register tables. |
| On failure | Leave pending; runner retries. |

**`write_new_number_into_register`**

| Topic | Rule |
|---|---|
| Product job | List this situation under each order or incident number this version first records for it, before this save counts as done. |
| Shape | Plain function; writes through the business-register Durable Object door. |
| Algorithm | For each entry in `numbers_first_recorded`: ensure this situation’s row under that number exists with the number’s source; create the number’s bucket if needed; if the number already lists other situations, **append** this situation. If this situation is already listed under that number from an earlier version, do not block. “Do not block” never means skip appending when this version first records the number for this situation. When a number row exists with a weaker source and this save carries a better one, raise the row’s source and tell memory and knowledge; add no version and wake nobody. Record the raise on the row (by whom, when). Write no pending hearer row for it and invoke no hearer. |
| Does not | Own full register APIs; update business index; hold back a better source; decide who may be told about the number; merge situations or person ids. |
| On failure | Leave pending; runner retries; save not done while a required first-time number write is missing. |

**`write_created_row_into_register`**

| Topic | Rule |
|---|---|
| Product job | Record a newly created situation or person in the register’s created list before the creating save counts as done. |
| Shape | Plain function through the register door. |
| Algorithm | One row per object: kind, id, created time. An unassigned situation’s row carries its team and the unassigned mark. A second write is harmless. |
| On failure | Leave pending; retry. |

**`write_link_rows_into_register`**

| Topic | Rule |
|---|---|
| Product job | Write the links made during this save (a tool call opening a situation, a handoff, an approval) with the save. |
| Shape | Plain function through the register door. |
| Algorithm | One row per pair and reason: both situations, reason, signal, who made it, when. A second write of the same pair and reason is harmless. |
| Does not | Wake an acting part; change either situation’s versions. |
| On failure | Leave pending; retry. |

---

## Module specification — `notice_delivery/`

**Folder Given.** Pending rows exist on this situation’s store after `situation_save` committed. Required save-path writes have landed, or they remain as pending rows retried here. Acting hearers were fixed when rows were built from the hearer table; delivery does not re-judge. Answered-from-holds rows name memory and knowledge only — not the situation worker.

**Problem this folder prevents.** A saved version with no part reacting (lost notice after crash). A retried notice applied twice as if new (second copy must change nothing).

**Scope.** Drain pending rows: deliver, retry until done, second delivery harmless. Does not append versions, run write_checks, or send customer channel messages.

**Words.** **At least once** means keep trying until success; duplicates may occur. **Second copy does nothing** means the hearer ignores a notice already applied and/or the row is marked delivered. A **delivery-retry alarm** wakes this situation Durable Object to finish undelivered rows. It is not a wait **time signal** (those are set by the situation worker for due times).

**Mechanism.** The object’s own alarm drives delivery and retries. After commit (and after freshness), the write path calls `arm_retry_alarm` for the current time and returns; it never runs the drain inside the writer’s request. The alarm’s run loads undelivered rows → delivers each to its hearer → marks delivered on success → on failure leaves pending and counts the try → if any remain, `arm_retry_alarm` keeps the next-try time in a row and sets the alarm. When the alarm runs, the object drains again and re-arms from its stored schedule. The schedule is the object’s own because Cloudflare’s automatic alarm retries are limited. `arm_retry_alarm` is the only function that calls `setAlarm`.

**Rejected.** Exactly-once network. Writer broadcasts to hearers. A separate Spec owns delivery. Queue required on day one. Conflating wait time-signals with delivery-retry alarms. Re-deciding the hearer table at deliver time. A Set standing in for the alarm.

**Patterns (product check).** At-least-once delivery with idempotent hearer. Outbox drain (pending → deliver → mark). Durable Object alarm for retry, re-armed from stored rows.

**Who may call whom.** Registrar write path after freshness, or this object’s alarm handler, calls `run_deliver_pending_notices`. Notice delivery marks what it delivers; the save path marks an owed row only after that row’s own write answered that it landed, and never marks a row nobody was asked to write; nobody else marks notice rows delivered. Does not append versions; does not call AI; does not set wait time-signals.

**Security (six questions).** Branches: isolation, application security (typed notice payload), overload (retry backoff), logging, hardening. Actors: same-business hearers; situation object binding. Cross-shop: must not deliver Bloom’s notice into Bob’s parts. AI-as-attacker: notice body is typed save fields, not CRM prose as orders. Kill switch: pause delivery; pending rows remain. New reach: only Tend hearer doors already in architecture.

**Compliance.** Supports reliable internal signalling that a change happened. Does not send WhatsApp/email; the communication layer does outbound to people.

**Negative preparation.** Crash after commit before deliver → rows remain; alarm retries. Hearer down → pending; retry; version stays. Second deliver → no-op. Answered-from-holds → must not wake situation worker to reason. A slow or failing hearer never changes the writer’s answer.

**Transport (first day).** Direct invoke to the hearer plus pending rows plus the object’s own alarm with a stored schedule. A platform queue in front of every notice waits for measurement. Delivery never runs before the situation transaction has committed.

### Files

| File | Product job |
|---|---|
| `run_deliver_pending_notices` | Load undelivered rows; deliver each; count tries; mark on success; arm retry if any remain |
| `deliver_one_pending_notice` | Invoke one hearer’s door with situation id, version, kind, and hearer |
| `mark_notice_delivered` | Mark the row done after success (or confirm hearer already applied) |
| `arm_retry_alarm` | Keep the next-try time in a row and set this object’s alarm when undelivered rows remain |

### Module specification per file

**`run_deliver_pending_notices`**

| Topic | Rule |
|---|---|
| Product job | One door that drains pending notices for this situation. |
| Shape | Plain function on the situation Durable Object path. |
| Calls | Load undelivered → `deliver_one_pending_notice` per row, each try waiting at most `the_longest_wait_for_a_hearer_to_answer_one_try` (10 seconds) for the hearer’s answer → count the try → `mark_notice_delivered` on success → `arm_retry_alarm` if any remain. |
| On failure | Leave failed rows pending; arm retry; do not roll back the version. |
| Does not | Rebuild the hearer table; append versions; set wait time-signals. |

**`deliver_one_pending_notice`**

| Topic | Rule |
|---|---|
| Product job | Hand one pending notice to its hearer. |
| Shape | Plain function; the hearer door is asynchronous. |
| Algorithm | Invoke the hearer named on the row with typed payload (situation, version, kind, hearer). Do not invent extra hearers. The notice payload is the four fields of the “Notice payload to a hearer” table; the person is not a payload field, and the central person is never stored in the row. The conversation manager’s door is asked for by the person the saved version belongs to; every other hearer’s door is looked up by the hearer’s name. A conversation manager row whose saved version has no person finds no door: it stays undelivered, its last failure reason says the situation has no person, and it never reaches a shared door. The H9 intake row is the one exception to that door lookup: it goes to the conversation manager door of the central situation’s present person. At every attempt the delivery takes the central situation’s id from the saved situation’s stored opened-for, asks that situation’s object for its present person id through `read_present_person_for_situation`, and asks for that person’s conversation manager door. That read asks for the person id and nothing else; it is fixed delivery code, not a worker, so it is not a look and R13 is not widened. When the central situation has no person, the row stays undelivered and its last failure reason says the central situation has no person; it never reaches a shared door or the saved version’s person. The alarm retries it with R80’s gaps and no limit of tries until the central situation has a person, and then it is delivered once (R23). |
| Does not | Mark delivered itself; call AI; send customer messages. |
| On failure | Return failure to the runner; row stays pending. |

**`mark_notice_delivered`**

| Topic | Rule |
|---|---|
| Product job | Record that this pending row is done so retries stop. |
| Shape | Plain function; writes this situation’s pending rows. |
| Algorithm | Mark delivered after successful deliver; if the hearer reports already-applied, mark delivered too (second copy harmless). A failed mark leaves the row pending. |
| Does not | Delete version history; deliver again. |
| On failure | Typed failure; runner leaves the row for the next alarm. |

**`arm_retry_alarm`**

| Topic | Rule |
|---|---|
| Product job | Ensure undelivered rows get another wake. |
| Shape | Plain function using this Durable Object’s alarm. |
| Algorithm | It is the only function that calls `setAlarm`. If undelivered rows remain, keep the next-try time in a stored row and call `setAlarm` for it with the gap R80 sets; if none remain, clear the row and leave no useless alarm. When `pause_notice_delivery` is on, it calls no `setAlarm`, keeps the stored next-try time, and answers `{ ok: true, armed: false }`. |
| Does not | Set wait due-time signals for people or dates; replace check-in logic. |
| On failure | Surface failure; pending rows and the stored next-try time still exist for a later wake or restart rebuild of the alarm. |

---

## The four stores

Each store is a Durable Object class running Tend’s own code, with its own SQLite and one writer: the Situation Registrar. Each object records its shop at first use and refuses any other. <!-- decisions 43–47 -->

### Situation store (`situation_store/`) — one object per situation

**Truth.** Everything about one situation.

| Field | Meaning |
|---|---|
| `shop`, `situation_id` | Kept once in the object’s one-row “belongs to” table, written at first use: the business, and this situation’s id. The object’s name is `<shop>:<situation_id>`; a request from another shop is refused. |
| `belongs_to_person_id` | The one person it belongs to, or empty while unassigned. Set once; never changed in this Spec. |
| `team` | The team that owns it while unassigned, or empty. Written from the first version; never changed in this Spec. |
| `why_it_opened` | A message, a request, an event, or a time. |
| `opened_for_another_situation` | When opened for one: reason (“opened for”, “handed on from” or “central”), asking situation and version, request id, question, what may be shown, deadline, part asked (inform, approve, do the work, and so on). The writer that opens the situation gives it in version 1; the registrar never guesses it. It is fixed at version 1: a later write cannot change it, and a later write that repeats the same opened-for is not a change and is not refused. |
| `versions` | Every version row (below). |
| `where_the_work_stands` | `running`, `waiting`, `blocked`, or `completed`. |
| `outcome` | How it ended, when completed. |
| `reopened_mark` | Present when it leaves `completed`. |
| `pinned_policy_version`, `pinned_procedure` | The rules it keeps following. |
| `current_understanding` | Two to five sentences: what the problem is. Never its status or waits. |
| `waits` | Open and ended wait rows (below). |
| `notices_and_writes_owed` | Pending rows (below). |
| `next_delivery_try_time` | When the alarm must next run, kept in a row. |
| `sends_between_situations` | The send budget’s rows: one per send attempt from another situation into this one, with the sending situation, the time, and whether it counted or was refused. |
| `product_evidence_points` | Level A rows: each check outcome, each refusal with its rule id, each notice delivery status, each owed write landing; erased with the situation. |

**Who writes it:** the registrar, on the checked save and on the finish of owed writes. **Who reads it:** the situation’s own worker, its person’s conversation manager, memory and knowledge, the communication layer, the owner view, the tool layer, the status-check service. **Failure:** a save keeps all of its change or none. **Retry:** the same key never makes a second version. **Restart:** it continues from its newest version. **Two writers:** the second is refused and reads again.

### Person file store (`person_file_store/`) — one object per person

**Truth:** the person’s record. **Copy:** that person’s own situations.

| Field | Truth or copy | Meaning |
|---|---|---|
| `shop`, `person_id` | truth | In the one-row “belongs to” table, written at first use: the business, and this person. Object name `<shop>:person:<person_id>`. |
| `name`, `language`, `preferences` | truth | From the record. |
| `relationship` | truth | Starts “unknown”, set from evidence. |
| `addresses` | copy | The addresses that point here; so an erasure can find them all. |
| `per_situation[]` | copy | One row per situation this person belongs to, open or closed: situation id, version held, kind of last change, status, last movement time, numbers, waits, questions asked of this person, current understanding (the situation’s stored value). |
| `version_held` | copy | The highest version this file has taken in for each situation. |

**Who writes it:** the registrar only, through `write_version_into_person_file`. **Who reads it:** memory and knowledge at every message; the communication layer’s send check. **Failure:** the save is not done; the row stays owed. **Retry and restart:** the owed row is on disk and repeated until it lands. **Two writers:** two situations write separate rows, one line at a time. A late older version never lowers a held version.

### Address entry store (`address_entry_store/`) — one object per address

| Field | Meaning |
|---|---|
| `shop`, `address` | In the one-row “belongs to” table, written at first use: the business, and this phone number or email as it came. Object name `<shop>:address:<address>`. |
| `person_id` | Who owns it. |
| `since_when` | When it was bound. |
| `previous_owner_person_id` | So an old message is not credited to a new owner. |

**Who writes it:** the registrar, on intake’s request. **Who reads it:** the front door at every inbound message. **Failure:** the message is held at the door. **Retry and restart:** creating the person file and the register’s created row is saved as owed and finished later. **Two first messages at once:** one person, because one object handles one line.

### Business register store (`business_register_store/`) — one object per business

| Field | Meaning |
|---|---|
| `shop` | The business, in the one-row “belongs to” table written at first use. Object name `<shop>:register`. |
| `created` | Every situation and person ever created: kind, id, created time. An unassigned situation’s row carries its team and the unassigned mark. A created situation row carries `opened_for_situation_id` (empty when it is not opened for another) and `open` (true at creation; false written by a completed save; true again by a reopened save). |
| `numbers` | Number rows: number kind, number, situation id, source (`business_system`, `person_confirmed`, `typed_only`), who raised the source and when, marked wrong or not, by whom and when. |
| `links` | Link rows: both situations, reason, signal, made by, made at, removed by, removed at, removal reason. |
| `stop_switch_state` | One row per switch and scope: `stop_switch_state(switch_name, scope, is_on, thrown_by_person_id, thrown_by_role, second_person_id, thrown_at)`. Scope is `one_business` or `all_businesses`; the effective state is on when either scope’s row is on. |
| `stop_switch_use_log` | Every throw: `stop_switch_use_log(use_number, switch_name, scope, turned_on, thrown_by_person_id, thrown_by_role, second_person_id, thrown_at)`. |

**Who writes it:** the registrar, through its register door (the save path’s owed rows, and memory and knowledge’s link requests). **Who reads it:** the situation worker through memory and knowledge; the erasure; any rebuild. **Failure, retry, restart:** as the person file. **Two writers:** both situations are listed under a number, and each can see the other.

### Create rules

Each data-holding class has one create door: `create_situation_store_object` makes `<shop>:<situation_id>`; `create_person_file_store_object` makes `<shop>:person:<person_id>`; `create_address_entry_store_object` makes `<shop>:address:<address>`; `create_business_register_store_object` makes `<shop>:register`. The class names are `SituationStoreDurableObject`, `PersonFileStoreDurableObject`, `AddressEntryStoreDurableObject`, `BusinessRegisterStoreDurableObject`. A name or constructor not made by the door is refused `id_shape_wrong`. <!-- decide 5 -->

---

## The save as one flow

One save, from the door to the answer. It covers failure, restart, a quiet pause, and two writers at once.

1. **The private door.** The calling program’s settings name the shop and the author. The message body never does. The Situation object is reached by `<shop>:<situation_id>`. The object compares its own name with the id in the message and refuses a mismatch (`object_name_is_not_this_shops`, `id_shape_wrong`).
2. **The body is read.** Broken JSON or a null body returns `shape_wrong` with a rule id, never an HTTP 500.
3. **The checks run.** shape → parts → author → tip read → idempotency → person → state → base. First refuse wins.
4. **The retry key is settled.** Finished before: answer with the same version. Saved but unfinished: go to step 6. Same key with different content: refuse. New key: continue.
5. **One uninterrupted step.** Begin transaction → append version N+1 → apply waits → insert pending rows (hearer notices + owed writes) → arm the retry wake through `arm_retry_alarm` → commit. Nothing waits between the tip read and the commit, so a second writer’s base is stale and it is refused and reads again.
6. **The owed writes finish.** Write the person file copy, the created row, the number rows, the link rows. An unassigned situation has no person file copy; its created row carries its team and the unassigned mark. Each copy keeps the highest version. Then answer.

- **Failure before the commit:** nothing exists. The answer says nothing is saved, with the reason, and the writer may repeat the same request with the same key.
- **Failure after the commit:** the version is saved. The answer is **saved, not finished**, naming the version and what is missing. The owed rows stay on disk and the alarm continues.
- **Retry:** the same key finishes the missing writes first, then answers.
- **Restart or quiet pause:** everything is on disk, and the alarm wakes the object from its stored next-try time.
- **Two writers:** one commits; the other is refused `built_on_old_version` and reads again.
- **Two situations recording the same number in the same second:** the register keeps both.

---

## How versions and notices sit in the product

### The problem

When Meera texts Bloom on WhatsApp, Tend must know which business and which person, understand what she asked, and then either reply without opening work, answer from what Tend already holds, or open or attach a situation and wake the part that reasons. Intake and the situation worker never call each other. The registrar’s notice table is the change link.

### Parts and containment

The conversation manager holds intake, its arrival and update loops, and the communication layer. The situation worker is a separate part, outside the conversation manager. Communication does not contain the conversation manager. The Situation Registrar is a separate part: every situation write passes through it, and it keeps the four stores.

```mermaid
flowchart TB
  subgraph Business["One business — Bloom"]
    Door["Front door program\n(a Cloudflare Worker;\nwebhook per business)"]
    Reg["Situation Registrar\n(versions, waits with save,\nnotices, person file,\naddress entry, register)"]
    subgraph CM["Conversation manager — one per person"]
      Intake["Intake"]
      Loops["Arrival and update loops"]
      Comm["Communication layer"]
    end
    SW["Situation worker\n(separate part)"]
    MK["Memory and knowledge"]
    SCS["Status-check service"]
    OV["Owner view"]
    Tools["Tool layer"]
  end
  Door --> Reg
  Door --> CM
  Intake --> Reg
  SW --> Reg
  Reg -->|"notice when work needed"| SW
  Reg -->|"notice almost always"| MK
  Reg -->|"consent / related"| Comm
  Reg -->|"outside-system wait"| SCS
  Reg -->|"alert kinds"| OV
  CM --> MK
  CM --> Comm
  SW --> Tools
  Comm --> Tools
```

### Given before an arrival runs

- Each business has its own stores. There is no shop column on shared rows.
- The channel address either already points to a person, or intake creates one person for that address once.
- One front door program (a Cloudflare Worker) per business receives the channel platform’s HTTPS webhook.
- One conversation manager object per person owns that person’s arrival line.
- Memory and knowledge can return a package for understanding.
- The registrar accepts a write only when form, parts, author, and base version pass fixed checks.

### SEQUENCE DIAGRAM — one WhatsApp arrival

This is a sequence diagram: who talks to whom, in order. It is not the full lifecycle of a situation.

```mermaid
sequenceDiagram
  participant Meera
  participant Platform as Channel platform
  participant Door as Front door program per business
  participant Reg as Situation Registrar
  participant CM as Conversation manager for that person
  participant MK as Memory and knowledge
  participant SW as Situation worker
  participant Comm as Communication layer inside CM
  Note over CM,Comm: Conversation manager holds intake, its loops, and communication layer; situation worker is separate
  Meera->>Platform: writes a message
  Platform->>Door: webhook request
  Door->>Reg: look up channel address to person
  alt address unknown
    Note over Door,Reg: intake path makes one new person for this address once
  end
  Door->>CM: hand off arrival for that person
  CM->>CM: intake saves arrival drops repeat
  CM->>MK: ask for package
  MK->>CM: package including this person's own situations from their file
  CM->>CM: understand arrival then fixed code chooses ending
  alt not about the business e.g. hi or capital of India
    CM->>CM: reply decision no situation
    CM->>Comm: send reply
    Comm->>Platform: outbound on that channel
  else Tend already holds the answer e.g. status of a known complaint
    CM->>Reg: place arrival on that situation marked answered from what Tend holds
    Note over Reg,SW: notice table does NOT wake situation worker to reason
    Reg->>MK: notice so copies can catch up
    CM->>CM: reply decision tell now
    CM->>Comm: send update
    Comm->>Platform: outbound
  else business work that needs a situation
    CM->>Reg: attach or open situation save version
    Reg->>SW: notice wakes situation worker
    Note over SW: reasons later may ask tools write more versions
  end
```

### Three endings, as product rules

**Ending A — not about the business.** No situation version is written. The reply decision runs. Communication sends. Memory and knowledge does not learn from a non-business arrival as situation work.

**Ending B — answered from what Tend holds.** The conversation manager places the arrival on the matching situation, marked answered from what Tend holds. The registrar saves that version with its pending rows. Memory and knowledge hears so copies catch up. The situation worker is **not** woken to reason. The person is told now through communication.

**Ending C — business work that needs a situation.** The conversation manager attaches or opens a situation. The registrar saves the version with wait rows that belong with that save and with pending rows. The notice wakes the situation worker. The worker may later write more versions through the same door.

### Critical order on every situation save

1. A writer calls `accept_situation_write` with a write that names the version it was built on, who wrote it, why, what caused it, and an `idempotency_key`.
2. The registrar checks form, parts, author, tip, same-key replay, state move, and base version. A finished same key returns existing-version success. A newer tip than built-on means refuse `built_on_old_version`; the writer must re-read and retry with a new key.
3. The registrar saves **together:** version N+1, that situation’s wait changes for this save, and pending rows (hearer-table acting hearers plus owed writes).
4. The owed writes finish: the situation’s person file holds that version; each first-recorded number lists this situation under that number in the business register; the created row and the link rows are written. Writer success returns after these. The answer is saved-not-finished when any is missing.
5. Each notice is delivered; the registrar retries with its own alarm until delivered. A second delivery changes nothing. Crash after commit leaves pending rows for the alarm or restart.
6. A moment later, memory and knowledge’s indexer updates business-wide copies. Nothing decides on those copies alone when exact truth is required; exact work reads the situation the notice names.

```text
writer ──▶ write, built on version N
              │
              ├── wrong form, wrong author, or newer version? ──▶ refused
              ▼
           saved together: version N+1, its waits, its owed writes, its notices
              │
              ├──▶ before save-done: person file; created row; number rows; link rows
              ├──▶ each notice delivered; retry with the object's alarm; second copy no-op
              └──▶ a moment later: indexer updates business-wide copies
```

---

## Neighbour rules for versions and notices

Every store or notice this Spec owns is judged by what neighbouring parts need: the question, how often, how fresh, and what happens if the answer is late or the store is down. <!-- feedback_judge_a_part_by_its_neighbours -->

| ID | Neighbour | Question | How often | How fresh | If late or down |
|---|---|---|---|---|---|
| N1 | Conversation manager / intake | Accept this arrival placement, answered-from-holds mark, completed, or platform-rule version? | Every arrival that places work; completions; rule wakes | Must succeed before that person’s work continues | Arrival held at the door or conversation manager; nothing that needs a save is decided or sent |
| N2 | Situation worker | Did a notice wake me for work? Accept my conclusion version? | Routed or new work; worker conclusions; later timer wakes are separate | Wake must not be lost; situation object holds truth | Undelivered notices retry from the situation object with its alarm; crash after save still has pending rows |
| N3 | Memory and knowledge | What changed so copies and the business-wide waits list can catch up? | Almost every version, including answered-from-holds | Index may lag a moment; exact decisions read the situation | Indexer retries from notice; never decide on a stale copy alone |
| N4 | Communication — consent | Was this an opt-in or opt-out arrival? | Consent-shaped arrivals | Must hear before the next send that depends on consent | Missed notice → wrong send risk; notice retries |
| N5 | Communication — send check | Has this person’s file taken in the version we are about to tell? | Before outbound that tells about a version | Before tell | Send waits; registrar writes the person file first, then send |
| N6 | Status-check service | Is there a wait on an outside system I must serve? | When such a wait is saved | Exact check reads the situation the notice names | Service late → wait’s own time signal or check-in still heals |
| N7 | Owner view | Is this an owner-alert-shaped change? | When an alert-shaped change is saved | Screen may show last-updated; not decision truth | Owner sees lag; situation remains exact |
| N8 | Tool layer | What irreversible starts are already saved? | Around irreversible actions | Must see truth on the situation | Wrong read → double-effect risk; tool layer’s own notes also guard |
| N9 | Front door / address lookup | Which person owns this phone or email? | Every inbound | Address entry is truth | Unknown → create once; lookup down → hold webhook work |
| N10 | Person file meeting point | What situations does this person belong to, and what were they told? | Next message, package, send check | The situation’s person file holds the version before save-done; told-before-send | Remolding this to “wait for a queue” is forbidden; Meera’s second message a second later must find the first situation |
| N11 | Business register meeting point | Which situations already carry this order or incident number? | When a version first records a number | This situation’s row is listed under that number before this save counts as done | Until that write lands, a lookup by number can miss this situation; two situations may correctly share one number |

---

## Links and numbers in the register

- **A link is a register row.** It is written by the register door with the write that makes it: during a tool call (the save’s owed link row), or by memory and knowledge when a number matches. An opened-for link carries the same reason the situation records for its opened-for (“opened for”, “handed on from” or “central”), written with that save. It never adds a version and wakes no acting part. Removal is a marked row, never a delete.
- **Link reasons:** opened for, handed on from, central, same order, same incident, came before, split from, continues in, an employee’s word, found while gathering. One row per pair and reason. Removing “same order” does not remove “opened for”.
- **A number row** holds the number, its kind, the situation, its source and who raised it and when, and whether it is marked wrong (by whom, when). Two situations may share a number.
- **A number links only when it comes from a business system’s record or a person’s confirmed answer.** A stranger who types Meera’s number gets no link. A better source later is news: the row’s source is raised (a business system’s record or a confirmed answer over typed by sender) and memory and knowledge is told; no version is added and nobody wakes.
- **The look rule.** A situation’s worker sees its own situation in full. It sees another situation’s typed fields (kind, status, numbers, waits) only when: the two share a person; or a number in this situation is tied to this situation’s person by a business system’s record or that person’s confirmed answer, and the other situation holds the same number; or one situation was opened for the other.

---

## Notice hearer table

A fixed table names who hears which kind of change. Routing uses typed fields the writer set. It never reads a message’s meaning. A writer never hears about its own write.

| ID | When this is saved | Author | The notice goes to |
|---|---|---|---|
| H1 | Arrival that needs the worker (routed or new work) | Conversation manager | Situation worker; memory and knowledge |
| H2 | Arrival placed and marked answered from what Tend holds | Conversation manager | Memory and knowledge only — not the situation worker |
| H3 | Arrival that is an opt-in or opt-out | Conversation manager | Also the communication layer’s consent code |
| H4 | Version after a platform rule change | Conversation manager | Situation worker; memory and knowledge |
| H5 | Completed | Conversation manager | Situation worker (remove check-in); memory and knowledge |
| H6 | What the worker concludes | Situation worker | Conversation manager’s update decision; memory and knowledge. The conversation manager row is written only when the situation has a person (see the rule below the change kind table) |
| H7 | Wait on an outside system | Situation worker | Also the status-check service |
| H8 | Change that may be an owner alert | Situation worker | Also the owner view |
| H9 | Every version of a situation whose stored opened-for reason is “central” (saved with version 1), version 1 included and whoever writes it | Whoever writes the version | The change kind’s own hearers, plus intake, as an arrival for the central situation, typed fields only; the intake row goes to the conversation manager door of the central situation’s present person |

A link has no hearer row: it is a register write, and it wakes no acting part.

### Change kind → hearer rows

`build_and_write_pending_notice_rows` builds acting-hearer rows only from this map plus typed marks on the write. Every allowed `change_kind` on this path has exactly one acting-hearer set. Full freeze of every future `change_kind` name stays an open Exact item (OI3); the rows below are law.

| `change_kind` (and marks) | Hearer row | Acting hearers |
|---|---|---|
| `arrival_needs_work` (first version or routed / new work) | H1 | Situation worker; memory and knowledge |
| `answered_from_holds` | H2 | Memory and knowledge only — never the situation worker |
| `opt_in` or `opt_out` | H3 | H1 or H2 set for that arrival, **plus** communication consent |
| `platform_rule_version` | H4 | Situation worker; memory and knowledge |
| `completed` | H5 | Situation worker (remove check-in); memory and knowledge |
| `update_worth_telling` | H6-style | Memory and knowledge; communication layer |
| Worker conclusion kinds (`worker_understanding`, `plan`, `facts`, `conflicts`, `next_step`, `what_should_be_said`, `waits`, `outcomes`, `work_item`, `split_reroute`, `reopened`, `handoff`, `reply_with_wait_cancel`, `step_started_unknown`, and other worker conclusion kinds in the author table) | H6 | Conversation manager update decision; memory and knowledge. The conversation manager row is written only when the situation has a person (see the rule below this table) |
| Worker save that includes an outside-system wait (typed mark) | H7 | H6 set, **plus** status-check service |
| Worker save marked owner-alert-shaped (typed mark) | H8 | H6 set, **plus** owner view |

Omit the writer as an acting hearer. The owed writes (person file; created row; number row; link row) are separate rows in the same pending table — not chosen from this map. The central arrival is H9, decided by the situation’s stored opened-for reason (saved with version 1), never by the present write’s partners and never by a change kind: every new version of a central-reason situation, version 1 included and whoever writes it, has intake added to its change kind’s own hearers. Who may write the version is the author table’s question (R45); H9 names no author. The intake row is delivered to the conversation manager door of the central situation’s present person, read at every attempt and never stored in the row; the saved version’s person is not its destination. Nothing flows back from the central situation to the person’s situation by itself. A conversation manager row is written only when the situation has a person at the version being saved; the change’s other hearers keep their rows, because R26 names the conversation manager of the situation’s person and there is one conversation manager per person. The accept version (the tip has no person and this version names one) always has one conversation manager row for the person it assigns, whoever wrote it and whatever its change kind; its notice_kind is that version’s own change kind. The set of hearers is decided first and then inserted, so there is one row, not two, when H6 already names the conversation manager (R85).

---

## Author, partner, and state tables

### Author × change_kind (allow)

| change_kind (examples; hearer map names these) | Allowed `written_by` |
|---|---|
| `arrival_needs_work` / `answered_from_holds` / `opt_in` / `opt_out` / `update_worth_telling` / `platform_rule_version` / `completed` | `conversation_manager` |
| `worker_understanding` / `plan` / `facts` / `conflicts` / `next_step` / `what_should_be_said` / `waits` / `outcomes` / `work_item` / `split_reroute` / `reopened` / `handoff` / `reply_with_wait_cancel` / `step_started_unknown` | `situation_worker` |

Any other pair → refuse `author_not_allowed`. `link` and `unlink` are not situation writes: the register door takes them. A link made during a tool call (opened for, handed on from, central) is authored by the conversation manager of the opened situation’s person and written with that save. Memory and knowledge authors every link found later and maintains all links. Erasure carry-out is refused on this path. Exact may freeze the full enum of `change_kind` names; this table’s partitioning by author is law.

### Partners required (examples; Exact freezes the full map)

| change_kind | Required partners |
|---|---|
| completed / closure | `outcome` |
| work_item | the other situation and the request it waits on |
| handoff | `new_owner` (pending until accept) |
| reply_with_wait_cancel | wait cancel set for the wait it answers |
| step_started_unknown | wait the tool declared |
| answered_from_holds | mark naming what was told |
| opened_for | reason (“opened for”, “handed on from” or “central”), asking situation, request id, question, deadline |

Missing → refuse `parts_missing`.

### where_the_work_stands moves

Values: `running`, `waiting`, `blocked`, `completed`.

| From → to | Who may write it |
|---|---|
| Version 1: → `running` only | `conversation_manager` (R51); it never sets `running` on a later version. No other row applies to version 1. |
| → `running` / `waiting` / `blocked` | `situation_worker` |
| → `completed` | `conversation_manager` only |
| `blocked` → `completed` by worker | Refuse `state_move_not_allowed` |
| out of `completed` | Only with the `reopened` mark |
| No state change in this write | Allowed; omit `where_the_work_stands_after` |

---

## Error meanings

Expected refuses and soft faults are **return values**, not throws. Each carries its rule id.

| Case | Outcome |
|---|---|
| Any refuse kind below | `{ ok: false, outcome: "refused", reason_kind, rule_id }` — nothing saved |
| Store unavailable | `{ ok: false, outcome: "fault", reason_kind: "store_unavailable", rule_id }` — nothing saved |
| Saved, copy missing | `{ ok: true, outcome: "situation_write_saved_not_finished", version_number, missing }` |
| Idempotent retry after success | `{ ok: true, … }` with existing version — no second append |
| Unknown `shape_version` on old code | `refused` / `unknown_shape_version` |

| `reason_kind` | Meaning |
|---|---|
| `shape_wrong` | The write’s shape is wrong. |
| `unknown_shape_version` | Newer shape than this code knows. |
| `author_not_allowed` | This author may not make this kind of change. |
| `parts_missing` | A required partner or field is missing or malformed. |
| `state_move_not_allowed` | This state move is not allowed for this author. |
| `built_on_old_version` | The write is built on an older version than the tip. |
| `base_version_missing` | The base version does not exist. |
| `store_unavailable` | A store could not answer; nothing saved. |
| `already_saved` | This key finished; the answer carries its version. |
| `idempotency_key_reused_with_different_content` | Same key, different write. |
| `wait_unknown` | A wait to cancel is not open on this situation. |
| `wait_id_reused` | A wait add uses an id that already exists. |
| `person_mismatch` | The write names a different person than the situation belongs to. |
| `object_name_is_not_this_shops` | The object’s name is not this shop’s id. |
| `id_shape_wrong` | An id has the wrong shape. |
| `private_door_settings_missing` | The private door settings are missing or incomplete. |
| `opened_for_situation_unknown` | The situation an opened-for write asks for is not listed in this shop’s register. |
| `opened_for_itself` | An opened-for write names its own situation. |
| `opened_for_mismatch` | The write names another opened-for than the one this situation was opened with. |
| `send_budget_spent` | The three sends per pair in 24 hours are used up. |
| `number_source_missing` | A number is recorded with no source, or an empty one. |
| `link_reason_unknown` | A link or an opened-for write names no known reason. |
| `look_not_allowed` | The asking worker may not look at that situation’s typed fields. |
| `stopped` | The stop-saving switch is on. |

Exact may lock display strings later; `reason_kind` is the contract.

**Which rule id each refusal carries.** `rule_id` is `"R" + number` for the rule whose requirement this answer enforces at this site. One reason kind may carry different rule ids at different sites. The gate asserts the value, not only that it is present. The refuse/fault result (`RefusedOrFaultWriteResult`) carries `rule_id: string` (an `R<n>` of this Spec): `create_refused_write_result(reason_kind, rule_id, detail?)` and `create_fault_write_result(reason_kind, rule_id, detail?)` require it, and the locked reason-kind set holds the full set from the table above.

| reason_kind | Refusal site | rule_id |
|---|---|---|
| `shape_wrong` | route: body not JSON, null, or not an object | R36 |
| `shape_wrong` | write body shape (field fault, unknown extra, shop id in body, `causer_person_id` carried) | R81 |
| `shape_wrong` | the team rule: `team` on a later version, or a first version with neither `team` nor a person | R5 |
| `shape_wrong` | `shape_version` not accepted and not newer | R82 |
| `unknown_shape_version` | `shape_version` newer than the code knows | R82 |
| `author_not_allowed` | the body’s `written_by` differs from the private door settings’ author | R34 |
| `author_not_allowed` | version 1 written by an author other than the conversation manager | R51 |
| `author_not_allowed` | author × change_kind | R45 |
| `parts_missing` | required partner missing or malformed | R46 |
| `parts_missing` | opened-for write with no reason | R46 |
| `parts_missing` | malformed wait add | R50 |
| `state_move_not_allowed` | state move, version 1’s state included | R47 |
| `built_on_old_version` | base older than tip (also the second writer) | R48 |
| `base_version_missing` | built-on does not exist | R48 |
| `idempotency_key_reused_with_different_content` | same key, different content | R44 |
| `wait_unknown` | cancel of an unknown wait | R50 |
| `wait_id_reused` | add with an existing wait id | R50 |
| `person_mismatch` | `belongs_to_person_id` differs | R52 |
| `object_name_is_not_this_shops` | object name vs message id | R35 |
| `private_door_settings_missing` | settings header missing or incomplete at the object | R103 |
| `id_shape_wrong` | object name vs message id | R35 |
| `id_shape_wrong` | create door given a raw name or constructor | R30 |
| `id_shape_wrong` | opened-for request id of another shape | R19 |
| `opened_for_situation_unknown` | asking situation not in this shop’s register | R46 |
| `opened_for_itself` | opened-for names itself | R46 |
| `opened_for_mismatch` | later version carrying another opened-for | R46 |
| `send_budget_spent` | send over budget (stored in the receiving object) | R16 |
| `number_source_missing` | number entry with no source or an empty one | R12 |
| `link_reason_unknown` | link or opened-for with an unknown reason | R9 |
| `look_not_allowed` | looking at another situation’s typed fields when no look condition holds | R13 |
| `stopped` | stop-saving switch on at the entry | R93 |
| `store_unavailable` | tip read fault inside write_checks | R37 |
| `store_unavailable` | save transaction fault (begin, append, waits, pending, commit) | R53 |
| `store_unavailable` | any read door down | R37 |
| `store_unavailable` | address lookup down | R39 |
| `store_unavailable` | told-before-send person-file door down | R67 |
| `store_unavailable` | stop-switch read | R93 |
| `shape_wrong` | stop-switch throw: a third switch name | R91 |
| `author_not_allowed` | stop-switch throw: a wrong role | R92 |
| `parts_missing` | stop-switch throw: a missing or same second person | R92 |
| `already_saved` (success, not a refuse) | finished idempotency key | R43 |

---

## Data shapes

Runtime checks are handwritten. No Zod (or similar) in this Spec. A shape may use a static create door that runs those checks before the value exists; product code does not bypass that door with a raw constructor when the Spec names create.

### Write request

| Field | Meaning |
|---|---|
| `shape_version` | Integer protocol version of this write shape. The current shape is 3; the previous is 2. New code accepts 3 and 2. Shape 2 has the same fields as shape 3; the number only records which shape the writer used. Old code refuses a newer `shape_version` with reason `shape_wrong` or `unknown_shape_version`. A body that carries `causer_person_id` is refused `shape_wrong` whatever its `shape_version`. |
| `situation_id` | Which situation this write targets (this business’s object). |
| `built_on_version` | Version the writer read. `0` means no version yet (first version only). |
| `idempotency_key` | Unique string for this write intent. A retry with the same key after a finished save returns the same success without appending another version. |
| `written_by` | Author part: `conversation_manager`, `situation_worker`, `memory_link_keeper`. |
| `change_kind` | Which kind of change this write is (see author and partner tables; hearer map). |
| `caused_by` | What caused this version: `{ kind: "person" \| "outside_system" \| "time" \| "rule" \| "claim_from_another_situation", person_id?, situation_id?, request_id?, detail? }`. Required. A carrier’s event has no causing person. |
| `belongs_to_person_id` | Optional. The person this situation belongs to. On the first version it sets the person; on a later version it may only equal the stored person, and absent keeps it; on an unassigned situation it assigns the person (the accept). A different value refuses `person_mismatch`. |
| `team` | The business team that owns this situation while it has no person. Allowed only on the first version (`built_on_version` 0); required there when `belongs_to_person_id` is absent; a later version carrying it refuses `shape_wrong`. Never changes the stored team. |
| `numbers_first_recorded` | List of order or incident numbers this version first records for this situation. Each entry: `number_kind` (`order` or `incident`), `number`, `source` (`business_system`, `person_confirmed`, or `typed_only`). Empty when none. |
| `why` | Short reason tag for the version row. |
| `where_the_work_stands_after` | Optional proposed value; required when the change moves state. |
| `partners` | Object of partner fields required by `change_kind` (outcome, new owner, wait add/cancel set, answered-from-holds mark, outside-system wait mark, owner-alert-shaped mark, opened-for fields, link rows, etc.). |
| `payload` | Typed fields for this `change_kind` that must live on the version for it to be readable alone. `payload.current_understanding` (optional, any change kind): what the problem is, in two to five sentences; never its status or waits. When present it replaces the situation’s current understanding; absent keeps it. |

No shop / business id in the body.

### Tip snapshot (read for checks)

| Field | Meaning |
|---|---|
| `newest_version` | Highest version number, or `0` if none. |
| `where_the_work_stands` | Current where-the-work-stands, or absent if no version yet. |
| `belongs_to_person_id` | The situation’s person, or empty. |
| `idempotency_keys_recent` | Enough recent keys to detect a retried write (implementation may store on version rows and look up by key). |
| `unfinished_owed_writes_by_key` | For a key saved but unfinished, what is still owed. |

### Version row

| Field | Meaning |
|---|---|
| `situation_id` | Pointer to the situation. |
| `version_number` | Strictly increasing integer per situation; unique with `situation_id`. |
| `built_on_version` | As on the write. |
| `shape_version` | Shape used when saved. |
| `idempotency_key` | From the write. |
| `written_by` | Author. |
| `change_kind` | Kind. |
| `caused_by` | From the write; what caused this version. |
| `belongs_to_person_id` | The person the situation belongs to at save time. |
| `numbers_first_recorded` | From the write (may be empty), with source. |
| `why` | Reason tag. |
| `when` | Time saved, from Tend’s one clock (R27): the clock door the object is handed. |
| `where_the_work_stands` | After this version. |
| `partners` | Partner fields saved with this version. |
| `payload` | Change-kind payload needed to read this version alone. |

Never UPDATE an older version row.

### Wait row (co-saved with a version when the write says so)

| Field | Meaning |
|---|---|
| `wait_id` | Identity of the wait on this situation. |
| `situation_id` | Pointer. |
| `open_or_ended` | Whether this wait is open after this version. |
| `what_it_waits_on` | Typed description. |
| `what_ends_it` | Typed end condition. |
| `due_time` | Optional. |
| `asked_of_situation_id` | When the wait is on another situation: which one. |
| `request_id` | When the wait is on another situation: the request. |
| `declared_by` | Which Tend part declared it. |
| `written_in_version` | Version that last wrote this wait row. |
| `ended_in_version` | Version that ended it, when ended. |

### Send row

| Field | Meaning |
|---|---|
| `situation_id` | Pointer: this receiving situation. |
| `from_situation_id` | The sending situation. |
| `sent_at` | Tend’s one clock. |
| `outcome` | `counted` or `refused_send_budget_spent`. |

The budget is three `counted` rows for one pair in the 24 hours before `sent_at`. A refused attempt writes one `refused_send_budget_spent` row and saves no version.

### Pending notice row

| Field | Meaning |
|---|---|
| `situation_id` | Pointer. |
| `version_number` | Version this row is about. |
| `hearer` | Named Tend part or store (worker, memory, consent, status_check, owner_view, intake, person_file, register, …). |
| `notice_kind` | Kind aligned with the hearer table / owed write, or an owed arrival (withdrawn, return). An acting row’s kind is the version’s own change kind. The owed-write kinds are in the table below. |
| `from_situation_id` | Present exactly on owed-arrival rows: the situation the arrival came from. Absent on every other row. |
| `delivered` | Whether it finished. |
| `attempt_count` | How many tries so far, failed ones included. |
| `last_try_time` | When the last try ran, kept after a failed try. |
| `last_failure_reason` | Why the last try failed, kept after a failed try. |
| `next_delivery_try_time` | When the next try is due; kept in a row and read by `read_undelivered_notice_rows` (R104). |

Uniqueness: one row per `(situation_id, version_number, hearer, notice_kind, from_situation_id)`, an absent `from_situation_id` being the empty string.

**Owed-write notice kinds.**

| `notice_kind` | Which owed write | Written by | Built in |
|---|---|---|---|
| `belongs_to_person_file_freshness` | the person-file copy | `write_version_into_person_file` | piece 6.2 or earlier |
| `register_created_row` | the created Situation or Person row | `write_created_row_into_register` | piece 6.2 or earlier |
| `register_number_freshness` | the number rows | `write_new_number_into_register` | piece 6.2 or earlier |
| `register_link_row` | the link rows | `write_link_rows_into_register` | piece 6.2 or earlier |
| `withdrawn_arrival` | the withdrawal owed to the situation a wait was ended on | `build_and_write_pending_notice_rows`; `store_an_owed_arrival` at the destination | piece 6.3 |
| `return_arrival` | the return owed to the situation that asked | `build_and_write_pending_notice_rows`; `store_an_owed_arrival` at the destination | piece 6.3 |

The delivery decides by the row’s hearer, and the person file has one kind of row, so an undelivered person-file row stored under an earlier kind name is still delivered, and a retry of its save finishes that row and writes no second one.

### Notice payload to a hearer

| Field | Meaning |
|---|---|
| `situation_id` | Which situation to read for exact truth. |
| `version_number` | Which version. |
| `notice_kind` | Why they are woken. |
| `hearer` | Who this copy is for. |

### Refuse / fault result

| Field | Meaning |
|---|---|
| `ok` | `false` for refuse or fault handled as a value. |
| `outcome` | `refused` or `fault`. |
| `reason_kind` | One of the locked set above. |
| `rule_id` | The numbered rule (R…) this answer follows. |
| `detail` | Optional short machine detail; not a substitute for `reason_kind`. |

Success: `{ ok: true, version_number, … }` after save path completes (including required freshness). A finished `idempotency_key` returns success with the existing `version_number` and `reason_kind` absent or `already_saved` as the Spec’s Exact locks. A saved-but-unfinished save returns `{ ok: true, outcome: "situation_write_saved_not_finished", version_number, missing }`.

Throws are not used for the refuse kinds above.

---

## Public contracts (doors)

| Door | In | Out |
|---|---|---|
| `accept_situation_write` | Write request | Refuse, fault, already-saved success, saved-not-finished, or save-done after required writes (delivery may still run) |
| `run_write_checks` | Write request (from outer door) | Refuse, already-saved success, unfinished-key hand-off, or checked write handed to save |
| `run_situation_save` | Checked write | Commit version+waits+pending rows, or fault; then freshness |
| `run_save_path_freshness` | After commit | Person file + register rows; save-done or saved-not-finished; then delivery |
| `run_deliver_pending_notices` | After freshness or the alarm | Pending rows delivered / marked / alarm re-armed |
| `write_version_into_person_file` | Person id + version + copy fields | Person file updated (save path or told-before-send) |
| `write_new_number_into_register` | Number entries + situation id | Number rows written |
| `write_created_row_into_register` | Object kind + id | Created row written |
| `write_link_rows_into_register` | Link rows | Link rows written; no version, no wake |
| `read_tip_snapshot_for_situation` | Situation id | Tip, or store unavailable |
| `read_version_row` / `read_full_history` / `read_open_waits` | Situation id (+ version) | The asked rows, or a typed “cannot read” |
| `read_undelivered_notice_rows` | Situation id | Each undelivered notice row with its hearer, `attempt_count`, last try time, last failure reason and next try time, or a typed “cannot read” |
| `read_person_file` | Person id | That person’s record and own situation copies |
| `look_up_person_for_address` | Address | Person id, no person, or a typed “cannot read” |
| `bind_address_to_person` | Address + person id | The stored owner, first bind wins |
| `read_situations_under_number` | Number kind + number | Every situation listed, or a typed “cannot read” |
| `read_unassigned_situations_for_team` | Team | Every unassigned situation of that team, or a typed “cannot read” |
| `read_created_rows_in_register` | none | Every created row (kind, id, created time, team, unassigned mark), or a typed “cannot read” |
| `read_current_understanding_for_situation` | Situation id | The stored understanding, or empty |
| `read_present_person_for_situation` | Situation id | The stored person id, or empty, or a typed “cannot read” |
| `look_at_another_situation_typed_fields` | Asking situation id + situation to look at (from the worker’s door settings) | Typed fields only, or refuse `look_not_allowed` |
| `where_an_arrival_for_this_situation_should_go` | Situation id | The continues-in target while this situation is completed with that outcome, else this situation’s own id |
| `count_a_send_against_the_budget` | Receiving situation id + sending situation id + time | One send row written (counted or refused); the answer is refuse `send_budget_spent` when over budget |

---

## Logging, evidence and stopping

**Level A** is Tend’s permanent product evidence of what it did: versions, check outcomes, notice delivery status, and refusals with their rule ids. It lives beside the situation and is erased with it. It is rows in the situation’s own SQLite, in the object that holds its versions, waits and pending rows. `product_evidence_store.ts` appends one row per point and reads the rows in append order, only through the Situation store’s door (`append_product_evidence_point`, `read_product_evidence_points`). The object serves them on `GET /read_product_evidence`, so a restarted object reads its evidence from disk. The rows are `product_evidence_points(sequence_number INTEGER PRIMARY KEY AUTOINCREMENT, point_kind TEXT NOT NULL, point_fields_json TEXT NOT NULL, recorded_at TEXT NOT NULL)`. **Level B** is the builder microscope (went in / came out / changed / refused) for laptop and simulation, never the business’s product database, off in beta and production builds.

Workbench config (stage + depth) chooses how much Level B is recorded and shown. This Spec names what must be emit-able; it does not replace workbench rules.

### Level A (this Spec)

| Point | What |
|---|---|
| A-version | Each committed version (who, why, when, change_kind, version_number) — the ledger itself is Level A |
| A-refuse | Each refuse with `reason_kind` and rule id returned to the writer; the point holds `{ kind, reason_kind, rule_id }` |
| A-notice | Notice delivery success / still-pending after tries, and each failed try as read by `read_undelivered_notice_rows` (hearer, attempt_count, last try time, last failure reason, next try time; structured, no secrets) |
| A-owed-write | Each owed write landing or still missing (store, version, count of tries): `{ kind: "A-owed-write", store: "person_file" | "business_register", version_number, tries, landed }` |

### Level B (this Spec, when builder recording is on)

| Point | What |
|---|---|
| Builder door | Entry/exit of `accept_situation_write`, `run_write_checks`, `run_situation_save`, `run_save_path_freshness`, `run_deliver_pending_notices` with locked inputs/results |
| Builder refusal | Each refuse with `reason_kind` and rule id |
| Builder change | Version append; wait row add/end; pending row insert; notice marked delivered; person-file version taken in; register number row; link row |
| Builder crossing | Crossing from the registrar to a hearer on deliver |

The stage is the run-time variable `TEND_STAGE` from the running configuration, one of `local`, `simulation`, `beta`, `production`. It is not the workbench’s build-time stage, which product code never reads. A missing or unknown value is treated as `production`: Level B never turns on from it. It is never a fixed value in code. Private helpers inside a folder need no Level B line.

### The two stop switches

| Switch | Stops | Does not stop |
|---|---|---|
| Stop saving | New writes at `accept_situation_write` (refuse `stopped`) | Reads; delivery of notices already saved |
| Pause notice delivery | New delivery and new alarm arming | Saving; reads; the pending rows stay |

A save already past the switch finishes. While writes are stopped or unreachable, arrivals are held where they came in.

**The switch door.** There are two stop switches, `stop_saving` and `pause_notice_delivery`; there is no third, and any other switch name refuses `shape_wrong`. Their state and every use live in the Business register object’s SQLite, written by `business_register_store_sqlite.ts` and served by the register object on `POST /throw_stop_switch` and `GET /read_stop_switches`. A throw’s settings name the business, the thrower’s person id and role, and for all businesses the second person; the body names only the switch, the scope (`one_business` or `all_businesses`) and whether it is turned on or off. One business may be thrown by its owner or configurator; all businesses only by the product team with a second, different product-team person: a wrong role refuses `author_not_allowed`, and a missing or same second person refuses `parts_missing`. There is no central list of businesses: the configuration surface carries an all-businesses throw to each business’s register, and each register accepts it only from the product team with that second person and records it. Each throw appends one use row (who, role, second person, switch, scope, time). The save entry and the delivery start read the state once; an unreadable switch is never off: at a save it is a fault `store_unavailable` with nothing saved, and at delivery it delivers nothing and arms nothing.

**Arming while paused.** `arm_retry_alarm` is the only function that calls `setAlarm`. When `pause_notice_delivery` is on, it arms nothing and keeps the stored next-try time; the save path’s arm step and the drain both go through it. After the pause is lifted, a drain arms again if rows remain; the surface that lifts it drains the business’s situations.

---

## Numbered rules

Present-tense must / must-not / when / order sentences. Exact rows below trace to these IDs.

### A — The four stores and the product

| ID | Rule |
|---|---|
| R1 | The registrar keeps four Durable Object classes, each with its own SQLite: Situation (one per situation), Person file (one per person), Address entry (one per address), Business register (one per business). There is no D1, no central database, and no one store for all situations. The registrar is the one writer of all four. |
| R2 | One situation is one person’s side of one problem. It belongs to exactly one person. No situation is merged into another. |
| R3 | When one person has two situations for one problem, the later one closes as “continues in <situation>”: it sends what it holds to the first, ends its own waits, and later arrivals addressed to it pass on to the one it continues in. Both histories stay readable. A situation that closed as “continues in” may reopen whole; when it reopens, passing on stops and its own waits are its own again. The registrar records it: the closing version carries `outcome` `continues_in` and partner `continues_in_situation_id`; the same transaction ends every open wait of this situation, keeping its description, end condition and due time and naming the ending version; one `continues in` link row is an owed write of that save. A `reopened` version clears both. Passing an arrival on and sending what the situation holds are the conversation manager’s and the situation worker’s steps. |
| R4 | Memory and knowledge sees the whole business through the register and the links. The situation worker and the conversation manager serve only their own person. A person file holds only that person’s own situations. |
| R5 | A situation may exist before it has a person. Its first version carries either the person it belongs to or the team that owns it (`team`). It shows its team and “unassigned” until the first person accepts; then that person is its person. |
| R6 | The door takes the shop from the calling program’s settings, never from the message body. The settings are `TEND_SHOP` and `TEND_AUTHOR`: a Tend part that calls over a service binding supplies them as the binding’s props (`ctx.props`), and a running Worker (the laptop watched consumer, the story harness) supplies them as its vars. Bloom’s settings are `TEND_SHOP = "bloom"` and `TEND_AUTHOR = "conversation_manager"`. There is no default shop. The message’s `situation_id` is bare, and the door reaches `<shop>:<situation_id>` formed from `TEND_SHOP`. Each object records its shop at first use and refuses any other shop. |
| R7 | Each object stores its shop and its own id once, in a one-row “belongs to” table, written at first use. No other row carries a shop column; the business is fixed by which object runs. |
| R8 | Links live in the business register. A link never changes a situation’s versions and wakes no acting part. Link and unlink are written by the register door, not by a situation write. Marking a number row wrong is written by the register door beside unlink, through its door function `mark_number_row_wrong`. |
| R9 | The link reasons are: opened for, handed on from, central, same order, same incident, came before, split from, continues in, an employee’s word, found while gathering. There is one row per pair and reason. |
| R10 | A link row holds both situations, the reason, the signal, who made it and when, and who removed it, when, and why. A removal is a marked row, never a delete. |
| R11 | A number row holds the number kind, the number, the situation, the source, and whether it is marked wrong (by whom, when). The register door’s `mark_number_row_wrong` writes the mark (R8): the row stays, and a lookup by the number reports it marked. |
| R12 | A number links situations only when it comes from a business system’s record or a person’s confirmed answer. A typed-only number is listed but links nothing. A better source for an existing number row raises that row’s source (a business system’s record or a confirmed answer over typed by sender), tells memory and knowledge by the raised row it reads, adds no version and wakes nobody. |
| R13 | The look rule lets a situation’s worker see another situation’s typed fields (never free text) only when the two share a person, or a number is tied to this situation’s person and both hold it, or one situation was opened for the other. Only the situation worker asks. The answer is typed fields only and carries no free text. |
| R14 | Only intake saves arrivals. Only a situation’s own worker ends its waits. A closing version ends the situation’s own waits. |
| R15 | Three paths and only three carry news: one event saved once and then a version in each situation; a worker’s decision to send; a person’s situation to its central situation (automatic). The third path carries every new version of a situation whose stored opened-for reason is “central”, version 1 included and whoever writes it: intake saves it on the central situation as an arrival with typed fields only, and nothing flows back from the central situation to the person’s situation by itself. |
| R16 | Sends between two situations are capped by the send budget: three sends per pair in 24 hours. The counter lives in the receiving situation’s own SQLite: one row per arrival from another situation (the sending situation, the time), counted inside the receiving object’s one-at-a-time line, so two senders cannot race past the cap. A send over budget is refused `send_budget_spent` and stored as a refusal. The send budget door is `count_a_send_against_the_budget`, a Situation store door. It is called by `accept_situation_write` on the situation the arrival is written into, in the same uninterrupted step as the save. The sending situation never writes into the receiving situation’s SQLite. One save counts as one send exactly when its `caused_by.kind` is `claim_from_another_situation`; the sending situation is `caused_by.situation_id`. An automatic version from a person’s situation into its central situation, a withdrawn arrival and a return arrival are never counted. |
| R17 | An ask is withdrawn by code when the asker ends its wait early: that save owes a “withdrawn” arrival to the situation it waited on. An answer comes back by itself: a save that ends an asked situation (answered, refused, missed deadline, handed on, or ended) owes a return arrival to the asker. Returns and withdrawals do not count against the send budget, and the real alarm delivers these owed arrivals like notices. The owed arrival is an owed write in the saving situation’s one pending table: hearer `situation_store:<destination_situation_id>`, notice kind `withdrawn_arrival` or `return_arrival`, with the version that owes it. The alarm delivers it to the destination situation’s `store_an_owed_arrival` door, which writes one pending row in the destination’s own table: hearer `situation_worker`, the same notice kind, `from_situation_id` the sender, and the same version number; a repeat of the same sender, version and kind is a no-op. The destination’s own alarm delivers it to its worker. Neither arrival writes a send row. |
| R18 | An approval opens the approver’s own situation. A handoff opens a new situation linked to both. Links made during a tool call are written with the save. |
| R19 | The id of an opened-for situation is `of:<asking_situation_id>:<request_id>`; `request_id` matches `^[A-Za-z0-9_.-]{1,64}$` and any other refuses `id_shape_wrong`; a repeat with the same pair reaches the same situation. The conversation manager opens it; the registrar saves it and its links. |
| R20 | “How many open problems?” counts only situations not opened for another. The register answers it. A created situation row carries `opened_for_situation_id` (empty when it is not opened for another) and `open` (true at creation; false written by a completed save; true again by a reopened save). `count_open_problems` counts situation rows with `open` true and no opened-for id. |
| R21 | Every version of a situation that has a person goes into exactly that person’s file before save-done. An unassigned situation writes no person file; its created row in the Business register marks it unassigned with its team, and the register’s read door lists a team’s unassigned situations so the fallback path can watch them. When the first person accepts, that accept version owes that person’s file a copy carrying the situation’s current understanding. |
| R22 | Version, wait rows for that save, owed writes, and notice rows save together: all or none. |
| R23 | Notices deliver at least once; retry until done; a second delivery changes nothing. |
| R24 | Answered-from-holds wakes memory and knowledge only — not the situation worker to reason. |
| R25 | The registrar never judges business merit and never calls an AI on the save path. |
| R26 | The update loop runs in the conversation manager of the situation’s person. |
| R27 | Tend’s one clock stamps the saved time. A caller never sets it. The registrar’s code reads the time only from one clock it is handed: a clock door passed in at the object, the one place that reads the platform’s time by default. The save’s `when` is stamped from it; a caller’s time is never used. |
| R28 | Each store object checks its own tables when it wakes, before any request runs. |
| R29 | A copy takes a version only if it is newer than the one it holds. |
| R30 | The create rule binds only the classes that hold data: Situation, Person file, Address entry, Business register. Each goes through its class’s named create door. |
| R97 | Every door to another Durable Object is asynchronous, store doors and hearer doors alike: the caller gets its answer only after the door settles, and a door that answers after a delay is not treated as failed. |
| R101 | The four data classes are declared under `new_sqlite_classes` in one migration; no data class ever appears under `new_classes`; a class deployed without SQLite is never switched in place. A Delete migration deletes the class’s stored data, so the registrar never deletes a class that has held data; a rename carries the old storage backend, so a data class never takes a non-SQLite class’s name. The old class entry leaves the file but the class is neither deleted nor renamed, and nothing is wiped. |

### B — Structure and entry

| ID | Rule |
|---|---|
| R31 | Top folders are the save chain (`write_checks/`, `situation_save/`, `save_path_freshness/`, `notice_delivery/`), one folder per store class (`situation_store/`, `person_file_store/`, `address_entry_store/`, `business_register_store/`), the shared shapes folder (`shapes/`), the evidence folder (`review_evidence/`), the stop-switch folder (`stop_switches/`), and the stand-in folder (`neighbour_stand_ins/`). No other top folder exists. |
| R32 | Rejected top maps: a versions folder versus a notices folder; store folders in place of the save chain; callers stitching the folder doors themselves. |
| R33 | `accept_situation_write` alone chains checks → save → freshness → start of delivery. No alternate write door bypasses it. |
| R34 | Only Tend’s parts call the registrar, through private doors. The calling program’s settings name the shop and the author; the message body never decides them. A body `written_by` that differs from the settings’ author refuses `author_not_allowed`. |
| R35 | The object compares its own name with the id in the message and refuses a mismatch (`object_name_is_not_this_shops`, `id_shape_wrong`). |
| R103 | The entry passes the private door’s settings to the Durable Object in one header, `x-tend-private-door-settings`, and always writes that header itself, overwriting any incoming header of the same name. The object reads the settings only from that header, never from the body. The Durable Object has no web address: every door into it is a route on its fetch, and the recording door already uses the same pattern. A missing or incomplete setting refuses `private_door_settings_missing`. |
| R36 | Broken JSON or a null body returns a refusal with a rule id, never an HTTP 500. |
| R37 | The read doors are: newest version, one version, full history, open waits, a person’s file, situations under a number, a team’s unassigned situations, the situation’s current understanding, a situation’s present person id (`read_present_person_for_situation`), another situation’s typed fields, where an arrival for this situation should go, the register’s created rows, and a situation’s undelivered notice rows (`read_undelivered_notice_rows`, R104). A read that cannot answer returns a typed “cannot read”, never an empty list as an error. |
| R38 | A reader sees the state before a save or after it, never half of it. |
| R39 | At the front door, every inbound asks the address entry which person owns the address. Unknown → create one person once. Lookup down → hold the webhook work. |
| R40 | A store copy never becomes decision truth. Exact work reads the situation the notice names; the person file and register copies are for finding and for freshness. |
| R102 | Each top folder has one named door file, the one in the Structure door table. A module outside a folder imports only that folder’s door file; type-only imports count the same. A folder’s internal files are imported only inside it. Only `accept_situation_write` chains save-chain doors; only the composition root wires them, and it never chains a write path. |

### C — `write_checks`

| ID | Rule |
|---|---|
| R41 | Nothing is saved in this folder. Refusals use fixed tables only, never wisdom or message meaning. |
| R42 | Check order: shape → parts → writer → tip read → idempotency → person → state → base. First refuse wins; later checks do not run. |
| R43 | A finished `idempotency_key` returns success with its existing version and skips state, base, and save. A saved-but-unfinished key appends nothing and hands off to finish its owed writes first. |
| R44 | The same key with different content refuses `idempotency_key_reused_with_different_content`. |
| R45 | The author × change kind allow table decides. `link` and `unlink` are not situation writes. Erasure carry-out refuses on this path. |
| R46 | A missing or malformed required partner refuses `parts_missing`. An opened-for write carries a reason, “opened for”, “handed on from” or “central”: none refuses `parts_missing`, and any other refuses `link_reason_unknown` (R9). It also refuses `opened_for_situation_unknown` when the asking situation is not listed in this shop’s register, and `opened_for_itself` when it names itself; both objects belong to the shop by their object names. The opened-for fields are fixed at version 1: a later version repeats them exactly or leaves them out, and another opened-for refuses `opened_for_mismatch`. The stored opened-for is read for this check, before the tip read; it is not the tip read. |
| R47 | State values are running, waiting, blocked, completed. Only the conversation manager sets completed. A situation leaves completed only with the `reopened` mark. |
| R48 | A newer tip than built-on refuses `built_on_old_version`; a missing base refuses `base_version_missing`; nothing is saved. |
| R49 | A new intent with a new key re-checks, including base. |
| R50 | Wait changes are checked before save: cancelling an unknown wait refuses `wait_unknown`; an add with an existing wait id refuses `wait_id_reused`; a malformed wait refuses `parts_missing`. A wait is never silently created or replaced. |
| R51 | Only the conversation manager writes version 1. A new situation’s first state is running. |
| R52 | The person a situation belongs to is set on its first version or on the accept that assigns an unassigned situation. It never changes in this Spec. A differing value refuses `person_mismatch`. Absent is not a claim: the stored person is used. |

### D — `situation_save`

| ID | Rule |
|---|---|
| R53 | One transaction: append version → wait rows → pending rows → keep the next-try time → commit; all or none. |
| R54 | Crash before commit leaves nothing new; crash after commit leaves pending rows for retry. |
| R55 | Append version N+1 only; never UPDATE an old version. |
| R56 | A cancelled wait keeps its description, end condition and due time; it is marked ended and names the ending version. |
| R57 | A wait the tool declared is saved as a wait row in the same version that records the step as started. |
| R58 | One pending table holds acting-hearer rows (map plus typed marks, writer omitted) and owed writes: the person-file copy, the created row, the number rows, the link rows made by this save, and the owed arrivals (withdrawn, return) with their `from_situation_id`. |
| R59 | This folder does not deliver, does not write the store copies, does not call AI, and does not broadcast to hearers. |
| R60 | Owed writes are stored with the save and retried until they land. |
| R105 | A save’s answer carries the change record. The workbench law states it, quoted here with its file and line: workbench `low_level_spec.md:375` “The `saved` mark sits on the `function_came_out` line of the product function whose answer carries the change record. That answer is an object with a field `changes_saved`: a list of `{ table, row, field, old, new }`, where `old` and `new` are copied by the value-text rule. The runtime reads `changes_saved` from the answer it already copies, with no second read. An answer without `changes_saved` has no `saved` mark.” And workbench `low_level_spec.md:379` “Each entry is `{ table, row, field, old, new }`. `table` and `field` are plain text. `row` is the row’s key, copied by the value-text rule. `old` is absent for a new row, `new` is absent for a deleted row, and both are present for a change. An entry carrying neither is a fault, and the runtime records it as a refused mark with `reason_kind` `change_entry_has_neither_old_nor_new`, never silently. Its screen words, drawn for the owner like every refused mark’s, are “a saved change had no old or new value”.” At the registrar: the innermost function whose answer first carries `changes_saved` is the Situation store transaction’s commit; `run_situation_save` and `accept_situation_write` pass the same list on in their answers. The list holds one entry for each field of each row the transaction writes: the version row, the wait rows, the pending rows, and the situation-state row. Its type lives in `situation_registrar/shapes/` under a product name (`saved_change_record.ts`), and nothing in it imports the workbench (workbench `low_level_spec.md:381`, DL1). |

### E — `save_path_freshness`

| ID | Rule |
|---|---|
| R61 | After commit: write the situation’s person file, the register’s created row, number rows and link rows; then save-done; then toward delivery. |
| R62 | Save-done waits only for these required writes, not for acting-hearer delivery. |
| R63 | A person file keeps the highest version it has seen for a situation, never the last to arrive. |
| R64 | A same-key retry finishes the missing writes first, then answers. |
| R65 | When a required write fails, the writer is answered “saved, not finished” with the version and what is missing. It is never answered “nothing saved”, and never “done”. |
| R66 | A second application of the same owed write is a no-op. |
| R67 | Told-before-send: the send check asks the person file which version it has taken in; if behind, the registrar writes it first and the message goes only after. |
| R68 | Forbidden: waiting for a business-wide queue or index; lag-and-merge duplicates; one distributed transaction across the four stores; waiting on the business index or meaning vectors for save-done. |
| R69 | Two situations recording the same number in the same second both stay listed in the register. |
| R70 | This is a check, not a replay: every situation listed in the register’s created rows is read; the person-file copies and the number rows derived from its versions match the live ones. For each created situation s, read `read_full_history` and `read_open_waits`: person = the `belongs_to_person_id` of the highest version carrying one; version held = the highest `version_number`; kind of last change = its `change_kind`; status = its `where_the_work_stands`; last movement time = its `when`; closed or open = completed or not; numbers = every `(number_kind, number)` in `numbers_first_recorded` over versions 1..held, with the first non-`typed_only` source carried for it, else `typed_only`; waits = the open wait ids after that version; current understanding = the value of the highest version carrying `payload.current_understanding`, compared when one exists. Number rows are exactly one row per `(number, s)` with that source; an extra row, a missing row or a different source fails. Person created rows are only checked to resolve through `read_person_file`. Questions asked of this person are compared only when a frozen payload key carries them (OI3). |

### F — `notice_delivery`

| ID | Rule |
|---|---|
| R71 | Drain: load undelivered → deliver one → count the try → mark on success → arm a real retry if any remain. One try to deliver a notice or an owed arrival to a hearer waits at most 10 seconds for the hearer’s answer; past that the try counts as failed and the next try is armed from the stored schedule. The 10 seconds is one code constant, `the_longest_wait_for_a_hearer_to_answer_one_try`, not a setting: it bounds Tend’s own call between two of its parts; no business chooses it; a missing setting would stop every delivery. |
| R72 | A delivery failure leaves the row pending, arms the retry, and never rolls back the version. |
| R73 | The retry alarm is this situation object’s own alarm: `setAlarm` and its `alarm()` handler. It is not a wait time signal. Only `arm_retry_alarm` calls `setAlarm`. |
| R74 | The registrar keeps its own retry schedule in stored rows and re-arms after Cloudflare’s automatic retries stop. |
| R75 | Arm only when undelivered rows remain; leave no useless alarm. |
| R76 | The writer’s answer does not wait for hearers. A slow or failing hearer never changes that answer. |
| R77 | Hearer calls are asynchronous; a real hearer may answer later. |
| R78 | Deliver only the hearer on the row, with typed payload. Never rebuild or re-judge the hearer table at deliver time. |
| R79 | Two parts mark a notice row: the save path marks an owed row only after that row’s own write answered that it landed, and never marks a row nobody was asked to write; notice delivery marks what it delivers. Nobody else marks notice rows delivered. Marking never appends a version, runs write_checks, sets a wait due time, or sends a customer channel message. |
| R80 | `attempt_count` counts every try, failed ones too. A failed mark leaves the row pending. The gap before try k is `min(300 000, 2 000 × 2^(k−1))` milliseconds times `0.5 + 0.5 × a random fraction in [0, 1)`, where k is the highest `attempt_count` among undelivered rows after that try: the first gap is about 2 seconds, each gap doubles, no gap exceeds 5 minutes, and half of each gap is random so retries for many notices do not arrive together. The next-try time is now plus that gap, kept in the stored row. There is no limit on the number of tries: a notice is retried until it is delivered and is never dropped (R71). The numbers are code constants in `notice_delivery/next_delivery_try_schedule.ts`, not configuration; the clock and the random fraction are passed in. The architecture asks for “bounded backoff” (`knowledge_base/architecture/section_7_boundary_model.md:193`), and bounded means the gap has a cap, never that tries stop; the numbers follow Cloudflare’s own alarm retry, which starts at 2 seconds; no business chooses them. |
| R98 | A save’s reply lists a hearer as pending only while its pending row is undelivered; a delivered hearer is never listed. |
| R104 | A situation’s undelivered notice rows are readable through `read_undelivered_notice_rows`. Each listed row shows the hearer, its `attempt_count` (R80), the time of its last try, the reason its last try failed, and the time of the next try (the stored `next_delivery_try_time`). The row keeps the last try’s time and failure reason beside its `attempt_count`. It answers after a restart, from the Situation store’s saved rows. A store that cannot answer gives the typed cannot-read (R37), never an empty list. |

### G — Shapes, tables, contracts

| ID | Rule |
|---|---|
| R81 | The write carries `shape_version`, `situation_id`, `built_on_version` (`0` = first only), `idempotency_key`, `written_by`, `change_kind`, `caused_by`, `numbers_first_recorded` (with source: each entry’s source is required by the parts check, R12, and its type is checked by the shape check), `why`, `partners`, `payload`; optional `belongs_to_person_id`; `team` only on the first version, required there when no person is named; optional `where_the_work_stands_after`; no shop id in body. A body that carries `causer_person_id` is refused `shape_wrong`. |
| R82 | The current shape is 3 and the previous is 2. New code accepts 3 and 2; old code refuses a newer one. Shape 2 has the same fields as shape 3; the number only records which shape the writer used. |
| R83 | When the Spec names a create door, product code uses it; no raw constructor bypass. |
| R84 | The version row has the fields this Spec names; `version_number` strictly increases per situation. |
| R85 | Pending rows are unique per `(situation_id, version_number, hearer, notice_kind, from_situation_id)`, an absent `from_situation_id` being the empty string. |
| R86 | A refuse or fault is a return value with `ok`, `outcome`, `reason_kind` from the locked set, and its rule id; `detail` never replaces `reason_kind`. |
| R87 | Success is `ok: true` with `version_number` after required writes; the public doors have exactly the In/Out this Spec names. |
| R88 | The full change_kind enum and full partner map cells stay open (OI3); partitioning and refuse behaviour still hold. |
| R99 | A mark is present only when its value is exactly `true`; `false`, `0`, `null`, an empty string and a missing field are absent. |
| R100 | A stored version’s nested content is a deep copy: changing the caller’s object after save changes nothing stored. |

### H — Evidence and stopping

| ID | Rule |
|---|---|
| R89 | Level A holds the version ledger, each refusal with its reason and rule id, each notice delivery status, and each owed write’s landing. It lives beside the situation and is erased with it. |
| R90 | Level B is the builder microscope only. The stage comes from the running configuration, never a fixed value in code. It is off in beta and production. Each refusal records its rule id. |
| R91 | There are exactly two stop switches: `stop_saving` and `pause_notice_delivery`; any other switch name refuses `shape_wrong`. |
| R92 | The owner or the configurator throws a switch for one business; the product team throws it for all businesses only with a second, different product-team person: a wrong role refuses `author_not_allowed`, and a missing or same second person refuses `parts_missing`. There is no central list of businesses: the configuration surface carries an all-businesses throw to each business’s register, and each register accepts it only from the product team with that second person and records it. No code change is needed, and each use is recorded (who, role, second person, when, which switch, which scope). |
| R93 | The switches are checked at the start of saving and at the start of delivery. Reads keep working while saving is stopped. A save already past the switch finishes; the next is refused `stopped`. An unreadable switch is never off: a save faults `store_unavailable` with nothing saved, and delivery delivers nothing and arms nothing. |
| R94 | While delivery is paused, pending rows stay and no new alarm is armed; saving continues. The pause is checked in `arm_retry_alarm`; lifting it arms nothing by itself, and a drain after the lift arms again if rows remain. |
| R95 | While writes are stopped or unreachable, arrivals are held where they came in. |
| R96 | Product code holds no test switch. Test-only behaviour lives in test code. |

---

## Exact

Fixture names (Bloom, Meera, tip version numbers, order ids, idempotency keys) are test fixtures, not production constants. Backoff numbers are R80’s. Display strings stay OI5. Full change_kind / partner enums stay OI3.

**Typecheck row.** A row whose promise is how parts are wired is a typecheck row: a part that must be handed in, such as the clock door, is proved by the types, not by a runtime branch. Test code holds a call that leaves the part out, marked `// @ts-expect-error`; the gate’s typecheck step runs it. Its broken version makes the part optional or gives it a default; the marker then goes unused, the typecheck exits 1, and the gate fails. The broken version is shown failing in a recorded run, like every other row. No runtime branch, refusal reason or fault exists for a part the types already require.

### Exact Group 1 — R1–R15

| ID | Checks | Tier | Given | When | Then |
|---|---|---|---|---|---|
| EX-R1 | R1 | both | A running registrar for Bloom | Each of the four store classes writes a row through its own door; the registrar restarts | Each row reads back from its own object, and no object reads another’s row; no D1 and no central store is used; the registrar is the only writer. |
| EX-R2 | R2 | both | Situation s-50 belongs to Meera | A write names belongs_to_person_id of another person | Refuse `person_mismatch`; nothing saved; s-50 still belongs to Meera. |
| EX-R3 | R3 | both | Meera has s-50 and later s-58 for one problem | s-58 closes as “continues in s-50” | s-58’s closing version records outcome continues_in s-50, every open wait of s-58 is ended in that version with description and due time kept, one “continues in” link row reads back, s-50’s history is unchanged, and the pass-on read answers s-50; after the reopen save it answers s-58 and the outcome is empty; both histories read. |
| EX-R3b | R3 | both | Meera’s s-58 closed as “continues in s-50” | s-58 reopens | It reopens whole: a later arrival addressed to s-58 stays with s-58, and its own waits are its own again; s-50’s history is unchanged. |
| EX-R4 | R4 | both | Person file of Meera holds s-50 | Memory and knowledge asks for Meera’s open situations | The answer comes from Meera’s file and holds only Meera’s situations; Kabir’s file is not read. |
| EX-R5 | R5 | both | Situation s-60 is created with team “Bloom support” and no person | It shows, and the first person accepts | It shows its team and “unassigned”; after the accept its person is that person, and the person file copy lands before save-done; a first version with neither refuses `shape_wrong`, and a later version carrying a team refuses `shape_wrong`. |
| EX-R6 | R6 | both | Bloom’s and Bob’s doors with their own settings | A message forges a shop name, and Bob’s id is sent with Bloom’s settings | The shop comes only from the settings; the forged field refuses `shape_wrong`; Bob’s object refuses Bloom’s settings with `object_name_is_not_this_shops`; Bloom’s data reads unchanged. |
| EX-R6b | R6, R103 | both | A caller that sends its own `x-tend-private-door-settings` header naming Bob | It calls Bloom’s laptop door | The object sees Bloom’s settings, the caller’s header never reaches the object, and the write is saved in `bloom:<id>` only. |
| EX-R7 | R7 | both | Register row for number 8830 | It is read | The row has no shop column; the business is the object that holds it. |
| EX-R8 | R8 | both | A link s-50–s-61 “opened for” | It is made through the register door, then a worker saves on s-50 | s-50’s version count is unchanged, no hearer wakes, and the row is readable in the register. |
| EX-R9 | R9 | both | Links under reason “same order” and “opened for” | “Same order” is removed | The “same order” row is marked removed; the “opened for” row stays; one row per pair and reason. |
| EX-R10 | R10 | both | Link row s-50–s-61 | It is removed by an employee | The row stays with removed_by, removed_at and removal reason; it is not deleted. |
| EX-R11 | R11 | both | Number row 8830 → s-50 with source business_system | It is marked wrong | The row stays, marked wrong with who and when; a lookup by 8830 reports it marked. |
| EX-R12 | R12 | both | A contact types Meera’s order 8830 on s-72 | The number is recorded | The row lists s-72 under 8830 with source typed_only; memory and knowledge makes no link from it. A business-system source for the same number does link. |
| EX-R12b | R12 | both | Number row 8830 → s-50 with source typed_only | A business-system record for 8830 arrives | The row’s source is raised to business_system with who raised it and when; a register read sees it; no pending hearer row is added; no version is added and no hearer is invoked. |
| EX-R12c | R12 | both | A write whose number entry has no source, and one whose number entry has an empty source | The write checks run | It refuses `number_source_missing` with rule R12. **Broken version:** the shape check refuses it first as `shape_wrong`. |
| EX-R12d | R12 | both | A write whose number entry’s source is “my_guess” | The write checks run | It refuses `shape_wrong`. **Broken version:** it refuses as `number_source_missing`. |
| EX-R13 | R13 | both | s-50 and s-61 share a number tied to Meera; s-50 and s-61 share no person; s-50 was opened for s-63 | The worker on s-50 looks at another situation | The look is allowed for the shared tied number and for the opened-for pair, refused for a situation with none of the three, and the allowed answer holds no free text, payload or current understanding. |
| EX-R14 | R14 | both | An arrival for Meera and a wait on s-50 | Intake saves the arrival; s-51’s worker tries to end s-50’s wait | The arrival is saved once; the wait end from another situation is refused; only s-50’s own worker ends it. |
| EX-R15 | R15 | both | Meera’s s-50, opened for the central situation s-63 with reason “central”; Kabir’s s-61; Meera’s and the owner’s conversation manager are real doors, on the real write door and store | Through the real write door, version 1 of s-50 saves, then a worker conclusion saves version 2 whose write carries no opened-for; then the same story with s-50 opened with reason “opened for” | Only the three paths exist: one event saved once then a version in each; a worker’s send through intake; a person’s situation to its central one. With reason “central”, version 1 and version 2 each give intake one arrival for s-63, typed fields only, and each version’s whole hearer set is its change kind’s own set plus intake. With reason “opened for”, intake gets none. No link carries a change. The intake row’s door: (i) the owner holds s-63, and the owner’s door gets the row; (ii) s-63 passes to a second person before the delivery, and that person’s door gets it; (iii) nobody holds s-63, the row stays undelivered and its failure reason says the central situation has no person, then somebody accepts s-63, and the row arrives once at that person’s door. **Broken versions:** H9 reads only the present write; H9 replaces the change kind’s hearers; the row goes to the saved version’s person; the row goes to one shared door by name; the person is read once and kept in the row. The test must fail on each. |

### Exact Group 2 — R16–R30

| ID | Checks | Tier | Given | When | Then |
|---|---|---|---|---|---|
| EX-R16 | R16 | both | s-50 and s-61, send budget 3 | A fourth send from s-50 to s-61 in 24 hours is tried | Refused `send_budget_spent`; the refusal is stored in s-61’s SQLite as a `refused_send_budget_spent` send row; the budget counts one send row per send from s-50 in 24 hours; a different pair is not affected; each send is saved on s-61’s own object, and no call from s-50’s object writes s-61’s SQLite; the central update and the withdrawn and return arrivals add no send row. |
| EX-R17 | R17 | both | s-50 waits on s-61’s answer, request r-1 | s-50 ends the wait early; later s-61 ends the asked situation | A withdrawal arrival is stored for s-61; a return arrival is stored for s-50; neither is counted against the send budget; the alarm delivers both; after delivery s-61’s pending table holds one row for its worker with `withdrawn_arrival` from s-50, s-50’s holds the return from s-61, and both `sends_between_situations` tables stay empty. |
| EX-R18 | R18 | both | An approval needed from Kabir; a tool call opens a situation for Meera | The approval runs; the tool call links s-50 and s-61 | Kabir’s own situation opens; the handoff opens a new situation linked to both; the links are written with the save, before save-done. |
| EX-R19 | R19 | both | s-50’s worker needs Kabir, request r-1 | The tool runs twice with the same request id | The same id `of:s-50:r-1` is reached both times; no second situation exists; a request id of another shape refuses `id_shape_wrong`. |
| EX-R20 | R20 | both | s-50 open; s-61 opened for s-50; s-72 separate | Open problems are counted | The count includes s-50 and s-72, not s-61; a completed s-72 is not counted and a reopened one is. |
| EX-R21 | R21 | both | Version 7 of s-50, belonging to Meera | Save finishes | Exactly one person file holds it: Meera’s; no other file holds a copy. |
| EX-R21b | R21 | both | Unassigned situation s-60 for team “Bloom support” | It saves, the register is read for the team, and then Kabir accepts it | No person file is written; the created row marks it unassigned with its team; the read door lists it; on accept Kabir’s file gets a copy carrying the situation’s stored current understanding before save-done. |
| EX-R22 | R22 | both | A pending-row insert fails mid-transaction | `run_situation_save` runs | Rolled back: no version, wait change, or pending row; on success begin → append → waits → pending → commit. |
| EX-R23 | R23 | both | An undelivered notice for version 6 to memory | It is delivered twice | The first success marks it delivered; the second changes nothing; the version stays. |
| EX-R24 | R24 | both | answered_from_holds save | Pending rows are built | Memory and knowledge hears; the situation worker does not. |
| EX-R25 | R25 | both | A form-valid, author-allowed, base-fresh write | The save path runs | No refuse for business merit; no AI is invoked. |
| EX-R26 | R26 | both | A change on a situation belonging to Meera | The update notice is delivered | Meera’s conversation manager update door receives it; Kabir’s receives nothing, and memory and knowledge is not put in place of the person’s conversation manager. Meera’s and Kabir’s conversation managers are two real doors. **Broken version:** the door lookup ignores the person. The test must fail on it. |
| EX-R26b | R26 | both | s-60 is unassigned and its worker concludes: only memory and knowledge has a row | A conversation manager writes the accept naming Kabir; on a second unassigned situation the worker writes the accept naming Kabir | Each time Kabir’s conversation manager door gets exactly one notice and Meera’s gets none. A later version of s-60 written by a conversation manager writes no conversation manager row. A conversation manager row whose saved version has no person stays undelivered with that failure reason. **Broken versions:** the row is written whatever the person; and the accept omits the conversation manager because the writer is one. The test must fail on each. |
| EX-R27 | R27 | both | A write whose caller sends a time of its own | The version saves | The saved time comes from Tend’s clock; the caller’s value is not used. A save call that leaves the clock out does not typecheck; this half is a typecheck row. **Broken version:** the clock is optional or defaulted below the object (the object is the one place that passes the platform’s clock, R27). The test must fail on it. |
| EX-R28 | R28 | both | An object with saved tables | It wakes for a request | It checks its own tables first; a request needing an unreadable table gets a typed failure, not a wrong answer. |
| EX-R29 | R29 | both | Person file holds version 7 for s-50 | A write of version 6 arrives late | The file still holds 7. |
| EX-R30 | R30 | both | The four data-holding classes | Their create rules are read | Each created object goes through its class’s named create door; a raw name is refused `id_shape_wrong`; a class that holds no data has no create rule. |

### Exact Group 3 — R31–R52

| ID | Checks | Tier | Given | When | Then |
|---|---|---|---|---|---|
| EX-R31 | R31, R102 | both | The component’s modules | The import check runs | A module outside a folder imports only that folder’s named door; a folder’s internal files are imported only inside it; the save chain, the four store folders, `shapes/`, `review_evidence/`, `stop_switches/` and `neighbour_stand_ins/` are the only top folders; each outside import resolves to the folder’s door in the Structure door table. |
| EX-R32 | R32 | Mechanism | A fixture caller that stitches two folder doors, and a fixture folder tree with a separate notices folder | The structure check runs on each | Both are refused; the real tree passes. The structure check also reads the law’s tables and refuses any difference, in either direction, between the law and the code for the change kinds in the author table, the change kinds in the hearer map, the reason kinds, and the owed notice kinds. |
| EX-R33 | R33 | both | A valid write | The writer calls `accept_situation_write` | The chain runs checks → save → freshness → start of delivery; no other write door exists. |
| EX-R34 | R34 | both | Bloom’s private door settings | A write arrives with a claimed author in the body | The saved version’s author and the shop are the settings’, the body’s differing author is refused `author_not_allowed`, and the caller’s time is not the saved time. |
| EX-R35 | R35 | both | Object bloom:s-42 | A message names bloom:s-99 or bob:s-42 | Refuse `object_name_is_not_this_shops` or `id_shape_wrong`; nothing saved or read. |
| EX-R36 | R36 | both | A body that is not JSON, and a null body | The route is called | A refusal with a rule id returns; no HTTP 500. |
| EX-R37 | R37 | both | Saved s-50 with versions, waits, a person file and a register number | Each read door is called | Newest version, one version, full history, open waits, Meera’s file, and situations under 8830 each answer; when a store is down, “cannot read”, never an empty list. |
| EX-R38 | R38 | both | A save in progress | A read runs at the same time | The read shows the state before or after, never half. |
| EX-R39 | R39 | both | An unknown address; then the same address bound to Meera; then a lookup that is down | An inbound asks the address entry | Unknown answers no person; one bind makes Meera the owner once and a second bind with Kabir answers Meera, not a second person; a down lookup answers a typed cannot read, never unknown, so the caller holds the webhook work. |
| EX-R40 | R40 | both | Business-wide index lags behind | A part needs exact truth | It reads the situation the notice names, not the lagging copy. |
| EX-R41 | R41 | both | Refuse or pass from `run_write_checks` | Checks complete | Nothing is saved; reasons come from fixed tables only. |
| EX-R42 | R42 | Mechanism | A write failing shape and author | `run_write_checks` runs | Order is shape → parts → writer → tip → idempotency → person → state → base; the first refuse wins and later checks do not run. |
| EX-R43 | R43 | both | Key K finished at version 6; key L saved at 7 with owed writes missing | Retry K; retry L | K returns 6 with no append; L appends nothing and finishes its owed writes first. |
| EX-R44 | R44 | both | Key K at version 6 | A write with K and different content arrives | Refuse `idempotency_key_reused_with_different_content`; nothing appended. |
| EX-R45 | R45 | Outcome | (a) conversation manager + completed; (b) situation worker + completed; (c) situation worker + split_reroute; (d) the old names split_merge_reroute and outreach_person_situation_version; (e) link write; (f) memory_cleaner erasure | Author check | (a) passes; (b) refuses `author_not_allowed` with R45; (c) passes and wakes the H6 hearers (the conversation manager’s update decision; memory and knowledge); (d) refuse `author_not_allowed` with R45; (e) refuses `author_not_allowed`, because link and unlink are not situation writes and the register door takes them (R45); (f) refuses. |
| EX-R46 | R46 | Outcome | (a) completed with no outcome; (b) work_item with the other situation and request | Parts check | (a) refuses `parts_missing`; (b) passes. |
| EX-R46b | R46 | both | An opened-for write for s-50 | (a) the asking situation s-99 is not in Bloom’s register; (b) it names s-50 itself | (a) refuses `opened_for_situation_unknown`; (b) refuses `opened_for_itself`; nothing saved. |
| EX-R46c | R46, R9 | both | An opened-for write for s-50 | (a) it carries no reason; (b) it carries reason “friend of a friend” | (a) refuses `parts_missing` with R46; (b) refuses `link_reason_unknown` with R9; nothing saved. **Broken versions:** the reason is not required, so (a) saves; any reason is accepted, so (b) saves. The test must fail on each. |
| EX-R46d | R46 | both | s-50 was opened for s-61 with reason “central”; version 1 saved | (a) a later write carries the same opened-for fields; (b) a later write carries another opened-for (another asking situation, request id or reason) | (a) saves as a new version, and the situation’s stored opened-for is unchanged; (b) refuses `opened_for_mismatch` with R46, nothing saved, and the stored opened-for is unchanged. **Broken versions:** (a) a repeated opened-for is refused as a change; (b) the comparison is skipped, so another opened-for saves. The test must fail on each. |
| EX-R47 | R47 | both | (a) blocked tip, worker proposes completed; (b) running tip, manager proposes completed; (c) completed tip, worker reopens with no mark; (d) with the reopened mark | State check | (a) refuses; (b) allows; (c) refuses; (d) allows. |
| EX-R48 | R48 | both | Tip newest 6; (a) built_on 5 new key; (b) built_on 99 | Base check | (a) refuses `built_on_old_version`, tip stays 6; (b) refuses `base_version_missing`; nothing saved. |
| EX-R49 | R49 | both | Tip 7; a new intent with a new key built on 6 | Checks run | Not treated as already saved; base refuses `built_on_old_version`. |
| EX-R50 | R50 | both | Open wait W1 on s-50 | (a) cancel an unknown W2; (b) add a wait with W1’s id; (c) add a wait with no description | (a) refuses `wait_unknown`; (b) refuses `wait_id_reused`; (c) refuses `parts_missing`; nothing saved. |
| EX-R51 | R51 | both | A new situation | The conversation manager writes version 1; the worker tries to write version 1 elsewhere; the conversation manager writes a version 1 that proposes no state, and one that proposes another state; on a later version of the same situation the conversation manager proposes running | The manager’s save lands with first state running; the worker’s refuses `author_not_allowed`; (i) the version 1 that proposes no state is saved running, and the one that proposes any other state refuses `state_move_not_allowed`; (ii) the later version refuses `state_move_not_allowed`. **Broken version** for (ii): the exception applies whenever the conversation manager proposes running, whatever the version. **Broken version** for the present half: the writer check has no version-1 rule, so the worker writes version 1. The test must fail on each. |
| EX-R52 | R52 | both | s-50 belongs to Meera; an unassigned s-60 | (a) a later version of s-50 omits belongs_to_person_id; (b) a later version names Kabir; (c) an accept names Kabir for s-60 | (a) saves and the version row records Meera; (b) refuses `person_mismatch` and s-50 still belongs to Meera; (c) s-60 belongs to Kabir and his file copy lands before save-done. |

### Exact Group 4 — R53–R70, R105

| ID | Checks | Tier | Given | When | Then |
|---|---|---|---|---|---|
| EX-R53 | R53 | both | Checked write with a wait add | `run_situation_save` commits | Version, wait change, and pending rows land together; order begin → append → waits → pending → next-try time → commit; a mid-transaction failure rolls back all. |
| EX-R54 | R54 | both | (a) Crash before commit; (b) crash after commit | Restart | (a) Tip unchanged, nothing new; (b) version and pending rows still exist; the alarm retries them. |
| EX-R55 | R55 | both | Tip 3 holds address “12 MG Road” | A correction saves version 4 | Version 4 holds the new payload; reading version 3 still shows “12 MG Road”; no UPDATE of an older row. |
| EX-R56 | R56 | both | Open wait W1 with description “carrier answer”, due 17:00 | The save cancels W1 | W1 is ended, keeps its description and due time, and names the ending version. |
| EX-R57 | R57 | both | A step started with an unknown refund | The version saves | The wait the tool declared is a wait row in that same version. |
| EX-R58 | R58 | both | A worker save with a wait add, a number, and a link made by the tool | Pending rows are built | The table holds the H6 acting hearers, the person-file row, the number row, the created row and the link row; the writer has no acting-hearer row; no second table. |
| EX-R59 | R59 | Mechanism | Checked write on the save path | `run_situation_save` runs | It does not deliver, write store copies, call AI, write notices outside the transaction, or invoke hearers. |
| EX-R60 | R60 | both | A save commits with owed rows | The stores are slow, then come back | The owed rows stay and are retried until they land; a restart keeps them. |
| EX-R61 | R61 | both | Version 8 committed; Meera is its person; 8830 is first recorded; a link made | `run_save_path_freshness` runs | Meera’s file holds 8; the register holds 8830 → s-50 and the created row and link row; then save-done; then toward delivery. |
| EX-R62 | R62 | both | Owed writes landed; a hearer row is still undelivered | The writer waits for the answer | The answer is save-done; delivery may still run. |
| EX-R63 | R63 | both | Meera’s file holds 7 for s-50 | Version 6 arrives late | The file still holds 7. |
| EX-R64 | R64 | both | A save committed; the register row is missing | The writer retries with the same key | No append; the register row is written first; then the answer is save-done. |
| EX-R65 | R65 | both | A save committed; the register write fails | The writer receives the answer | The answer is `situation_write_saved_not_finished` with version and missing register row; it is never `store_unavailable` and never save-done; the row stays owed. |
| EX-R66 | R66 | both | An owed row already applied | It is applied again | No-op; the store holds one row. |
| EX-R67 | R67 | both | Send needs Meera’s file to hold version 9; it holds 8 | Told-before-send runs | The file is written to 9 first; the message goes only after. |
| EX-R68 | R68 | Mechanism | After commit | Freshness runs | It waits for no business queue or index, merges no duplicates, and uses no one distributed transaction. |
| EX-R69 | R69 | both | Two situations record 8830 in the same second | Both saves finish | The register lists both under 8830. |
| EX-R70 | R70 | both | Live person files and register number rows, and the register’s created rows | Each created situation is read and its person-file copy and number rows are derived from its versions | The derived copies and rows match the live ones, including the current understanding from the highest version carrying `payload.current_understanding`; this is a check, not a replay. |
| EX-R105 | R105 | both | One save of a version with a wait added, a number and a pending notice | The save commits | The answer’s `changes_saved` holds an entry for every field written in every row, a new row’s entries carry no `old`, and the same list object reaches `run_situation_save`’s and `accept_situation_write`’s answers. **Broken version:** the save returns a record that omits a changed field. |

### Exact Group 5 — R71–R88

| ID | Checks | Tier | Given | When | Then |
|---|---|---|---|---|---|
| EX-R71 | R71 | both | Undelivered rows P1 and P2 | `run_deliver_pending_notices` runs | Each success is marked; failures stay pending with their try counted; path load → deliver one → count → mark → arm iff remain; zero undelivered means no deliver calls and no alarm. |
| EX-R71b | R71 | both | A hearer that never answers | One delivery attempt runs | After 10 seconds it counts as a failed try; the row stays pending; the next try follows the stored schedule. Changing `the_longest_wait_for_a_hearer_to_answer_one_try` in the registrar’s code changes when the try is given up; no configuration value does. |
| EX-R72 | R72 | both | Version 7 committed; notice N fails at its hearer | Delivery runs | Version 7 stays; N stays pending; the retry is armed; nothing rolls back. |
| EX-R73 | R73 | both | Undelivered rows remain | Delivery drains | `setAlarm` is called on this object with a future time, and the object’s `alarm()` handler drains again; a Set in memory is not the alarm. |
| EX-R74 | R74 | both | Stored next-try time; the object restarts | It wakes | It re-arms from the stored time; its own schedule continues after Cloudflare’s automatic retries stop. |
| EX-R75 | R75 | both | (a) Undelivered remain; (b) all delivered | Delivery finishes | (a) one alarm is armed; (b) no alarm is left. |
| EX-R76 | R76 | both | A hearer that answers after two seconds, and one that fails | The save path runs | The writer’s answer is the same save-done as with fast hearers; the failure changes nothing in it. |
| EX-R77 | R77 | Mechanism | A stand-in hearer that answers after a delay | The save path runs | The writer’s answer arrives before the hearer’s answer; the late answer is not treated as failed. |
| EX-R78 | R78 | both | Pending row for memory, version 3 | Deliver runs | Only memory is invoked, with the typed payload; no other hearer; the table is not rebuilt. |
| EX-R79 | R79 | Mechanism | A successful hearer apply | The mark path runs | Notice delivery marks what it delivers; the save path’s half is EX-R79a. It appends no version, runs no checks, sets no wait due time, sends no customer message. |
| EX-R79a | R79 | Mechanism | An owed register row whose writer is missing, and an owed row whose own write lands | The mark path runs | The missing-writer row is never marked and the save is not done; the landed row is marked only after its write answered that it landed. Notice delivery’s half is EX-R79. |
| EX-R80 | R80 | both | A hearer that fails three times, then succeeds | Delivery retries | attempt_count is 3 before success and 4 after; a failed mark leaves the row pending; the retry gap is R80’s. |
| EX-R80b | R80 | both | A hearer that keeps failing, and the random fraction fixed at 0.5 | k failures have happened, for k = 1, 2, 3 and 9 | The stored next-try gaps are 1 500, 3 000, 6 000 and 225 000 ms (at fraction 0: 1 000, 2 000, 4 000 and 150 000 ms); no gap exceeds 300 000 ms; the ninth and twentieth failures still arm exactly one alarm and the row is still pending, never dropped; after a restart the stored time is re-armed exactly. |
| EX-R80c | R104 | both | A hearer that refuses twice | The read door `read_undelivered_notice_rows` is asked | It lists the row with attempt_count 2, the last failure reason and a next try time, and the same after a restart. **Broken version:** a failed try that leaves no readable trace (the row reads attempt_count 0 or no reason). |
| EX-R81 | R81 | Outcome | A write with the required fields; (a) moves state; (b) does not; (c) carries `causer_person_id` | Shape check | Required fields present including `caused_by`; no shop id; (a) `where_the_work_stands_after` present; (b) may be omitted; a missing `caused_by` refuses `shape_wrong`; (c) refuses `shape_wrong`. |
| EX-R82 | R82 | Outcome | Current shape 3, previous 2; old code understands ≤2; a body with every Write request field (including `team`) and no `causer_person_id` | Shape check with `shape_version` 3, then 2, then each with `causer_person_id` added; then old code with 3 | 3 and 2 are accepted and the version row records the number sent; both causer bodies refuse `shape_wrong`; old code refuses 3 with `shape_wrong` or `unknown_shape_version`. |
| EX-R83 | R83 | Mechanism | The Spec names create doors | Product code constructs the values | Every value goes through its create door; no raw constructor bypass. |
| EX-R84 | R84 | Outcome | Version 4 exists; a new save lands | Version 5 is read | The named fields are present; 5 > 4; version 4 is never UPDATEd. |
| EX-R84b | R84 | both | A situation with two saved versions, a wait and a stored belongs_to_person_id | The registrar is stopped and started again with the same saved state | The newest version, its state, its waits and the stored person id read back from the situation’s own object. Undelivered notice rows across a restart are proved in piece 6.3 by EX-R71, EX-R74 and EX-R80c. |
| EX-R85 | R85 | Outcome | Pending row (S1, 6, worker, K, an empty from-situation) exists | Another with the same five parts is inserted | At most one row for that five-part key: situation, version, hearer, notice kind and from-situation. |
| EX-R86 | R86 | Outcome | Any refuse or fault | It returns | ok false, outcome refused or fault, reason_kind from the locked set, rule id present; detail does not replace reason_kind. |
| EX-R87 | R87 | Outcome | A valid write; required writes landed | `accept_situation_write` completes | `{ ok: true, outcome: "situation_write_save_done", version_number }`; the public doors match the In/Out table. |
| EX-R88 | R88 | Deferral + Outcome | (a) full enum; (b) a forbidden author × kind; (c) a missing required partner | Submit | (a) stays OI3; (b) refuses `author_not_allowed`; (c) refuses `parts_missing`. |

### Exact Group 6 — R89–R96

| ID | Checks | Tier | Given | When | Then |
|---|---|---|---|---|---|
| EX-R89 | R89 | Outcome | A refusal, a delivery attempt, an owed write | Level A is read after a restart | The refusal has its reason and rule id; the delivery status and owed write landing are there; an erasure of the situation removes them. |
| EX-R90 | R90 | Outcome | (a) builder recording on; (b) beta build; (c) a refusal | Runtime | (a) Level B records, with the running stage, never a fixed “local”; (b) Level B is stripped; (c) the refusal line carries its rule id. |
| EX-R90b | R90 | both | TEND_STAGE missing, then an unknown name, then “beta”, then “local” | Level B recording is asked for | It records in none of the first three and in the last only; a fallback to “local” is refused. |
| EX-R91 | R91 | both | The two stop switches | Stop saving is thrown; then pause notice delivery; then a third switch is tried | Stop saving refuses a new write `stopped` while reads answer; pause keeps the pending rows and arms no new alarm while saves continue; there is no third switch door. |
| EX-R92 | R92 | both | A configurator throws stop saving for Bloom; a product-team member tries it for all alone, then with a second | The switches are used | Bloom stops; the alone try is refused; the two-person try works; each use is recorded with who, when, switch and business. |
| EX-R93 | R93 | both | Saving stopped for Bloom | A write arrives; a read arrives; a save already past the switch finishes | The write refuses `stopped`; the read answers; the earlier save finishes. |
| EX-R94 | R94 | both | Delivery paused | A save commits; the alarm fires | The pending rows stay; no new alarm is armed; saving continues. |
| EX-R95 | R95 | both | Writes stopped or the store unreachable | An arrival comes in | It is held where it came in; nothing is lost. |
| EX-R96 | R96 | Mechanism | Product code | It is searched for test switches (seed, set tip, fail next, fixed counters) | None is in product code; the test-only behaviour lives in test code. |

### Exact Group 7 — R97–R103

| ID | Checks | Tier | Given | When | Then |
|---|---|---|---|---|---|
| EX-R97 | R97 | both | A store door and a hearer door, each settling only after a delay (a promise settled by a later call) | Each is called | The caller has not continued before the delay ends; the late answer is not treated as failed. |
| EX-R98 | R98 | both | A save whose notice has been delivered | The save’s reply lists pending rows | The delivered hearer is not listed; a hearer appears only while its pending row is undelivered, so situation_durable_object.ts:114-127 lists no delivered row. |
| EX-R99 | R99 | both | Marks valued `true`, `"false"`, `0`, `null`, `""` and a missing field | The hearer map reads them | Only `true` is present; the rest are absent, also in change_kind_hearer_map.ts:113-128. |
| EX-R100 | R100 | both | A write whose partners and payload hold nested objects | The version saves, then the caller changes its nested objects | The stored version is unchanged, including its nested partners and payload (version_row_contract.ts:68-69 stores a deep copy). |
| EX-R101 | R101 | both | `situation_registrar/wrangler.toml` | It is parsed | Each of the four data classes is under `new_sqlite_classes` in one migration and none under `new_classes`; a class deployed without SQLite is never switched in place. |
| EX-R103 | R103 | both | A request reaching the object with no settings header | The route is called | It refuses `private_door_settings_missing` with rule id R103; nothing is saved. |

---

## Open items

Present-tense Exact deferrals. Module law and locked Exact above still hold.

| ID | Open item |
|---|---|
| OI3 | Full frozen enums for every `change_kind` name and full partner map cells |
| OI4 | Exact families for consent, status-check, owner-alert, link, and first-time register-number paths beyond locked meeting-point / hearer-named rows — not locked yet |
| OI5 | Word-for-word refusal display strings (if any); `reason_kind` remains the contract until then |
