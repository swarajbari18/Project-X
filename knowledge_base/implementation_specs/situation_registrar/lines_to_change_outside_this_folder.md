# Lines to change outside this folder

> **Historical checklist.** This list predates the instruction-system migration. Old memory paths now live under `agent_memory/notes/`; the old factory file is archived at `harness/archive/software_factory_with_coding_agents.md` (old line numbers in entries below are historical). Use `core/` for active rules; this file is kept as the record of that cleanup.

The decided model is: four Durable Object classes, each with its own SQLite (Situation, Person file, Address entry, Business register); no D1 and no central database; a situation belongs to one person; no situation is merged into another; a later situation for the same problem ends as "continues in <situation>"; a person file holds only that person's own situations; a link is a register row, never a situation version.

This file lists the lines outside `knowledge_base/implementation_specs/situation_registrar/` that still say the old model, with the sentence each needs. Nothing here is edited by this writer. Grep terms used: `merge`, `merged`, `merging`, `central database`, `D1`, `copy of each situation`, `causer`, `every watcher`, `everyone else on the situation`, `other people on the situation`, `people on each situation`, `caused a version`. The command is `grep -rniE` with those terms joined by `|`, excluding `node_modules` and the generated `.workbench-instrumented/` copies; a line counts once however many terms it holds.

## Counts

| Group | Files with hits | Hits | Must-change lines listed here |
|---|---|---|---|
| Constructed architecture views | 39 | 145 | 58 |
| Agent memory | 23 | 77 | 2 |
| Registrar code (`situation_registrar/`) | 23 | 142 | 97 |
| Workbench spec | 3 | 17 | 5 |
| Root documents, including the factory | 8 | 65 | 1 |
| Level 2 and the three-level framework | 22 | 53 | 1 |
| Journey files, archive, section 9 scratch, research transcripts | 28 | 235 | 0 |

Files with hits and Hits are the grep’s own numbers. Must-change counts the file:line entries named in the sections below (a range counts once). Every other hit is left as a record of what was said, or a line that already agrees.

A line that says “never merged” agrees with the decided model and is not listed. A line that discusses D1 as a Cloudflare product (what it is made of, its limits) is a record of the research and is left.

---

## 1. Constructed architecture views

Each entry: the line now, then the replacement sentence.

**`knowledge_base/architecture/constructed_architecture_from_section12/decision_view/the_decisions.md`**

- `:203` (decision 12) "Two situations later found to be one problem — a routing mistake — are corrected by a merge, recorded with its reason" → "Two situations later found to be one problem are not merged: the later one sends what it holds to the first, ends its own waits, and closes as 'continues in <situation>', with a link row recording the reason."
- `:681` (decision 39) "The situation worker still decides splits, merges and reroutes, and the Situation Registrar carries them out" → "The situation worker still decides splits and reroutes, and the Situation Registrar carries them out; a situation for a problem already held ends as 'continues in'."
- `:682` "a merge touches two situations" → "a split or a reroute may touch two situations, and a 'continues in' ending writes a link row."
- `:703` "A merge and an erasure must visit several objects" → "An erasure must visit several objects."
- `:749` (decision 43 table, Person file row) "a copy of each situation the person is on, with its current understanding" → "that person's own situations, open and closed, each with the version it holds and its current understanding."
- `:752` (decision 43 table, Business index row) "the people on each situation" → "the person each situation belongs to."
- `:803` "The person whose arrival or action caused a version has that version in their own person file before their work ends." → "The person this situation belongs to has that version in their own person file before their work ends."
- `:805` "**Everyone else on the situation** takes the new version into their own file by notice" → delete: one person per situation, so there is no everyone-else list.

**`…/state_view/the_records.md`**

- `:54` "It writes links, splits and merges that other parts decide." → "It writes links and the splits and reroutes that other parts decide."
- `:56` "a copy of each situation the person is on" → "that person's own situations."
- `:78` (Business index row) "the people on each situation" → "the person each situation belongs to."
- `:80` (Person records row) "which also holds a copy of each situation the person is on" → "which also holds that person's own situations."
- `:131` (the split/merge/reroute row) → "A split or a reroute, with its reason | The situation worker; the Situation Registrar carries it out, since a worker never writes into another situation."

**`…/build_view/situation_registrar.md`**

