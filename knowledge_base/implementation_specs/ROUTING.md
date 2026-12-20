# Where to read for implementation (grep-friendly)

| If you are… | Read first | Grep anchor |
|-------------|------------|-------------|
| Implementing shared language-model allowance | `shared_language_model_allowance/spec_01_send_times_and_saved_steps/low_level_spec.md` | `## How one request moves under light load`, `## Neighbours` |
| Implementing workbench | `workbench/spec_01_bench_and_whiteboard/low_level_spec.md` | `## Rules`, `PR`, `DL`, module spec tables |
| Picking the next workbench piece | `workbench/spec_01_bench_and_whiteboard/implementation_pieces.md` | `Piece dependency order` |
| Tend product behaviour (not workbench law) | `knowledge_base/architecture/` | `section_6`, `build_view` |
| Conceptual product question | `knowledge_base/Level 2/` | category folder name |
| Factory method | `knowledge_base/software_factory_with_coding_agents.md` | `Stage 3` |
| Cursor implement invocation | `.cursor/skills/code/SKILL.md` (sync with `knowledge_base/skills/implement-spec-piece/SKILL.md`) | `/code`, `Product names in code`, folder table |
| Piece consultant chat | Root `consultation_prompt_template.md` | briefing → locks → `/code` → Stage 4 |
| Create piece choreography from a spec | `knowledge_base/skills/create-implementation-pieces/SKILL.md` | `What “piece N done” means` |

**Do not** put workbench specs under `architecture/`; paths are intentionally separate.