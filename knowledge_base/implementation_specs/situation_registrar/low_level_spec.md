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
| A number is recorded with no source | `check_parts_saved_together` | Refuse `number_source_missing` |
| A link is made with no known reason | `check_parts_saved_together` | Refuse `link_reason_unknown` |

**Check order inside the runner.** shape → parts → writer → one tip read through the situation store’s only door → idempotency replay → person → state move → base version. First refuse wins; later checks do not run. If idempotency finds a finished key, return success immediately and do not run person, state or base checks and do not append. If it finds an unfinished key, do not append either; finish its owed writes first.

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
| Algorithm | Required fields present; types/shapes match the named write type; unknown extra fields refuse; `causer_person_id` is an unknown extra and refuses `shape_wrong`; `shape_version` accepted only for current and previous; `team`, when present, requires `built_on_version` 0; on the first version at least one of `team` and `belongs_to_person_id` is present. |
| Does not | Author table; version race; state moves. |
| On failure | Refuse `shape_wrong` or `unknown_shape_version`. |

**`check_parts_saved_together`**

| Topic | Rule |
|---|---|
| Product job | Refuse when something that must be saved together is missing or malformed. |
| Shape | Plain function. |
| Algorithm | Lookup fixed table: change kind → required partner fields. Check each wait add (id, description, end condition) and each cancel (the wait exists on this situation). Check each number entry has a source. Check each link has a known reason. Check each opened-for write: the asking situation is listed in this shop’s register, it is not this situation, and the request id matches `^[A-Za-z0-9_.-]{1,64}$`. |
| Does not | Infer which wait a reply cancels; decide business merit. |
| On failure | Refuse `parts_missing`, `wait_unknown`, `wait_id_reused`, `number_source_missing`, `link_reason_unknown`, `opened_for_situation_unknown`, or `opened_for_itself`. |

**`check_writer_allowed`**

| Topic | Rule |
|---|---|
| Product job | Refuse when this author may not make this kind of change. |
| Shape | Plain function. |
| Algorithm | First compare the body’s `written_by` with the door settings’ author; a difference refuses `author_not_allowed`. Then lookup fixed table (author × change kind) with the settings’ author. Example: situation worker + completed → deny. `link` and `unlink` are not situation writes. Erasure carry-out is refused on this path. |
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
| Algorithm | Insert version N+1 with who wrote it, why, when, what caused it, the person it belongs to, and payload fields the Spec names; never UPDATE an older version row. State is the proposed value, or the tip’s, and never an invented default. |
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
| Algorithm | Insert pending rows into **one** pending table: (1) acting hearers from the change-kind → hearer map and typed marks; (2) owed writes — the person-file copy always (when the situation has a person), the created Situation or Person row, the number rows when `numbers_first_recorded` is non-empty, and the link rows made by this save; (3) the owed arrivals this save owes: a withdrawal when it ends a wait on another situation, a return when it ends an asked situation. An owed arrival is an owed write with hearer `situation_store:<destination_situation_id>`, notice kind `withdrawn_arrival` or `return_arrival`, and `from_situation_id` the sender, with the version that owes it. Omit the writer as an acting hearer. |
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

**Who may call whom.** Registrar write path after freshness, or this object’s alarm handler, calls `run_deliver_pending_notices`. Only this folder marks notice rows delivered. Does not append versions; does not call AI; does not set wait time-signals.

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
| Calls | Load undelivered → `deliver_one_pending_notice` per row with a 10-second time limit → count the try → `mark_notice_delivered` on success → `arm_retry_alarm` if any remain. |
| On failure | Leave failed rows pending; arm retry; do not roll back the version. |
| Does not | Rebuild the hearer table; append versions; set wait time-signals. |

**`deliver_one_pending_notice`**

| Topic | Rule |
|---|---|
| Product job | Hand one pending notice to its hearer. |
| Shape | Plain function; the hearer door is asynchronous. |
| Algorithm | Invoke the hearer named on the row with typed payload (situation, version, kind, hearer). Do not invent extra hearers. |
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
| `opened_for_another_situation` | When opened for one: asking situation and version, request id, question, what may be shown, deadline, part asked (inform, approve, do the work, and so on). |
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

- **A link is a register row.** It is written by the register door with the write that makes it: during a tool call (the save’s owed link row), or by memory and knowledge when a number matches. It never adds a version and wakes no acting part. Removal is a marked row, never a delete.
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
| H6 | What the worker concludes | Situation worker | Conversation manager’s update decision; memory and knowledge |
| H7 | Wait on an outside system | Situation worker | Also the status-check service |
| H8 | Change that may be an owner alert | Situation worker | Also the owner view |
| H9 | A version of a person’s situation whose “opened for” field names a central situation (reason central) | Situation worker | Also intake, as an arrival for the central situation |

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
| Worker conclusion kinds (`worker_understanding`, `plan`, `facts`, `conflicts`, `next_step`, `what_should_be_said`, `waits`, `outcomes`, `work_item`, `split_reroute`, `reopened`, `handoff`, `reply_with_wait_cancel`, `step_started_unknown`, and other worker conclusion kinds in the author table) | H6 | Conversation manager update decision; memory and knowledge |
| Worker save that includes an outside-system wait (typed mark) | H7 | H6 set, **plus** status-check service |
| Worker save marked owner-alert-shaped (typed mark) | H8 | H6 set, **plus** owner view |

