---
name: todo-notes-to-remove-after-piece-10
description: "To-do: feedback notes whose rule already lives in its own file, waiting only because a file in use until piece 10 is finished still names them; delete this note when done"
metadata:
  type: project
---

A to-do, not a rule. Start when Swaraj says workbench piece 10 is finished. Then delete this note.

`.claude/skills/build-piece-with-cursor-agents/SKILL.md` and `knowledge_base/implementation_specs/` still name the notes below. For each: read the note against its home, move anything missing, repoint every mention, then delete the note and its `MEMORY.md` line.

| Note | Where its rule lives |
|---|---|
| `feedback_plan_file_is_for_the_coding_agent.md` | factory Stage 2, **What the spec file may hold** |
| `feedback_one_spec_many_implementation_pieces.md` | factory, the low-level spec and implementation piece entries |
| `feedback_review_visual_code_vs_screen_law.md`, `feedback_visual_browser_world_feedback.md` | factory Stage 4, **Visual code audit** |
| `feedback_review_mechanism_vs_gate_green.md`, `feedback_review_stage4_context_separation.md`, `feedback_you_see_requires_live_or_fail.md` | factory Stage 4 |
| `feedback_implement_mid_module_mechanism_audit.md` | `/code` skill, **Module mechanism gate** |
| `feedback_judge_a_part_by_its_neighbours.md` | factory Stage 2, Phase A |
| `feedback_files_requirements_not_history.md` | `conversation with swaraj.md`, **Files hold requirements, not history** |
| `feedback_implementation_prompt_chat_only.md` | `consultation_prompt_template.md` and the build-piece skill |
| `feedback_piece_start_branch_environment_and_wrangler_scope.md` | `consultation_prompt_template.md` and `implementation_prompt_template.md` |
| `feedback_cursor_agents_auto_model_never_max.md`, `feedback_orchestrator_asks_never_reads.md` | the build-piece skill, rules 2 and 1 |

Also delete the unfilled `knowledge_base/implementation_specs/workbench/spec_02_beta_and_production_dashboard/record.md`.