- `:9` "a copy of each situation that person is on" → "that person's own situations."
- `:34` "a copy of each situation the person is on, with its current understanding" → "that person's own situations, open and closed, each with the version held and its current understanding."
- `:35` "the splits, merges and reroutes the situation worker decides" → "the splits and reroutes the situation worker decides."
- `:54` "a split, merge or reroute" → "a split or reroute."
- `:148` "the version into the causer's person file" → "the version into the person file of the person this situation belongs to."
- `:235` (Home table) "A person's record; a copy of each situation the person is on, with its current understanding" → "A person's record; that person's own situations, open and closed, with the version held and the current understanding."

**`…/build_view/overview.md`**

- `:23` "a copy of each situation they are on" → "that person's own situations."
- `:54` "It writes links, splits and merges that other parts decide." → "It writes links and the splits and reroutes that other parts decide."
- `:56` same replacement as `the_records.md:56`.

**`…/build_view/memory_and_knowledge.md`**

- `:95` (Business index) "the people on each situation" → "the person each situation belongs to."

**`…/behaviour_view/kind_04_one_to_many.md`**

- `:100` "Two situations later found to be one problem are merged, and the merge is recorded with its reason." → "Two situations later found to be one problem are not merged: the later ends as 'continues in', and the link row records the reason."

**`…/behaviour_view/kind_08_unclear_message.md`**

- `:92` same replacement as `kind_04_one_to_many.md:100`.

**`…/map.md`**

- `:11` "a copy of each situation the person is on" → "that person's own situations."

**`…/build_view/conversation_manager.md`**

- `:316` "Two situations later found to be one problem are merged, and the merge is recorded with its reason." → "Two situations later found to be one problem are not merged: the later ends as 'continues in', and the link row records the reason."

**`…/boundary_view/the_parts.md`**

- `:127` "It writes the links, splits and merges other parts decide." → "It writes the links and the splits and reroutes other parts decide."

**`…/responsibility_view/the_situation.md`**

- `:165` (B4 cell) "A merge joins two situations that are one problem; related situations stay linked" → "A later situation for one problem ends as 'continues in'; related situations stay linked."
- `:166` (linking table) keep "Linking without merging" and add: "A removal is a marked row."

**`…/responsibility_view/responsibilities_at_a_glance.md`**

- `:95` "A merge joins two situations that are one problem, and is recorded." → "Two situations for one problem end as 'continues in', and the link row is recorded."

**`…/responsibility_view/understanding_and_routing.md`**

- `:122` "Tend splits, merges, or reroutes the situations." → "Tend splits or reroutes the situations; two situations for one problem end as 'continues in'."
- `:124` "A merge is only that correction: two situations that are one problem." → "A 'continues in' ending is only that correction: two situations that are one problem."
- `:125` "writes each split, merge, or reroute as a new version" → "writes each split or reroute as a new version; a 'continues in' ending writes the closing version and a link row."
- `:177` (B4 cell) same replacement as `the_situation.md:165`.
- `:180` "Two situations that are one problem are merged, and the merge is recorded" → "Two situations that are one problem end as 'continues in', and the link row is recorded."

**`…/interaction_view/the_interactions.md`**

- `:416` "Two situations later found to be one problem are merged, and the merge is recorded with its reason." → "Two situations later found to be one problem are not merged: the later ends as 'continues in', and the link row records the reason."

**`…/constraint_view/the_rules_that_always_hold.md`**

- `:75` failure cell "Two problems joined in one record, or one problem split across two" → "Two problems joined in one record, or one person's side of one problem split across two situations without a link."
- `:193` "A person file holds one person's record and a copy of each situation they are on." → "A person file holds one person's record and that person's own situations."

**`…/checking/audit_record.md`**

- `:66` (Merges) → "**Merges.** Related situations are linked, never merged. A later situation for one problem ends as 'continues in' and writes a link row; no situation is merged into another."

**`…/checking/decisions_register.md`**

- `:32` (decision 12 one-line) "linked, never merged" → "linked, never merged; a later situation for one problem ends as 'continues in'."
- `:259` (decision 39 one-line) "links, splits, merges" → "links, splits and reroutes."

**`…/responsibility_view/code_index.md`** (rows repeated in the build, decision, interaction, behaviour and checking indexes; change each copy)

