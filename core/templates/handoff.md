# Handoff writing

A handoff is the prompt Swaraj pastes to start a new chat where the last one stopped. It prevents drift: the old chat knows something the handoff does not say, the new agent guesses, and the miss grows. `core/collaboration.md` and `core/workflow.md` always apply.

## Which template to start from

- Learning finished, Stage 2 spec starts: `core/templates/stage2_spec_handoff.md`.
- Consultant chat for one implementation piece: `core/templates/consultation.md`, filled for that piece.
- Subagent extracting tests from a large spec: `core/templates/stage2_phase_e_handoff.md`.
- Anything else: write it from this file.

## What every handoff contains

1. **Full text in chat.** Swaraj copies it from there. Never give a path instead. Save a file only when he asks.
2. **What was just finished** in plain words, and what was decided.
3. **What is locked, what is not done, and the one next step** (one file or one slice).
4. **What no file says:** every decision reached in chat that files do not hold, and every place where a file still shows an older idea, explained until it cannot be read two ways.
5. **The steps for starting the new chat** (below), with files named.
6. **Absolute path of every file to read**, with instruction to read each in full to EOF, in chunks if long.
7. **The notes/templates that matter** by name; never "read everything in `MEMORY.md`".
8. **The traps:** stale notes, old handoffs, and screen tries; only tries the low-level spec names are pictures to build from.
9. **Where earlier work helps:** files and earlier topics that left something open; name settled decisions and point to them so the new chat does not redo them.
10. **For a Stage 4 handoff:** name the mechanism audit; when the piece has screens, also name the Visual code audit and the eye checklist.
11. **Instruction version:** the `SESSION_CONTEXT.json` manifest hash, role, task, harness, model, date, and allowed scope from `tool/load_context.py`.

Write in Swaraj's voice: first person, plain, asking for the right behaviour. Use **low-level spec** or **spec**, never "plan", for the law file.

## Steps for starting a new chat

The handoff tells the new chat to do these in order:
1. Read `core/law.md`, `core/collaboration.md`, `core/workflow.md`, `core/environments.md`, and `AGENTS.md` in full.
2. Read the task role file (`core/roles/<role>.md`) and the task manifest from `tool/load_context.py`.
3. Read `knowledge_base/STRUCTURE.md` and the files that hold current state: for a component its `low_level_spec.md` and `implementation_pieces.md`; for a Level 2 category `Level1_Problem_Framing_or_Expansion.md`, `three_level_framework/3_level_framework.md`, `three_level_framework/level2_method.md`, the category's `understanding_all_*.md` files; for other work the handoff's named files. Without a handoff, find them through `knowledge_base/STRUCTURE.md` and `core/README.md`.
4. Work out what is done, open, and next from those files; match Swaraj's request against the open state. Files carry truth, not memory of an earlier chat.
5. Tell Swaraj that state in plain words in the message; never send him to a file to recall it.
6. Reason with him before writing any file.

## Check the handoff before Swaraj copies it

Run at least two read-only reflection subagents on the **handoff text itself**, not only the spec. Use the angles in `core/roles/reflection.md`, including vocabulary and handoff fidelity. Check these drift gaps:

| Gap | What it causes |
|---|---|
| An older idea is repeated after a decision changed | Next agent learns the wrong shape |
| Handoff written before the spec was updated | Agent trusts handoff over `low_level_spec.md` |
| A note called stale without saying what replaced it | Agent is left between note and spec |
| Does not say which program performs a step | Swaraj meets a contradiction |
| Does not say which way data moves | Agent pictures the wrong service |
| Says to read every note | Agent skims the spec or runs out of room |
| Omits planning work rules or files-hold-requirements | Agent falls back to one paragraph per folder or adds history to the spec |

## Changing this file

Change it when the way handoffs are written changes, not for each handoff.