Omit the writer as an acting hearer. The owed writes (person file; created row; number row; link row) are separate rows in the same pending table — not chosen from this map. The central arrival is H9, decided by the write’s “opened for” field (reason central), not by a change kind.

---

## Author, partner, and state tables

### Author × change_kind (allow)

| change_kind (examples; hearer map names these) | Allowed `written_by` |
|---|---|
| `arrival_needs_work` / `answered_from_holds` / `opt_in` / `opt_out` / `update_worth_telling` / `platform_rule_version` / `completed` | `conversation_manager` |
| `worker_understanding` / `plan` / `facts` / `conflicts` / `next_step` / `what_should_be_said` / `waits` / `outcomes` / `work_item` / `split_reroute` / `reopened` / `handoff` / `reply_with_wait_cancel` / `step_started_unknown` | `situation_worker` |

Any other pair → refuse `author_not_allowed`. `link` and `unlink` are not situation writes: the register door takes them. A link made during a tool call (opened for, handed on from) is authored by the conversation manager of the opened situation’s person and written with that save. Memory and knowledge authors every link found later and maintains all links. Erasure carry-out is refused on this path. Exact may freeze the full enum of `change_kind` names; this table’s partitioning by author is law.

### Partners required (examples; Exact freezes the full map)

| change_kind | Required partners |
|---|---|
| completed / closure | `outcome` |
| work_item | the other situation and the request it waits on |
| handoff | `new_owner` (pending until accept) |
| reply_with_wait_cancel | wait cancel set for the wait it answers |
| step_started_unknown | wait the tool declared |
| answered_from_holds | mark naming what was told |
| opened_for | asking situation, request id, question, deadline |

Missing → refuse `parts_missing`.

### where_the_work_stands moves

Values: `running`, `waiting`, `blocked`, `completed`.

| From → to | Who may write it |
|---|---|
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
| `opened_for_situation_unknown` | The situation an opened-for write asks for is not listed in this shop’s register. |
| `opened_for_itself` | An opened-for write names its own situation. |
| `send_budget_spent` | The three sends per pair in 24 hours are used up. |
| `number_source_missing` | A number is recorded with no source. |
| `link_reason_unknown` | A link names no known reason. |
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
| `author_not_allowed` | author × change_kind | R45 |
| `parts_missing` | required partner missing or malformed | R46 |
| `parts_missing` | malformed wait add | R50 |
| `state_move_not_allowed` | state move | R47 |
| `built_on_old_version` | base older than tip (also the second writer) | R48 |
| `base_version_missing` | built-on does not exist | R48 |
| `idempotency_key_reused_with_different_content` | same key, different content | R44 |
| `wait_unknown` | cancel of an unknown wait | R50 |
| `wait_id_reused` | add with an existing wait id | R50 |
| `person_mismatch` | `belongs_to_person_id` differs | R52 |
| `object_name_is_not_this_shops` | object name vs message id | R35 |
| `id_shape_wrong` | object name vs message id | R35 |
| `id_shape_wrong` | create door given a raw name or constructor | R30 |
| `opened_for_situation_unknown` | asking situation not in this shop’s register | R46 |
| `opened_for_itself` | opened-for names itself | R46 |
| `send_budget_spent` | send over budget (stored in the receiving object) | R16 |
| `number_source_missing` | number entry with no source | R12 |
| `link_reason_unknown` | link with an unknown reason | R9 |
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
| `when` | Time saved, from Tend’s one clock. |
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
| `notice_kind` | Kind aligned with the hearer table / owed write, or an owed arrival (withdrawn, return). |
| `from_situation_id` | Present exactly on owed-arrival rows: the situation the arrival came from. Absent on every other row. |
| `delivered` | Whether it finished. |
| `attempt_count` | How many tries so far, failed ones included. |

Uniqueness: one row per `(situation_id, version_number, hearer, notice_kind, from_situation_id)`, an absent `from_situation_id` being the empty string.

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
| `read_person_file` | Person id | That person’s record and own situation copies |
| `look_up_person_for_address` | Address | Person id, no person, or a typed “cannot read” |
| `bind_address_to_person` | Address + person id | The stored owner, first bind wins |
| `read_situations_under_number` | Number kind + number | Every situation listed, or a typed “cannot read” |
| `read_unassigned_situations_for_team` | Team | Every unassigned situation of that team, or a typed “cannot read” |
| `read_created_rows_in_register` | none | Every created row (kind, id, created time, team, unassigned mark), or a typed “cannot read” |
| `read_current_understanding_for_situation` | Situation id | The stored understanding, or empty |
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
| A-notice | Notice delivery success / still-pending after tries (structured, no secrets) |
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

Present-tense must / must-not / when / order sentences. Exact rows below trace to these IDs. <!-- Phase E Wave 1 R1–R86 -->

### A — Product law

