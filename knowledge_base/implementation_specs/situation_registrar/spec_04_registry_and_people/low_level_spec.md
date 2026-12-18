# Plan 4: The register and people

**Component:** the Situation Registrar.
**Status:** not written. The lessons come first, and then Swaraj and the planning agent write this together. Nothing below is decided unless it says so.

## What this plan is for

Keep the business register (every link between situations, every situation and person ever created, and the situations that carry each order or incident number), one person file per person, and one address entry per phone number or email address. Make whatever a person did, or was told, visible to their next message. Serve the exact lookups memory and knowledge and the conversation manager need. Since 5 December 2026 (the architecture's decisions 43 and 45), the copies for searching across the business belong to memory and knowledge's business index, not to this plan.

## What Swaraj learns first

Each of these gets taught before this plan is written. The list is a **Proposal**.

- Tables that point to each other: foreign keys, and one-to-many and many-to-many
- Designing a table around its queries
- Tenant isolation: every business has its own stores, each a Durable Object of Tend's own code (decision 43), and how code reaches only its own business's stores (still open)
- What a store is made of: a Durable Object as a class with its own line, code next to its data, and why two objects can never share one store
- Writes to two objects that cannot share a transaction: the second write saved with the first as a notice, and retried
- Fresh for the asker: a person's own file, and the send check

## Questions to settle in the planning conversation

- `getByName` never fails on a wrong name: it gives a new, empty object (lesson 6, measured). So who may choose a situation's name, and how does a wrong one get refused? The caller must never choose it.
- Which people count as "on a situation" for person files? A proposal: the people Tend talks to about it, not everyone watching it.
- Does a person's own search also run inside their file, or only in memory and knowledge's business index?
- How does a second message see a situation the first just created? (Decision 45 answers it; this plan carries it as rules and tests.)

## How we will know it works

'hi' writes nothing; two messages a second apart; order 8830 from two channels in the same second; a person's file holds every version Tend told them about; a customer with 10,000 situations; a wrong shop's ID returns nothing.
The story IDs are in `story_registry.md`, at the root of the repository.

## What it adds to the simulation and the whiteboard

The business register and each person file as tables, and what a lookup returned.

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
