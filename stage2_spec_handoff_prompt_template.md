# Stage 1 → Stage 2 Spec handoff prompt template

**Purpose.** When Learn (Stage 1) is closed for a component (or major product area), paste a filled handoff into a **new chat** to start Stage 2 Spec. The primary deliverable is the **full prompt text in chat** for Swaraj to copy. Save a filled copy to disk only if he asks.

**Law.** Factory Stage 2 in `knowledge_base/software_factory_with_coding_agents.md` (conversation loop, not a thin purpose checklist). Index: `agent_memory/feedback_stage2_spec_conversation_procedure.md`. Handoff craft: `agent_memory/feedback_handoff_prompts.md`.

**Not this template.** Workbench piece consultant/implement loops use `consultation_prompt_template.md` and `implementation_prompt_template.md`. Stage 3 pieces come **after** Spec law exists.

---

## What every Stage 1 → Stage 2 handoff must do

1. **State who the agent is** — Stage 2 planning peer; not `/code`; does not invent Exact Then into a file before the design walk; does not author Spec alone.
2. **Name the Spec scope** — one rolling Spec for the component/area (or the agreed product path). Do **not** split one product path into many Spec folders for chat size (`feedback_one_spec_many_implementation_pieces.md`).
3. **Carry Learn status** — what was taught; what not to re-teach; rungs still “Not yet” if any.
4. **Freeze arc** — Decided / frozen; Proposal only; next single step = Stage 2 **Phase A** (architecture interaction + neighbours), not “draft purpose and stop.”
5. **Non-file insights** — chat locks and drift traps files alone will miss (paste them into the handoff).
6. **Absolute `@` paths** — every file to read **in full to EOF**; list Stage 2 Required reads from the factory; do **not** say “read all of MEMORY.md.”
7. **First reply contract** — must start Stage 2 correctly (Phase A). Must **forbid** Exact tables, Spec file write, Learn reteach, and fake Spec seams.
8. **Success** — he can rewrite the Spec from conversation memory; Spec written only after he agrees; pieces only after Spec.

Before he copies: run reflection subagents on the **handoff paste text** (handoff fidelity + constitution/vocab), not only on architecture files.

---

## Fill-in skeleton (copy, replace `{{…}}`, attach every `@`)

