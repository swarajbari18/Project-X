---
name: project-plan-1-conversation
description: "Workbench plan 1: screens and WR in the plan; top-level workbench layout and compile-time dev log in the plan; per-folder file logic still in conversation; not ready to translate"
metadata:
  node_type: memory
  type: project
  originSessionId: 6ba1c621-9ccd-45a0-b341-e7401fc53d66
  modified: 2026-11-12T15:16:47.820Z
---

**Current work on workbench spec 01.** Law: `knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md`. Pieces: `implementation_pieces.md` in that folder. Implement with `/code`, one piece per goal. Workbench is tooling (future npm package), dogfooded from Project-X; consumer `workbench.toml` and Wrangler `[build]` (PR8–PR15). Bloom/Bob live under `simulated_businesses/`; per-component gate tests live under each component's `tests/`. Plan 1 locks full instrumentation catalog DL24–DL30, surface/detail views DL28, resolver A3+S1 DL26, ResolvedWatchPlan DL27, PR17 data-class create pattern. Inject file walk in conversation next. Not ready to translate: most locked tests, contracts, data shapes. See [[project-workbench-compile-time-dev-log]].

**In conversation only until agreed for the plan.** Whiteboard lines for object construction and instance identity; source line numbers on records for the call card; other items listed in the plan section "What the conversation has not locked".

Never ask what to do with a file before the conversation holds what would go into it. See [[feedback-iterate-without-writing-code]].

**Archive.** A November 2026 audit widened the plan purpose (runs whenever dev log is on, not only after the gate) and removed assistant-only screen rules such as WB12. Screens are in the plan as rules only.

**Since 9 November 2026, plan 1 is the workbench's plan 1, "the bench and the whiteboard"**, in `knowledge_base/plans/workbench/plan_01_bench_and_whiteboard/`. Swaraj made the workbench its own component: "a completely different component that every other component, including the registrar, will use". One plan only. The dashboard moved there too, as the workbench's plan 2, built after the Registrar. The Registrar's other plans moved up by one (its README maps old numbers to new). He kept the Registrar's plans as they are for now ("Do not redo the whole thing"); the assistant's verdict that plans 1 to 3 cut one save into three is recorded in that README, for him to rule on before the Registrar's plan 1. On 9 November he asked to write the plan through conversation: the assistant guides with one question at a time, he answers and writes tests in plain words, and the assistant corrects and challenges. Edits to `plan.md` are made as sections are agreed.

**Later on 9 November:** he asked for the whole plan drafted at once for him to proofread, not section by section, and for the agent not to start any coding agent: Cursor translates after he proofreads. A full draft of plan 1 was written. His rulings that day: one product-named folder per component at the repository root, each holding its server code, its screens and its tests ("product driven repository structure"); one central install plus each folder's own extras; page and server at one address, like his Laravel project; the clock's behaviour on the laptop, in the simulation and in beta. His ruling on onboarding (9 November): "authentication and authorization is a different layer altogether. We don't want to do this." He had only been recalling the record. The 4 November record stands (onboarding after the core), and plan 1 says nothing about onboarding, sign-in or access. On 10 November he decided no Vite: reloading the page while building is not wanted. He also stated a rule for all of Tend: "the browser should have to do the least amount of work". The plan now says `tsc` checks all code and esbuild (inside Wrangler) produces all JavaScript, judged against every screen in the knowledge base (Proposal). He also said he does not yet understand TypeScript itself; that is in the learning record. He was angry that the assistant named "a later component" with no written plan, used Workers for Platforms without teaching it, and jumped to a coding agent before the plan existed.

**The full record is in `environments_simulation_and_whiteboard.md`** (written 5 November 2026): his decisions in his words, how the whiteboard works, what each line says, the requirements, the conditions to test later, and the dashboard.

**Decided by him, 5 November 2026:**
- One whiteboard, shared by the laptop and the simulation.
- Cloudflare's tail collector carries the lines.
- Full data comes from each component's SQLite, not from the printed lines.
- The whiteboard is for local and simulation. Beta and production get a separate dashboard, built as part of this component, because GDPR and similar rules apply there.
- Everything stays in beta until launch. Production comes only when he is ready to launch.

