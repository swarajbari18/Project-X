# Environments, simulation, workbench, and the whiteboard

This file defines where Tend runs on the way to customers, how work is isolated, and how Swaraj sees what it does. Follow `core/law.md` for git and safety rules.

## Road to customers

Code moves through four stages in order: **local → simulation → beta → production**.

| Stage | Who is in it | Moves on when |
|---|---|---|
| Local | Cloudflare's local development tools on this machine; scripted actors | The component's tests pass |
| Simulation | Real Cloudflare with simulated people and businesses; own databases, keys, and observation | Evidence shows the behaviour works under evaluation |
| Beta | Real Cloudflare; a few real people | Swaraj is satisfied with what they experience |
| Production | Real Cloudflare; customers | — |

- Each stage has its own databases, keys, and businesses. A business in production does not exist in beta or simulation.
- The main branch carries the simulation. Beta and production branches come later. Everything stays in beta until launch; nothing enters production before Swaraj says launch.
- A component is built completely, in as many implementation pieces as it needs; nothing is a demo. Stories check the build and never inspire building less.
- Sign-in and onboarding come after everything else is built. Early simulations start with a business already set up.
- Local cannot measure load; measure load in simulation. Simulation traces are strong evidence about machinery and weak evidence about real customer outcomes; beta checks real people.

## Simulation

- Agents play everyone: customers, owners, employees, outside systems. Use two or three kinds of business and varied personalities. Every component builds its own part of the simulation. Only product builders can see it and step in; where builder interaction is needed, the builder is not simulated.
- Simulation is our environment and need not follow external compliance because all data is made up. It runs beta's code with its own resources and never touches real business data. Its traces serve product learning (how Tend works and its prompts perform), not business learning.
- Each business starts empty; the world around it is seeded with customers, orders in simulated order systems, and simulated carriers/payment providers.
- Simulation uses real AI models. A story is checked on invariants that must always hold, never by replacing Tend's AI with a fake.
- Simulated outside systems keep their own ledgers so a test can compare what Tend claimed with what happened.
- A clock the simulation controls: no code reads time directly; it asks one clock that simulation can move. Verify whether a deployed Durable Object alarm can be made to fire early.
- Deliberate failures are available on request: kill a part after a save, drop a notice, deliver a notice twice, slow a database, deploy new code mid-run.
- Scripted actors follow a fixed step list with no AI for volume; AI personas play behaviour in tens. Pure load can use scripts; behavioural stories use real AI.
- Walking a finished run is always possible because events are saved in order. Stepping a live run requires a simulation scheduler that releases one event at a time and comes later. Replay keeps each AI answer.
- Simulation uses real AI models and the condition "stories are tests" applies: no fake model just to make a result repeat.

## Whiteboard and logs

### What Swaraj sees

- Components light up on one whiteboard for local and simulation; clicking a component shows what came in, how data changed, and what went out. A finished run can be walked step by step, forward and back, without a terminal.
- The whiteboard shows which function called which in this run; calls appear as soon as their order is known (about a second behind), and a late step is marked. Full data of a step is readable after the run.
- In simulation, agents appear as parts too.
- The whiteboard is a product surface; Tend's code does not know it exists, and a broken whiteboard cannot stop Tend.
- It says what it does not know: a missing line, a cut-short call, a step still running.
- Blocks stay in the same place in every run; only the lit path changes. Unbuilt parts appear as quiet outlines marked "not built" and cannot be clicked.
- Pressing next changes the screen within a tenth of a second.
- The screen shows every name and value exactly as code recorded it in product words so Swaraj can search the code.
- Each step can be marked pass or fail. The expected story can sit beside what happened. Two runs can be compared side by side on the same map.
- A word always carries the state; colour only supports it. Red is used only for what failed.
- Simulation only: a start button, stepping in as a builder, a lock on the address, and views by business and situation for thousands of agents.
- The first plan includes all decided whiteboard requirements that apply to local and simulation; a first story may prove walking, but the built whiteboard is not limited to one feature.
- Each component adds its own block and click detail, scripted actors, simulated failures, and checks.

### Dev log and what each line says

- Level B lines come from our own function (`devLog`) and a dev log service, never the terminal or Cloudflare's tail collector.
- The service is a small Cloudflare program; Tend never waits for it and its errors never reach Tend. Lines go in batches; the front door hands each send to the runtime to finish (`ctx.waitUntil`). "Off" is fixed when building and deleted by the build for beta/production; a beta build contains no dev-log code (machine-checkable).
- Development logs every function in watched globs; simulation records every function too. In simulation detail lines are always recorded while the live view shows component lines; opening a component shows every change inside it line by line, live or after the run, and every component can be expanded at once. Recording and showing are separate decisions. Beta and production run none of it and pay nothing.
- Each line carries: run, call number, caller, position among that call's children, part in product words, where (class and function), moment (`went in`, `changed`, `came out`), outcome (`ok` or `refused` with rule), changed fields, and a permanent pointer to full data such as a version.
- Every call crossing components gets a line; every public function the spec lists gets going-in and coming-out lines; every saved change names the field; every refusal names the rule. Private helpers get no line; use DevTools breakpoints for them.
- A went-in line with no came-out line means still running or crashed.
- Whiteboard requirements 1–19 and the line shape are part of the law for workbench specs; use the spec's own tables for exact screen rules.

### Two kinds of logs

