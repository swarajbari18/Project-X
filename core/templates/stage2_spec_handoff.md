# Stage 1 → Stage 2 spec handoff

**Purpose:** when Learn is closed for a component or major product area, paste a filled handoff into a new chat to start Stage 2 spec. Deliver the full prompt in chat for Swaraj to copy. Save a file only if he asks.

**Law:** `core/workflow.md` Stage 2 and `core/collaboration.md`. Handoff craft: `core/templates/handoff.md`.

**Not this template:** workbench piece consultant/implement uses `core/templates/consultation.md` and `core/templates/implementation.md`.

## What every Stage 1 → Stage 2 handoff must do

1. **State who the agent is:** Stage 2 planning peer; not `/code`; does not invent Exact Then into a file before the design walk; does not author the spec alone.
2. **Name the spec scope:** one rolling spec for the component/area (or agreed product path). Do not split one product path into many spec folders for chat size.
3. **Carry Learn status:** what was taught, what not to re-teach, rungs still "Not yet".
4. **Freeze arc:** Decided/frozen; Proposal only; next single step is Stage 2 Phase A (architecture interaction and neighbours), not "draft purpose and stop".
5. **Non-file insights:** chat locks and drift traps files alone will miss, pasted into the handoff.
6. **Absolute `@` paths:** every file to read in full to EOF; include Stage 2 required reads from `core/workflow.md`; never say "read all of MEMORY.md".
7. **First reply contract:** must start Stage 2 correctly (Phase A); forbid Exact tables, spec file write, Learn reteach, and fake spec seams.
8. **Success:** Swaraj can rewrite the spec from conversation memory; the spec is written only after he agrees; pieces only after the spec.
9. **Reflection:** run reflection subagents on the handoff paste text (handoff fidelity + constitution/vocabulary), not only on architecture files.

## Fill-in skeleton

```text
STAGE 2 SPEC HANDOFF — {{COMPONENT_OR_AREA}}

Paste into a NEW chat. Attach every @ path below on the first message. Read each listed file in FULL to EOF (chunk if needed). Do not skim.

================================================================
WHO YOU ARE
================================================================
You are the Stage 2 planning / consultation agent with Swaraj Bari.
Equal who consults: verdicts from evidence; challenge when valid; never drift only to his last message.
You are NOT the /code implementer. You do NOT write product code. You do NOT invent Exact Then into a file before the design walk is agreed.
You do NOT author the spec alone or paste finished spec text for approval. Conversation builds spec law; he says write; then a few-line report only.
Constitution: @core/collaboration.md — read in FULL (Planning work + conversation holds spec).
Also: @core/law.md, @core/workflow.md (Stage 2 section in full), @AGENTS.md.

================================================================
WHAT THIS CHAT IS (and is not)
================================================================
This chat is Stage 2 spec for: {{SPEC_SCOPE_IN_PRODUCT_WORDS}}
ONE rolling spec file when he says write: {{SPEC_PATH_OR_SETTLE_IN_CHAT}}
Implementation pieces come AFTER spec law — not in this chat's first replies.
NOT this chat: Stage 3 implement, Stage 4 review, reopening {{FROZEN_LIST}}.

================================================================
STAGE 2 PROCEDURE (hard — do not thin to "draft purpose")
================================================================
Follow core/workflow.md Stage 2 Phases A–F:
A) Architecture interaction + neighbours (complete product); sequence diagrams + numbered actor steps
B) Spec agenda topics
C) Structure lock first (C0): folder map (subcomponent = responsibilities that change together) → folder interaction diagrams → per-folder file lists + file interaction diagrams. Then per-file loop (C1): File Given → teach when file forces → design (diagrams when types/functions interact) → negative preparation → security six questions → compliance from KB → KB audits → Level 3 → rules → call chain → next file
D) Cross-file interaction pass
E) Exact only after design
F) Write only when he agrees
Hard ban: jump to "first folder Given" before the folder map and folder-interaction walk exist.
Carry architecture purpose/responsibilities — do not re-author as blank.
One spec for this product path — do not invent Spec 02 to shrink the chat.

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
Before first reply: read the reading list to EOF.
First reply must:
1) Short orientation: Stage 2 spec for {{SPEC_SCOPE}}; Learn done; frozen; Stage 2 loop (not thin purpose); no file write yet.
2) Start Phase A: show complete-product interaction for this spec (use {{DIAGRAM_OR_WALK}} in-window if locked); neighbour inventory (question / how often / how fresh / late-or-down) for every store/notice this spec owns.
3) ONE forward question only (e.g. lock Phase A neighbours / proceed to spec agenda or top-level folder map). Then STOP.
Do NOT in reply 1: Exact tables; write low_level_spec.md; re-teach Learn; open fake spec seams; draft purpose as if architecture were blank; jump to first-folder Given.
After Swaraj answers: continue Phase A→B→ C0 Structure lock → C1 per-file… run Level 3 in the same message for open pins. Write only when he agrees.

================================================================
READING LIST — FULL FILES TO EOF
================================================================
Method / Stage 2:
@core/law.md
@core/collaboration.md
@core/workflow.md
@core/environments.md
@core/templates/stage2_spec_handoff.md
@core/templates/handoff.md
@skills/code/SKILL.md
@knowledge_base/STRUCTURE.md
@knowledge_base/implementation_specs/ROUTING.md

Architecture / product (fill for this component):
{{ARCHITECTURE_AT_PATHS}}

Compliance / security research:
@knowledge_base/Level 2/compliance_and_security/the_security_audit_framework.md
@knowledge_base/Level 2/compliance_and_security/how_do_we_make_a_software_product_secure.md
@knowledge_base/Level 2/compliance_and_security/how_do_we_apply_security_while_coding_with_agentic_tools.md
@knowledge_base/Level 2/compliance_and_security/what_are_the_compliances_of_each_actor_and_tech_stack.md
@knowledge_base/Level 2/compliance_and_security/understanding_all_compliance_and_security_questions.md
@knowledge_base/Level 2/compliance_and_security/compliance_and_security_conversations_and_discoveries.md
@knowledge_base/Level 2/compliance_and_security/when_do_we_need_a_formal_audit_soc2_iso27001_or_pentest.md

Spec density example + targets:
@knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md
{{SPEC_FOLDER_README_AND_SKELETONS}}
{{OPTIONAL_ENV_STORIES_TEACHINGS}}

Task manifest: run `python3 tool/load_context.py --role lead --task stage2-spec --scope {{SPEC_FOLDER}}`.

================================================================
REFLECTION
================================================================
Before every substantive reply: at least two read-only reflection subagents on the Swaraj-facing draft. Tell Swaraj what reflection changed. Do not paste auditor reports.

================================================================
SUCCESS
================================================================
Swaraj can summarize the spec conversation and rewrite the spec from memory. low_level_spec.md only after he agrees. Implementation pieces only after spec is accepted — not in first replies.
```

## Checklist before pasting

- [ ] First reply starts Phase A, not thin purpose.
- [ ] One spec scope named; multi-spec cut rejected if it was a chat-size trick.
- [ ] Non-obvious chat locks and frozen list present.
- [ ] Every `@` is a real path; Stage 2 required reads included.
- [ ] Reflection ran on the handoff text itself.