- `:29` A5 "Related situations link without merging their models." → "Related situations link without merging their models; a later situation for one problem ends as 'continues in'."
- `:38` B8 "prefer separate situations with a link over a silent merge" → "prefer separate situations with a link over one record for two problems."
- `:39` N2 "It is never merged." → "It is never merged; a later situation for the same problem ends as 'continues in'."
- `:48` B4 "split, merge, or reroute" → "split or reroute; a later situation for one problem ends as 'continues in'."
- `:52` B8 (second copy) same as `:38`.
- `:1060` N2 (the other home) same as `:39`.
- The same four rows appear at `build_view/code_index.md:160,168,216`, `decision_view/code_index.md:88,89,161`, `interaction_view/code_index.md:65`, `behaviour_view/code_index.md:132,167,168`. Apply the same replacement at each.

---

## 2. Agent memory

- `agent_memory/notes/project_situation_record_rulings.md:11` "it writes links, splits and merges that other parts decide" → "it writes links and the splits and reroutes that other parts decide."
- `agent_memory/notes/project_same_order_number_not_same_person.md:8` "contact-merge reading" → "contact-join reading."
- `agent_memory/notes/project_same_order_number_not_same_person.md:12` "do not treat 'two situations share 8830' as forced merge" → keep; it agrees.

The teaching lessons about D1 (`engineering_lesson_01`, `_12`, the learning record) explain what D1 is and why Tend left it; they are lessons, not the data model, and stay as written.

---

## 3. Registrar code (`situation_registrar/`)

The repair pieces in `implementation_pieces.md` rewrite these paths. The rename and the model change are:

- `causer_person_id` → `belongs_to_person_id` (the person this situation belongs to) and `caused_by` (what caused this version).
- `causer_person_file_freshness` → `belongs_to_person_file_freshness`.
- `*_double` → the real store door; no stand-in for the registrar's own four stores.
- `link` / `unlink` leave `accept_situation_write`; the register link door takes them. A link made during a tool call is authored by the opened situation's conversation manager; memory and knowledge authors the rest.
- `split_merge_reroute` → `split_reroute`.
- `b_door` / `b_refuse` / `b_changed` / `b_cross` → `record_builder_door` / `record_builder_refusal` / `record_builder_change` / `record_builder_crossing`.

| Path | Lines | What changes |
|---|---|---|
| `situation_registrar/accept_situation_write.ts` | 63, 192 | "Person-file door for save-path causer freshness" → "Person-file door for the person this situation belongs to"; `freshness.causer_person_file_written` → `freshness.belongs_to_person_file_written`. Lines 103–230: `b_*` → `record_builder_*`. |
| `situation_registrar/shapes/version_row_contract.ts` | 15, 32, 63 | `causer_person_id` → `belongs_to_person_id` and `caused_by`. |
| `situation_registrar/shapes/situation_write_request.ts` | 38, 53, 167, 168, 172, 259 | The same rename; "causer_person_id is required on every situation write" → "caused_by is required on every situation write; belongs_to_person_id is optional: when present it must match the situation's person unless the situation is unassigned (that write is the accept)." |
| `situation_registrar/save_path_freshness/run_save_path_freshness.ts` | 25, 45, 51, 82, 93, 96, 97, 99, 110, 113, 140 | The same rename throughout; "Causer person file write failed" → "Person-file write failed for the person this situation belongs to"; the answer on failure is saved-not-finished, not a fault. |
| `situation_registrar/save_path_freshness/write_version_into_person_file.ts` | 13 | "for the causer" → "for the person this situation belongs to". |
| `situation_registrar/save_path_freshness/person_file_door.ts` | 2, 38 | "real isolate or local double" → "the Person file Durable Object"; "Local double" → the real store door (piece 6.1). |
| `situation_registrar/save_path_freshness/business_register_door.ts` | 2, 50 | the same for the Business register. |
| `situation_registrar/situation_durable_object.ts` | 4, 13, 15, 39, 45, 81–86, 98–103, 116, 123, 131, 142, 146–148, 169–173, 177, 198, 202, 213, 229, 237 | "Neighbour doors are packaging doubles" → "The four stores are real Durable Objects with their own SQLite; only the hearers are stand-ins." All `*_double` fields → real doors. `causer_person_id` → `belongs_to_person_id`. The note at 237 "not a finished person-file Durable Object" is deleted: it is one. |
| `situation_registrar/packaging/wire_situation_doors_as_named_doubles_for_watched_consumer.ts` | 1–44 | Replaced in piece 6.1 by `wire_situation_doors_for_running_consumer.ts`; the doubles file is deleted. |
| `situation_registrar/situation_save/change_kind_hearer_map.ts` | 42, 83–85 | `outreach_person_situation_version` is removed as a kind (the situation’s stored “opened for” reason decides the central arrival); `link`/`unlink` rows are removed from the situation path. |
| `situation_registrar/situation_save/write_wait_rows_for_this_save.ts` | 70–80 | The cancel keeps the wait's description, end condition and due time. |
| `situation_registrar/situation_store/situation_store_for_save.ts` | 99–420 | In-memory Maps → SQLite (piece 6.1); test hooks (seed, set tip, fail next, fixed counters) leave product code (piece 6.5). |
| `situation_registrar/notice_delivery/mark_notice_delivered.ts` | 34 | `b_changed` → `record_builder_change`. |
| `situation_registrar/notice_delivery/deliver_one_pending_notice.ts` | 61, 92, 122 | `b_cross` → `record_builder_crossing`. |
| `situation_registrar/notice_delivery/run_deliver_pending_notices.ts` | 44, 47, 100 | `b_door` → `record_builder_door`. |
| `situation_registrar/review_evidence/product_review_recorder.ts` | 63–66, 96, 100, 104, 108 | The `b_door`, `b_refuse`, `b_changed`, `b_cross` names and methods → `record_builder_door`, `record_builder_refusal`, `record_builder_change`, `record_builder_crossing`. |
| `situation_registrar/tests/gate/assert_notice_delivery_piece_4_exact_rows.ts` | 1156 | `assert_level_b_doors_refuse_changed_and_cross_when_recording_on` → the same check under the product names. |
| `situation_registrar/tests/gate/notice_delivery_piece_4.spec.ts` | 20, 132 | Same rename. |