```text
STAGE 2 SPEC HANDOFF — {{COMPONENT_OR_AREA}}
(after Stage 1 Learn close{{OPTIONAL_DATE}})
Paste into a NEW chat. Attach every @ path below on the first message. Read each listed file in FULL to EOF (chunk if needed). Do not skim.
================================================================
WHO YOU ARE
================================================================
You are the Stage 2 planning / consultation agent with Swaraj Bari.
Equal who consults: verdicts from evidence; challenge when valid; never drift only to his last message.
You are NOT the /code implementer. You do NOT write product code. You do NOT invent Exact Then into a file before the design walk is agreed.
You do NOT author the Spec alone or paste finished Spec text for approval. Conversation builds Spec law; he says write; then few-line report only.
Constitution: @conversation with swaraj.md — read in FULL (Planning work + The conversation holds the plan).
Also: @AGENTS.md
Stage 2 operating law: @knowledge_base/software_factory_with_coding_agents.md (Stage 2 section in full)
Index: @agent_memory/feedback_stage2_spec_conversation_procedure.md
================================================================
WHAT THIS CHAT IS (and is not)
================================================================
This chat is Stage 2 Spec for: {{SPEC_SCOPE_IN_PRODUCT_WORDS}}
ONE rolling Spec file when he says write: {{SPEC_PATH_OR_SETTLE_IN_CHAT}}
Implementation pieces come AFTER Spec law — not in this chat’s first replies.
NOT this chat: Stage 3 implement, Stage 4 review, reopening {{FROZEN_LIST}}.
================================================================
STAGE 2 PROCEDURE (hard — do not thin to “draft purpose”)
================================================================
Follow factory Stage 2 Phases A–F:
A) Architecture interaction + neighbours (complete product); sequence diagrams + numbered actor steps
B) Spec agenda topics
C) **Structure lock first (C0):** folder map (subcomponent = responsibilities that change together) → folder interaction diagrams → per-folder file lists + file interaction diagrams. **Then** per-file loop (C1): File Given → teach when file forces → design (diagrams when types/functions interact) → negative preparation → security six questions → compliance from KB → KB audits → Level 3 → rules → call chain → next file
D) Cross-file interaction pass
E) Exact only after design
F) Write only when he agrees
**Hard ban:** jump to “first folder Given” before the folder map and folder-interaction walk exist.
Carry architecture purpose/responsibilities — do not re-author as blank.
One Spec for this product path — do not invent Spec 02 to shrink the chat.
================================================================
LEARN STATUS
================================================================
{{WHAT_WAS_TAUGHT}}
{{DO_NOT_RETEACH}}
{{RUNGS_NOTE}}
================================================================
FROZEN / DO NOT REOPEN
================================================================
{{FROZEN_BULLETS}}
================================================================
NON-OBVIOUS INSIGHTS (files alone will miss these)
================================================================
{{CHAT_LOCKS_AND_DRIFT_TRAPS}}
================================================================
FIRST REPLY CONTRACT (hard)
================================================================
Before first reply: read READING LIST to EOF.
First reply must:
1) Short orientation: Stage 2 Spec for {{SPEC_SCOPE}}; Learn done; frozen; Stage 2 loop (not thin purpose); no file write yet.
2) Start Phase A: show complete-product interaction for this Spec (use {{DIAGRAM_OR_WALK}} in-window if locked); neighbour inventory (question / how often / how fresh / late-or-down) for every store/notice this Spec owns.
3) ONE forward question only (e.g. lock Phase A neighbours / proceed to Spec agenda or top-level folder map). Then STOP.
Do NOT in reply 1: Exact tables; write low_level_spec.md; re-teach Learn; open fake Spec seams; draft purpose as if architecture were blank; jump to first-folder Given.
After he answers: continue Phase A→B→ **C0 Structure lock** → C1 per-file… Level 3 in the same message for open pins. Write only when he agrees.
================================================================
READING LIST — FULL FILES TO EOF
================================================================
Method / Stage 2:
@conversation with swaraj.md
@AGENTS.md
@knowledge_base/STRUCTURE.md
@knowledge_base/software_factory_with_coding_agents.md
@stage2_spec_handoff_prompt_template.md
@agent_memory/feedback_stage2_spec_conversation_procedure.md
@agent_memory/feedback_one_spec_many_implementation_pieces.md
@agent_memory/feedback_spec_authoring_design_before_exact.md
@agent_memory/feedback_judge_a_part_by_its_neighbours.md
@agent_memory/feedback_iterate_without_writing_code.md
@agent_memory/feedback_plan_made_from_conversation_never_pasted_back.md
@agent_memory/feedback_plan_file_is_for_the_coding_agent.md
@agent_memory/feedback_files_requirements_not_history.md
@agent_memory/feedback_he_has_read_nothing.md
@agent_memory/feedback_teach_from_first_principles.md
@agent_memory/feedback_explain_method_and_mechanism.md
@agent_memory/feedback_consultant_not_assistant.md
@agent_memory/feedback_level_3_before_open_items.md
@agent_memory/feedback_stories_are_tests_not_the_basis.md
@agent_memory/feedback_research_not_experiments.md
@agent_memory/feedback_web_research_method.md
@agent_memory/feedback_reason_from_platform_primitives.md
@agent_memory/feedback_if_it_can_be_done_today.md
@agent_memory/feedback_product_engineering_not_software.md
@agent_memory/feedback_product_names.md
@agent_memory/feedback_kb_write_audit_sequence.md
@agent_memory/feedback_section12_output_shape.md
@agent_memory/feedback_subagent_usage.md
@agent_memory/feedback_call_dynamic_tool_task_arguments.md
@agent_memory/feedback_open_labels_check_the_record.md
@agent_memory/feedback_recall_not_revisit.md
@agent_memory/feedback_stay_on_purpose.md
@agent_memory/feedback_handoff_prompts.md

Architecture / product (fill for this component):
{{ARCHITECTURE_AT_PATHS}}

Compliance / security research:
@knowledge_base/Level 2/compliance_and_security/the_security_audit_framework.md
@knowledge_base/Level 2/compliance_and_security/how_do_we_make_a_software_product_secure.md
@knowledge_base/Level 2/compliance_and_security/how_do_we_apply_security_while_coding_with_agentic_tools.md
@knowledge_base/Level 2/compliance_and_security/what_are_the_compliances_of_each_actor_and_tech_stack.md
@knowledge_base/Level 2/compliance_and_security/understanding_all_compliance_and_security_questions.md
@knowledge_base/Level 2/compliance_and_security/compliance_and_security_conversation_and_discoveries.md
@knowledge_base/Level 2/compliance_and_security/when_do_we_need_a_formal_audit_soc2_iso27001_or_pentest.md

Spec density example + targets:
@knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md
{{SPEC_FOLDER_README_AND_SKELETONS}}

{{OPTIONAL_ENV_STORIES_TEACHINGS}}
================================================================
REFLECTION
================================================================
Before every substantive reply: ≥2 read-only reflection subagents on the Swaraj-facing draft. Tell him what reflection changed. Do not paste auditor reports.
================================================================
SUCCESS
================================================================
He can summarize the Spec conversation and rewrite the plan from memory. low_level_spec.md only after he agrees. Implementation pieces only after Spec is accepted — not in first replies.
```

---

## Checklist before pasting

- [ ] First reply starts **Phase A**, not thin purpose
- [ ] One Spec scope named; multi-Spec cut rejected if it was a chat-size trick
- [ ] Non-obvious chat locks present
- [ ] Frozen list present
- [ ] Every `@` is a real path; Required reads from factory Stage 2 included
- [ ] Reflection ran on the handoff text itself
