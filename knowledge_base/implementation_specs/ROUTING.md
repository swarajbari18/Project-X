# Task → exact file and section map

Use this table instead of searching. Task routing for agents and work; product knowledge map is `knowledge_base/STRUCTURE.md`.

| Task | Read exactly | Section / entry |
|---|---|---|
| Workflow, stages, reviews, handoffs, security method | `core/workflow.md` | Stage 2, Stage 3, Stage 4, Security in the factory, Handoffs |
| Environment, simulation, whiteboard, Wrangler/piece-start locks | `core/environments.md` | Road to customers, Whiteboard and logs, Workbench and registrar environment rules |
| Implement one locked piece | `skills/code/SKILL.md` | Stage 3 in one pass; Module mechanism gate; Anti-cheat |
| Cut or refresh implementation pieces | `skills/create-implementation-pieces/SKILL.md` | How to cut pieces; Required sections; Per-piece definition template |
| Workbench spec 01 law | `knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md` | Rules; Structure; Module specifications; The tests of this plan; The screens: what they do; Laptop live watch |
| Workbench next piece / done bar | `knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md` | What "piece N done" means; Build order; Per-piece definitions (Piece N); Gate command by piece; Open items |
| Workbench screen look and interaction | Same low-level spec | The screens: what they do (sections 1–14); screen tries named only in section 14 |
| Workbench piece start / consultation | `core/templates/consultation.md`; `core/templates/implementation.md` | Start-of-piece consultant handoff; Stage 4; Step 1 Briefing; Step 2 Execute |
| Stage 2 spec handoff | `core/templates/stage2_spec_handoff.md` | Fill-in skeleton |
| Phase E extracted/locked rules | `core/templates/stage2_phase_e_handoff.md` | Fill-in skeleton; Lead checklist |
| Piece implementation report / handoff | `core/templates/handoff.md` | What every handoff contains; Steps for starting a new chat |
| Any handoff | `core/templates/handoff.md` | Fill-in method; Check the handoff |
| Situation Registrar law | `knowledge_base/implementation_specs/situation_registrar/low_level_spec.md` | Structure; Module specifications; The four stores; The save as one flow; Neighbour rules; Numbered rules; Exact tables |
| Situation Registrar pieces | `knowledge_base/implementation_specs/situation_registrar/implementation_pieces.md` | Build order; Per-piece definitions; Gate command |
| Situation Registrar rulings and starting point | `knowledge_base/implementation_specs/situation_registrar/starting_point.md`; `same_order_number_not_same_person.md` | Rulings; same-number boundary |
| Registrar product context | `knowledge_base/architecture/constructed_architecture_from_section12/build_view/situation_registrar.md`; `knowledge_base/architecture/` | Build view; responsibility/boundary views |
| Tend product behaviour (not workbench law) | `knowledge_base/architecture/` | Section 6 responsibility model; Section 7 boundary; constructed views |
| Conceptual product question | `knowledge_base/Level 2/` | Category folder; its `understanding_all_*.md` then its question files |
| Product vision / framing | `knowledge_base/README_FIRST.md`; `Product_Vision.md`; `Level1_Problem_Framing_or_Expansion.md`; `three_level_framework/3_level_framework.md` | Orientation; Level 1; three-level method |
| Product knowledge map | `knowledge_base/STRUCTURE.md` | Directory tree; Areas and responsibilities; Recommended reading order |
| Product design work | `skills/product-design-loop/SKILL.md`; `knowledge_base/product design and engineering learning/` | Two surfaces; TEACH/PLAN modes; design loop |
| Factory method | `core/workflow.md` | Stages; Stage 2; Test extraction and Exact; Stage 3; Stage 4; Stage 5 |
| Memory and project notes | `agent_memory/MEMORY.md`; `agent_memory/notes/` | Generated index; note files by task |
| Working state | `agent_memory/running_notes.md` | Current state; excluded from auto-load |
| Improvement log | `agent_memory/improvement_log.md` | Real entries and recurrence checks |
| Rules registry / ownership | `core/rules.yaml`; `core/README.md` | Rule rows; changing a rule |
| Harness wiring | `harness/README.md`; `harness/adapters/<harness>/README.md` | Inheritance table; adapter doc |
| Archived old allowance spec (DO NOT BUILD) | `knowledge_base/archive/shared_language_model_allowance/ARCHIVED.md` | Archived note only; current decision in `agent_memory/notes/project_shared_language_model_allowance_stage2.md` |
| Archived old factory rationale | `harness/archive/README.md` | Non-normative rationale; active law is `core/workflow.md` |

**Do not** put workbench specs under `architecture/`; the product paths are intentionally separate. Product specs stay law; core holds how agents work.