| ID | Rule |
|---|---|
| R1 | Every situation write goes through the Situation Registrar; intake and the situation worker never call each other. |
| R2 | Version, wait rows for that save, and pending notice rows save together; crash after commit still leaves pending rows. |
| R3 | Notices deliver at least once; retry until done; a second delivery changes nothing. |
| R4 | Answered-from-holds wakes memory and knowledge only — not the situation worker to reason. |
| R5 | Needs-work (and other hearer rows that name the worker) wake the situation worker; memory and knowledge also hear on needs-work. |
| R6 | The registrar never judges business merit and never calls an AI on the save path. |
| R7 | Causer person file holds the version before that person’s work ends; told-before-send requires that person’s file before tell. |
| R8 | When a version first records an order or incident number for this situation, this situation’s id is listed under that number in the business register before the save counts as done; append even if the number already lists other situations. |
| R9 | Exact truth for a notice is read from the situation the notice names; business-wide copies may lag and are not sole decision truth. |
| R10 | Each business has its own stores; no shop column; only Tend parts call the registrar. |
| R11 | Ending A (not about the business): no situation version. |
| R12 | Writers call `accept_situation_write` with built-on, author, why, and `idempotency_key`. |
| R13 | Checks run: form, author, partners, tip, same-key replay, state move, base — before save. |
| R14 | Completed same `idempotency_key` → success with existing version; no append. |
| R15 | Tip newer than built-on → refuse `built_on_old_version`; save nothing; writer re-reads with a new key. |
| R16 | Pending notice rows are one table: hearer-table acting hearers plus freshness destinations (causer person file always; register when first-time number). |
| R17 | Writer success returns after required freshness; delivery may continue or retry after. |
| R18 | Crash after commit before deliver: pending remain; alarm/restart drains; second deliver no-op. |
| R19 | Remolding person-file freshness into “wait for a business-wide queue” is forbidden. |
| R20 | Notice routing uses the change-kind → hearer map and typed writer marks only — never message meaning; a writer never hears its own write. |
| R21 | H1 / `arrival_needs_work` → situation worker + memory and knowledge. |
| R22 | H2 / `answered_from_holds` → memory and knowledge only — never the situation worker. |
| R23 | H3 opt-in/out → also communication consent. |
| R24 | H4 platform-rule → worker + memory and knowledge. |
| R25 | H5 completed → worker (remove check-in) + memory and knowledge. |
| R26 | H6 worker conclusion → conversation manager update decision + memory and knowledge. |
| R27 | H7 outside-system wait → also status-check service. |
| R28 | H8 owner-alert-shaped → also owner view. |
| R29 | H9 outreach situation version → also intake as arrival for the central situation. |
| R30 | H10 link → no acting hearer; a link never carries a change. |
| R31 | Conversation manager holds intake, its arrival and update loops, and communication; the situation worker is a separate part; communication does not contain the conversation manager. |
| R32 | Co-save + delivery/retry/second-copy live in this Spec — not a second delivery-only Spec. |
| R33 | This Spec does not own full book-of-waits lookup or full register-and-people modules; save-path freshness meeting points stay here. |
| R34 | Refuse outcomes are return values (not throws); `reason_kind` is the contract (display strings may stay open). |

### B — Structure / outer door

| ID | Rule |
|---|---|
| R35 | Top folders are exactly `write_checks/`, `situation_save/`, `save_path_freshness/`, `notice_delivery/` along the save call chain. |
| R36 | Rejected top maps: versions vs notices folders; one folder per Durable Object class pulling full person/register modules; callers stitching the four doors themselves. |
| R37 | `accept_situation_write` alone chains checks → save → freshness → start of delivery. |
| R38 | Tip/situation-store read sits outside the four-folder map (Repository door), not a fifth top folder. |

### C — `write_checks`

| ID | Rule |
|---|---|
| R39 | Nothing is saved in this folder; refusals use fixed tables only (not wisdom or message meaning). |
| R40 | Must not refuse solely because a reply failed to cancel the wait it answers. |
| R41 | Check order: shape → writer → parts → tip read → idempotency replay → state → base; first refuse wins. |
| R42 | Idempotency hit → immediate success with existing version; skip state/base/save. |
| R43 | Checks are plain functions; no mutable checker object; no mega-function; no Strategy/Adapter/factory of checkers; checks never open SQLite. |
| R44 | Runtime shape is handwritten; no Zod; unknown extras refuse. |
| R45 | Tip read only through the situation store door; tip unavailable → fault `store_unavailable`; nothing saved. |
| R46 | Author × change_kind allow-table: only listed partitions; any other pair → `author_not_allowed`. |
| R47 | Missing required partners → `parts_missing` (examples locked; full map cells may stay open). |
| R48 | State values: `running`/`waiting`/`blocked`/`completed`; worker may move to running/waiting/blocked; only conversation manager to completed; worker blocked→completed → `state_move_not_allowed`. |
| R49 | Base: newer tip → `built_on_old_version`; missing base → `base_version_missing`. |
| R50 | New intent + new key must re-check including base; same key after success does not append. |

### D — `situation_save`

| ID | Rule |
|---|---|
| R51 | One transaction: append version → wait rows → pending notices → commit; all or none. |
| R52 | Crash before commit → nothing new; after commit → pending rows exist for retry. |
| R53 | Append version N+1 only; never UPDATE an old version. |
| R54 | Wait adds/cancels for this save in the same transaction; must not update business-wide waits copy or set wait time-signals here. |
| R55 | Build pending rows: acting hearers from the change-kind → hearer map + freshness destinations (`causer_person_id` always; register when `numbers_first_recorded` non-empty); omit writer as acting hearer; no second pending-freshness table. |
| R56 | This folder must not deliver, must not write person file/register, must not call AI, must not save-then-notice outside the transaction, must not have the writer broadcast to hearers. |

