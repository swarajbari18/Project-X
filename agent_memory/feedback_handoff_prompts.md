---
name: feedback-handoff-prompts
description: "How to write a workbench-plan handoff prompt for Swaraj; his requirements verbatim; audit notes"
metadata:
  node_type: memory
  type: feedback
---

## Swaraj's requirements (verbatim, 20 November 2026)

> Okay, I want to continue this in a new conversation. So make a handoff prompt in this chat. It should be extremely long and detailed. You should link all the files and instruct the agents to read these files in full not just in parts in full in its totality to gather all the context up to this point that you have this context it should have so that we can continue with the module while module in plain language exercise my experience with a handoff prompt has always been that there has always been something that the main conversation in this case this conversation would have that the handoff prompt would never have the context of and it just drifts over without me even realizing and it creates a completely different thing since that small little drift and that small little miss snowballs over the conversation terms that I have with the agent so of the context engineering of the context for the next agent the insights you have gathered that are in your thought process in this complete conversation that would not be obvious to the next agent just by reading the files it has to think through those things should also be informed it should be an extremely verbose and clear prompt so that there are no gaps or even the articulation should not be open to interpretation if it is explain the same thing more and more until there are no gaps of articulation apprehension and there is no miscommunication from this prompt to the next that is your job and then we will start the next step in a new context in a new chat the context should be engineered to this point anyway. There should be some memory files, some instruction files, etc. etc in agents.md and agent memory and even the root folder that will tell you how to make a handoff prop. Don't take it as an extreme extreme instruction to follow by heart. It is an proposal that this is how one can make a handoff, but at any point if you feel that it does not comply or it does not make the prompt in its whole entirety as I have told you the pain point as I have explained to you just now you can feel free to come up with your own theories and your own hypothesis and create a handoff prompt also change those memories and update those memories if need be

## What a workbench plan 1 handoff must do

1. **Primary deliverable is the chat prompt** Swaraj pastes into the new conversation — the **full text in chat**, not a path on disk. Do **not** create `implementation_prompt_piece_*.md` or similar unless he explicitly asks to save (see [[feedback_implementation_prompt_chat_only.md]]).
2. **Carry non-file insights** — decisions reached in chat that are not obvious from `plan.md` alone, or that contradict an older mental model (for example manual `devLog` everywhere).
3. **Absolute paths** to every file the next agent must read; say **read the full file**, chunk if needed until EOF. Prefer starting piece consultant chats from root **`consultation_prompt_template.md`** (filled FREEZE + piece N) so law, skills, and the right `feedback_*` notes are attached every time — do not leave context gathering to the agent.
4. **Freeze arc** — what is locked, what is explicitly not done, what the **next single step** is (one file or one folder slice).
5. **Drift traps** — name stale memory, outdated handoffs, and screen tries that are not law (only part-14-named tries are pictures).
6. **Do not** tell the next agent to read all of `MEMORY.md` links unless the handoff lists which feedback notes matter for this thread.
7. **`handoff_writing_instructions.md`** at repo root is written for Level 2 knowledge-base batches. It names **`status_quo.md`**, which **does not exist**. For workbench plan 1, **do not** require Level 2 status-quo ritual unless the batch is actually Level 2 writing.
8. Before Swaraj copies the handoff, run **reflection subagents** on the **handoff draft itself** (angles in `feedback_subagent_usage.md` and `AGENTS.md`), including the vocabulary gate and drift-trap closure from this file's audit table. A handoff that only audited `plan.md` but not the paste-in prompt is incomplete.
9. **Stage 4** handoffs / requests must name mechanism audit and, for screen pieces, **Visual code audit** + eye checklist ([[feedback_review_visual_code_vs_screen_law.md]]).

Swaraj, 28 November 2026: handoff authoring must use subagents to audit the lead agent's thought process against constitution, agent memory, and knowledge-base stale traps — not only plan cohesion.

## Audit: common gaps in past workbench handoffs

| Gap | Why it snowballs |
|-----|------------------|
| Handoff said **`devLog` manual** for all lines | Next agent teaches wrong module shape; contradicts **DL22/DL23** after Option C |
| Handoff **before plan write**; plan updated later | Agent trusts handoff table over **`plan.md`** |
| **`project_plan_1_conversation.md`** called stale but no pointer to what replaced it | Agent fights memory vs plan |
| No **`ctx.waitUntil` actor** (caller Worker vs dev log service) | Swaraj sees contradiction in batching docs |
| No **push** model (POST batches, no fetch-by-id) | Wrong service mental model |
| **“Read every MEMORY.md link”** | Agent skips depth on `plan.md` or burns context |
| Missing **conversation constitution** section **Planning work: file-level logic** | Agent returns to one-paragraph “happy path” per folder |
| Missing **`feedback_files_requirements_not_history.md`** | Agent adds story labels to plan edits |

## Where this lives vs root constitution

- Root: [`handoff_writing_instructions.md`](../handoff_writing_instructions.md) — short ritual; update only when handoff *practice* changes repo-wide.
- Here: workbench / Swaraj verbose handoff rules and audit checklist.

**Stage 1 → Stage 2 Spec handoffs.** Use root [`stage2_spec_handoff_prompt_template.md`](../stage2_spec_handoff_prompt_template.md). First reply must start factory Stage 2 **Phase A** (architecture + neighbours), not thin “draft purpose.” Index: [[feedback-stage2-spec-conversation-procedure]].

Related: [[project-plan-1-conversation]], [[project-workbench-compile-time-dev-log]], [[feedback-plan-file-is-for-the-coding-agent]], [[feedback-he-has-read-nothing]], [[feedback-stage2-spec-conversation-procedure]].