---

## 4. Workbench spec

**`knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md`**

- `:1900` (the locked curl) → the full new line, shape 3: `N=$(date +%s%N); curl -X POST http://localhost:8789/situation/accept_write -H 'content-type: application/json' -d '{"when":"t1","raw_write":{"shape_version":3,"situation_id":"S-bloom-curl-'$N'","built_on_version":0,"idempotency_key":"idem-bloom-curl-'$N'","written_by":"conversation_manager","change_kind":"arrival_needs_work","belongs_to_person_id":"person-bloom-meera","caused_by":{"kind":"person","person_id":"person-bloom-meera"},"numbers_first_recorded":[],"why":"new_arrival","partners":{},"payload":{"arrival_reference":"arr-1"}}}'` — **applied in workbench piece 10.2**.
- `:1968` (LW4) "Send the locked curl" → "Send the locked curl (shape 3)" — **applied in workbench piece 10.2**.
- `:1969` (LW5) → **applied in registrar piece 6.3**:

  > | LW5 | Poll again with that key open; then poll the alarm's own run joined to it | The curl's recording includes `function_went_in` for `handle_registrar_watched_request`, `accept_situation_write`, at least one function from each of `write_checks`, `situation_save` and `save_path_freshness`, and the step that stores the owed notice and sets the alarm; the alarm's joined run holds the `notice_delivery` functions. |

- `:1974` (LW10) → **applied in registrar piece 6.3**:

  > | LW10 | Run `npm run registrar-story` twice | Both exit 0. Home holds one row for the story with attempts 1 and 2 and two recording keys. Both attempts have `outcome` `finished`; each contains the functions named in LW5's curl run, and its alarm's joined run holds the `notice_delivery` functions. |

`names_that_are_not_secrets = ["token"]` (`:291`) agrees with this Spec and needs no change.

**`workbench/scripts/laptop_live_check/send_the_locked_curl_to_the_registrar_copy.ts`**

- `:12` (the locked curl text) → `LOCKED_CURL_TEXT` becomes (placeholders kept): `N=$(date +%s%N); curl -sS -X POST http://localhost:{PORT}/situation/accept_write -H 'content-type: application/json' {EXTRA_HEADER}-d '{"when":"t1","raw_write":{"shape_version":3,"situation_id":"S-bloom-curl-'$N'","built_on_version":0,"idempotency_key":"idem-bloom-curl-'$N'","written_by":"conversation_manager","change_kind":"arrival_needs_work","belongs_to_person_id":"person-bloom-meera","caused_by":{"kind":"person","person_id":"person-bloom-meera"},"numbers_first_recorded":[],"why":"new_arrival","partners":{},"payload":{"arrival_reference":"arr-1"}}}'` — **applied in workbench piece 10.2**.

