# Plan 2: The dashboard for beta and production

**Component:** the workbench.
**Status:** not written. The lessons come first, and then Swaraj and the planning agent write this together. Nothing below is decided unless it says so.

## What this plan is for

Give the builder a dashboard for beta and production, where real people's data and rules such as GDPR apply. The whiteboard stays in local development and the simulation.

**Decided, Swaraj, 5 November 2026:** "there we need some other kind of a dashboard, which is a requirement of future when we deploy it, right? But you have to record it somewhere, because we'll eventually also have to make the dashboard in as a part of this component only, because we will deploy it to production." He describes it as "more of a dashboard like a Datadog", because Cloudflare's own tools "are all over the place".

**Changed, Decided, Swaraj, 9 November 2026:** the dashboard moves from the Situation Registrar to the workbench, because the workbench is used by every component: "the final dashboards will also be a part of the workbench". It is built after the Situation Registrar is complete: "The work for the dashboard, etc., we will do after we push, after we build the registrar completely."

Why it has a plan now: everything stays in beta until launch, so Tend cannot be managed there without it.

## What Swaraj learns first

Each of these gets taught before this plan is written. The list is a **Proposal**.

- What GDPR and similar rules ask of a builder's screen
- Masking and renaming personal data
- What Cloudflare's own observability tools offer, and where they fall short
- The difference between a dashboard that may miss a line and a permanent record that may not

## Questions to settle in the planning conversation

- What does the builder need to see in beta, and how does that differ from the whiteboard?
- Does the dashboard share the collector with the whiteboard? The collector's docs promise no delivery that was found, so the permanent record cannot rest on it.
- The collector also receives request headers and approximate location (measured, 5 November 2026). What must it drop?
- How does the builder ask a business owner for permission to see more?
- What does each later component add to this dashboard?

## How we will know it works

*Not written yet.*

## What it adds to the simulation and the whiteboard

Nothing. The dashboard is separate from the whiteboard.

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