- **Level A — harness trace:** permanent structured product evidence. It records situation versions and wake events, check outcomes with reasons, tool calls (name, checked arguments, result, status), permission decisions, communication events (bytes shown equal bytes sent), and golden/evaluation runs. Always on. No secrets or personal data; production shows only masked, renamed views unless the owner permits more.
- **Level B — developer review log:** temporary structured story of what the code did, recorded per run, shown on the whiteboard and turned into plain sentences by fixed code. It is switchable and off by default in production; when `enabled` is false the logger writes nothing, prints nothing, and costs nothing. It never runs on real business data; in beta/production it is off.
- Level B kinds: B0 off; B1 objects created, data changes (`record.field`, old→new, function), refusals/errors with exact words and rule; B2 function entry/exit at module edge with locked inputs/outputs; B3 flow detail. Defaults: B2 in development and simulation as the whiteboard needs going-in/came-out lines; beta and production off.
- Each spec has a logging and review section: Level A events this module emits (usually none; the harness records automatically); Level B points (public function entry/exit, data changes, refusals); a golden narrative test whose expected value is the Level B story for the golden walkthrough.
- Modules return structured results; only a genuinely new Level A event is named in a spec. The agent may not add Level B points beyond the spec.

### Beta and production dashboard

- Beta and production get a separate dashboard, part of the workbench, not the whiteboard; it is built after the Situation Registrar. Cloudflare's own tools are not enough for Tend's production/beta management and compliance needs.
- The builder sees only masked and renamed views; seeing a live business's internals needs the owner's permission.
- If the collector feeds a dashboard, its delivery is not guaranteed; Tend's permanent record cannot rest on it. Save only what is needed and keep personal data out of printed lines.
- The architecture limits bind the dashboard.

### Conditions to test later

- When the first AI step is built: a line carries a summary and pointer, never full context (about 300–400 bytes allow roughly 500 lines per call); save exact AI input/output where the whiteboard can read it; every AI component has a readable home; contexts over 2 MB split across rows and are tested on real Cloudflare; page warns when runtime reports `truncated`; slow-step lines appear on time or page says why. If a collector receives headers or approximate location, save only what is needed.
- On first deploy to real Cloudflare: collector receives every line and lateness; streaming works; lines cut/lost; clock behaviour (deployed clocks advance only after input/output).
- In full replay: one run store handles simulation volume (about 200–500 saves/second per Durable Object; split if too few). Recording everything adds dev-log traffic to every run, so the full replay must either separate dev-log traffic from Tend's own or run once with detail recording off; otherwise its load numbers include the logging.

## Workbench and registrar environment rules

- The workbench is its own product area (`workbench/`), with specs under `knowledge_base/implementation_specs/workbench/`; it is built before other components. The repository is organised by product, not by technology: one folder per component holding its code, screens, and tests. The workbench is developer tooling; Tend components do not import it. The workbench can wrap a consumer entry once.
- Specs live under `knowledge_base/implementation_specs/`; one rolling `low_level_spec.md` per component or major area, with `implementation_pieces.md` beside it when written. No per-spec `record.md`.
- Tend's stack is TypeScript on Cloudflare: Workers at the front door; Durable Objects for per-situation history, conversation manager, situation worker, and business-wide stores of Tend's own classes; R2 for files/traces; KV for short-lived copies; queues for background work; HTML/CSS/TypeScript front end with frameworks chosen at implementation time. Each business has its own stores, never a shop column. We write our own lean runtime shape checks and add a library only if needed.
- **Piece start locks:** every consultant handoff, briefing, and `/code` paste must state:
  1. the feature branch off main in the main folder; worktrees are allowed for isolation or deliberately broken product copies and must be removed after merging/cherry-picking kept commits (never a hand copy);
  2. the environment stage this piece targets (usually local until the spec/piece names simulation deploy);
  3. whether Wrangler and workbench-consumer packaging are in scope or named debt.
- **Two wires — do not collapse them:**
  1. configuration path — product law for shared values (allow-lists, limits, safety margins) published as the spec's shape, not the same as editing the workbench program's Wrangler file;
  2. workbench consumer packaging — a watched Tend Worker keeps its own `wrangler.toml` and `workbench.toml` so Wrangler runs it and the workbench can instrument it. Do not invent "wire this component's config into the workbench's Wrangler" unless the spec's Exact or Swaraj locks it.
- If the piece locks a local harness instead of Wrangler, the `/code` paste names the debt: first Cloudflare Wrangler registration and config-publish door are out of this piece unless Swaraj expands scope. Never invent Exact Then that "N lives in Wrangler vars" without spec or conversation lock.
- Workbench consumer wiring: compile-time instrumentation runs through the consumer's `workbench.toml` and Wrangler `[build]`; `tsc --noEmit` checks original sources; production-shaped builds skip instrumentation; runtime sends batches to the dev log service; no separate workbench CLI unless a spec says so.
- **Owner environment:** the owner's documented commands must start every program the law promises, including any hearer stand-in; tests use those exact commands on a safe copy and cover clean and stale-ish state. Never edit the owner's `.wrangler/state` or browser state.
- **Isolation contract:** parallel work uses disjoint port ranges (workbench and registrar use separate bases), separate persist folders, separate inspector ports, and one spec per Vitest process. Shared files are named and cleared by the lead; one writer at a time per shared file. Stop only your own processes by id; leave ports free. Run folders self-clean on success and are kept only for failed runs; scratch stays in the named job folder, never in `/tmp` or the product tree.
- No machine-specific absolute paths in product code, tests, scripts, or repository docs.
- **Wrangler / deploy rule:** agents never deploy, never touch production keys, and never run a force push. Careful work is checked before any commit; Swaraj handles pushes, merges, deployments, and launch.