### E — `save_path_freshness`

| ID | Rule |
|---|---|
| R57 | After commit: write causer person file; if first-time number, write register; then save-done; then toward delivery. |
| R58 | Save-done waits only for required freshness — not for acting-hearer delivery. |
| R59 | Forbidden: wait for business-wide queue/index; lag-and-merge duplicates; distributed transaction across situation+person+register; wait on business index/meaning vectors for save-done. |
| R60 | On required freshness failure: retry from pending; do not report save-done while missing. |
| R61 | Second apply of the same freshness notice is no-op; delivery may drain leftover freshness rows. |
| R62 | Told-before-send reuses `write_version_into_person_file` on the send path. |
| R63 | Save path writes causer only into person file — not every watcher (others by notice). |

### F — `notice_delivery`

| ID | Rule |
|---|---|
| R64 | Drain: load undelivered → deliver one → mark on success → arm retry alarm if any remain. |
| R65 | Deliver failure: leave pending; arm retry; do not roll back the version. |
| R66 | Delivery-retry alarm ≠ wait time-signal; arm only if undelivered remain. |
| R67 | First day: direct invoke + pending + alarm; platform queue not required day one. |
| R68 | Deliver must not run before the situation transaction committed; must not rebuild/re-judge the hearer table at deliver time. |
| R69 | Deliver only the hearer on the row with typed payload; no invented extra hearers. |
| R70 | Only this folder marks notices delivered; must not append versions, run write_checks, call AI, set wait time-signals, or send customer channel messages. |
| R71 | Backoff numbers for the retry alarm stay open (OI2) — not invented here as locked values. |

### G — Shapes / tables / contracts

| ID | Rule |
|---|---|
| R72 | Write carries `shape_version`, `situation_id`, `built_on_version` (`0` = first only), `idempotency_key`, `written_by`, `change_kind`, `causer_person_id`, `numbers_first_recorded` (list, may be empty), `why`, `partners`, `payload`; optional `where_the_work_stands_after` when moving state; no shop id in body. |
| R73 | New code accepts current and previous `shape_version`; old code refuses newer (`shape_wrong` / `unknown_shape_version`). |
| R74 | When Spec names a create door, product code must use it — no raw constructor bypass. |
| R75 | Version row minimum fields as Spec; strictly increasing `version_number` per situation. |
| R76 | Pending notice uniqueness: `(situation_id, version_number, hearer, notice_kind)`. |
| R77 | Refuse/fault result shape: `ok`, `outcome`, `reason_kind` from the locked set; optional `detail` does not replace `reason_kind`. |
| R78 | Success: `ok: true` with `version_number` after required freshness. |
| R79 | Public doors In/Out as Spec table; no alternate write door that bypasses the chain. |
| R80 | Full frozen change_kind enum and full partner map cells stay open (OI3); partitioning and refuse behavior still law. |

### H — Logging

| ID | Rule |
|---|---|
| R81 | Level A = permanent product evidence (ledger, refuse outcomes with `reason_kind`, notice delivery status); lives with the product record. |
| R82 | Level B = temporary workbench microscope; not the business DB; stripped in beta/production. |
| R83 | Workbench stage/depth configures how much B is shown/recorded; it does not redefine A. |
| R84 | No new Level A kinds beyond ledger / check outcomes / notice status; no parallel free-text A log. |
| R85 | When B recording is on: B-door on the five named doors; B-refuse with `reason_kind` + rule id; B-changed for the named mutations; B-cross on deliver to a hearer. |
| R86 | Private helpers inside a folder need no B line. |

---

## Exact

Fixture names (Bloom, Meera, tip version numbers, order ids, idempotency keys) are test fixtures, not production constants. Backoff numbers stay OI2. Display strings stay OI5. Full change_kind / partner enums stay OI3.

### Exact Group 1 — R1–R22

**Exact yet? = Yes** for the rows in this table.

