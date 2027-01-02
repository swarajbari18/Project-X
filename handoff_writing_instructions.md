# Handoff writing instructions

How an agent writes a **handoff**: the prompt Swaraj pastes to start a new chat where the last one stopped. `conversation with swaraj.md` always applies as well.

## What Swaraj requires (his words, 20 November 2026)

> Okay, I want to continue this in a new conversation. So make a handoff prompt in this chat. It should be extremely long and detailed. You should link all the files and instruct the agents to read these files in full not just in parts in full in its totality to gather all the context up to this point that you have this context it should have so that we can continue with the module while module in plain language exercise my experience with a handoff prompt has always been that there has always been something that the main conversation in this case this conversation would have that the handoff prompt would never have the context of and it just drifts over without me even realizing and it creates a completely different thing since that small little drift and that small little miss snowballs over the conversation terms that I have with the agent so of the context engineering of the context for the next agent the insights you have gathered that are in your thought process in this complete conversation that would not be obvious to the next agent just by reading the files it has to think through those things should also be informed it should be an extremely verbose and clear prompt so that there are no gaps or even the articulation should not be open to interpretation if it is explain the same thing more and more until there are no gaps of articulation apprehension and there is no miscommunication from this prompt to the next that is your job and then we will start the next step in a new context in a new chat the context should be engineered to this point anyway. There should be some memory files, some instruction files, etc. etc in agents.md and agent memory and even the root folder that will tell you how to make a handoff prop. Don't take it as an extreme extreme instruction to follow by heart. It is an proposal that this is how one can make a handoff, but at any point if you feel that it does not comply or it does not make the prompt in its whole entirety as I have told you the pain point as I have explained to you just now you can feel free to come up with your own theories and your own hypothesis and create a handoff prompt also change those memories and update those memories if need be

The danger he describes is drift: the old chat knows something the handoff does not say, the new agent guesses, and the small miss grows with every turn. Everything below serves to prevent that. If following it still leaves a gap, do more than it asks, and improve this file.

## Which template to start from

- **Learning is finished and the low-level spec starts:** `stage2_spec_handoff_prompt_template.md`.
- **A consultant chat for one implementation piece:** `consultation_prompt_template.md`, filled in for that piece, so the law, skills and notes are attached every time.
- **A subagent extracting tests from a large spec:** `stage2_phase_e_subagent_handoff_template.md`.
- **Anything else:** write it from this file.

## What every handoff contains

1. **The full text, in the chat.** Swaraj copies it from there. Never give a path instead. Save a file only when he asks for one.
2. **What was just finished,** in plain words, and what was decided.
3. **What is locked, what is not done, and the one next step** (one file, or one slice of a folder).
4. **What no file says.** Every decision reached in the chat that the files do not hold, and every place where a file still shows an older idea. Explain each until it cannot be read two ways.
5. **The steps for starting the chat,** from the next section, with the files named.
6. **The absolute path of every file to read.** Say to read each one in full, in chunks to the end if it is long.
7. **The feedback notes that matter for this work,** by name. Never "read everything in `MEMORY.md`".
8. **The traps:** stale notes, outdated handoffs, and screen tries. Only the tries the low-level spec names are pictures to build from.
9. **Where earlier work helps:** the files, and the earlier topics that left something open for this one. Name settled decisions and point to them, so the new chat does not work them out again.
10. **For a review (Stage 4) handoff:** name the mechanism audit. When the piece has screens, also name the Visual code audit and the eye checklist.

Write it in Swaraj's voice: first person, plain, and asking for the right behaviour. Use the word **low-level spec** (or spec), never "plan", for the law file.

## The steps for starting a new chat

The handoff tells the new chat to do these, in this order:

1. Read `conversation with swaraj.md` in full. It sets how we talk.
2. Read `AGENTS.md` and `knowledge_base/STRUCTURE.md`, to know the rules and where things are.
3. Read the files that hold the current state of this work. The handoff names them:
   - for a component: its `low_level_spec.md`, and `implementation_pieces.md` when it exists;
   - for a Level 2 category: `knowledge_base/Level1_Problem_Framing_or_Expansion.md`, `knowledge_base/three_level_framework/3_level_framework.md`, `knowledge_base/three_level_framework/level2_method.md`, and the category's `understanding_all_*.md` files, plus `file_writing_instruction.md` before any writing;
   - for any other work: the files the handoff names. Without a handoff, find them through `knowledge_base/STRUCTURE.md` and the table in `AGENTS.md`.
4. Work out from those files what is done, what is open, and what comes next. Match what Swaraj asks for against what is open. The files carry the truth, not memory of an earlier chat.
5. Tell Swaraj that state in plain words, in the message. Never send him to a file to recall it.
6. Reason with him before writing any file.

## Check the handoff before Swaraj copies it

Run at least two read-only subagents on the **handoff text itself**, not only on the spec. Swaraj, 28 November 2026, requires them to audit the lead agent's own thinking against the constitution, the agent memory and stale files in the knowledge base. Use the angles in `AGENTS.md`, including the vocabulary gate. Then check for these gaps, each of which has caused drift:

| Gap | What it causes |
|---|---|
| An older idea is repeated after the decision changed (for example, "`devLog` is written by hand") | The next agent teaches the wrong shape |
| The handoff was written before the spec was updated | The agent trusts the handoff over `low_level_spec.md` |
| A note is called stale, without saying what replaced it | The agent is left between the note and the spec |
| It does not say which program performs a step (for example, who calls `ctx.waitUntil`: the calling Worker or the dev log service) | Swaraj meets a contradiction |
| It does not say which way data moves (for example, lines are pushed in batches, never fetched by ID) | The agent pictures the wrong service |
| It says to read every note | The agent skims the spec, or runs out of room |
| It omits the constitution's section **Planning work: file-level logic and fundamentals together** | The agent falls back to one paragraph per folder |
| It omits that files hold requirements, not history | The agent adds story labels to the spec |

## Changing this file

Change it when the way handoffs are written changes, not for each handoff.
