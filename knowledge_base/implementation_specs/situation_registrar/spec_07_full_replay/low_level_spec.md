# Plan 7: The full replay

**Component:** the Situation Registrar.
**Status:** not written. The lessons come first, and then Swaraj and the planning agent write this together. Nothing below is decided unless it says so.

## What this plan is for

Run every story with scripted actors, in the deployed simulation. Run the campaign under load. Inject every failure. Measure what the earlier plans guessed.

## What Swaraj learns first

Each of these gets taught before this plan is written. The list is a **Proposal**.

- Reading load test results
- Fault injection
- What simulation can and cannot prove

## Questions to settle in the planning conversation

- What results would make us change the design?
- Which guessed numbers must be replaced with measured ones? Those of 5 December 2026: about 1 millisecond of line time per search, so about 1,000 questions a second for one store; 500 a second as one reader's safe rate; a reader about one network trip behind its writer; minutes to start a large new reader; two or three round trips of 50 to 80 milliseconds for a message from Singapore to stores in India, plus one for each question to business knowledge unless a reader is near her; a few milliseconds for a person's own file write. Each store's own measurements decide when it gets readers (the architecture's decision 44). Business knowledge's reads per message, and how long each holds its line, decide whether its small, most-read part is ever also published as a file kept in each step's memory (decision 43).

## How we will know it works

Every story in the registry that is not marked None.
The story IDs are in `story_registry.md`, at the root of the repository.

## What it adds to the simulation and the whiteboard

Whole runs, step by step, across many situations at once.

## What this plan will not do

*Not written yet. The non-goals. Build nothing that no rule asks for.*

## Rules

*Not written yet. Each must, must-not, condition, limit and number, numbered R1, R2 and so on. A plan that cannot be split into numbered rules is not yet a plan.*

## Test tables

*Not written yet. Locked input and locked expected result for each rule: the allowed case, the forbidden case, the edges, the exact refusal, the round trip, the wrong order. Then a sweep for what the plan forgot.*

## Public contracts

*Not written yet. Each function other modules may call: its name, what goes in, what comes out, what it changes, and its errors.*

## Data shapes

*Not written yet. Every table and field: name, type, whether it must be filled in, its default, whether it must be unique, and which record points at which.*

## Error meanings

*Not written yet. What counts as an error, a refusal, or a question back; what happens in each case; the exact words.*

## State changes

*Not written yet. The full table of allowed moves, when each is allowed, and who may trigger it.*

## Who may call whom

*Not written yet. Which module may use which, and what each must never touch.*

## Patterns chosen

*Not written yet. Each pattern, the problem it solves, and the alternative rejected.*

## Doing things only once

*Not written yet. What makes a repeat harmless, and what happens to duplicates.*

## Structure: files, types, functions

*Not written yet. The files, what each holds, and why each piece is a function or a type.*

## How data is found

*Not written yet. Written only when the choice changes behaviour or cost.*

## Security: the six questions

*Not written yet. 1. Which of the 17 security branches does this touch? 2. Who are the actors, and whose shop's data moves? 3. What happens if the wrong shop's data leaks or is changed? 4. What could the AI be tricked into doing through this? 5. What stops this fast? 6. Does this let Tend reach anything new?*

## Logging and review

*Not written yet. The Level A events; the Level B points, one line each; and the golden narrative test.*

## Stack appendix

*Not written yet. Only this section changes if the technology changes.*
