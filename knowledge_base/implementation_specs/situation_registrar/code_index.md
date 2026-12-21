# Code index — Situation Registrar Spec (agent layer)

<!-- Agent-only. Hidden HTML comments in low_level_spec.md point here or to architecture paths. Swaraj reads the Spec in Markdown preview and does not see HTML comments. -->

| Hidden note | Plain meaning | Source |
|---|---|---|
| SR-SPEC-SCOPE | One rolling Spec for versions + notices; not Spec 01 vs Spec 02 folders | `agent_memory/feedback_one_spec_many_implementation_pieces.md`; Stage 2 chat lock 9 Dec 2026 |
| feedback_plan_file_is_for_the_coding_agent | Spec = present-tense rules only | `agent_memory/feedback_plan_file_is_for_the_coding_agent.md` |
| feedback_files_requirements_not_history | No edit diaries or status theatre in Spec | `agent_memory/feedback_files_requirements_not_history.md` |
| feedback_judge_a_part_by_its_neighbours | Neighbour four-fields before / during store design | `agent_memory/feedback_judge_a_part_by_its_neighbours.md` |
| feedback_one_spec_many_implementation_pieces | Spec vs implementation pieces | same memory note |
| PL-1 / PL-5 / PL-6 / PL-7 / PL-9 / PL-10 | Product loop codes: stages, endings, answered-from-holds | `knowledge_base/Level 2/the_product_loop/`; CM and interaction build files |
| IB-2 | Notice wakes worker when ending needs work | interaction / behaviour views |
| HC-1 | Notices saved with version | constraint / registrar build |
| decision 15 | Each business own stores; no shop column | decision view |
| decision 42 | Conversation manager one DO per person | decision view |
| decision 43–47 | Data as classes; readers; person-file freshness; current understanding; trigram | `decision_view/the_decisions.md` |
| decision 45 | Person file before work ends; register number before save done; not wait-for-queue | same |
| N1–N11 | Neighbour inventory rows in Spec | Phase A conversation; registrar Q8 |
| H1–H10 | Notice hearer table | `build_view/situation_registrar.md` Q8 table (wins over starting_point draft) |
| PA1–PA17 | Product rules for versions and notices (PA14–17 Phase D stitch) | Stage 2 Spec conversation |
| ST-OUTER-DOOR | `accept_situation_write` chains four folders | Phase D lock |
| Phase D open items OI1–OI5 | Exact remainder / backoff / enums / optional hearer Exact / display strings | Spec Open items; `project_situation_registrar_phase_d_walks.md` |
| Phase E R1–R86 | Numbered rules Wave 1 | Spec Numbered rules |
| Exact Group 1 EX-R1–EX-R22 | Locked Exact for R1–R22 | Spec Exact section |
| Exact Group 2 EX-R23–EX-R44 | Locked Exact for R23–R44 | Spec Exact section |
| Exact Group 3 EX-R45–EX-R63 | Locked Exact for R45–R63 | Spec Exact section |
| Exact Group 4 EX-R64–EX-R86 | Locked Exact for R64–R86; OI1 closed | Spec Exact section |
| CM-CONTAINS | Conversation manager contains intake, situation worker, communication | `build_view/conversation_manager.md` |
| H-TABLE | Notice hearer table | `build_view/situation_registrar.md` Q8 |
| ST-FOLDER-MAP | Top folders by save call chain | Spec Structure section; Stage 2 Phase C lock |
| WC-GIVEN | write_checks folder Given and refuse rows | Spec Module specification — write_checks; registrar Q6 |
| write_checks module specs | Six files, check order, functions not classes, security six, patterns | Spec `write_checks/` section |
| SS-GIVEN | situation_save folder Given; transaction + pending notices | Spec Module specification — situation_save; registrar Q9 |
| situation_save module specs | Four files; outbox with version; DO owns SQLite; plain save functions | Spec `situation_save/` section |
| SPF-GIVEN | save_path_freshness Given; decision 45 meeting points | Spec Module specification — save_path_freshness |
| save_path_freshness module specs | Three files; causer + register; told-before-send reuses person-file write | Spec `save_path_freshness/` section |
| ND-GIVEN | notice_delivery Given; at-least-once; retry alarm ≠ wait time signal | Spec Module specification — notice_delivery |
| notice_delivery module specs | Four files; direct deliver + alarm; second-copy no-op | Spec `notice_delivery/` section |
| DS-RUNTIME | Handwritten runtime shape; no Zod; optional static create door | Spec Data shapes |
| Data shapes / errors / contracts / logging | Write/tip/version/wait/notice; refuse value; Level A/B points | Spec sections after PA13 |
| interaction 1 | Message arrives walk | `interaction_view/the_interactions.md` |
| Section 7 parts never call each other | Intake ≠ SW direct call | boundary / interaction |
| decided by the owner, 2026-10-10: what CM contains | CM contains intake, SW, Comm | conversation manager build |
| Spec 03/04 estimate | Book of waits copy / register-people later slices; not ownership of co-save | `situation_registrar/README.md` estimate table; one-Spec lock |