| ID | Checks | Tier | Given | When | Then |
|---|---|---|---|---|---|
| EX-R1 | R1 | both | Bloom; Ending C path; intake has not called the worker | Conversation manager calls `accept_situation_write` | Write enters only through the Situation Registrar; no direct intake↔worker call. Call chain: `accept_situation_write` → `write_checks` → `situation_save` → `save_path_freshness` → start of `notice_delivery`. |
| EX-R2 | R2 | both | Tip newest = 5; checked write built on 5 with a wait add | `run_situation_save` commits | Version 6, that wait-row change, and pending notice rows for version 6 land together. Crash after commit still leaves those pending rows. Transaction order: append version → wait rows → pending notices → commit. Rejected: write notices outside the transaction; rewrite an old version. |
| EX-R3 | R3 | both | Undelivered pending row for version 6 to memory and knowledge | Deliver once, then deliver the same row again | First success marks delivered; second delivery changes nothing. Drain: load undelivered → deliver one → mark on success; on failure leave pending and arm retry. Retry backoff numbers remain OI2. |
| EX-R4 | R4 | both | Conversation manager write `change_kind` = `answered_from_holds`; tip allows save | `accept_situation_write` succeeds through save | Pending acting hearer includes memory and knowledge only — not the situation worker. Rows built from change-kind → hearer map H2; delivery does not re-decide hearers. |
| EX-R5 | R5 | both | Conversation manager write `change_kind` = `arrival_needs_work`; tip allows save | `accept_situation_write` succeeds through save | Pending acting hearers include situation worker and memory and knowledge. Rows built from change-kind → hearer map H1. |
| EX-R6 | R6 | both | Write that is form-valid, author-allowed, and base-fresh | `accept_situation_write` runs | No refuse for business merit; no AI invoked on the save path. |
| EX-R7 | R7 | both | Meera is causer; version 6 committed with person-file freshness pending | `run_save_path_freshness` / causer person-file write; later told-before-send | Causer person file holds version 6 before work ends; told-before-send sees that version in that person’s file before tell. |
| EX-R8 | R8 | both | Version first records order number `ORD-1001` in `numbers_first_recorded`; (a) register has no prior row; (b) register already lists situation S-other under `ORD-1001` | `run_save_path_freshness` after commit | (a) Register lists this situation under `ORD-1001` before save-done. (b) Register still appends this situation under `ORD-1001`; save-done does not skip the append. Writer success does not return while a required first-record write is missing. Rejected: lag-and-merge duplicates; wait for business-wide queue/index; skip append because the number already existed. |
| EX-R9 | R9 | Outcome | Notice delivered for situation S version 6; business-wide copy still shows an older tip | A part that needs exact truth acts on that notice | Exact read is from situation S named by the notice — not from the lagging business-wide copy alone. |
| EX-R10 | R10 | both | Bloom Durable Object binding; write body has no shop field | Tend author part calls `accept_situation_write` | Business isolation from object binding; no shop column as authority; outside words do not call the registrar directly. |
| EX-R11 | R11 | Outcome | Non-business arrival; fixed code chooses Ending A | Conversation manager finishes that arrival path | No situation version written. |
| EX-R12 | R12 | both | Write naming built-on, author, why, and idempotency key `idem-meera-1` | Writer calls `accept_situation_write` | Entry is that outer door. Missing required fields refuse with `reason_kind` `shape_wrong`; nothing saved. Display strings remain OI5. |
| EX-R13 | R13 | both | Write that fails author (fixture: situation worker + completed) | `run_write_checks` | Refuse `author_not_allowed`; `situation_save` not called; nothing saved. Check order: shape → writer → parts → tip → idempotency → state → base; first refuse wins. |
| EX-R14 | R14 | Outcome | Version 6 already committed under idempotency key `idem-meera-1` | `accept_situation_write` retries with the same key | `{ ok: true, version_number: 6 }`; no version 7; `situation_save` not called. |
| EX-R15 | R15 | both | Tip newest = 6; write built on 5; new idempotency key | `accept_situation_write` | Refuse `built_on_old_version`; nothing saved; tip still 6. Writer must re-read and retry with a new key. |
| EX-R16 | R16 | both | `change_kind` = `arrival_needs_work`; `causer_person_id` = Meera; `numbers_first_recorded` empty | `build_and_write_pending_notice_rows` in the save transaction | Acting hearers from H1 map (worker + memory and knowledge); causer person-file freshness row; no register freshness row. No second pending-freshness table. |
| EX-R17 | R17 | Outcome | Situation commit done; required causer freshness landed; an acting-hearer pending row still undelivered | Writer receives the return from `accept_situation_write` | Success returned; undelivered acting-hearer row may still be pending for later delivery. |
| EX-R18 | R18 | both | Version 6 committed with undelivered pending rows; process crashes before deliver | Object restarts or delivery-retry alarm runs deliver; same row delivered again | Pending rows still present after crash; drain delivers them; second delivery changes nothing; version 6 remains. Retry backoff numbers remain OI2. |
| EX-R19 | R19 | Mechanism | Causer freshness for Meera’s first situation after her first message | Save-path freshness runs | Uses person-file write with pending + retry; must not wait on a business-wide queue/index or lag-and-merge. |
| EX-R20 | R20 | both | Situation worker writes a conclusion version | `build_and_write_pending_notice_rows` | Writer omitted as acting hearer; rows from hearer table + typed fields only — not message meaning. |
| EX-R21 | R21 | Outcome | Conversation manager H1 needs-work save | Pending notice rows built and delivered | Notices go to situation worker and memory and knowledge. |
| EX-R22 | R22 | Outcome | Conversation manager H2 answered-from-holds save | Pending notice rows built and delivered | Notice goes to memory and knowledge only — not the situation worker. |

### Exact Group 2 — R23–R44

**Exact yet? = Yes** for the rows in this table.