---

## 5. Root documents

- `harness/archive/software_factory_with_coding_agents.md` (old line 766) "The business's D1 keeps the registry: the list of situations, people, links, and the shared list of waits." → "The business's register keeps the list of situations, people, links, and numbers; since 5 December it is a Durable Object of Tend's own code, not D1." (Line 768 already records the later decision.)
- `harness/archive/software_factory_with_coding_agents.md` (old line 843) "merge" in the subagent rules → keep; it means combining reports, not situations.

`research_insights.md` and `agent_harness_study.md` are research records about D1 as a technology; they stay.

---

## 6. Level 2 and the three-level framework

- `knowledge_base/Level 2/understanding_the_situation/how_do_we_determine_whether_multiple_messages_belong_to_the_same_situation_and_whether_two_seemingly_different_conversations_are_actually_related.md` "One situation = one operational problem" → "One situation is one person's side of one operational problem." The same file's "one problem split across two" violation → "one person's side of one problem split across two situations without a link."
- `knowledge_base/three_level_framework/architecture_contruction.md` D1 rows → keep; they describe Cloudflare's product, not Tend's data model.

---

## 7. Records of the past, left as written

These lines record what was said or taught at the time. The rule is that files hold present-tense requirements and git holds history; rewriting a record would falsify it. Counts are the grep hits.

| File | Hits | Why it stays |
|---|---|---|
| `knowledge_base/content/engineering_journey/2026_12_05_tend_data_as_classes/01…04` | 35, 32, 27, 17 | The design conversation that decided decisions 43–47. A record. |
| `knowledge_base/architecture/archive_section_6_before_plain_rewrite.md`, `archive_section_7_before_plain_rewrite.md` | 15, 16 | Archived old text, kept on purpose. |
| `knowledge_base/architecture/section_9_scratch/*` | 14, 1, 1, 2, 2, 13, 4, 3, 9, 3, 6, 1, 1, 2 | Scratch notes from the storage research. |
| `knowledge_base/research/security_*` transcripts | 2, 10, 9, 6 | Research transcripts about D1 as a product. |
| `agent_memory/teachings/engineering_lesson_01…` and `engineering_lesson_12…` | 24, 12 | Lessons that explain D1 and why Tend left it. |
| `knowledge_base/agent_harness_study.md` | 6 | September study; the factory says it still says the old thing and needs updating only as a record, and `research_insights.md` (46) is the same kind of record. |

---

## 8. Files in this folder that this writer may not edit

The same model change is owed here, and only Swaraj or another writer can make it:

- `README.md:5` "the rolling Spec law" and `:15` stay; `:19` "four verify-sized pieces" → "five build pieces and five repair pieces".
- `README.md:29` "Register and people | Full module later; freshness meeting points already in the rolling Spec" → "Register and people: the four stores are this Spec's own, built by pieces 6.1 to 6.5."
- `starting_point.md:36` "It holds a registry of all situations and who is in them." → "It holds the four stores: one object per situation, one file per person, one entry per address, one register per business."
- `starting_point.md:50` "The worker will send an event that says that this two situation needs to be merged, right? ... It is this component." → "It writes links and corrections: a later situation for one problem ends as 'continues in', and the link row records it."
- `starting_point.md:57` (ruling 14) "Merges and erasures may visit several objects." → "Erasures may visit several objects."
- `starting_point.md:116` "a copy of each situation the person is on" → "that person's own situations."
- `starting_point.md:130` "links between situations, and the writing of splits, merges and reroutes" → "links between situations, and the writing of splits and reroutes."
- `starting_point.md:211` "a merge is no longer one transaction" → delete (no merge exists).
- `code_index.md:29` CM-CONTAINS "Conversation manager contains intake, situation worker, communication" → "Conversation manager holds intake, its loops and the communication layer; the situation worker is a separate part."
- `same_order_number_not_same_person.md:42` mentions `causer_person_id` → `belongs_to_person_id` and `caused_by`.

---

## 9. The conversation manager (not built)

**The conversation manager** (not built): told of a version it wrote itself, it reads the situation, finds nothing new and writes nothing.