**Approved by him, later on 5 November 2026:** "I agree with all of your proposals. Consider them approved." "your recommendation for each and every question is the one I will go with." "Let's conclude the whiteboard and start with plan 1. I think the whiteboard is part of plan 1." This covers the whiteboard questions: requirements 10 to 19, the log line, which code gets a line, B2 in development, and the hook. It was not taken to cover the factory's older list of 16 proposals, or conflict 43.

**Dev log (current).** Level B goes to a dev log service, never to the terminal. `went in` and `came out` use compile-time instrumentation (`dev_log_transformer`, `dev_log_runtime`); `changed`, `refused`, and crossings use `dev_log_call`. Development logs every function in the watched globs; simulation keeps both levels but the live view may stay at component until opened; beta and production strip the runtime. Plan rules: DL1, DL10, DL13, DL22, DL23, PR8. Detail: [[project-workbench-compile-time-dev-log]].

His "go with your recommendation" (9 November) was taken to accept the refinements, flagged so he can overrule it. They are recorded under "The dev log" in `environments_simulation_and_whiteboard.md`:
- the service is a small Cloudflare program, on both stages;
- Tend never waits for it;
- lines go in batches (one send per line cost about 6 ms each);
- "off" is fixed when building and deleted by `minify` (0 ms, and none of the code in the built file).

**His evolution, 9 November:** a simulation records every detail line. The live view shows components. Opening a component shows every change inside it, live or after the run, and all components can be expanded. He called the whiteboard's product design complete. Caution recorded: plan 8's load numbers must separate the dev log's own traffic.

**Next (9 November 2026):** a new chat, started from a handoff prompt given in the chat itself, not saved as a file. It starts with plan 1's plan file. Before that, it explains the point of the Registrar's plan structure and challenges it, because Swaraj said: "I even think the number of plans and the plan structure that we have for situation registry itself has to be challenged at this point, because I am not understanding the point of it." The old `handoff_prompt_start_plan_1.md` is out of date, and the new chat is told to ignore it.

**Screens:** before the plan is handed over, try HTML and CSS experiments he can see and feel, using "Mobin's MCP". The assistant reads that as Mobbin; unconfirmed, and not connected in this session.


**Now: learning to write tests.** He cannot recall the rules, and wants what school did: a teacher solves one question, he pattern-matches, then he writes tests himself, and the assistant critiques as a senior. Hand him one rule at a time, with its context in the message. He writes in plain words; he does not write code. The worked example is: "Asked what comes after number N, the run store gives back every line numbered above N, in order." Its first test: three lines held, ask after 1, get exactly line 2 then line 3. His first exercise is the same rule, asking after 3, the last line. `plan.md` still waits for his word, so agreed tests are held here and in the conversation until then.

**Corrections the assistant owes the record:**
- Arrival order is not the order things happened: a Durable Object's lines are handed over when its call ends, so inner calls arrive first. The run store's single line does not give true order. The tree (`called_by` plus `position`) does.
- Printed-line loss is not fully silent. The request shows no error, but the runtime sets `truncated` on what the collector receives.

**Measured on the laptop, 5 November 2026 (wrangler 4.157.0; all test code deleted):** see the whiteboard file for the table. Extra raw detail:
- The collector also receives request headers and approximate location; save only the printed line.
- In multi-Worker local dev, wrangler adds the Worker's name as the first part of each log message.
- Local state sits beside each settings file (for example `tend/.wrangler`), not at the project root.

**Still open from earlier:** a scripted run is too fast to watch, so it needs a pace. "One scripted event" cannot be stepped through.

**Fixed on 9 November 2026:** plan 1's stale live-connection and run-store questions; the story registry's line numbers for SR-01 to SR-06 (now 424 to 429); the old handoff file is marked out of date.

Related: [[feedback-consultant-not-assistant]], [[feedback-teach-from-first-principles]], [[feedback-if-it-can-be-done-today]], [[project-situation-record-rulings]], [[feedback-no-playwright]].