| ID | Checks | Tier | Given | When | Then |
|---|---|---|---|---|---|
| EX-R23 | R23 | Outcome | Conversation manager write is opt-in or opt-out (fixture); tip allows save | Save commits | Pending acting hearers include communication consent (H3). Deeper consent-path Exact remains OI4. |
| EX-R24 | R24 | both | Conversation manager write `platform_rule_version`; tip allows save | Save commits | Pending acting hearers are situation worker and memory and knowledge (H4). Rows built from the hearer table; writer not listed as hearer. |
| EX-R25 | R25 | both | Conversation manager write `completed`; tip allows save | Save commits | Pending acting hearers include situation worker (remove check-in) and memory and knowledge (H5). |
| EX-R26 | R26 | both | Situation worker conclusion write (fixture kind); tip allows save | Save commits | Pending acting hearers include conversation manager update decision and memory and knowledge (H6); writer omitted as hearer. |
| EX-R27 | R27 | Outcome | Situation worker write saves an outside-system wait (fixture) | Save commits | Pending acting hearers also include the status-check service (H7). Deeper status-check Exact remains OI4. |
| EX-R28 | R28 | Outcome | Situation worker write marked owner-alert-shaped (fixture; concrete alert enum not invented here) | Save commits | Pending acting hearers also include the owner view (H8). Deeper owner-alert Exact remains OI4. |
| EX-R29 | R29 | both | Situation worker write is a new version of a person’s situation in an outreach (fixture) | Save commits | Pending acting hearers also include intake as an arrival for the central situation (H9). |
| EX-R30 | R30 | both | `memory_link_keeper` write is link or unlink (fixture) | Save commits | No acting-hearer pending rows for H10; a link never carries a change. Delivery must not invent acting hearers. Deeper link Exact remains OI4. |
| EX-R31 | R31 | Outcome | Product containment map as Spec law | Structure / containment asserted | Conversation manager holds intake, its arrival and update loops, and communication; the situation worker is outside it; communication does not contain the conversation manager. |
| EX-R32 | R32 | both | Checked write that requires notices | Save then deliver (or retry) | Version, wait rows for that save, and pending notice rows commit together; delivery retries until done; second delivery changes nothing. Rejected: notices outside the transaction; a second Spec owns only delivery. Retry backoff numbers remain OI2. |
| EX-R33 | R33 | both | Situation commit with or without a first-time number (fixture) | `run_save_path_freshness` | Save-path freshness meeting points run here; full book-of-waits lookup and full register-and-people modules stay out of scope. Rejected: designing the full register-and-people Spec here; waiting for a business-wide queue as the meeting point. |
| EX-R34 | R34 | Outcome | Write that fails a named check (fixture per `reason_kind`) | `accept_situation_write` / `run_write_checks` returns | Result is a return value, not a throw; `reason_kind` is from the locked set. Display strings remain OI5. |
| EX-R35 | R35 | both | Situation Registrar component map for this Spec | Structure asserted | Top folders are exactly `write_checks/`, `situation_save/`, `save_path_freshness/`, and `notice_delivery/` on the save call chain. |
| EX-R36 | R36 | Mechanism | Proposed Rejected top maps (fixture labels) | Structure / ownership gate | Rejected: versions folder versus notices folder; one folder per Durable Object class that pulls full person/register modules; callers stitching the four folder doors themselves. |
| EX-R37 | R37 | both | Valid write (fixture) | Writer calls `accept_situation_write` | Success path runs checks → save → freshness → start of delivery. Callers do not stitch the four folder doors. |
| EX-R38 | R38 | both | `write_checks` needs a tip | Tip read in the check pipeline | Tip / situation-store is not a fifth top folder; tip goes through the situation store’s only door; checks never open SQLite. |
| EX-R39 | R39 | both | Refuse or pass from `run_write_checks` (fixture) | Checks complete | Nothing is saved in `write_checks`; refuse reasons come from fixed tables only — not wisdom or message meaning. |
| EX-R40 | R40 | Outcome | Reply write whose wait-cancel partners are present (fixture); story “failed to cancel” in business terms | `run_write_checks` | Must not refuse solely because the reply failed to cancel the wait it answers. Missing required cancel partners may still refuse `parts_missing`. |
| EX-R41 | R41 | Mechanism | Write that would fail two checks (fixture: shape wrong and author not allowed) | `run_write_checks` | Order is shape → writer → parts → tip → idempotency → state → base; first refuse wins; later checks do not run. |
| EX-R42 | R42 | both | Tip shows completed idempotency key K with version N (fixture) | `run_write_checks` with the same key | Success with existing version N; `situation_save` not called. After tip, idempotency hit skips state, base, and save. |
| EX-R43 | R43 | Mechanism | `write_checks` module under mechanism audit | Mechanism audit of check design | Plain check functions and plain runner; no mutable checker object across calls. Rejected: mega-function of all ifs; Strategy plug-ins; Adapter for an outside API; object factory of checkers; each check opening SQLite. |
| EX-R44 | R44 | both | Write body with an unknown extra field (fixture) | Shape check / `accept_situation_write` | Refuse `shape_wrong`; nothing saved. Runtime checks are handwritten; no Zod (or similar) on this path. |

### Exact Group 3 — R45–R63

**Exact yet? = Yes** for the rows in this table.

