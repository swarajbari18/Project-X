# Scope outside plan 1 (PR15)

Written scope only. Nothing in this file is built in plan 1. Plan 1 still ships the full instrumentation catalog (DL25), depth views (DL10, DL28), and whiteboard drill-in (WB21) for the bench and simulation whiteboard.

---

## Local evaluations (secondary workbench use) — first

**Purpose.** The workbench is also the place to run and read **local evaluations**: not only Tend component dogfood on the simulation whiteboard, but evaluation runs where Swaraj can see what an agent did.

**What you see.**

- Path to the function (and related call path) for the work under review.
- Thinking traces and the other moments of agent work that belong on that evaluation run.
- A **simpler** workflow-style read surface — same job family as the current whiteboard (follow a run as a path of work), not a dense Kirana TeleChat-style dump. Kirana is only a lesson about “read a Durable Object’s stored run”; it is not the UI to copy.

**How it works (product shape, not plan 1 Exact).**

1. Evaluation runs reuse the existing **dev log service** path (batches into the service; no separate public ingest Worker for this use).
2. Everything the agent does for that evaluation is written into **Durable Object SQLite** (same durability idea as today’s run-store / coordinator pattern: persist in DO storage, then read).
3. A reader (workbench program or a thin evaluation face) loads that Durable Object and draws the simpler workflow view: path, traces, order of work.

**Responsibilities.**

| Part | Job |
|---|---|
| Dev log service (reuse) | Accept evaluation batches the same way watched batches are accepted today |
| Durable Object SQLite | Hold the evaluation run’s lines / traces for later read |
| Evaluation read surface | Show path-to-function and thinking traces in a simple workflow layout |
| Plan 1 whiteboard | Stays the primary dogfood surface for bench + simulation; evaluation is a **secondary** use |

**Not in plan 1.** No plan 1 gate Exact, screen part, or CFG key for this evaluation surface until a later plan locks them after a design walk.

---

## Other scope outside plan 1

- Standalone product packaging beyond dogfooding in Project-X.
- Interactive line debugger with pause and step like an IDE.
- Branch predicates as a separate product experiment if ever re-opened.