| ID | Checks | Tier | Given | When | Then |
|---|---|---|---|---|---|
| EX-R45 | R45 | both | Write otherwise checkable; tip door returns unavailable (fixture) | `run_write_checks` / `accept_situation_write` | `{ ok: false, outcome: "fault", reason_kind: "store_unavailable" }`; nothing saved. Tip read only via the situation store’s only door; checks do not open SQLite. |
| EX-R46 | R46 | Outcome | Tip readable; unused key; (a) conversation manager + `completed`; (b) situation worker + `completed` | Author check | (a) author check passes; (b) refuse `author_not_allowed`; nothing saved. Full change_kind enum freeze remains OI3. |
| EX-R47 | R47 | Outcome | (a) completed/closure with partner `outcome` missing; (b) work_item with partner `owner` present (fixture) | Parts check | (a) refuse `parts_missing`; nothing saved; (b) parts check passes. Full partner map remains OI3. |
| EX-R48 | R48 | both | (a) tip `where_the_work_stands` = blocked; worker proposes completed; (b) tip running; conversation manager proposes completed | State-move check | (a) refuse `state_move_not_allowed`; nothing saved; (b) allowed. Decision is tip × proposed table lookup — not merit judgment. |
| EX-R49 | R49 | both | Tip newest = 6; (a) built_on = 5 with a new key; (b) built_on = 99 nonexistent | Base check after tip and idempotency miss | (a) refuse `built_on_old_version`; tip still 6; nothing saved; (b) refuse `base_version_missing`; nothing saved. Not treated as already-saved. |
| EX-R50 | R50 | both | (a) version 7 already committed under key K1; (b) tip 7; retry with new key K2 and built_on 6 | `accept_situation_write` | (a) `{ ok: true, version_number: 7 }`; no second append; `situation_save` not called; (b) not already-saved; base check runs; refuse `built_on_old_version`; nothing saved. Idempotency hit skips state, base, and save. |
| EX-R51 | R51 | both | Checked write; (a) pending-notice insert fails mid-transaction (fixture); (b) commit succeeds | `run_situation_save` | (a) roll back; no new version, wait change, or pending rows; (b) order begin transaction → append version → wait rows → pending notices → commit. |
| EX-R52 | R52 | both | (a) transaction open, crash before commit; (b) transaction committed version 7 + waits + pending, then crash | Crash / abort | (a) tip unchanged; nothing new; (b) version 7 and pending rows still exist for retry. |
| EX-R53 | R53 | both | Tip 3 holds address “12 MG Road” (fixture); checked correction write | Append version commits | Version 4 holds the new payload; reading version 3 still shows “12 MG Road”. INSERT N+1 only; never UPDATE an older version. |
| EX-R54 | R54 | both | Checked write names wait cancel W1 (fixture) | Save commits | Situation wait rows reflect W1 cancel with the new version in the same commit. Must not update the business-wide waits copy or set wait time-signals here. |
| EX-R55 | R55 | both | Worker save; hearer table names conversation manager as acting hearer; causer P1 (fixture) | Build pending rows commits | Pending rows include conversation manager acting hearer and causer person-file freshness; no acting-hearer row for the worker writer. One pending-notice table only — no second freshness table. |
| EX-R56 | R56 | Mechanism | Checked write on the situation_save path | `run_situation_save` | Folder does not deliver; does not write person file or register; does not call AI; does not write notices outside the transaction; writer does not invoke hearers. |
| EX-R57 | R57 | both | Version 8 committed; causer P1; version first records order `ORD-1` (fixture) | `run_save_path_freshness` | Causer person file holds version 8; register holds `ORD-1`; then save-done; then toward delivery. Call order: causer person file → register if required → save-done → toward delivery. |
| EX-R58 | R58 | both | Version 8 committed; causer freshness landed; register not required; acting-hearer still undelivered | Writer observes `accept_situation_write` result | `{ ok: true }` (save-done); undelivered acting-hearer may still exist. Save-done does not wait for acting-hearer delivery. |
| EX-R59 | R59 | Mechanism | After situation commit; freshness in progress | Freshness / save-done decision | Must not wait for a business-wide queue or index; must not lag-and-merge duplicates; must not use one distributed transaction across situation + person + register; must not wait on business index or meaning vectors for save-done. |
| EX-R60 | R60 | both | Version 9 committed; required first-time register pending; causer write succeeded; register write fails (fixture) | `run_save_path_freshness` | Save-done not reported; register freshness remains pending for retry. |
| EX-R61 | R61 | both | Causer person file already holds version 9; same freshness notice applied again | Freshness apply / leftover drain | Second apply is a no-op; person file still shows version 9 once. Delivery may drain leftover freshness rows; second apply stays harmless. |
| EX-R62 | R62 | Mechanism | Send path needs told-before-send for person P2 and version V (fixture) | Told-before-send runs | Uses `write_version_into_person_file` (same door as save-path causer write); does not append situation versions from this call. |
| EX-R63 | R63 | both | Situation has causer P1 and watcher P2; version 10 commits (fixture) | Save-path person-file step | Only causer P1 person file is written on the save path; P2 is not written here (others by notice). |

### Exact Group 4 — R64–R86

**Exact yet? = Yes** for the rows in this table (except EX-R71 and the full-enum half of EX-R80, which defer to open items as stated in Then).

| ID | Checks | Tier | Given | When | Then |
|---|---|---|---|---|---|
| EX-R64 | R64 | both | Situation has undelivered pending rows P1 and P2 after commit and freshness (fixture) | `run_deliver_pending_notices` | Each successful deliver is marked delivered; failures stay pending. Path: load undelivered → deliver one → mark on success → arm retry iff any remain. Zero undelivered → no deliver calls and no retry alarm armed. |
| EX-R65 | R65 | both | Version 7 committed with undelivered notice N; hearer returns failure (fixture) | Deliver runs | Version 7 still present; N undelivered; retry alarm armed. No version roll-back. |
| EX-R66 | R66 | both | (a) undelivered remain after drain; (b) all pending notices delivered | Arm path | (a) a delivery-retry wake is scheduled on this situation object — not a wait time-signal; (b) no useless delivery-retry alarm left. Must not set wait due-times for people or dates. |
| EX-R67 | R67 | both | Day-one transport as Spec | `deliver_one_pending_notice` | Hearer is invoked directly with typed payload; pending rows plus retry alarm remain the retry story. A platform queue is not required on day one. |
| EX-R68 | R68 | Mechanism | (a) situation write transaction not yet committed; (b) pending row names hearer H from save time | Deliver attempted | (a) deliver must not run before commit; (b) invokes H from the row — does not rebuild or re-judge the hearer table. |
| EX-R69 | R69 | both | Pending row (S1, version 3, hearer = memory, notice_kind = K) (fixture) | `deliver_one_pending_notice` | Only memory is invoked with typed payload; no invented extra hearers. |
| EX-R70 | R70 | Mechanism | Successful hearer apply for pending N | Mark path in `notice_delivery` | N marked delivered. Only this folder marks delivered; path does not append versions, run write_checks, call AI, set wait time-signals, or send customer channel messages. |
| EX-R71 | R71 | Deferral | Undelivered remain; arm chooses delay | `arm_retry_alarm` | Backoff numbers are not locked — open item OI2. Arm-if-remain behavior is locked under EX-R66. |
| EX-R72 | R72 | Outcome | Write carrying required fields including `causer_person_id` and `numbers_first_recorded` (may be empty); (a) moves state; (b) does not move state | Accept / shape path | Required fields present including `causer_person_id` and `numbers_first_recorded`; no shop or business id in the body. (a) `where_the_work_stands_after` present; (b) may omit it. Missing `causer_person_id` → refuse `shape_wrong`; nothing saved. |
| EX-R73 | R73 | Outcome | Fixture current shape_version = 2 and previous = 1; (a) new code receives 2 or 1; (b) old code understands only ≤1 and receives 2 | Shape check | (a) accepts for shape; (b) refuse with `reason_kind` `shape_wrong` or `unknown_shape_version`. |
| EX-R74 | R74 | Mechanism | Spec names a create door for a shape | Product code constructs that value | Goes through the named create door; raw constructor bypass is forbidden. |
| EX-R75 | R75 | Outcome | Situation S1 previously at version 4; successful next save | Read version row 5 | Minimum Spec version fields present; `version_number` = 5 > 4; version 4 is never UPDATEd. |
| EX-R76 | R76 | Outcome | Save builds pending for (S1, version 6, hearer = worker, notice_kind = K) (fixture) | Inspect pending notice store | At most one row for that four-tuple; uniqueness is preserved. |
| EX-R77 | R77 | Outcome | Any refuse or tip/store fault | Result returned | `{ ok: false, outcome: "refused" \| "fault", reason_kind }` from the locked set; optional `detail` does not replace `reason_kind`. Display strings remain OI5. |
| EX-R78 | R78 | Outcome | Valid write; required freshness destinations landed | `accept_situation_write` completes | `{ ok: true, version_number: … }` after required freshness; delivery may still run. Must not return save-done success before required freshness lands. |
| EX-R79 | R79 | both | Writer needs a situation write | Save attempted | Entry is `accept_situation_write`; chain is write_checks → situation_save → save_path_freshness → start of notice_delivery; no alternate write door bypasses that chain. |
| EX-R80 | R80 | Deferral + Outcome | (a) full change_kind enum / full partner map cells; (b) fixture forbidden author × kind; (c) fixture missing required partner | Submit | (a) full freeze remains OI3; (b) refuse `author_not_allowed`; (c) refuse `parts_missing`. |
| EX-R81 | R81 | Outcome | Committed version / refuse returned / notice delivery status change | Inspect Level A with the product record | A-version, A-refuse with `reason_kind`, and A-notice structured status are permanent product evidence. |
| EX-R82 | R82 | Outcome | (a) workbench recording on (fixture); (b) beta/production build | Runtime | (a) Level B may record and is not the business product database; (b) Level B is stripped / off. |
| EX-R83 | R83 | Outcome | Two fixture stage/depth settings; same refuse / version / notice events | Compare Level A vs Level B | Level A points unchanged; only how much Level B is recorded or shown may differ. |
| EX-R84 | R84 | Outcome | Modules return structured results | Level A emission | Only ledger, check outcomes, and notice delivery status; no parallel free-text Level A log; no new Level A kinds beyond those three. |
| EX-R85 | R85 | both | Workbench Level B recording on | Named doors enter/exit; refuse; mutations; deliver | B-door on `accept_situation_write`, `run_write_checks`, `run_situation_save`, `run_save_path_freshness`, and `run_deliver_pending_notices`; B-refuse with `reason_kind` and rule id; B-changed for named mutations; B-cross on deliver to a hearer. |
| EX-R86 | R86 | Outcome | Level B recording on; private helper inside a folder runs | Helper executes | No Level B line required for that private helper. |

---

## Open items

Present-tense Exact deferrals. Module law and locked Exact above still hold.

| ID | Open item |
|---|---|
| OI2 | Retry backoff numbers for `arm_retry_alarm` |
| OI3 | Full frozen enums for every `change_kind` name and full partner map cells |
| OI4 | Exact families for consent, status-check, owner-alert, link (no acting hearer), and first-time register-number paths beyond locked meeting-point / hearer-named rows — not locked yet |
| OI5 | Word-for-word refusal display strings (if any); `reason_kind` remains the contract until then |
