# Plan 1: The bench and the whiteboard

**Component:** the workbench — developer tooling to watch and test Tend components. It is not a Tend component. While plan 1 is built, its code lives in `workbench/` at the repository root and is dogfooded from Project-X. Publishing the workbench as an installable package is outside plan 1. A Tend component installs the published package as a devDependency, keeps `workbench.toml` and `wrangler.toml` in its own tree, and does not vendor the workbench source. Project-X stops vendoring `workbench/` after the package is published; that step is outside plan 1 translation.

**Status:** Pieces 1 to 9 and piece 10.1 are built in `workbench/`. Piece 10.1 is the curl tab. Pieces 10.2 to 10.8 rebuild the base one path at a time. Locked module specs exist for the machinery folders, the log service, the run store, the starters, the workbench program and **`workbench/whiteboard/`**. Screen UX is locked in **The screens: what they do**. The laptop live watch is split across pieces 10.1 to 10.8. Open items 1–3 and 8 name unfinished checks outside this base rebuild. Items 5 and 10 belong to piece 10.8.

---

## Words used here

- **Tend** is the product. It keeps a business's problems moving. Each problem is a **situation**.
- A **component** is one piece of Tend. The **Situation Registrar** is the first one. It saves each situation's history. It is built after this plan.
- The **workbench** is developer tooling used to watch and test Tend components. It is not part of Tend product code.
- The **bench** is the workbench without its whiteboard screen: dev log, run store wiring, clocks, starters, and the machinery that serves the page.
- A **consumer project** is one Tend component (or its test Worker) that is watched: it keeps `wrangler.toml`, a Worker entry file, and `workbench.toml` for instrumentation.
- **`workbench.toml`** is the consumer project's file that names the watched program (`component_name`), whether instrumentation runs, which folders and files to ignore, which paths are never watched, which names are not secrets, and the story door file. Only the build-time mark step reads it. Wrangler does not read it.
- The **whiteboard** is the workbench's two screens, the home screen and the run page. They show what the code did.
- A **Worker** is a small program that Cloudflare runs when a request arrives.
- **`fetch`** is the function name Cloudflare uses for a Worker's HTTP front door. The consumer exports `fetch(request, env, ctx)` and branches routes inside it; there is no separate router unless product code builds one.
- **`request`** is one HTTP message (URL, method, headers, body). **`env`** holds Wrangler bindings and secrets. **`ctx`** is that request's lifetime hooks (for example `ctx.waitUntil` for dev log flush, DL6).
- **`AsyncLocalStorage`** is the per-request-chain store workbench machinery uses so concurrent HTTP calls do not share recording context or batch buffers (DL17).
- A **Durable Object** is a small Cloudflare program with its own private database. One class of Durable Object can have many objects, and each object has its own name and its own data.
- **SQLite** is a small database kept in one file. Each Durable Object here has one.
- **Wrangler** is Cloudflare's command-line tool. `wrangler dev` runs Workers on the laptop.
- A **run** is one watched execution, from a start to an end. It is the workbench's unit, as a situation is Tend's.
- A **thing** is what one home row names: one story id, or one gate test id from the plan manifest. A file run is temporary and never becomes a home row.
- An **attempt** is one execution of one thing. The screen shows its attempt number. The number counts up for that thing and never restarts. Each attempt is a separate run with its own stored lines; the home row groups attempts of the same thing.
- A **recording key** is the unique string that names one tier 1 attempt's stored lines. The run store Durable Object uses this string as its object name. The screen shows the thing name and attempt number, not the recording key. Two runs of the same story id are two attempts, two recording keys, and two run store objects — never one shared store keyed only by the story id.
- A **starter** is workbench-owned code that opens a tier 1 watched recording before watched product code runs.
- A **tier 1 watched recording** is kept forever as an attempt tile on the home screen. Its lines live in the run store.
- A **tier 2 scratch watch** uses the run page while its tab is open. Its lines live only in the dev log service's in-memory buffer on the laptop. Profile `full_simulation` forbids tier 2 (WR8). They do not survive a dev log service restart (WR9). It never becomes an attempt tile on the home screen.
- An **ephemeral watch key** is the unique string that names one tier 2 scratch watch's in-memory lines. It is not a recording key and never names a run store object.
- The **workbench program** is the server code that answers the page, assigns attempt numbers, routes polls to the run store or the ephemeral buffer, and deletes ephemeral data when a scratch tab closes.
- A **line** is one small record of one moment in the code. Its kind is a **`moment_kind`** of table 1.4 (DL25). `saved` and `refused` are marks on a line, not kinds of their own (DL12).
- A **`moment_kind`** names which kind of event a line records. The runtime and whiteboard use it for recording and for view filters (DL28).
- **Surface view** on the whiteboard shows top-level **components** and **agents** and crossings between them. **Detail view** shows the spider web inside one component. Simulation live view uses surface until a component is opened (DL10).
- **Level A** is Tend's permanent record of what it did for a business. **Level B** is a temporary, detailed record of what the code did, kept so the builder can watch. This plan carries Level B only.
- **`dev_log_runtime`** is the in-Worker code that the marks in the watched copy use. It never prints to the terminal.
- **`dev_log_transformer`** is the build-time TypeScript transformer that writes marks into a copy of the watched source before Wrangler bundles a watched Worker.
- Product code imports nothing from the workbench and calls no logging function. The build step writes marks into a copy of the source. Machinery makes every line.
- The **dev log service** receives the lines. The **run store** keeps the lines of one run.
- A **story** is one worked example Tend must handle correctly. The stories are listed in `story_registry.md`.
- The **gate** is the set of machine checks that run without the coding agent judging itself.
- A **golden walkthrough** is Swaraj running a story, opening its run on the whiteboard, stepping through it, and writing his verdict in the run's note.
- The **stages**: the laptop, then the simulation (real Cloudflare, made-up data), then beta, then production.
- **Bloom** and **Bob** are two made-up businesses used in every test run.
- The **simulated businesses** are Bloom and Bob as shared simulation fixtures. Their code lives in `simulated_businesses/bloom/` and `simulated_businesses/bob/` at the repository root. They are not part of the workbench package. The rules still call them "test businesses" (TS).
- A **profile** is a named set of config values that says which parts run.

---

## What this plan is for

**The problem.** A coding agent finishes a component and reports "all tests pass". On Swaraj's earlier project the agent wrote its own tests while it coded, so it could always make code and test agree, and the report meant nothing. The workbench is what must exist before that report, so that the report can be checked.

Trust rests on two layers, and neither replaces the other.

1. **The gate.** Locked tests, many of them small, with both sides written in the plan before code exists. The gate also runs checks that stop cheating.
2. **The golden walkthrough.** Stories are run by hand, opened on the whiteboard, stepped through, and judged in the run's note. One walkthrough may cover what many small tests cover.

A walkthrough does not remove the need for small tests of forbidden cases. The gate runs first. The walkthrough comes after the gate is green.

A run may start from a terminal, an editor, the workbench, or a coding agent. Whenever code runs with dev logging on, the whiteboard may show it. Tier 1 executions are kept forever on the home screen. Tier 2 scratch watches are shown only while their tab is open (WR1).

---

## What is in this plan, and the order it is built

Plan 1 is one plan file. The pieces below are translated in one pass, in this order.

| Order | Piece | What it is, in product words | Rules |
|---|---|---|---|
| 1 | The project | The runnable layout: package wiring, consumer config, Wrangler hooks, one address for page and server, the commands | PR1 to PR8a, PR9 to PR18 |
| 2 | The config | One readable file per profile that says which parts run | CFG1 to CFG6 |
| 3 | The test businesses | Bloom and Bob, loaded in every gate run, each with its own storage | TS1 to TS5 |
| 4 | The clocks | Named clocks a test can set and move, so no test waits for real time | CL1 to CL6 |
| 5 | The gate | One command that runs the locked tests and the checks that stop cheating | GT1 to GT11 |
| 6 | The dev log | `dev_log_machinery` and the service that receives batches | DL, PR8 |
| 7 | The run store | Where tier 1 lines are kept and read | RS, WR |
| 8 | The whiteboard | The screen | WB1 to WB21 |
| 9 | The first deploy to the simulation | The same code on real Cloudflare, with its own databases and keys | SD1 to SD5 |
| 10.1 | The curl tab | Temporary runs found and opened; both workbench programs started by one command | Laptop live watch G, F; LW4, LW7, LW8, LW9 |
| 10.2 | What went in, what came out | New path for temporary runs: copy, hide secrets, object numbers, places, delivery; the new run store; map readability | DL36, DL37, DL11, DL30; map screen law; MK1 to MK5, MK24, MK27, T3, T4, T7, T8, T11, T12, T14, T15, T17, MAP1 to MAP4 |
| 10.3 | Stories on Home | Story door, `registrar-story`, endings; old saved runs stay readable | Laptop live watch E, H; LW10 to LW13; T16 |
| 10.4 | The code beside it | Code record, the card, marked lines | DL38, WB21 |
| 10.5 | What changed | Objects, fields, variables, getters, setters, saves, refusals | DL12, DL37, PR17; T22 |
| 10.6 | How it decided, repeated, waited and failed | The other kinds, and the limits | DL25, DL29 |
| 10.7 | When something goes wrong | Missing lines, full memory, stop, alarms | DL18, DL39, DL40, DL42, DL43, WR12, RS10 |
| 10.8 | Simulation and production | Stage, dry-run builds, production test; real deploy is the owner's last step | DL8, DL31, SD |

---

## How we will know it works

**Each rule names its check.**
- **Gate** means a locked test or machine check: a fixed starting state (Given), one action (When), and an exact expected result (Then). Every test measures the effect itself: the stored row, the sent request, the drawn page, or the built file. It never believes a label the code reports about itself. Every test names the broken version it must fail on.
- **Golden** means a named run is opened on the whiteboard, judged by looking, and written up in the run's note.
- **Visual** means "The screens: what they do" must also say how it looks. No agent judges how a screen looks. A screen check is either a machine check on the page code and the poll answers, or an **EYE CHECK** line for the owner, saying the action and exactly what to look at.

Green means the gate passes and the golden walkthroughs pass. Green on one and red on the other is broken.

The whiteboard is built to all requirements in this plan that apply on the laptop and simulation. Stories exercise real runs; the whiteboard is not engineered for a single story only.

This plan proves workbench machinery and the walk. Situation Registrar stories are added when that component exists.

Stories can be added and run by hand. The story runner starts a story by id without a new script per story.

After the gate is green: pick a story ID from `story_registry.md`, run it by hand, open its run on the whiteboard, step through it, and write notes.

---

## Rules

### 1. The project (PR)

| ID | Rule | Check |
|---|---|---|
| PR1 | While plan 1 is built in Project-X, the workbench implementation lives in `workbench/` at the repository root. Its specs stay in `knowledge_base/implementation_specs/workbench/`. The workbench folder holds workbench product code and `workbench/tests/gate/` and `workbench/tests/stories/` for workbench rules. It does not hold Bloom, Bob, or simulated businesses. Tend components live in their own top-level folders with their own gate and story tests (ST6). | Gate |
| PR2 | One address serves both the whiteboard's page files and the workbench's server code. Vite is not used to serve or build pages. | Gate |
| PR3 | There is one central install at the root, with one lock file. The workbench package lists its own dependencies. npm workspaces or an equivalent central install links the workbench package and Tend component packages in Project-X. | Gate |
| PR4 | The bench simulation profile files for CFG1 to CFG6 live under `workbench/config/`. They are not the same file as a consumer's `workbench.toml`. | Gate |
| PR5 | Npm scripts at the repository root, named in product words: `workbench-on-laptop` (start the workbench program and the dev log service, each as its own `wrangler dev` program), `registrar-on-laptop` (start the Situation Registrar with `wrangler dev`), `registrar-story` (run one registrar story live and record it on Home), `workbench-gate` (run the gate), `workbench-story` (run one workbench story by hand). Each script calls Wrangler, `tsc`, Vitest, or one request to the running workbench program; there is no separate workbench-only CLI product. | Golden |
| PR6 | `tsc --noEmit` must pass before the gate counts as green. `tsc` is TypeScript's own compiler. `--noEmit` means it checks the types and writes no files. | Gate |
| PR7 | The JavaScript that runs is produced by esbuild, the bundler inside Wrangler. Nobody writes JavaScript by hand. Types do not exist once the code runs. | Gate |
| PR8 | For a watched Worker build, the consumer's `wrangler.toml` sets Wrangler's custom build command to the workbench package bin `run_workbench_compile_pipeline_before_wrangler` (PR18). That pipeline runs before Wrangler bundles when DL31 says so. A beta or production build is made from the originals and contains no workbench file among its sources (DL8). | Gate |
| PR8a | `tsc --noEmit` checks the original TypeScript sources on disk. The compile pipeline does not replace that check (PR6). The pipeline does not type-check the instrumented tree; esbuild bundles instrumented TypeScript without type-checking. | Gate |
| PR8b | The compile pipeline does not require `main` to be named `worker.ts`. It instruments every `.ts` path in `ResolvedWatchPlan` (DL26, DL27), including files not reachable from `main`. Wrangler still bundles only modules reachable from the consumer's configured `main`. After the pipeline, modules on that import graph must resolve to the instrumented copies the pipeline wrote (DL31). The `main` path in `wrangler.toml` is unchanged between dev-shaped and production-shaped builds. | Gate |
| PR9 | Each watched Worker keeps its own `wrangler.toml` and a Worker entry path named as `main` in that file. The entry file lives in the consumer project or test harness tree, not inside `dev_log_machinery/`. | Gate |
| PR10 | Each watched Worker project keeps a `workbench.toml` beside its Worker files. Consumer root is that file's directory. Instrumentation discovers every `.ts` file under the root except built-in and configured ignores (DL26). Wrangler does not read `workbench.toml`. | Gate |
| PR11 | No file of a Tend component imports the workbench. The build step wraps, in the copy only, the default export and every exported class of the entry file, and adds the story door there only. Beta and production deploys of Tend are made from the originals with no instrumentation (DL8, DL31). | Gate |
| PR12 | Day-to-day watching uses `wrangler dev`. A simulation deploy uses `wrangler deploy` with `WORKBENCH_STAGE=simulation` (DL31). Instrumentation is triggered by Wrangler's custom build step (PR8), not by code in product `main` modules at runtime. | Gate |
| PR13 | Bloom and Bob live under `simulated_businesses/bloom/` and `simulated_businesses/bob/` at the repository root. Gate and story tests live inside each component's own folder (ST6). The published workbench package does not include simulated businesses or component gate tests. | Gate |
| PR14 | Project-X dogfoods the workbench by building from `workbench/` in the same repository before the package is published. Workbench gate tests live under `workbench/tests/`. They use simulated businesses from the repository root. | Gate |
| PR16 | Each top-level Tend component folder that has automated checks keeps its own `tests/gate/` and `tests/stories/`. The root repository gate command in PR5 runs the workbench gate for plan 1 and may grow to run per-component gates. | Gate |
| PR15 | `workbench/future_workbench_product/` holds written scope only for workbench evolution **outside** plan 1: local evaluations as a secondary workbench use (path-to-function and thinking traces via reused dev log service and Durable Object SQLite, simpler workflow read surface), standalone product packaging beyond dogfooding, interactive line debugger with pause and step like an IDE, and branch predicates as a separate product experiment if ever re-opened. Plan 1 **does** ship the full instrumentation catalog (DL25), depth views (DL10, DL28), and whiteboard drill-in (WB21). | Gate |
| PR17 | A class that only holds data has a private constructor and a `static create` that checks every input. Classes that hold state are not bound by this. Gate tests refuse a new product data class that exposes a public constructor without `create`. Instrumentation still logs the object birth so a bypass of `create` is visible on the whiteboard. | Gate |
| PR18 | The published workbench package exposes one npm bin, `run_workbench_compile_pipeline_before_wrangler`, implemented by `compile_pipeline_command_entry.ts`. Each watched consumer sets `wrangler.toml` `[build].command` to that bin name and `[build].cwd` to the consumer root (PR10). Plan 1 passes no argv to the bin. | Gate |

### 2. The config (CFG)

| ID | Rule | Check |
|---|---|---|
| CFG1 | There is one workbench application. The same code runs on the laptop and in the simulation. Only the profile and its config differ. No code branches on "this is the laptop". | Gate |
| CFG2 | There are two profiles. The quiet laptop profile runs a subset. The full simulation profile runs everything, including the simulation controls of WB19. The full profile can be used on real Cloudflare, and on the laptop when Swaraj chooses. | Gate and Golden |
| CFG3 | Plan 1 has no settings page. Readable config files, with comments in plain English and names in product words, are the source of truth. | Gate |
| CFG4 | Changing profile needs a restart or a documented command. There is no hidden switch while running. | Golden |
| CFG5 | The recording keys of the profile match DL16, DL28 and DL29. The build step writes those recording settings into the watched copy. | Gate |
| CFG6 | Profile `laptop_quiet` sets `whether_scratch_watches_are_allowed` to on. Profile `full_simulation` sets it to off. When off, tier 2 is forbidden (WR8). | Gate |

**Config profile behaviour.** Laptop and simulation use the same code. Profiles turn parts on or off. There is no settings page in plan 1. Config keys use snake_case and product-purpose names.

| Config key | What it is for | Quiet laptop profile | Full simulation profile |
|---|---|---|---|
| `which_simulation_profile_is_active` | Names the profile | `laptop_quiet` | `full_simulation` |
| `whether_fake_customers_and_staff_agents_run` | Whether agents play customers, employees and owners | off | on |
| `whether_fake_outside_payment_and_carrier_systems_run` | How much of the made-up outside systems runs | `minimal`: only what the story needs | `full` |
| `whether_whiteboard_shows_simulation_start_and_scale_controls` | The WB19 controls | hidden | shown |
| `whether_stories_auto_start_when_bench_starts` | Whether a story starts without a click | off | off, may be set on |
| `whether_whiteboard_polls_run_store_during_live_run` | Whether the page asks for new lines during a live run | on | on |
| `how_many_milliseconds_between_whiteboard_polls` | How often the page asks | 500 | 500 |
| `whether_all_moment_kinds_are_recorded` | The only recording switch (DL16). Off means no recording opens. Gate and component tests use on. | on | on |
| `which_view_depth_on_whiteboard` | Which moments the live page draws: `surface`, `detail_1`, or `detail_2` (DL28). Stored lines are unchanged; only the view filter changes. Simulation may stay on `surface` until a component is opened; screen parts 6–12 describe the **detail** map. No extra on-map copy is required for `surface` in plan 1. | `detail_2` | `surface` |
| `maximum_moment_lines_per_watched_call` | After 10,000 lines made directly by one call, that call records only its own ending and writes `moment_cap_reached` (DL29). | 10000 | 10000 |
| `maximum_loop_iterations_logged_per_loop` | After 500 rounds of one loop in one call, nothing inside later rounds is recorded. Callbacks run by one outside call count as rounds (DL29). | 500 | 500 |
| `whether_scratch_watches_are_allowed` | Whether tier 2 scratch watches may use the in-memory buffer (WR8) | on | off |
| `known_secret_field_names_for_redaction` | Field names whose values are hidden while a copy is made (DL30). A program may also list names that are not secrets in its `workbench.toml`. | the same list in both profiles (DL30) | the same list in both profiles (DL30) |
| `maximum_unsent_bytes_held_by_one_program` | If one program holds more than this of unsent lines, it records only call endings until a delivery is accepted, and writes `moment_cap_reached` (DL40). | 32 MiB | 32 MiB |
| `maximum_temporary_line_bytes_kept_by_the_log_service` | The log service keeps at most this of temporary lines. When memory is full, new lines are refused and the page says so (WR11). | 64 MiB | 64 MiB |
| `path_to_story_registry_markdown_file` | Where the stories are listed | `story_registry.md` | `story_registry.md` |
| `which_story_id_to_run_when_i_trigger_manual_run` | The story the manual run starts | empty until chosen | empty until chosen |
| `list_of_story_ids_allowed_on_this_profile` | Which stories may run. Empty means all | empty | empty |
| `whether_bloom_test_business_is_loaded` | Always true in the gate | true | true |
| `whether_bob_test_business_is_loaded` | Always true in the gate | true | true |
| `whether_tests_use_movable_clocks_instead_of_wall_clock` | True on the laptop and in the simulation | true | true |
| `default_clock_identifier_for_tests_that_omit_one` | Optional. A test should name its clock in its Given instead | not set | not set |

**Two keys are not in a profile.** The profile holds neither `which_stage_rules_apply_to_dev_log_depth` nor `whether_detail_lines_are_stored_in_run_store`. Recording is one switch, `whether_all_moment_kinds_are_recorded` (DL16); the view depth changes only what is drawn (DL28) and never stops a detail line being stored.

**Where the bench profile files live.**
- `workbench/config/profiles/profile_for_laptop_with_quiet_simulation.jsonc` — profile id **`laptop_quiet`** (`which_simulation_profile_is_active` value).
- `workbench/config/profiles/profile_for_full_simulation_on_laptop_or_cloud.jsonc` — profile id **`full_simulation`**.
- The active profile is chosen by the environment variable **`WORKBENCH_ACTIVE_PROFILE`** set to `laptop_quiet` or `full_simulation`. The build step reads that variable and writes the recording settings of that profile into the watched copy. Gate and `wrangler dev` document this variable; `workbench/config/which_profile_is_active.env` may duplicate it for local convenience but is not canonical.
- Config format is **`.jsonc`** with comments in plain English (CFG3).
- Wrangler's own settings file holds Cloudflare connection settings only. Bench behaviour switches stay in workbench config files.

### 3. The test businesses, Bloom and Bob (TS)

| ID | Rule | Check |
|---|---|---|
| TS1 | Every gate run loads two businesses, Bloom and Bob. Each has its own storage and its own identities. There is no shared table with a business column. | Gate |
| TS2 | The workbench provides the ways to create and read these two businesses. Tests and the story runner use them, so no story invents a business by itself. | Gate |
| TS3 | Code under test is handed one business's context for each call. The context is the thing that says which business this call works for. The place that creates it is explicit and single. | Gate |
| TS4 | Forbidden: a read or a write that uses Bloom's context against Bob's storage, or the reverse. The call is **refused** with a product refusal. It does not return empty rows that could hide cross-business data (NEW-13). | Gate |
| TS5 | Story NEW-13 is a golden story and a gate story once the Registrar exists. In this plan, a small gate test proves that the bench's own context cannot cross businesses, even when handed made-up IDs. | Gate |

### 4. The clocks (CL)

| ID | Rule | Check |
|---|---|---|
| CL1 | On the laptop and in the simulation, no code reads the real time for business logic. All time comes from named clocks that the workbench provides. | Gate |
| CL2 | A test's Given may set one clock or several, each to its own instant, independently. | Gate |
| CL3 | Several clocks may exist in one run. Moving clock A must not change clock B, unless the test also sets B. | Gate |
| CL4 | Every alarm and timer says which clock it uses. It fires by that clock's current instant. The exception is a Durable Object alarm, which uses real time (open item 5, piece 10.8 owner step). | Gate |
| CL5 | Beta and production use the real time only. The gate does not move a clock there. | Gate |
| CL6 | A clock must not move to an instant before its current instant. A test or story may move a clock backward only if its locked Given names that clock, says backward motion is allowed, and cites one story ID. Without that, the step is refused. | Gate |

**Clock behaviour.** Tests set their own time and do not wait on wall clock time on the laptop or in the simulation. Beta and production use real time only (CL5). Several clocks may run independently in one run (CL2, CL3). Clocks move backward only when a story's locked Given allows it (CL6).

**Clock identifiers and helpers.**
- A clock's identifier is a long product name, never `clock1`. Examples used: `business_calendar_clock_for_bloom`, `business_calendar_clock_for_priya`, `wait_timer_clock_for_situation_worker`, `wait_timer_clock_for_same_situation`, `outside_system_clock_for_payment_gateway_silence`.
- `read_time(clock_identifier)`: the only way code under test asks the time.
- `set_time_in_test(clock_identifier, instant)`: sets that one clock. Used in a Given, and by the story runner.
- `advance_time_on_clock(clock_identifier, duration)`: moves that one clock forward, without moving another.
- The backward step is refused unless the call carries `story_allows_backward_time_on_this_clock: true` and names the story id whose locked Given allows that backward step.

**Alarms.** A Durable Object alarm uses real time (open item 5, piece 10.8 owner step). `runDurableObjectAlarm` runs an alarm at once in tests only. The deployed simulation needs a workbench-owned way to fire an alarm by a named clock. That mechanism is not locked in this plan.

### 5. The gate (GT)

| ID | Rule | Check |
|---|---|---|
| GT1 | Tests come first. The implementing agent writes the test files from this plan's test tables. A manifest is made from them: one line per test, holding the test ID, the input and the expected result. | Gate |
| GT2 | Test-ID audit: every test ID in the plan exists exactly once in the code. None is added, removed or renamed without a change to the plan. | Gate |
| GT3 | Flip check: with an expected value deliberately made wrong, the test must fail. The broken version is switched on inside the test itself; no saved copy of old code is read. | Gate |
| GT4 | Any difference between the manifest and the plan fails the gate. It is not negotiated. | Gate |
| GT5 | Forbidden-call scan: where the plan says who may call whom, a machine checks it. Example: a component's code must not import the run store (RS3). | Gate |
| GT6 | Tests run inside Cloudflare's test environment, which is Vitest with Cloudflare's Workers integration. They do not run in plain Node alone. | Gate |
| GT7 | Bloom and Bob are loaded for every gate run (TS1). | Gate |
| GT8 | The movable clocks are active for every gate run that touches time (CL1). | Gate |
| GT9 | One documented command, run on the laptop, runs the whole workbench gate. | Golden |
| GT10 | Before each gate test invokes product code, the test harness under that component's `tests/gate/` **calls** `workbench/starters/` (WR2, WR3, WR4, DL17, DL18): `begin_tier_1_watched_recording_for_thing` with thing name equal to that test's manifest id (WR4), product code inside the callback, then `end_tier_1_watched_recording_with_outcome` in a `finally` while tier 1 recording context is still active. The harness must not duplicate ceremony inline. | Gate |
| GT11 | A watched build has marks in every `.ts` file that DL26 lists. A beta or production build is made from the originals and has none (DL8). | Gate |

**The gate's locked id list lives in three places at once:** `gate_test_manifest.tsv`, `locked_gate_manifest_correlation.ts` and the hardcoded `LAW_ROWS` in `run_gate_manifest_audit.ts`. All three change together, or GT2 and GT4 fail.

The gate runs on the laptop only in plan 1, not on a build server.

Vitest with Cloudflare's Workers integration runs tests. Vitest depends on the Vite package on disk as part of the test runner. Vite is not used to serve or build pages (PR2).

### 6. The dev log (DL)

| ID | Rule | Check |
|---|---|---|
| DL1 | Machinery makes every line. Product code imports nothing from the workbench and calls no logging function. The build step writes marks into a copy of the source. Only `run ended` and the limit lines come from the workbench's own runtime. | Gate and Golden |
| DL2 | No dev log send path prints to the terminal. | Gate |
| DL3 | A separate dev log service receives the lines. It is its own Worker. The same code runs under `wrangler dev` on the laptop and on Cloudflare in the simulation. | Gate |
| DL4 | Watching never changes a product answer, error or saved row. A tier 2 request never waits for a delivery. In a story, only the starter waits. Copying never reads a request or response body, runs a getter, or calls a promise's `then`. A fault inside the machinery is swallowed, and the product goes on. | Gate |
| DL5 | Lines are sent in batches, not one network call per line. | Gate |
| DL6 | For every Worker entry that returns a response to a client and sends a dev log batch, the send is registered with `ctx.waitUntil` before the response is returned. This holds on the laptop and when deployed. **Gate tests without a `fetch` response path:** when `end_tier_1_watched_recording_with_outcome` runs (GT10), it **awaits** the hold-buffer flush and push to completion before the test assertion finishes; optional `ctx.waitUntil` on bench test Workers may also wrap the same flush when `ctx` is available. | Gate, and on the deployed simulation (SD4) |
| DL7 | A mark first asks whether a recording is open in this flow. If not, the original code runs and no copy is made. | Gate |
| DL8 | A beta or production build is made from the originals. No file under `workbench/` is among its sources. | Gate: a machine reads the built file |
| DL9 | A line holds the fields of table 1.2. `run` is on the delivery, not on each line. File, line, function name and part come from the place. The build step writes the place table into the copy and numbers each place; the line carries that number. The places the delivery's lines use travel with it and are kept beside the lines, so a box shows its function and class name before the code record exists (piece 10.4). | Gate |
| DL17 | Before any watched product code runs in tier 1, a starter sets a request-scoped recording context validated as `WatchedRecordingContext` (field table in `read_watched_recording_context` module spec). The runtime reads this context from `AsyncLocalStorage`. Product code never passes a recording key into any Tend function. | Gate |
| DL18 | `run ended` closes a tier 1 run with `finished`, `error` or `stopped`. `stopped` is written only when a person stops the story. No clock ever writes it. The first ending stands, and a later one is ignored. `no ending record` appears only when the workbench program itself died and finds the run unfinished at its next start. | Gate |
| DL19 | The dev log service appends tier 1 deliveries to the run store object whose name equals the recording key on the delivery. The dev log service appends tier 2 deliveries only to the in-memory buffer named by the delivery's ephemeral watch key. Tier 2 deliveries never open a run store object. | Gate |
| DL20 | Tier 2 deliveries route only by the ephemeral watch key on the delivery. The service never merges tier 2 lines by arrival time or by an empty key. | Gate |
| DL32 | The store decides "already saved", in the same transaction as the save. There is no separate ledger. | Gate |
| DL33 | `ephemeral_scratch_buffer` holds many in-memory buffers keyed by ephemeral watch key. Two scratch watches never share one buffer bucket. | Gate |
| DL34 | When tier 2 opens, machinery assigns an ephemeral watch key with UUID version 7 (WR10) before product code runs. A tier 2 delivery carries that key. The service responds 400 when a tier 2 delivery omits or mismatches the key. | Gate |
| DL35 | `serve_dev_log_service_worker.ts` exports `ReceiveDevLogLines`, a named `WorkerEntrypoint` whose `fetch(request)` answers a batch delivery and the three workbench operations (`scratch_read_lines_after_display_number`, `scratch_delete_bucket`, `list_new_ephemeral_watch_keys_for_poll_since_generation`), the latter three chosen by the body's `operation`. Its default export answers `GET /health` with 200 and answers 404 to everything else. Every `[[services]]` binding named `DEV_LOG_SERVICE` sets `entrypoint = "ReceiveDevLogLines"`. `GET /health` stays on the open address, because the launcher waits for it before it starts the workbench program. Until piece 10.2 the open address is the named stand-in: it still accepts a batch POST and the three workbench operations. The test that fails until then is T14. | Gate |
| DL10 | Three **view** depths, separate from **recording**. **Surface** shows components and agents and crossings. **Detail 1** shows function-level went in and came out, refusals, saves, and throws. **Detail 2** adds the other kinds of table 1.4. Development and simulation **record** every marked kind when `whether_all_moment_kinds_are_recorded` is on. The whiteboard **draws** only what `which_view_depth_on_whiteboard` allows. Beta and production record none (DL8). | Gate for the switch, Golden in the simulation |
| DL11 | Every line takes the next `position` from one counter per call, in the order the lines are made. Inner calls use the same counter. Order is `called_by`, then `position`, then the number after the last dash of the call id. The source line number is never used for order. | Gate |
| DL12 | `refused` is a mark on the line of an answer shaped `{ ok: false, outcome: "refused", reason_kind }`. `saved` is a mark on the line of a database call. Neither is written by hand. | Gate and Golden |
| DL13 | In a watched build, every eligible syntactic unit in the paths DL26 lists receives the marks for its kinds (DL25). A test folder is skipped only because `workbench.toml` lists it in `ignore_folders`. | Golden |
| DL15 | A value's text is cut into pieces of at most 512 KiB (UTF-8 bytes), never inside a character. One delivery is at most 2 MiB. Nothing is refused or lost for its size. | Gate |
| DL16 | The profile setting `whether_all_moment_kinds_are_recorded` is the only recording switch. Off means no recording opens. Hiding a kind on the screen never changes what is recorded. | Gate |
| DL22 | Marked code: every function, method, getter, setter, constructor and generator with a body, including unnamed callbacks, methods in object literals and functions held in fields. `.d.ts` files and type-only code are not marked. A watched function keeps its result, its promise, its thrown error and its `this`. Watching does not change what a watched function returns or throws, never replaces a promise the function returned, and never adds an `await` to a function that had none. | Gate |
| DL24 | A watched build marks every kind of table 1.4. There is no postponed part of the list. | Gate |
| DL25 | The kinds of moment are those of table 1.4, and all of them are always marked. | Gate and Golden |
| DL26 | **Path resolver.** Consumer root is the directory containing `workbench.toml`. Watched paths are every `.ts` file under that root except the ignores. The built-in ignores are `node_modules`, `.wrangler`, `dist` and `.workbench-instrumented`; every other ignore comes from the `ignore_folders` and `ignore_files` lists in that program's `workbench.toml`, which the reader returns exactly as written; a missing list is an empty list. A new program's `workbench.toml` lists `tests`; `tests` is not a built-in ignore. Enumeration uses the workbench's own folder walk. Symbolic links are not followed. Resolved paths must not escape the consumer root. | Gate |
| DL27 | **`ResolvedWatchPlan`.** The resolve step returns a validated class instance (`static create`): `consumer_root_absolute`, `relative_ts_paths_sorted`, `whether_instrumentation_runs`, `component_name`. Downstream pipeline steps accept only that type. | Gate |
| DL28 | **Record versus view.** Recording is controlled by `whether_all_moment_kinds_are_recorded` (DL16). View is controlled by `which_view_depth_on_whiteboard` and drill-in. The screen shows `surface`, `detail_1` or `detail_2`. Changing it needs no rebuild. | Gate and Golden |
| DL29 | After 500 rounds of one loop in one call, nothing inside later rounds is recorded. Callbacks run by one outside call count as rounds. After 10,000 lines made directly by one call, that call records only its own ending. Each limit writes one line when it is reached. `loop_ended` gives the real number of rounds and how many saves, refusals and errors were not recorded. | Gate |
| DL30 | No secret enters a line. Hiding happens while the copy is made. It hides by field name, by known key shape, and by the program's own secret values. A known key shape is text starting `sk-`, `sk_live_`, `sk_test_`, `rk_live_`, `pk_live_`, `ghp_`, `gho_`, `github_pat_`, `xoxb-` or `xoxp-`; `AKIA` followed by 16 capital letters or digits; `AIza`; `eyJ` followed by two dots (a JSON web token); or an `Authorization` value starting `Bearer` or `Basic`. A value matching one is hidden as `[hidden: looks like a key]`. A secret of the program's own is hidden wherever it appears, whatever its shape. What is shown is `[hidden: payment_key]` for a hidden field name, or `[hidden: looks like a key]` for a hidden shape or value. If hiding fails, the whole value becomes `[not shown: hiding failed]`. A harmless value may be hidden. | Gate |
| DL31 | The build step runs for `wrangler dev`, and for a deploy with `WORKBENCH_STAGE=simulation`. Any other deploy is made from the originals and removes the copy's entry file, so the copy can never be deployed by mistake. Any other stage name fails the build. | Gate |
| DL36 | A line holds a full copy of each value as it was at that moment (table 1.3). Each different value is stored once per program, not once per run. | Gate |
| DL37 | Each object gets a number the first time a run sees it. The same object keeps its number. An object seen first in a run that did not make it is marked "made before this run". | Gate |
| DL38 | The code as it was is stored once per build: file texts, functions, places and start-up values. A run keeps the build's id. | Gate |
| DL39 | A line that could not be delivered is tried once more, then dropped. The reader counts the gaps in each program's numbers and says "N lines of this run were not saved". | Gate |
| DL40 | If one program holds more than 32 MiB of unsent lines, it records only call endings until a delivery is accepted, and writes `moment_cap_reached`. | Gate |
| DL41 | Everything about one kind of moment lives in one folder. Adding or changing a kind touches that folder and one line of the list. The list of kinds is table 1.4 and is complete for plan 1. | Gate |
| DL42 | Every entry the platform can call is watched: `fetch`, `alarm`, queue and scheduled entries, and public methods called from another program. Work that no story started opens a tier 2 run where the profile allows it. An alarm that a story set, and that rings after that story has ended, gets its own kept run, joined to that story. The finished attempt never changes. | Gate |
| DL43 | Lines are sent while the work is still running: at most 500 ms after the first moment the code waits. The final send still happens at the end. | Gate |

**Secret names and values (DL30).**

`known_secret_field_names_for_redaction` is the same list in both profiles: password, passwd, passphrase, secret, client_secret, token, access_token, refresh_token, id_token, auth_token, bearer_token, api_key, apikey, api_token, x_api_key, access_key, access_key_id, secret_key, private_key, signing_key, encryption_key, master_key, session_key, payment_key, authorization, proxy_authorization, cookie, set_cookie, session, session_id, credential, credentials, card_number, cvc, cvv, pin, otp, mfa_code, webhook_secret. A field name is a secret name when its lowercased text, with `-` read as `_`, equals a listed name or ends with `_` followed by a listed name. A name the program lists in `names_that_are_not_secrets` is not a secret name, by exact match only. A harmless value may be hidden.

While a recording opens, the runtime collects the program's own secret values and keeps them in memory for that recording only; they never enter a line, the door value or a store. The set holds every own string of `env` at least 8 characters long, every own string one level deep in a plain-object value of `env`, and every value this recording hides by field name or by key shape, whatever its length. Before a text is stored it is compared, as a substring, with each value in four forms: the value itself, `encodeURIComponent(value)`, standard base64 of its UTF-8 bytes, and base64url of the same bytes without the trailing `=`. A match is hidden as `[hidden: looks like a key]`.

`situation_registrar/workbench.toml` lists `names_that_are_not_secrets = ["token"]`. The `token` at `situation_registrar/shapes/pending_notice_uniqueness_contract.ts` is a lookup key made of a row's own ids joined by NUL characters, not a secret, so a line that names it shows its value.

**Table 1.2 — line fields**

| Field | Holds |
|---|---|
| `program` | `""` for the program that opened the run; otherwise its call-id prefix, such as `7.2-`, which carries the start id of the watched program's isolate (UUID version 7, made when the isolate starts) |
| `number` | 1, 2, 3… for each program, with no gaps among the numbers made. A saved run can have gaps where a delivery was lost; DL39 counts them |
| `moment` | The kind |
| `place` | A number in the place table of its build; 0 for machinery |
| `call`, `called_by` | Call ids. `called_by` only on a line that opens a call |
| `position` | DL11 |
| `time` | Milliseconds since 1970, real clock |
| `data` | The fields of table 1.4. A stored value is `{"$stored_value": 7}`; its text is in `line_values` |

**Program prefixes carry a start id.** Each program's call-id prefix carries the start id of its isolate: a UUID version 7 made when the watched program's isolate starts. A restarted isolate makes a new start id, so a restart mid-run never repeats a number; the store's uniqueness stays (`program`, `number`).

**Delivery**
- `wire_version: 2`
- the recording: tier, key, thing, attempt, how it started, and for a temporary run its trigger words
- `build`, `part`, `program`
- `places`, the places the delivery's lines use
- `hangs_under` (call and position)
- `delivery_number`, `lines`, `values` (number, piece, pieces, text)
- `dropped_before` (how many lines, and why)
- `last` with `lines_made`, on the final delivery

**Place:** number, file, line, function, class, name, kind word, source text of the test, written types, `written_inside`, `asks_an_ai_model`. The build step numbers the places and writes the table into the copy. A delivery carries the places its lines use, not the whole build's table every time; the store is keyed by (`build`, `place_number`), so a later delivery can add the rest. For a temporary run the log service keeps the places with that run's bucket; they live and die with the bucket. From piece 10.2 the run store keeps the places of each build in its `places` table and its read returns them beside the lines, so a kept run's boxes keep their names after any restart. The log service's memory is never the source of a kept run's names. From piece 10.4 the code record also keeps them per build; the run store's copy stays the source for that recording.

**Table 1.3 — the copy**

| Value | Copied as |
|---|---|
| Text, number, true or false, null | Itself. A text over 200 characters becomes a stored value: the field holds `{"$stored_value": 7}`, and the text is in `line_values` |
| List, plain object, map, set, date, error, bytes | Whole, at any depth |
| Object of a watched class | Class, number and all fields, `#private` ones too |
| Function | `[function reserve]` |
| Request, response | Method and address, or status. "body not read" |
| Promise | `[promise #12]` |
| Object inside itself | `[same object as #5 above]` |
| `undefined`, `NaN` and similar | A mark with that word |
| Getter on a plain object | `[getter, not run]` |
| Any other platform object, and any `Proxy` | Its class name and number |
| A value whose copying fails | `[could not be copied: reason]` |

**Stored values.** A stored value is written where the value was as `{"$stored_value": 7}`: one object, one key `$stored_value`, whose value is the value number. The page collects every `$stored_value` found under a line's `program` into `value_numbers_the_page_does_not_hold`. The pieces of a kept run's values are rows of the run store's `line_values`; the pieces of a temporary run's values are kept with its bucket. A delivery carries `values` as `(number, piece, pieces, text)`, each different value once per program.

**Table 1.4 — the kinds**

| Kind | `data` |
|---|---|
| `function_went_in` | `given`; `on` for a method; `level` from 2 up, when it is inside itself |
| `function_came_out` | `answer` (settled value) or `left_by_error`; `on`; `refused` |
| `outside_call_went_in` | `on`, `given`, `into_program` |
| `outside_call_came_out` | `answer` or `left_by_error`; `on_after` if changed; `saved` (table, row, field, old, new) |
| `constructor_born` | `object`, `given`, `made_through`, `checked_by`. One line, when the outermost constructor is done |
| `getter_read` | `on`, `answer`. One line |
| `setter_write` | `on`, `given`. One line |
| `field_changed` | `on`, `old`, `new` or `deleted` |
| `local_changed` | `old` (not the first time), `new`, `belongs_to` |
| `branch_taken` | `value`, `way`, or the default used |
| `loop_iteration` | `round`, `with` |
| `loop_ended` | `rounds`, `ended_by`, `rounds_recorded`, counts not recorded |
| `await_suspended` | `on` |
| `await_resumed` | `gave` or `error` |
| `yield_suspended` | `gave_out` |
| `yield_resumed` | `got_back`, `closed_early_with`, or `error` |
| `threw`, `caught` | `error` |
| `finally_ran` | `ran_after`: the end of the block, a return, or an error |
| `run ended` | `outcome`, `error_message`. On an alarm's own kept run: `joined_to_recording_key`, `joined_to_attempt_number`, `set_at`, `rang_at` |
| `loop_iteration_capped`, `moment_cap_reached` | What was limited |

Calls made inside a constructor, getter or setter belong to the call that used it. A getter, setter or constructor opens no call of its own.

**What a call's line holds.** `given` holds each input by name as `name value`, in the order the function declares them, joined by `, `; it is empty when the call takes none. `on` holds the object a method was called on, copied by table 1.3; it is written only for a method, and the top-level `given` holds the parameters, never the receiver. `level` is a whole number written only when the call is inside itself (2 or more).

The text of a copied value: a text is JSON-quoted (`"rose"`); a number, `true`, `false`, `null`, `undefined`, `NaN` and `Infinity` are their own words; a list is `[item,item]`; a plain object is `{key:value,key:value}`, a key JSON-quoted only when it is not a plain name; a map is `Map{key=>value}`, a set `Set{item}`, a date `Date(ISO text)`, an error `Name: message{fields}`, bytes `[bytes: base64]`; an object of a watched class is `ClassName #N{fields}`; a function is `[function reserve]`; a request is `METHOD path · body not read`, a response `status · body not read`; a promise is `[promise #12]`; an object inside itself is `[same object as #5 above]`; a getter on a plain object is `[getter, not run]`; another platform object or a Proxy is `ClassName #N`; a value that cannot be copied is `[could not be copied: reason]`. A text over 200 characters is written as the stored-value mark.

Exact: for `rename("rose")`, `data.given` is `flower "rose"` (MK1).

**Instrumentation feasibility (plan 1 scope).** The workbench runs inside Cloudflare Worker isolates (single-threaded, no OS multiprocessing). Instrumentation can observe TypeScript/JavaScript syntax in watched `.ts` files. It cannot attach interface names at runtime, cannot log every microtask with line fidelity, and cannot instrument beta or production bundles (DL8). Batching (DL5), piece cutting (DL15), and limits (DL29, DL40) keep deep runs within isolate limits.

**What `ctx.waitUntil` is.** When a request reaches a Worker, Cloudflare calls the Worker's `fetch` function and passes it `ctx`, the context of that one request. After the function returns its response, the runtime may stop work that is still going. `ctx.waitUntil(work)` tells the runtime to keep going until that work finishes. The caller gets its response at once, and the batch still arrives (DL6).

**What gets a line.** Every kind of table 1.4, when recording is on (DL16). Machinery writes `run ended` and the limit lines (DL18, DL29, DL40).

**Stand-ins until their pieces.** Each stand-in names the piece that replaces it and the test that fails until that piece is done.

| Until | What still holds | Test that fails until then |
|---|---|---|
| 10.2 | Lines still use the old fields and the old delivery envelope. Boxes show names only. The open log-service address still accepts batch POSTs. The coordinator still decides "already saved". | T14 fails because a POST of a delivery to the service's open port is not 404. MK1 fails because `rename("rose")` is stored as names only. 10.2-scratch-key-not-saved fails because the coordinator's ledger keeps a temporary run's key on disk. |
| 10.2 | A poll without `laptop_time_zone_for_civil_day` falls back to the program's own civil day instead of being refused. | 10.2-day fails because a poll without the zone is answered with a day. |
| 10.2 | A delivery that fails twice has its lines kept, and they are tried again until the run closes, which is more than the drop rule accepts. | 10.2-drop-after-retry fails because a failed delivery is sent a third time. |
| 10.3 | The home filter line still offers a fourth choice, "files", which can never show a row. | 10.3-files-filter fails because the "files" choice is drawn. |
| 10.3 | `workbench_program/wrangler.toml` binds `RUN_STORE` with no `script_name`. Old saved runs open from the workbench program's own store. | LW10 fails because a story run does not appear as a kept attempt on Home. |

**Stopping a stuck story (WR12).** A story can be stopped from the terminal and from the page. Both use `POST /workbench/stop_story_run`, with the recording key or the id the terminal made for this start.

What stopping does, in order:
1. The page shows "Stopping…".
2. The workbench program waits one second, so lines already held can arrive.
3. It writes `run ended: stopped` itself. It does not need the registrar, or the request that started the story.
4. The waiting story request notices the ending within one second and returns.

| Case | Exact behaviour |
|---|---|
| From the terminal | Ctrl+C, or closing the window. The command prints `stopped · attempt 3 · waiting in <function>` and exits 1. A second Ctrl+C leaves at once. If Ctrl+C comes before the attempt exists, the attempt ends as `stopped` as soon as it opens. |
| From the page | A running story's strip has a **Stop** button, left of "Notes". It reads "Stopping…" and cannot be pressed until the next answer. The run page then says "stopped", and the open call shows "never came out". A terminal waiting on the same story prints "stopped from the page" and exits 1. |
| The story ends in the same second | The first ending stored wins. If that was `finished`, the page says "finished" and Stop answers "The story had already finished." The terminal prints the stored outcome, never its own guess. |
| The registrar is down | Stop still works. If the registrar dies during the story and the call fails, the run ends as `error` with "The registrar stopped while the story was running." |
| The log service is down | Nothing can be stored. Stop answers "Could not stop: the log service is not running. Start it with `npm run workbench-on-laptop`." The run stays "running", and the button works again. |
| The workbench program was restarted | An old run still shown as running can be stopped in the same way. |
| Pressed twice | One ending is stored. The second press gets the stored outcome. |
| Lines that arrive later | Not kept. The page says "stopped · 12 later lines were not kept". The program stops recording when it gets `run_closed`. The product code itself keeps running, because nothing can switch it off. |
| Temporary runs | No Stop button. Closing the tab ends them. |

**An alarm that rings after its story has ended.** The finished attempt stays exactly as it was when it ended. Lines of that alarm are not appended to the finished attempt. After the finished attempt's `run ended`, RS10 still answers later lines for that recording key 200 with `run_closed: true` and does not keep them. The alarm gets its own kept run, which holds only what the alarm did. The finished attempt gets one line: "set an alarm · it rang 30 s later · open". Clicking it opens the alarm's own kept run. The alarm's run says "set by attempt 3". The alarm run is joined to the story by the story's recording key and attempt number. Fields of that join, on the alarm run's `run ended` line: `joined_to_recording_key`, `joined_to_attempt_number`, `set_at`, `rang_at`.

### 7. The run store (RS)

| ID | Rule | Check |
|---|---|---|
| RS1 | One Durable Object per tier 1 recording key, with its own SQLite database. It holds all lines of that attempt. The object's name equals the recording key. Tier 2 lines are never stored here. There is no run store object per story id, test id, or thing name alone — only per recording key (one per attempt). | Gate |
| RS2 | A run is the workbench's unit. Nothing about a run is written into a business's storage. | Gate |
| RS3 | Only the dev log service writes lines to the run store. A component's code must never call the run store. | Gate: the forbidden-call scan |
| RS4 | The whiteboard reads lines by recording key or by ephemeral watch key, asking "what comes after display number N?", about twice a second. **N** is `display_line_number` on stored tier 1 rows (RS7), not `storage_insert_seq`, not `call` id. Tier 1 polls the run store. Tier 2 polls the in-memory buffer. The page sends the tab being looked at first, whatever its tier. The assemble job and the poll draw only the tab being looked at. The map, the strip and the walk of that tab are built from its whole record of calls and boxes, read from display number 0. The page asks only for the boxes: 9 KB instead of 516 KB. The inside of a call is read when he opens it. The poll names the call whose inside is open and the highest display number the page holds for that call. The answer carries only the lines inside that call after that number, read from the same store by call id; on the first poll after opening, the number is 0. A call's inside is never re-sent whole on every tick. The same read returns the value pieces the page asks for. The cursor **N** limits only the new lines the poll answer carries; nothing that is drawn depends on it. | Gate and Golden |
| RS5 | The data of a step is read from its own line. | Golden |
| RS6 | Sending a line twice stores it once. Stored lines plus the lines reported missing equal the lines made. | Gate |
| RS7 | Each tier 1 stored row carries **`display_line_number`** (whiteboard poll order per DL11, assigned at append in file 3) and **`storage_insert_seq`** (strict SQLite insert order for forensics only). Poll and read paths use **`display_line_number > N` only**; never use `storage_insert_seq` for RS4. Both columns exist (schema option D). | Gate |
| RS8 | The three paths stay: fast, shift and fallback. Choosing a path costs at most one pass over the stored rows. Tier 1 **`display_line_number`** assignment uses **option C (shift on insert with fast path)** in `append_tier_1_line_rows_to_sqlite`: when every new row ranks after all existing rows, assign `MAX(display_line_number)+1` sequentially without shifting; otherwise, for each new row at display rank **k**, shift the rows with `display_line_number >= k` up by 1 (two `UPDATE` steps), then `INSERT` at **k**, all in one transaction per batch. Rejected: append-only-`MAX` (breaks T7); full renumber every batch as the only strategy. The display rank **k** of an incoming row is measured on the call tree of the whole merged bucket, existing rows and every incoming row together, so a row's place never depends on which batch its other lines arrive in. A full renumber also runs when the incoming rows change the order of rows already numbered. Order is DL11: `called_by`, then `position`, then the number after the last dash of the call id. The source line number is never used. | Gate |
| RS4b | When a DL11 correction shifts existing `display_line_number` values, the workbench program **dedupes poll results** so the page does not show the same line twice if **N** lagged behind a shift. Until piece 10.2 the dedupe key is `(logical_line_id, fragment_index)`. From piece 10.2 the dedupe key is (`program`, `number`) of table 1.2. The test that fails until 10.2 is T7. Tier 1 poll still requests `display_line_number > N`. The dedupe covers the lines the answer carries. The drawn map does not depend on it. | Gate and Golden |
| RS9 | A run stored in the old form stays readable forever. New runs use the new form. No run holds both. | Gate |
| RS10 | The run store accepts one `run ended` for each run. The first one stored stands. A second one is answered "already ended", with the stored outcome, and changes nothing. After it, later lines are answered 200 with `run_closed: true`, are not kept, and are counted. | Gate |

**The picture.**

```text
A component's code   →  marks written into a copy of the source; nothing to the terminal
        │                batches; the send is handed to ctx.waitUntil
        ▼
The dev log service     its own Worker; the store decides "already saved" (DL32)
        ▼
The run store           one Durable Object per tier 1 recording key, with SQLite (RS1)
The ephemeral buffer    in-memory only on the laptop; many buckets, one per ephemeral watch key (DL33, ST4)
        ▲
        │   "what comes after number N?", about twice a second
The whiteboard page     HTML, CSS and TypeScript; the same build on the laptop and in the simulation

The data of a step is read from its own line (RS5).
```

### Watched recordings (WR)

| ID | Rule | Check |
|---|---|---|
| WR1 | Tier 1 watched recordings appear on the home screen as attempt tiles and are kept forever. Tier 2 scratch watches use the run page while open and never appear as attempt tiles on the home screen. | Gate |
| WR2 | The workbench program assigns the next attempt number for a thing when a tier 1 starter begins. Attempt numbers never restart for that thing. | Gate |
| WR3 | For each tier 1 attempt, the starter mints a new unique recording key with UUID version 7 before any watched product code runs. Two attempts never share a recording key. | Gate |
| WR4 | The gate test harness is a tier 1 starter for each gate test it runs. For each test, the thing name equals that test's test id from the plan manifest. One execution of that test is one new attempt on that test's row. | Gate |
| WR5 | When the gate command runs many tests, each test receives its own recording key, its own attempt on its own row, and its own `run ended` line. | Gate |
| WR6 | When tier 1 execution ends, the starter sends one `run ended` line (DL18), except when a person stops the story: then the workbench program writes `run ended: stopped` itself (WR12). The workbench never marks a tier 1 run finished, error, or stopped without that line. | Gate |
| WR7 | A call into another watched program carries the recording by itself. The mark on the outside call adds it. A door value that came from outside is always removed. Product method parameters stay unchanged. | Gate |
| WR8 | With profile `laptop_quiet`, tier 2 scratch watches are allowed (CFG6). With profile `full_simulation`, tier 2 is not allowed; batches without recording context do not open a scratch watch and do not append to the run store. Profile `full_simulation` still runs tier 1 story and gate executions with full dev log: each story run or gate run is one new attempt with one new recording key and one run store object, same as on the laptop. | Gate |
| WR9 | Stopping the dev log service process or redeploying it deletes every tier 2 in-memory buffer. Tier 2 scratch watches do not survive that restart. | Gate |
| WR10 | Keys are UUID version 7. Workbench machinery mints them with one generator in `mint_time_ordered_unique_string.ts`: tier 1 recording keys (WR3) and tier 2 ephemeral watch keys (DL34). Starters call through `mint_tier_1_recording_key`; the handler wrap calls the runtime file for tier 2 only. Rejected: duplicate generators outside that module. | Gate |
| WR11 | Each watched HTTP invocation that opens tier 2 without a tier 1 starter mints a new ephemeral watch key. Re-running the same command or URL starts a new scratch watch. Tier 2 has no attempt number. The user may open multiple scratch tabs at once to compare watches. The log service keeps at most 64 MiB of temporary lines. A temporary run stays until its tab is closed or the service stops. When memory is full, new lines are refused and the page says so. Scratch watching ends when the user closes the scratch tab: the workbench program deletes that buffer and stops polling. Tier 2 machinery must not emit `run ended`. The bar must not wait for `run ended` on tier 2. | Gate |
| WR12 | A story can be stopped from the terminal and from the page. Both use `POST /workbench/stop_story_run`, with the recording key or the id the terminal made for this start. | Gate |

### 8. The whiteboard (WB)

These rules come from the requirements in `environments_simulation_and_whiteboard.md`. What the two screens show, and how, is in "The screens: what they do".

| ID | Rule | Check |
|---|---|---|
| WB1 | One whiteboard, with the same code, on the laptop and in the simulation. | Gate |
| WB4 | A finished run can be walked with next and previous. | Gate (WB13) and Golden |
| WB5 | Nothing needs the terminal. | Golden |
| WB6 | It shows which function called which, in this run, because the path differs from run to run. | Golden |
| WB7 | Those links can be seen as the run happens. The page takes its lines from the run store or the ephemeral buffer (RS4). Calls appear as soon as their order is known. Inner calls may arrive before the calls that started them, and the page still shows tree order (DL11). Tier 2 uses the same run page layout as tier 1. | Golden |
| WB8 | The data of a step is read from its own line. | Golden |
| WB9 | In a simulation, agents appear as components too. | Golden |
| WB10 | Tend product modules do not import workbench. A broken whiteboard cannot stop Tend. Tend may list the workbench package as a devDependency. The original Worker entry file and the original story files import nothing from the workbench. The build step wraps, in the copy only, the default export and every exported class of the entry file, and adds the story door there only. | Gate |
| WB21 | The run-page card shows TypeScript source as it was when the attempt ran, from the code record of that build (DL38). It highlights lines tied to recorded kinds of table 1.4 when view depth allows (DL28): nested calls, returns, loops, object births, `caught`, field changes, `threw`, waits, branches, getters, setters, and `local_changed`. Fold and pile controls keep detail 2 readable (WB20). The plan does not ship an IDE debugger with pause at arbitrary bytecode. | Gate and Visual |
| WB11 | It says what it does not know: a line missing, a call cut short, a step still running. | Golden |
| WB13 | Pressing next changes the screen within a tenth of a second. **Gate check WB13-a** measures client apply-path latency in Vitest (no browser). A golden stopwatch walk is additional, not a substitute. | Gate |
| WB18 | A word always carries the state, and colour only supports it. Red is used only for what failed. | Golden and Visual |
| WB19 | With the full simulation profile, the whiteboard offers: a start button, stepping in as a builder, a lock on the address, and views by business and situation when thousands of agents are running. With the quiet laptop profile these controls are hidden. The code is the same, and the gate tests both by switching profile. **Plan 1 translate:** controls **render** under `full_simulation`; **Start / Stop / step-in / grouping** action routes respond with a plain **not available yet** outcome until simulation agents and stub worker exist (open item 8). | Gate for the profile switch, Golden with the full profile |
| WB20 | The page asks the workbench program for **precomputed** poll payloads (watch line batches and, when needed, layout and screen slices from server specs) and **renders** them. It does not compute call-tree layout, home row geometry, or compare diff marks in the browser (see screen §1 rule 3 and `workbench_program/` files 11–12). | Gate and Visual |

The whiteboard is a developer tool for the laptop and the simulation. Browser checks are done by hand. Playwright is never used.

### 9. The first deploy to the simulation (SD)

| ID | Rule | Check |
|---|---|---|
| SD1 | There is one documented deploy target, the simulation. Its resources are never shared with beta or production. | Gate |
| SD2 | After the deploy, the gate, or the part of it marked `requires_simulation`, runs against the simulation's addresses. | Gate |
| SD3 | The simulation still uses the movable named clocks of CL1 to CL4 and CL6. Deployed alarms alone do not replace them. | Gate |
| SD4 | DL6 is proved on the deploy: a batch sent after the response, with `ctx.waitUntil`, lands in the run store. | Gate |
| SD5 | Load is not measured here. | — |

The simulation runs on real Cloudflare with its own databases and keys and only made-up data. No secret is written into this public repository.

After deploy, one story is run by hand on the simulation whiteboard and notes are written.

### 10. Structure (ST)

The repository layout is **product-driven**, not `backend/` or `frontend/`. The workbench is one product folder. Tend components and Project-X fixtures live beside it. Module specs for machinery, service, run store, workbench program, starters, and whiteboard client files are locked in this file. Poll wire names and HTTP pathnames are locked under **`workbench/whiteboard/`** (poll tick contract and JSON tables below).

| ID | Rule | Check |
|---|---|---|
| ST1 | Under `workbench/`, there is no folder named `backend`, `frontend`, `src`, or `lib` at the root of the workbench. | Gate |
| ST2 | Bloom lives in `simulated_businesses/bloom/` and Bob lives in `simulated_businesses/bob/` at the repository root. They do not live under `workbench/`. The repository root has no `tests/` folder. | Gate |
| ST3 | All judgment code for a component lives only under that component's `tests/gate/` or `tests/stories/`. Plan 1 workbench judgment code lives under `workbench/tests/gate/` and `workbench/tests/stories/`. | Gate |
| ST6 | Each top-level component folder that has automated checks keeps its own `tests/gate/` and `tests/stories/`. Tend component gate tests test that component's code. They use `simulated_businesses/` and workbench services as fixtures. | Gate |
| ST4 | Tier 2 scratch lines live only inside `workbench/dev_log_service/ephemeral_scratch_buffer/` (subfolder locked; not a top-level folder under `workbench/`). | Gate |
| ST5 | The whiteboard page asks the workbench program for watch data. It does not call the run store or the dev log service directly (facade; with RS3 and WB20). | Gate |

**Patterns chosen, and the alternative rejected.** These are product names, not textbook labels. Each becomes a check when translating.

| Pattern | Workbench job | Alternative rejected |
|---|---|---|
| Facade | The workbench program is the only door the page uses for lines, attempts, and scratch delete. | The page calling the run store or the ephemeral buffer directly. |
| Repository | Tier 1: run store only. Tier 2: ephemeral_scratch_buffer inside dev log service only. Append and read for watch lines go through those two places. | The page or Tend reading SQLite for watch lines. |
| Strategy (starters) | Every tier 1 trigger opens the same watched recording ceremony (attempt number, recording key, recording context, `run ended`). Gate harness, story run, and "run again" each use starters (GT10). Each execution of the same story id is a new attempt with a new recording key, not a continuation of the previous attempt's storage. | A single growing if/else only inside the gate harness; inline WR2–WR4 ceremony in `tests/gate/` without `workbench/starters/`. Single run store or single dev log bucket per thing name. |
| Adapter (logging door wrapper) | At each Durable Object export entry, workbench-owned code restores recording context before the product method runs. Product parameters stay unchanged. | Putting a recording key argument on every Registrar method. |

**Who may call whom (locked matrix).** Gate **GT5** runs a forbidden-import scan generated from this table (plus **GT5** sample paths). ESLint `no-restricted-imports` or an equivalent grep step must match the same rules.

| Caller | May call | Must not |
|---|---|---|
| Whiteboard page (browser) | Workbench program HTTP routes on same origin only | Run store, dev log service, `ephemeral_scratch_buffer`, simulated businesses, Durable Object SQLite from product paths |
| Workbench program | Run store (tier 1 reads), dev log service binding (tier 2 read/delete), catalog DO, starters binding ceremony routes | Append dev log batches (RS3); browser-exposed batch URLs |
| Dev log service | Run store append path, `ephemeral_scratch_buffer/` | Whiteboard, starters, browser |
| Watched Workers (runtime marks in the copy) | Dev log machinery → `env.DEV_LOG_SERVICE`. From piece 10.2 this is the private entrypoint `ReceiveDevLogLines` (DL35). Until piece 10.2 the copy still POSTs a batch to the open address. The test that fails until 10.2 is T14. | Run store (RS3); workbench whiteboard; importing workbench from product files |
| Starters | Workbench program (attempt number, metadata), recording context machinery, watched code entry | Run store append, whiteboard, page |
| Simulated businesses module | Its own storage only | Other components' stores except through explicit test APIs |
| Files under a component's `tests/gate/` | Starters, simulated businesses, clocks, bench Workers as that component's tests name | Product code under test importing another business's store |
| Files under a component's `tests/stories/` | Story runner, starters, simulated businesses, as each story test names | — |
| Tend product components | Product APIs only | Run store, workbench program, whiteboard, dev log service internals, any workbench import (WB10, PR11) |

**Wrangler binding names (locked).** Use explicit `wrangler.toml` **service** and **durable_object** bindings (not public HTTP). No gate test locks `ctx.exports` loopback for one Worker.

| Binding name in `env` | Target | Used by |
|---|---|---|
| `DEV_LOG_SERVICE` | Dev log service Worker, entrypoint `ReceiveDevLogLines` (DL35) | Watched Workers batch append (DL35); workbench program tier 2 read/delete |
| `RUN_STORE` | Run store Durable Object class | Dev log service tier 1 append; workbench program tier 1 read |
| `WORKBENCH_HOME_CATALOG` | Home catalog Durable Object class | Workbench program files 2–6, 15 |
| `WORKBENCH_PROGRAM` | Workbench program Worker | Gate harness and `workbench/starters/` ceremony (GT10); not the browser |
| `SITUATION_REGISTRAR_STORIES` | Entrypoint `RegistrarStoryEntrypoint` of Worker `situation-registrar-watched-consumer` | Workbench program story run (`run_component_story_through_private_door.ts`); never bound in beta or production |

**Durable Object singleton id strings (locked).** `workbench_home_catalog_singleton` for catalog. Run store uses **`idFromName(recording_key)`** per attempt, not a singleton.

**The coordinator is removed (DL32).** The dev log coordinator is removed with its ledger. Nothing under `workbench/` or `situation_registrar/` names `DEV_LOG_COORDINATOR` or `DevLogServiceCoordinator`. The class file and its gate helper are deleted; the binding and its migration entry are removed from the wrangler files that declare it, and the simulation config gets a `deleted_classes` migration because the simulation deployed it. The gate's `DL32-a` row is removed: the store's own "already saved" is kept by RS6-a and T8 (DL32).

**`wrangler.toml` binding sketch (plan 1, explicit names).** Each Worker names bindings exactly as the table above. Durable Object **classes** export from their module files; **service** bindings point at sibling Workers. Run-store stub access always uses `env.RUN_STORE.idFromName(recording_key)` — never a fixed singleton id.

| Consumer Worker | `[[durable_objects.bindings]]` / `[[services]]` |
|---|---|
| Dev log service | `RUN_STORE` → run-store class; (no browser routes). |
| Workbench program (laptop three-process) | `WORKBENCH_HOME_CATALOG` → catalog class; `DEV_LOG_SERVICE` → dev log service Worker. Until piece 10.3, `RUN_STORE` is the workbench program's own run-store class, with no `script_name`, so old saved runs stay readable. Piece 10.3 adds `script_name = "workbench-dev-log-service"` and keeps old runs readable by looking in the shared store first, then in the old one. The test that fails until 10.3 is LW10. Story invoke uses **service binding to watched consumer WorkerEntrypoint** from piece 10.3. |
| Workbench program (Vitest pool / single-worker harness) | May use loopback `RUN_STORE` on the same Worker when `script_name` is not used; does not replace laptop three-process law |
| Watched consumer | `DEV_LOG_SERVICE` (entrypoint `ReceiveDevLogLines`, DL35) → dev log service Worker only for batch append; **named `WorkerEntrypoint`** for story invoke from workbench program, from piece 10.3 |

`ctx.exports` auto-bindings (compatibility_date ≥ 2025-11-17) may supplement loopback in tests; **plan 1 ships the explicit table above** so gate fixtures do not depend on preview-only behaviour.

---

## Structure inside `workbench/`

This table locks **top-level** folders under `workbench/` and each folder's product job. It does not yet list every file, type, or function.

| Folder | Product job | Main rules |
|---|---|---|
| `workbench/config/` | Bench profiles and switches: quiet laptop versus full simulation (CFG, PR4). Not the consumer's `workbench.toml`. | CFG, PR4 |
| `workbench/clocks/` | Named movable time for the bench and the simulation. | CL |
| `workbench/dev_log_machinery/` | Level B in the Worker: `dev_log_runtime`, `dev_log_call`, recording context, depth gate (DL7–DL8), logging door wrappers (WR7). Build-only: `dev_log_transformer` and the compile pipeline entry the package exposes (Node, DL22, PR8, PR10). | DL, WR7, PR8 |
| `workbench/dev_log_service/` | Receive batches; route tier 1 to the run store path and tier 2 to `ephemeral_scratch_buffer` inside this folder. | DL, DL20, RS3 append |
| `workbench/run_store/` | Tier 1 attempt lines forever: one Durable Object per recording key. | RS, WR1–WR3 |
| `workbench/workbench_program/` | Serves the page at one address (PR2); facade for polls, attempt numbers, scratch delete on tab close. | WB, WR2, RS4 reads |
| `workbench/starters/` | Six modules: attempt binding, `mint_tier_1_recording_key`, metadata binding, context build, `begin_tier_1_watched_recording_for_thing`, `end_tier_1_watched_recording_with_outcome` (GT10). | WR, GT10, DL17–DL18, WR10 |
| `workbench/story_runner/` | Manual entry: run one story id on the bench (PR5). Thin; uses starters when watched product code exists. | PR5 |
| `workbench/whiteboard/` | Home and run page files and client behaviour (poll interval from bench config). | WB |
| `workbench/tests/gate/` | Machine-locked checks for workbench rules: Vitest with Workers integration (GT6). | GT, ST3 |
| `workbench/tests/stories/` | Story-scenario checks for workbench golden paths. | Golden and Gate where the plan names them |
| `workbench/future_workbench_product/` | Written scope only for PR15: local-evaluation viewer (secondary use), IDE-style pause/step debugger, and experiments beyond plan 1 catalogue. Not built in plan 1. | PR15 |

**At `workbench/` root (not extra product folders):** the workbench package entry for npm, Wrangler wiring for bench Workers (dev log service, workbench program), and shared TypeScript settings for the package (PR3, PR6–PR7). One address still serves page files and the workbench program (PR2).

## Structure inside `workbench/dev_log_machinery/`

Build-only code runs on Node during Wrangler's custom build (PR8). Runtime code is bundled into watched Workers. File names may change; each row is the product job.

### `dev_log_transformer/` (Node only, not deployed)

| File | Product job | Main rules |
|---|---|---|
| `compile_pipeline_command_entry.ts` | What Wrangler's `[build].command` invokes: toml → resolve → inject each path → write tree; honor `WRANGLER_COMMAND` for production-shaped skip; exit non-zero on failure. | PR8, PR10, DL31, PR8b |
| `read_workbench_toml_for_watch_globs.ts` | Read consumer `workbench.toml`: instrument globs, ignore globs, build profile hint. | PR10 |
| `resolve_watched_source_paths_from_globs.ts` | From consumer root, enumerate `.ts` paths (DL26); return `ResolvedWatchPlan` (DL27). | DL26, DL27, GT11 |
| `inject_went_in_and_came_out_calls.ts` | TypeScript Compiler API: insert catalog hooks (DL25) per syntactic unit; one import to `record_dev_log_moment`; preserve `where` (WB21). | DL22, DL25, DL9, WB21 |
| `write_instrumented_source_tree.ts` | Write transformed sources to the output tree Wrangler bundles. | PR8, PR8b, DL31 |

### Module specification per file design

**`compile_pipeline_command_entry.ts`**

| Topic | Rule |
|---|---|
| Invoked by | Wrangler `[build].command` only (PR8, PR18), as npm bin `run_workbench_compile_pipeline_before_wrangler`. |
| Consumer root | `process.cwd()` equals the consumer root because `[build].cwd` is that directory (PR10). Plan 1 takes no argv. |
| Skip | Per DL31: exit 0, one stderr line, no mkdir or write under `.workbench-instrumented/`. |
| Run | Call `read_workbench_toml_for_watch_globs` → `resolve_watched_source_paths_from_globs` → for each path in `ResolvedWatchPlan`, read original text from disk → `inject_went_in_and_came_out_calls(text, component_name)` → `write_instrumented_source_tree` once with all outputs (DL31). |
| Output line | One stderr line that says how many files the output tree holds and how many of them were instrumented. |
| Does not | Type-check, bundle, or deploy; does not import Worker runtime. |
| On failure | stderr names consumer root or relative path; exit non-zero; Wrangler aborts the build. |

**`read_workbench_toml_for_watch_globs.ts`**

| Topic | Rule |
|---|---|
| Consumer root | Directory containing `workbench.toml`. |
| Discovery mode | `every_typescript_under_consumer_root` unless a later plan rule names another mode. |
| Ignores | The built-in ignores are `node_modules`, `.wrangler`, `dist` and `.workbench-instrumented`. Every other ignore comes from the `ignore_folders` and `ignore_files` lists in `workbench.toml`; `tests` is in `ignore_folders` by default and is not a built-in ignore. The reader parses both lists and returns exactly what they hold. A missing list is an empty list. |
| Build hint | `whether_instrumentation_runs` (development-shaped versus production-shaped). |
| Component name | Key `component_name`: the product name of the watched program, for example `Situation Registrar`. Every `workbench.toml` that a build reads has it. The compile step writes it into every instrumented call as `part`. When the key is missing or empty, `read_workbench_toml_for_watch_globs` fails the build with a message that names the `workbench.toml` file that needs the line, and the program does not start. |
| On failure | Parse error or invalid config fails the build with a message naming the consumer root. A missing `component_name` is such a failure. |

**`resolve_watched_source_paths_from_globs.ts`**

| Topic | Rule |
|---|---|
| Enumeration | Node built-in glob from consumer root (DL26, A3). |
| Symlinks | Not followed (S1). |
| Security | Reject any resolved path that escapes consumer root after normalization. |
| Coverage | Include every `.ts` under the consumer root except the ignores; not limited to the import graph from `main` (PR8b). No rule names test files. |
| Output | `ResolvedWatchPlan.create(...)` only (DL27): `consumer_root_absolute`, sorted `relative_ts_paths_sorted`, `whether_instrumentation_runs`, `component_name`. |
| On failure | Zero paths when instrumentation is on fails the build; missing consumer root fails the build. |

**`inject_went_in_and_came_out_calls.ts`**

| Topic | Rule |
|---|---|
| Engine | TypeScript Compiler API only (DL22): `createSourceFile` → `ts.transform` with a `before` transformer → `createPrinter`. Not ts-patch, Babel, or Wrangler esbuild plugins. |
| TypeScript version | Workbench package pins the same `typescript` minor the consumer uses for `tsc --noEmit`. |
| Input | Original file text from disk, and `component_name` from `ResolvedWatchPlan`; capture `where` line numbers from the AST **before** mutation (WB21, DL22). |
| Hooks | One import of `record_dev_log_moment` and one of `run_call_inside_its_frame` (the second import also names `run_generator_call_inside_its_frame`, exported by the same file); each hook passes `moment_kind` (DL25) and payload. |
| Part | Writes `part: <component_name>` into the payload of every `function_went_in`. The name comes from `ResolvedWatchPlan`; the injector never reads `workbench.toml` itself. |
| Function bodies | Every function body other than a constructor's and a generator's runs through `run_call_inside_its_frame` as an arrow closure, so `this`, `arguments`, `new.target` and `super` keep their meaning. An async function uses an async arrow closure and the outer function stays `async`. A constructor body is not wrapped; it only gets `constructor_born`. A generator or async generator keeps its `function*` body unchanged in an inner function. The outer plain function calls `run_generator_call_inside_its_frame` (exported by `run_call_inside_its_frame.ts`). That helper records `function_went_in`, calls the inner function to get the generator object, and replaces that object's own `next`, `throw` and `return` with versions that run the original method inside the call's frame. It records `function_came_out` when one reports done, throws, or `return` closes it, and returns that same object. Parameter lists, default values and destructuring stay on the original function and are evaluated as before. Expression-bodied arrows rewrite to a block before wrapping. |
| Constructors | `constructor_born` after the first `super()` call when a constructor calls `super()`. |
| Exits | `threw` on exiting throw paths; `await_suspended` and `yield_suspended` at those sites; `branch_taken`, `loop_iteration`, `local_changed` per DL25. |
| Skips | Type-only files and `.d.ts`; idempotent: always read originals, never transform an already instrumented tree. |
| On failure | Parse or transform diagnostics fail the build and name the relative path. |

**`write_instrumented_source_tree.ts`**

| Topic | Rule |
|---|---|
| Output layout | Mirror consumer root layout under a directory named `.workbench-instrumented/` at the consumer root (default name for plan 1). |
| Copy-through | Every `.ts` file under the consumer root is present in the output tree: transformed content for paths in `ResolvedWatchPlan`, the original content for other `.ts` files. The walk skips `node_modules`, `.wrangler` and the output directory itself. A file in the output tree whose original no longer exists is removed. Rejected: copying the output directory into itself. |
| Imports that leave the consumer root | A relative import that points outside the consumer root is rewritten so that it reaches the same file from the output tree, which is one folder deeper. Relative imports that stay inside the consumer root are unchanged and reach the copies. This covers every output file and every import in it, including the `record_dev_log_moment` import the injector adds. Rejected: working out an import path from the original file's folder. |
| Wrangler | `main` in the consumer's `wrangler.toml` stays the original path. The consumer's laptop command passes the copy of that entry file to Wrangler: `wrangler dev .workbench-instrumented/<main> --config wrangler.toml`. Wrangler runs `[build].command` first, so this works on a first start with no output tree on disk. Every consumer module in the bundle then comes from the output tree (PR8b, DL31). |
| Originals | Original sources on disk are not overwritten. |
| `watch_dir` | Consumer `[build].watch_dir` lists the original source files and folders by name. It never lists the consumer root or the output directory, because writing the output tree would then start another build. One edit to an original source gives one rebuild. A check fails when a `.ts` file or folder directly under the consumer root, other than `node_modules`, `.wrangler`, `dist` and the output directory, is not named in `watch_dir`. |
| Rejected | Permanent manual symlinks as the shipped remap; bundling originals while the mirror exists only for gate esbuild side tests. |
| On failure | Write or copy errors fail the build. |

### `dev_log_runtime/` (bundled into watched Workers in development-shaped builds)

| File | Product job | Main rules |
|---|---|---|
| `maintain_call_tree_state_for_run.ts` | Call ids, and the frame of each call, for `call`, `called_by`, `position`, `part`; feeds DL11 and DL29 scope. | DL9, DL11, DL29, WB6 |
| `read_watched_recording_context.ts` | `WatchedRecordingContext` validated snapshot, ALS read, DO serialize/deserialize. | DL17, PR17, WR7 |
| `apply_dev_log_depth_and_stage_gate.ts` | When logging is off, one check and no payload build (DL7). When on, record per DL25 if `whether_all_moment_kinds_are_recorded` allows; enforce caps (DL29); redact (DL30). | DL7, DL10, DL16, DL28, DL29, DL30 |
| `record_dev_log_moment.ts` | Only injected hook entry; facade over context read, gate, call tree, batch append. | DL25, DL7, DL9, DL11, DL17 |
| `run_call_inside_its_frame.ts` | Opens a call, runs its body inside the call's frame, and closes the call when its work has settled. Also exports `run_generator_call_inside_its_frame`, the same for a generator or async generator object. | DL9, DL22, DL25 |
| `hold_dev_log_lines_until_send.ts` | ALS-scoped batch buffer, DL15 split, flush promise; starters may flush (GT10). | DL5, DL15, DL6, DL19 |
| `push_dev_log_batch_to_dev_log_service.ts` | POST envelope to dev log service; carries `logical_line_id` for service dedup (RS6). | DL3, DL4, DL19, DL20 |
| `record_semantic_dev_log_line.ts` | Internal manual/machinery line builder (changed, refused, crossing, run ended). | DL1, DL12, DL18, DL23 |
| `dev_log_call.ts` | Product-facing facades to `record_semantic_dev_log_line`; only manual trio exposed. | DL1, DL23, WB10, GT5 |
| `run_inside_watched_recording_context.ts` | Run a callback inside `AsyncLocalStorage` with a validated `WatchedRecordingContext`; used by starters, not by Tend product modules. | DL17, PR11 |
| `build_recording_door_wire.ts` | Build the wire for a call into another program from the active recording and a reserved call position; no active recording gives no wire. | WR7, DL11 |
| `call_durable_object_with_recording_door.ts` | Send one request to a Durable Object with the recording door wire attached (WR7). Imported by the consumer's Worker entry file only. | WR7, WB10 |
| `wrap_worker_handler_for_watched_run.ts` | Adapter on the consumer `fetch` handler: preserve or open ALS scope, flush dev log batch on `ctx.waitUntil` (PR11, DL6). | PR11, DL6, DL4, CFG6, WR8 |
| `restore_recording_context_at_durable_object_door.ts` | Wrap DO class export; deserialize context on internal calls; ALS before product methods (WR7). | WR7, DL17 |
| `mint_time_ordered_unique_string.ts` | One WR10 generator (ULID or UUID version 7 — pick locked at implementation): opaque sortable strings for tier 1 recording keys and tier 2 ephemeral watch keys. | WR10, WR3, DL34 |
| `assign_display_line_number_for_incoming_dev_log_rows.ts` | Shared RS8 DL11 display-rank assignment for append paths (tier 1 SQLite and tier 2 in-memory): comparator, fast path, shift path, in-transaction fallback same policy as run-store file 3. | RS8, DL11, RS4b |

### Module specification — `dev_log_runtime/`

**`wrap_worker_handler_for_watched_run.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Adapter** (ST): wrap Cloudflare `fetch(request, env, ctx)` without changing the consumer handler's signature or product routes. Rejected: recording key as a parameter on every product function. |
| Product job | On each incoming `fetch`, run the consumer handler inside the correct recording scope, append dev log lines via downstream runtime calls, and register batch flush with `ctx.waitUntil` before the response is returned (DL6). |
| Invoked by | Consumer Worker `main` exports `fetch: wrap_worker_handler_for_watched_run(originalFetch, options)` as the single workbench import (PR11, WB10). `options.paths_never_watched` lists exact URL paths (for example `/health`) that run with no recording: no key, no line, no send. |
| Shape | One exported higher-order function taking the handler and an optional options object. No class. No per-request allocator for the wrapper itself. |
| Does not | Mint recording keys (WR3). Open or close tier 1 ceremony (starters, DL18). Read recording key from request headers, URL, or body. Import or call the run store (RS3). Change HTTP status or body when dev log flush fails (DL4). |
| ALS when context already active | If `AsyncLocalStorage` already holds a `WatchedRecordingContext` (starter called `run_inside_watched_recording_context` before this `fetch` runs), run `originalFetch` without replacing context. |
| ALS when context not active | Read active profile (`whether_scratch_watches_are_allowed`, CFG6, WR8). If tier 2 allowed, mint `ephemeral_watch_key_for_tier_2` via `mint_time_ordered_unique_string.ts`, build a tier 2 `WatchedRecordingContext`, and run `originalFetch` inside `run_inside_watched_recording_context` (DL34). If tier 2 forbidden, run `originalFetch` without scratch logging; lines are dropped at the depth gate or are not recorded. |
| Flush | Inside the same `run_with_dev_log_batch_buffer` scope that recorded lines (before that scope returns): if the batch buffer is non-empty and snapshot is set, drain and `push_dev_log_batch_to_dev_log_service`; register with `ctx.waitUntil` when flushing asynchronously. **Rejected:** flush only in an outer handler `finally` after batch ALS has exited. If the buffer is empty, do not POST. The flush is registered with `ctx.waitUntil` as one drain that sends the held lines and, while open work is not zero, waits for the next change (a call closes or a line is added) and sends again, until open work is zero; then the recording is closed. No clock decides when the drain ends; the platform's own limit on work after a response ends it. For a tier 1 recording a story door (`run_story` or the Durable Object door) answers only when the product has returned, open work is zero and the final flush has logging accept; `run ended` is written after that, so it is the last line. |
| Calls | `read_watched_recording_context` (detect active ALS), `run_inside_watched_recording_context` (tier 2 open only), `originalFetch`, `hold_dev_log_lines_until_send` (non-empty check and flush), `push_dev_log_batch_to_dev_log_service` (inside flush). |
| Called by | Cloudflare runtime on wrapped `fetch` only. |
| Security | Recording context for tier 1 never comes from untrusted request data (DL17). Dev log failure is isolated from business outcome (DL4). |
| Tier 1 ceremony elsewhere | `workbench/starters/` exports `begin_tier_1_watched_recording_for_thing` and `end_tier_1_watched_recording_with_outcome` (DL18). Those call workbench program for attempt number (WR2), mint recording key (WR3), then `run_inside_watched_recording_context`. This wrap does not duplicate that ceremony. |
| On failure | Product throws still run the flush `finally`. Flush and push errors do not throw into the response path. |

**`run_inside_watched_recording_context.ts`**

| Topic | Rule |
|---|---|
| Product job | Execute `work` inside `AsyncLocalStorage.run` so `read_watched_recording_context` sees the supplied `WatchedRecordingContext` for nested calls and injected hooks. |
| Input | `WatchedRecordingContext` from `WatchedRecordingContext.create(...)` only; callback `work`. |
| Consumers | `wrap_worker_handler_for_watched_run` (tier 2 only), `workbench/starters/` (tier 1). Tend product modules must not import this file (GT5, WB10). |
| Does not | Mint tier 1 recording keys, assign attempt numbers, or send `run ended`. Tier 2 ephemeral watch key is supplied by the caller of `create` (wrap mints before `run`). |

**`read_watched_recording_context.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Implicit request context**: per-chain recording facts live in `AsyncLocalStorage`, not module globals. Rejected: recording key as a function argument on product code. |
| Product job | Define `WatchedRecordingContext`, validate with `create`, read active snapshot from ALS, serialize and deserialize for the DO door. |
| Storage | One `AsyncLocalStorage<WatchedRecordingContext>` module instance. `run_inside_watched_recording_context` calls `als.run(snapshot, work)`. This file reads with `als.getStore()`. |
| **`WatchedRecordingContext` fields** | `which_watched_recording_tier`: `tier_1` or `tier_2`. `recording_key_for_tier_1`: non-empty when `tier_1`; empty when `tier_2` (DL9 `run` on lines). `ephemeral_watch_key_for_tier_2`: non-empty when `tier_2`; empty when `tier_1` (DL34). `thing_name_for_home_row`: tier 1 test id, story id, or file identity (WR4); tier 2 optional. `attempt_number_for_thing`: tier 1 integer ≥ 1 from workbench program (WR2); tier 2 uses `0` as sentinel meaning not tier 1. `how_this_run_was_started_when_known`: tier 1 `gate`, `story`, `manual`, or equivalent; tier 2 `scratch_http_fetch` or empty. |
| **`WatchedRecordingContext.create`** | Private constructor (PR17). `create` rejects: `tier_1` with empty recording key, missing thing name, or `attempt_number_for_thing` < 1; `tier_2` with non-empty recording key or empty ephemeral watch key. |
| **`read_watched_recording_context`** | Returns current snapshot when `getStore()` is set; returns absent sentinel when no ALS scope (no throw). |
| **`whether_watched_recording_context_is_active`** | True when `getStore()` is defined. Used by `wrap_worker_handler_for_watched_run` before opening tier 2. |
| **`serialize_watched_recording_context_for_do_door`** | JSON string from a validated instance only; schema matches field table above. |
| **`deserialize_watched_recording_context_from_do_door`** | `JSON.parse` then `WatchedRecordingContext.create`; used by `restore_recording_context_at_durable_object_door.ts`. |
| Missing ALS on hook | No throw. Downstream gate treats as drop/skip for that moment (DL4). |
| Security | Product never supplies recording key into logging calls (DL17). Deserialize only on workbench internal DO path; minimum validation is `create`. No HMAC on context wire in plan 1. |
| Does not | Mint keys, assign attempt numbers, flush batches, or call run store (RS3). |
| Called by | `run_inside_watched_recording_context`, all line builders, inject hooks via `record_dev_log_moment`, DO door deserialize path. |

**`record_dev_log_moment.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Facade**: one exported `record_dev_log_moment(moment_kind, payload, where)` hides context read, depth gate, call tree, and batch append. Rejected: inject importing four separate runtime modules. |
| Product job | Turn each compile-time hook into zero or one buffered line row with DL9 fields, or return immediately when gate drops. |
| Call shape | Synchronous. No `await` in the injected call path for plan 1. |
| Pipeline order | `read_watched_recording_context` → if absent, return without throw → `apply_dev_log_depth_and_stage_gate` → if dropped, return → `maintain_call_tree_state_for_run` → build row (`run` from context, `moment` = `moment_kind`, `where` from compile, payload per kind allowlist) → `hold_dev_log_lines_until_send.append`. |
| Payload allowlist | Only keys defined for each `moment_kind` (DL25). Unknown keys are stripped or fail gate tests. No functions or open connections in payload (DL9). |
| Call tree | Opening and closing a call, and the `call`, `called_by`, `position`, `part` assignment live in `maintain_call_tree_state_for_run`, not in this file. |
| Redaction | Secrets and key-shaped strings redacted in the gate path before append (DL30), not inline in this file. |
| Unknown call | If `function_came_out` names a call that was never opened or is already closed, drop the line; optional machinery `refused` line; never throw into product code. |
| Does not | POST batches, flush, mint keys, call run store (RS3). |
| Called by | Injected code only (DL23). `record_semantic_dev_log_line` uses the same gate and buffer pipeline but not this entry. |

**`run_call_inside_its_frame.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Frame helper.** Rejected: a shared list of open calls; `enterWith`-style setting of the current frame for the rest of an execution; patching `Promise` or timers; replacing a promise the product returned. |
| Product job | Called by injected code with the moment payload and a closure holding the original body. Records `function_went_in` through `maintain_call_tree_state_for_run`, runs the closure with the new frame as the current frame of the flow, and records `function_came_out` for that frame when the closure's work has settled (see the `function_came_out` row). Returns exactly what the closure returned: the same value, the same promise object, or the same thrown error. |
| Generator helper | `run_generator_call_inside_its_frame`, exported by this file, serves a generator or async generator. It records `function_went_in`, calls the inner `function*` to get the generator object, replaces that object's own `next`, `throw` and `return` with versions that run the original method inside the call's frame, records `function_came_out` when one reports done, throws, or `return` closes it (for an async generator, when that has settled), and returns that same object. |
| Does not | Allocate ids (that is `maintain_call_tree_state_for_run`), build line rows (that is `record_dev_log_moment`), buffer, or send. |
| Called by | Injected code only. |

**`apply_dev_log_depth_and_stage_gate.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Guard** on the record path: one policy door before payload allocation (DL7). Record versus view split (DL28): this file decides **recording** only; `which_view_depth_on_whiteboard` filters draw, not storage. |
| Product job | Given `moment_kind` and optional payload, return allowed or dropped; enforce caps (DL29); redact secrets (DL30); respect profile keys `whether_all_moment_kinds_are_recorded`, `which_stage_rules_apply_to_dev_log_depth`, and scratch rules (WR8, CFG6). |
| Return shape | `{ decision: 'allowed' \| 'dropped', redacted_payload?, emit_cap_moment? }`. Never throw into product code. |
| Logging off | One cheap check first; no payload object built when off (DL7). Production-shaped bundles omit this code (DL8). |
| Caps | Per-request counters keyed by call-tree scope from `maintain_call_tree_state_for_run`: `maximum_moment_lines_per_watched_call`, `maximum_loop_iterations_logged_per_loop` (CFG). On cap, emit `moment_cap_reached` or `loop_iteration_capped` and drop further moments of that scope. Counter state lives for the recording scope in that program; a batch flush does not clear it. |
| Redaction | Before a row is built: key-shaped strings and field names from profile list `known_secret_field_names_for_redaction`; no personal data or production tokens (DL30). |
| Cap defaults | Values are locked in gate tests; config keys hold the same numbers in test profiles until exact goldens are named. |
| Called by | `record_dev_log_moment`, `record_semantic_dev_log_line`. |
| Does not | Append batch, push HTTP, assign call-tree ids, read ALS directly. |

**`maintain_call_tree_state_for_run.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Call frames.** Each call is a frame `{ call_id, called_by, part }` that never changes after it is made. A call runs its whole body inside its own frame, so everything its body starts, including work that continues after an `await`, a `.then` or any callback, reads that frame as its caller. This keeps the logical call graph for DL11 apart from network arrival order (WB7). Rejected: one shared stack of open calls per recording; numbering lines only by append order; a special case for one function. |
| Product job | On each `moment_kind` from `record_dev_log_moment`, update in-request call-tree state and return `{ call, called_by, position, part, call_tree_scope_id }` for the line row (DL9). |
| Storage | One `CallTreeStateForRun` per active `AsyncLocalStorage` recording scope, created when the scope opens and kept for as long as the `AsyncLocalStorage` scope that holds it can run code. Closing the recording does not reset it, and a batch flush never resets it. The current frame of a flow of execution (a chain of awaits, callbacks and calls that continue one another) is held in a second `AsyncLocalStorage` value, one per flow. Module holds factory only; no cross-request global state. |
| **`CallTreeStateForRun` shape** | Private constructor; `static createEmpty()`. Holds: the id prefix for this scope (empty for the program that opened the recording), monotonic `next_call_id`, map `call_id → child_count` for `position`, and the root: the calling call and first position from the door wire (`0` and `0` in the program that opened the recording). A frame is `{ call_id, called_by, part }`. Code that runs inside no frame reads the root as its caller. |
| **Call ids across programs** | A call id is an opaque string, unique in the whole recording. The program that opened the recording uses `1`, `2`, `3`. A program entered through the recording door uses `<calling call>.<position>-<n>`, for example `7.2-1`, where the calling call and position come from the door wire. Rejected: each program starting again at `1` in the same recording. |
| **Crossing into another program** | `reserve_position_for_call_into_another_program()` takes the next child position under the current frame (or under `0` when no frame is open) and returns the calling call and that position for the door wire. Each crossing reserves its own position, so two crossings from one call never share ids. |
| **`function_went_in`** | Allocate the next call id; `called_by` = the call id of the current frame of this flow of execution, or the root's calling call when the flow has no open frame; `position` = next child index under that caller (for a call under the root, the root's position); make the frame and run the call's body inside it; `part` = the `component_name` that the compile step read from the watched program's `workbench.toml` and wrote into the payload. The runtime never invents a `part`: a payload without one drops the line and emits a machinery `refused` line, and never throws into product code. A payload that carries no `part` makes no frame: the call is invisible, its body runs as written, the calls its body makes hang under the caller, and one machinery `refused` line is emitted. |
| **`function_came_out`** | Names its own call's frame, so it cannot close another call. A call is finished when its work has settled: when its body has returned or thrown and, when the body returned a promise, when that promise has settled, fulfilled or rejected (a rejection records `threw` first). The call returns the same promise object the product returned. A `function_came_out` for a call that was never opened or is already closed is dropped and answered as `unknown_call` (record path drops the line; may emit a machinery refusal). Never throw. Only a native promise is watched for settling: a value whose prototype is `Promise.prototype`. Any other returned value, including a promise-like object and a promise subclass, is returned untouched, the machinery never calls its `then`, and the call finishes when the body returns. Work that a call started and did not return (a callback, an unreturned promise) does not keep the call open; the calls that work makes still hang under the frame of the flow that runs it (see Callbacks). |
| **`constructor_born`** | Attaches to the current frame's `call_id`. A constructor opens no frame. `constructor_born`, and every call made by the constructor body, by a field initializer, or by async work the constructor started, belongs to the call that ran `new`. When `new` runs with no open frame, they belong to the root. **Getters and setters** are calls like any function and open a frame. |
| **`await_suspended` / `yield_suspended`** | The line attaches to the frame of the call that awaits or yields. The call stays open across the suspension and until it has settled. |
| **Other rows of a call** | Every row of a call other than `function_went_in` carries that call's `call`, the call's own `called_by` and `part`, and `position` 0. |
| **Calls running at the same time** | Two calls made by one caller while neither has finished are siblings: both have `called_by` = the caller, each has its own `position` in the order the calls were made, and each one's inner calls hang under it. |
| **Open work** | Open work is the calls that are not generator calls and whose `function_came_out` has not been recorded, plus generator and async-generator resumes that are running now. A generator call that is waiting for its next `next`, or never finished, is not open work. |
| **Closing the recording** | A recording is closed when its last flush has gone out and open work is zero. After the recording is closed, a tier 1 line is dropped without a throw, so `run ended` stays the last stored line. A tier 2 line is sent by its own flush, registered with `ctx.waitUntil` where the platform still accepts it, and dropped without a throw where it does not. |
| **Callbacks** | A callback's calls hang under the current frame of the flow that runs the callback. For a callback handed to `.then`, `await`, a timer or another platform scheduler, that frame is the call that registered it, because the platform carries the frame. For a callback that another watched function calls directly, it is that function. When the flow that runs the callback has no open frame, its calls hang under the root. A function expression or arrow that DL22 does not list is not a call of its own. An instrumented function (DL22) that is passed as a callback is a call like any other. |
| **Generators** | The generator's call is made when the generator function is called. Its `function_went_in` is recorded then, with the caller and position current at that moment, and its frame is kept with the generator object. Every `next`, `throw` and `return`, whoever calls it, runs inside that frame. Calls made by the body hang under the generator's call, never under the code that drives it. `function_came_out` is recorded when the generator returns, throws or is closed by `return`; for an async generator, when that has settled. A generator that is never finished records no `function_came_out`. The generator the product gets back is the same generator object the function would have returned unwatched. |
| **`branch_taken`, `loop_iteration`, `local_changed`** | Lines attach to current frame; increment per-frame moment count for DL29 caps via `call_tree_scope_id` (= current `call_id`). |
| **`component_crossing` (manual)** | New child under current frame with explicit target `part` in payload. |
| Root | In the program that opened the recording, the first `function_went_in` has `called_by = 0`, `position = 0` unless a starter emitted a synthetic root (gate tests define). In a program entered through the recording door, the root is the calling call and position from the door wire. A call made while no frame is open in its flow has the calling call as `called_by` and that position; two such calls at the same position are ordered by the number after the last `-` in their call ids (the DL11 comparator). |
| `part` | Product component name read from the watched program's own `workbench.toml`, key `component_name` (for example Situation Registrar), for whiteboard arrows (WB6, WB9) and the area title; not file paths. The literal `consumer` is never a `part`. |
| Performance | Opening and closing a call are O(1); no scan of history. |
| Security | `part` and ids are machinery-controlled; product cannot set `call` or `called_by` on injected rows. |
| Called by | `record_dev_log_moment`, `record_semantic_dev_log_line` when manual line participates in tree. |
| Does not | Build full line payload, gate, buffer append, or persistence. |

**`record_semantic_dev_log_line.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Facade (manual path)**: one internal pipeline for all hand-written and machinery-only moments that are not compile-injected (DL23). Public product surface is `dev_log_call` only; this file is imported by `dev_log_call` and workbench `starters/`, not by Tend product modules (GT5, WB10). |
| Product job | Build dev log rows for manual moments: `changed`, `refused`, `component_crossing`, machinery `run ended`, and other machinery-only kinds (DL18, DL29 cap lines when emitted from manual path). |
| Pipeline order | Same as `record_dev_log_moment`: `read_watched_recording_context` → if absent, return without throw → `apply_dev_log_depth_and_stage_gate` → `maintain_call_tree_state_for_run` when the moment participates in the call tree → assemble DL9 + DL12 fields → `hold_dev_log_lines_until_send.append`. |
| **`changed` payload (DL12)** | `field_name_in_product_words`, `value_before`, `value_after` (redacted via gate DL30); optional `full_data_pointer` when the plan names a stable version id. |
| **`refused` payload (DL12)** | `rule_id_or_plan_rule_name` (for example CL6, TS4); `refusal_message_in_product_words`; `outcome: refused`. |
| **`component_crossing` payload** | `from_part`, `to_part` (component product names); updates call tree child under current frame when crossing starts a visible edge (WB6, WB9). |
| **`run ended` (DL18)** | Only callable from workbench `starters/` or machinery; not exported on `dev_log_call`. Carries `outcome`: `finished`, `error`, or `stopped`; error carries message. |
| `where` | Caller supplies source line number and optional file hint for manual calls; machinery supplies for starter-only lines. |
| `moment` on row | Manual names: `changed`, `refused`, `component_crossing`, `run ended` — not injected `moment_kind` strings (DL25). |
| Does not | Use for `function_went_in`, `function_came_out`, or any injected catalog kind (DL23). Does not mint recording keys or call run store. |
| Called by | `workbench/dev_log_machinery/dev_log_call.ts` (product), `workbench/starters/` (run ended, ceremony). |

**`dev_log_call.ts` (public manual surface, same folder parent as `dev_log_runtime/`)**

| Topic | Rule |
|---|---|
| Pattern | **Facade (ST)**: the only dev-log import surface Tend product modules may use besides the single handler wrap (PR11, WB10). Rejected: product importing `record_dev_log_moment` or `record_semantic_dev_log_line`. |
| Exports | `log_field_changed_on_situation(...)`, `log_rule_refused_for_request(...)`, `log_component_crossing_between_parts(...)` — product-purpose names; each forwards to `record_semantic_dev_log_line` with the correct moment and payload shape. |
| Import rule | Tend component code imports `dev_log_call` only. Gate forbidden-import scan (GT5) enforces. |
| Does not | Export `run ended` or injected moment helpers. |

**`hold_dev_log_lines_until_send.ts`**

| Topic | Rule |
|---|---|
| Pattern | **In-request accumulator**: buffer dev log rows until flush; separate from network (DL5). Rejected: one HTTP call per line. |
| Product job | Append validated line rows; expose `whether_batch_has_lines`, `flush_to_push()`, and `reset_after_successful_push()`. |
| Scope | One buffer per active `AsyncLocalStorage` recording scope (same lifetime as `CallTreeStateForRun`). Not one shared isolate array across concurrent requests. |
| **Line row shape** | Each row carries DL9 fields, DL12 fields when applicable, `moment` or manual moment name, payload, and `logical_line_id` (stable uuid per logical line). When DL15 splits a row, every fragment repeats `logical_line_id` and carries `fragment_index` and `fragment_count`. |
| **Batch envelope** | `{ recording_context_snapshot, lines, batch_sequence_in_request, ephemeral_watch_key? }`. Snapshot matches `WatchedRecordingContext` fields. Tier 2: non-empty `ephemeral_watch_key` equals snapshot `ephemeral_watch_key_for_tier_2`; every line `run` empty. Tier 1: `ephemeral_watch_key` absent or empty; every line `run` equals snapshot `recording_key_for_tier_1`. Routing uses recording key or `ephemeral_watch_key` only (DL19, DL20, DL34). |
| Size limits | Before POST, if encoded batch exceeds plan-locked byte budget, split into multiple sequential POSTs in one flush; each POST still one envelope. If a single logical line exceeds DL15 after split, split across more fragments, never refuse. |
| Empty buffer | Flush returns immediately without calling push. |
| After push | Remove the sent lines from the buffer only after push reports **logging accept**. Keep the call-tree state: later lines of the same recording continue its numbering. Logging accept is: HTTP **2xx** with JSON acceptance body from `build_batch_acceptance_response` (includes `accepted_line_count`, which may be **0** when every fragment was already in the dedup ledger). **204** and any **4xx** / **5xx** are not logging accept — do not clear; one retry inside the same `waitUntil`, then drop without throw (DL4). |
| Called by | `record_dev_log_moment`, `record_semantic_dev_log_line`; flush called from `wrap_worker_handler_for_watched_run`, DO door, and `end_tier_1_watched_recording_with_outcome` in starters (GT10). |
| Does not | Call run store or dev log service directly. |

**`push_dev_log_batch_to_dev_log_service.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Adapter** to separate dev log service Worker (DL3). Rejected: watched Worker appends run store (RS3). |
| Product job | POST batch envelope via `env.DEV_LOG_SERVICE.fetch(request)` only (DL35). The `Request` URL path is not used for service routing; any valid URL string is acceptable. If `whether_batch_has_lines` is false, do not POST. Resolve when push reports logging accept (2xx JSON acceptance body per hold rules); give up after one retry inside `waitUntil` (DL4). |
| Logging accept | **2xx** with JSON acceptance body from the service. **204** (empty `lines` on service) is not logging accept. **4xx** / **5xx** are not logging accept. |
| Idempotency | Each line carries `logical_line_id`; dev log service dedupes appends by `(run or ephemeral watch key, logical_line_id, fragment_index)` so duplicate POSTs do not duplicate stored rows (RS6). **`accepted_line_count` 0** on a non-empty envelope means idempotent replay — still logging accept. |
| Tier routing | Service routes tier 1 batches to run store object named recording key (DL19); tier 2 to the ephemeral buffer bucket named `ephemeral_watch_key` (DL20, DL33, DL34). Caller does not choose store APIs. |
| Failure | Errors do not change business response; swallow after retry. |
| Called by | `hold_dev_log_lines_until_send` flush path only. |

**`restore_recording_context_at_durable_object_door.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Adapter** (ST): wrap a Durable Object class export so each product method runs with the same `WatchedRecordingContext` the calling Worker had. Rejected: recording key added to product method parameters. |
| Product job | When a Worker in one isolate invokes a Durable Object in another isolate, re-establish `AsyncLocalStorage` with the validated snapshot from that call before product code runs (WR7). |
| Mechanism | `AsyncLocalStorage` does not cross isolates. The Workbench-only stub layer serializes the current snapshot to JSON for the internal DO invocation. This file deserializes with `WatchedRecordingContext.create`, then `run_inside_watched_recording_context` before the product method body. |
| Wrapped method | The class's `fetch`. The door reads the wire from the request header, removes the header, and runs the original `fetch` inside a batch buffer, a call tree and the restored recording context. The restore helper is asynchronous, because a tier 1 flush is awaited. A request with no wire runs the original `fetch` with no recording. |
| Wire format | JSON string with three fields: `watched_recording_context` (validated snapshot), `calling_call_id`, `position_under_calling_call`. `call_durable_object_with_recording_door.ts` writes it on the internal request to the Durable Object in the header `x-workbench-recording-door`. It builds the wire from the active recording context and removes any value with that name that arrived from outside. With no active context it sends no wire. |
| Export shape | `wrap_durable_object_class_for_recording_door(OriginalClass)` replaces the DO class export the consumer registers. **Required on situation Durable Object** for watched registrar consumer (laptop live watch). **Rejected:** returning `OriginalClass` unchanged. |
| Flush | After each wrapped DO method, in a `finally` path inside restored ALS: if the isolate batch buffer is non-empty, run the same flush chain as `wrap_worker_handler_for_watched_run`. If the buffer is empty, do not POST. For a tier 1 recording the door **awaits** logging accept (or the single retry giving up) before it returns, so a story can close only after its lines are stored. For tier 2 it returns at once. The flush is registered with `ctx.waitUntil` (when available) as one drain that sends the held lines and, while open work is not zero, waits for the next change (a call closes or a line is added) and sends again, until open work is zero; then the recording is closed. No clock decides when the drain ends; the platform's own limit on work after a response ends it. For a tier 1 recording the door answers only when the product has returned, open work is zero and the final flush has logging accept; `run ended` is written after that, so it is the last line. |
| Invalid snapshot | If deserialize or `create` fails, run the product method without tier 1 logging. Do not throw solely for bad snapshot. Gate tests prove tier 1 runs still carry a valid snapshot when starters and stubs are wired. |
| Security | Do not trust recording context from arbitrary request headers on internet-exposed DO `fetch`. Tier 1 context on DO methods comes only from the workbench stub layer on internal binding calls. Minimum check: `WatchedRecordingContext.create`. |
| Calls | `WatchedRecordingContext.create`, `run_inside_watched_recording_context`, product method, `hold_dev_log_lines_until_send`, `push_dev_log_batch_to_dev_log_service` (via flush when applicable). |
| Called by | The consumer's Worker entry file, which exports the wrapped class. The product's Durable Object file does not import workbench. |
| Does not | Mint recording keys. Change product method signatures. Call the run store (RS3). |

**`mint_time_ordered_unique_string.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Single generator** (WR10). Rejected: separate ULID and UUID v7 code paths in starters and wrap; starters-only mint module without shared runtime file. |
| Product job | Return one new opaque string per call, time-ordered for stable object naming. Implementation picks ULID or UUID version 7 once for the whole bench (locked in gate or config at translate time). |
| Called by | `workbench/starters/mint_tier_1_recording_key.ts`; `wrap_worker_handler_for_watched_run.ts` (tier 2 only). |
| Does not | Assign meaning (recording key vs ephemeral key); callers tag usage. |

**`assign_display_line_number_for_incoming_dev_log_rows.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Shared display assigner** (RS8, DL11). Rejected: tier-2 scratch append-only MAX without shift (breaks DL11-a); duplicate comparator only in run store. |
| Product job | Given existing rows in a bucket (SQLite table or in-memory array) plus incoming deduped fragments, assign each incoming row a **`display_line_number`** using the same DL11 comparator and RS8 fast/shift/fallback policy as `append_tier_1_line_rows_to_sqlite`. For in-memory buckets, **shift** means reordering or incrementing existing row display numbers in the array to match the same rank-**k** semantics as the SQLite `UPDATE` path. Rank **k** is measured on the merged-bucket tree, and the fallback runs in the two cases of the run-store Fallback row. |
| Called by | `append_tier_1_line_rows_to_sqlite` (or inlined call from run-store write path); `ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket`. |
| Does not | Persist rows; dedupe; poll. |

### `dev_log_service/` (its own Worker; receives batches from watched Workers)

| File | Product job | Main rules |
|---|---|---|
| `serve_dev_log_service_worker.ts` | Worker `fetch`: batch POST → receive; binding read/delete for workbench program; `GET /health`. | DL3, DL19, DL20, ST5 |
| `receive_dev_log_batch_from_watched_worker.ts` | Parse body, invoke validate, profile, dedupe, append, return acceptance response. | DL3, DL4, DL32 |
| `validate_batch_envelope_against_rules.ts` | Reject malformed envelopes; enforce tier 1 vs tier 2 field rules (DL9, DL34). | DL9, DL34 |
| `enforce_active_profile_for_scratch.ts` | When envelope is tier 2, require profile allows scratch (WR8, CFG6); else 403 without append. | WR8, CFG6 |
| `dedupe_lines_before_append.ts` | Drop duplicate fragments by `(run or ephemeral watch key, logical_line_id, fragment_index)` using coordinator ledger. | RS6, DL32 |
| `append_tier_1_batch_to_run_store.ts` | Binding call to run-store object `idFromName(recording_key)`; append rows; never touch tier 2. | DL19, RS1, RS3 |
| `ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket.ts` | Module-level `Map` and append after dedupe; assigns per-bucket display order for RS4. | DL19, DL20, DL33, ST4 |
| `ephemeral_scratch_buffer/read_ephemeral_scratch_lines_after_display_number.ts` | Read-after-**N** for workbench program binding only. | RS4, ST5 |
| `ephemeral_scratch_buffer/delete_ephemeral_scratch_bucket_by_watch_key.ts` | Delete one scratch bucket on tab close (WR11). | WR11, ST5 |
| `build_batch_acceptance_response.ts` | HTTP 2xx JSON acceptance body for successful batch pipeline; `accepted_line_count`, tier, key; no business outcome (DL4). | DL4, RS6 |
| `record_ephemeral_watch_key_for_poll_discovery.ts` | On the first accepted tier 2 batch for a key, register that key for poll discovery. Deleting the bucket (tab close) also removes the key. | Laptop live watch G |
| `list_new_ephemeral_watch_keys_for_poll_since_generation.ts` | Binding operation: given the client's last generation and last service start id, return new keys, the current generation, and this service's start id. When the start id differs, treat the client's generation as 0. The key list lives in this service's memory beside the scratch buckets, so after a restart it holds only keys received since that start. | Laptop live watch G, ST5 |
| `dev_log_service_coordinator.ts` | Exported Durable Object class: dedup ledger and other coordinator state; fixed singleton name. | DL3, DL32 |

### Module specification — `dev_log_service/`

**`serve_dev_log_service_worker.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Adapter**: single `fetch` entry for the service Worker; watched Workers call in through the service binding (DL3, DL35). Rejected: tail consumer or log streaming from Workers platform. |
| Product job | Accept dev log batch POSTs from `env.DEV_LOG_SERVICE.fetch` on watched Workers; return acceptance quickly; never block watched business responses (DL4). |
| Routes | `POST` with a non-empty dev log batch body → `receive_dev_log_batch_from_watched_worker`. The URL path on a binding `Request` is ignored for batch acceptance and for workbench read/delete (DL35). `GET /health` returns minimal liveness for local `wrangler dev` and operator checks. **Workbench binding operations** (JSON body with plan-locked `operation` discriminator, not batch envelope): `scratch_read_lines_after_display_number` → `read_ephemeral_scratch_lines_after_display_number`; `scratch_delete_bucket` → `delete_ephemeral_scratch_bucket_by_watch_key`; `list_new_ephemeral_watch_keys_for_poll_since_generation` → `list_new_ephemeral_watch_keys_for_poll_since_generation`. Malformed operation or unknown discriminator: **400**. Any other method or path: 404. |
| Workbench vs watched | Watched Workers send **batch envelopes** only. Workbench program sends **read/delete** operations only. Reject batch-shaped body on read/delete path and reject scratch-operation body on receive path. |
| Does not | Run product code. Mint tier 1 recording keys (WR3). Serve whiteboard pages (PR2). Expose batch append on the public Internet. Tier 1 run-store reads (workbench uses run-store binding). |

**`receive_dev_log_batch_from_watched_worker.ts`**

| Topic | Rule |
|---|---|
| Product job | Orchestrate validate → profile check → dedupe → tier route → response. |
| Order | `validate_batch_envelope_against_rules` → `enforce_active_profile_for_scratch` when tier 2 → `dedupe_lines_before_append` → `append_tier_1_batch_to_run_store` or `append_tier_2_line_rows_to_ephemeral_bucket` → `build_batch_acceptance_response`. |
| Empty batches | When `lines` is empty, respond **204** and do not append. Not **400**. Caller treats **204** as logging not accepted (no buffer clear). |
| Dedupe-only outcome | Non-empty envelope where every fragment is already in the ledger: still return **2xx** JSON via `build_batch_acceptance_response` with **`accepted_line_count` 0** — logging accept for caller (RS6 idempotent replay). Do not use **204** for this case. |
| Failure | Append errors may return 5xx; watched caller swallows per DL4. Malformed envelope: 400. |

**`validate_batch_envelope_against_rules.ts`**

| Topic | Rule |
|---|---|
| Product job | Enforce locked envelope and line row shapes from `hold_dev_log_lines_until_send`. Any failure refuses the **whole batch** with **400**; no partial append, no strip-and-continue on wire data. |
| Pattern | **Validator**: in-memory rules only; no I/O. Rejected: validate after dedupe or append; tier routing from URL or headers; strip unknown keys on the service (**forbidden** — faulty packet is refused, not repaired). |
| Tier 1 | Non-empty `recording_key_for_tier_1` in snapshot; every line `run` equals that key. |
| Tier 2 | Empty `recording_key_for_tier_1`; non-empty `ephemeral_watch_key` matching snapshot `ephemeral_watch_key_for_tier_2`; every line `run` empty (DL9, DL34). |
| Fragments | DL15: `logical_line_id`, `fragment_index`, `fragment_count` consistent across fragments; no duplicate `(logical_line_id, fragment_index)` in one batch. |
| Unknown keys | On envelope, snapshot, or any line row: any key not on the plan-locked allowlist → **400** for the entire batch. Rejected: LLM-style salvage, partial extraction, strip unknown fields at the service. |
| Watched-side parity | Row `create` on the watched Worker must reject invalid rows before buffer append; this file is the service fence for anything that still arrives on the wire. |
| On failure | **400** only; no dedupe, no profile check, no append. |
| Does not | Read profile (WR8), consult coordinator, append, mint keys (WR3). |

**`enforce_active_profile_for_scratch.ts`**

| Topic | Rule |
|---|---|
| Product job | When the validated envelope is tier 2, read active workbench profile; if scratch watches are forbidden, respond **403** and do not append. |
| When skipped | Tier 1 envelopes skip this file entirely. |
| Profile key | `whether_scratch_watches_are_allowed` (CFG6, WR8): on in `laptop_quiet`, off in `full_simulation`. |
| On failure | **403** only; no dedupe, no append. Caller treats as logging not accepted (DL4). |
| Does not | Validate envelope shape, dedupe, append, or change tier 1 batches. |

**`dedupe_lines_before_append.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Idempotency gate** before persistence. Rejected: append first and dedupe in the store; dedupe only by line text without fragment keys. |
| Product job | Before append, consult coordinator DO ledger; skip fragments already stored (RS6). When every fragment in a non-empty batch is already ledgered, pass through to `build_batch_acceptance_response` with `accepted_line_count` 0. |
| Key | `(tier_1 recording key or ephemeral_watch_key, logical_line_id, fragment_index)`. |
| On coordinator failure | Do not append; respond 503. Watched caller treats as push failure per DL4 (retry once inside `waitUntil`, then drop without changing business response). |
| Does not | Validate envelope (upstream), enforce scratch profile (upstream), choose tier route (downstream append modules). |

**`append_tier_1_batch_to_run_store.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Binding adapter** to tier 1 run-store Durable Object (RS1). Rejected: watched component or dev log service module imports run store; one SQLite file per story id instead of per recording key. |
| Product job | Append deduped line rows for tier 1 only to the run-store object whose name equals `recording_key_for_tier_1` from the validated snapshot (DL19). Return count of fragments newly written for `build_batch_acceptance_response`. |
| Mechanism | Resolve `env.RUN_STORE`; `idFromName(recording_key)`; invoke run-store export that appends rows in batch order. |
| When called | `receive_dev_log_batch_from_watched_worker` tier-1 branch only, after `dedupe_lines_before_append`. Skip when dedupe left zero new fragments (orchestrator goes straight to acceptance JSON with `accepted_line_count` 0). |
| On failure | Return failure to receive; respond **5xx**; no partial tier-1 append without coordinator/dedup alignment. Watched caller treats as logging not accepted (DL4). |
| Forbidden | Tier 2 lines or ephemeral watch keys; mint or change recording key; home-screen catalog duties (DL32). |
| Does not | Validate envelope, dedupe ledger, scratch buffer, whiteboard poll, coordinator state beyond what run-store export requires. |

### Module specification — `dev_log_service/ephemeral_scratch_buffer/`

**`append_tier_2_line_rows_to_ephemeral_bucket.ts`**

| Topic | Rule |
|---|---|
| Pattern | **In-memory repository** for tier 2 watch lines only (ST4). Rejected: one global list for all tier 2; top-level `workbench/ephemeral_scratch_buffer/`; tier 2 append to run store (DL19); whiteboard or page calling this module directly (ST5). |
| Product job | Own the module-level `Map` of `ephemeral_watch_key → ordered line rows` in the **dev log service Worker isolate** heap (DL33). Append deduped tier-2 fragments from receive only. Assign **`display_line_number`** via shared `assign_display_line_number_for_incoming_dev_log_rows` (RS8, DL11 — same fast/shift policy as tier 1; RS4b applies when display shifts). |
| Storage | Two scratch watches never share one bucket (DL33). Not run store, not Durable Object, not `AsyncLocalStorage` after flush (WR9). |
| Watched Worker contrast | After batch accept, lines live here until tab delete or process stop (WR9, WR11). |
| Map access | Export append only to `receive_dev_log_batch_from_watched_worker`. Read and delete modules in this subfolder import bucket access through this file only; not exported to workbench or watched Workers. |
| Called by | `receive_dev_log_batch_from_watched_worker` tier-2 branch after dedupe. |
| Does not | Read-after-N door (read file). Delete door (delete file). Run store. Coordinator catalog (DL32). |

**`read_ephemeral_scratch_lines_after_display_number.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Read model** for tier 2 poll (RS4). Rejected: browser calling this module; poll on buffer insertion order without `display_line_number`; run-store read for scratch. |
| Product job | Given non-empty `ephemeral_watch_key` and integer **N**, return rows in that bucket with `display_line_number > N` ordered ascending. |
| Called by | `serve_dev_log_service_worker` on workbench binding operation `scratch_read_lines_after_display_number` only (ST5). |
| On failure | Missing bucket: empty array, not 404, unless request is malformed (**400**). |
| Does not | Append. Delete. Assign display numbers (append file). RS4b dedupe (workbench program file 9). |

**`delete_ephemeral_scratch_bucket_by_watch_key.ts`**

| Topic | Rule |
|---|---|
| Product job | Given non-empty `ephemeral_watch_key`, remove that bucket from the Map (WR11). Idempotent when bucket already absent. |
| Called by | `serve_dev_log_service_worker` on workbench binding operation `scratch_delete_bucket`; workbench program scratch tab close (file 8). |
| Does not | Change home catalog (WR11). Emit `run ended`. Tier 1 run store. |

**Subfolder rejected alternatives.** Keeping read/delete as loose files under `dev_log_service/` while the Map lives only in append — splits tier-2 storage across the tree. A fourth “map only” file — YAGNI; Map stays in append file until a second writer appears.

**`build_batch_acceptance_response.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Response builder** for dev log batch success only. Rejected: HTTP 200 with failure encoded in JSON instead of **4xx** / **5xx**; acceptance built inside `receive` without a dedicated module; body carries product business status (paid, refused rule, etc.). |
| Product job | Build HTTP **2xx** JSON after a non-empty batch completed validate → (tier 2 profile when applicable) → dedupe → append or append skipped because all fragments were already ledgered. |
| Body | JSON: **`accepted_line_count`** (fragments **newly stored** this POST, not envelope row count), `which_watched_recording_tier`, `recording_key_for_tier_1` or `ephemeral_watch_key` as applicable, optional `warnings`. **`accepted_line_count` 0** is valid when every fragment was already in the dedup ledger (RS6 idempotent replay). |
| When not used | Empty `lines` → **204** from receive orchestrator directly; **400**, **403**, **503**, **5xx** paths return without this builder. |
| Logging accept | Watched Worker `hold_dev_log_lines_until_send` / `push_dev_log_batch_to_dev_log_service` treat **2xx + this JSON body** as logging accept (including `accepted_line_count` 0). **204** and error statuses are not logging accept (DL4). |
| Does not | Encode product business outcome (order result, refusal rule id, etc.) (DL4). |

**`dev_log_service_coordinator.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Durable Object singleton** for dev-log-service-only cross-request state (DL3, DL32). Rejected: dedup ledger in Worker module globals only; coordinator storing tier 1 line bodies; coordinator as home-screen recording-key catalog; minting tier 1 recording keys (WR3). |
| Product job | Hold the **dedup ledger**: which `(tier_1 recording key or ephemeral_watch_key, logical_line_id, fragment_index)` tuples have already been appended (RS6). Expose consult-and-record (or equivalent) to `dedupe_lines_before_append` before persistence. |
| Deployment | One coordinator Durable Object per deployment at id **`dev_log_coordinator_singleton`**. Exported DO class from this file; dev log service Worker binds `DEV_LOG_COORDINATOR` in `wrangler.toml`. |
| On failure | When consult or record cannot complete, `dedupe_lines_before_append` returns failure → receive responds **503**; no append (DL4 on caller). |
| Not | Tier 1 **line body** storage (RS1, run-store objects per recording key); tier 2 scratch line storage (`ephemeral_scratch_buffer` Map in Worker isolate heap); attempt numbers or thing rows (`workbench_program`, WR2). |
| Does not | Validate envelopes, enforce scratch profile, build HTTP responses, append to run store or scratch buffer directly. |

### `run_store/` (tier 1 only: one Durable Object + SQLite per recording key)

| File | Product job | Main rules |
|---|---|---|
| `tier_1_run_store_durable_object.ts` | Exported run-store Durable Object class: binding-only `fetch` door; routes write path vs read path to append and poll modules. | RS1, RS3, RS7 |
| `initialize_run_store_sqlite_schema.ts` | `ensure_schema_ready()` once per object on first write-path call; fixed DDL; meta version table. | RS7, RS6, DL9, DL12, DL15 |
| `append_tier_1_line_rows_to_sqlite.ts` | Option C display assignment (RS8); DL11 comparator; shift or fast-path tail append; `storage_insert_seq` via SQLITE insert. | RS7, RS8, DL11, RS6 |
| `read_tier_1_lines_after_display_number.ts` | `WHERE display_line_number > N ORDER BY display_line_number` for workbench program read path. | RS4, RS7, DL11 |

### Module specification — `run_store/`

**`tier_1_run_store_durable_object.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Thin door** on one Durable Object class per recording key (RS1). Rejected: browser or product Workers calling this object; public HTTP; tier 2; dedupe ledger (dev log coordinator). |
| Product job | Accept **binding-only** internal calls from dev log service (append) and workbench program (read). Dispatch to write path or read path modules. |
| Security | Callers are bindings only (GT5, RS3). Request body selects read vs append route; body fields are **not** authority to forge another recording key (object name is the recording key). |
| Write path | → `initialize_run_store_sqlite_schema.ensure_schema_ready` → `append_tier_1_line_rows_to_sqlite`. |
| Read path | → `read_tier_1_lines_after_display_number`. |
| Does not | Dedupe (coordinator), validate envelopes, tier 2 scratch, home-screen index. |

**`initialize_run_store_sqlite_schema.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Schema gate** before first insert on this object. Rejected: `ALTER` or DDL from caller input; schema per story id. |
| Product job | Idempotent `CREATE TABLE IF NOT EXISTS` on Durable Object SQLite; `run_store_meta` with `schema_version`. **Ensure runs once per object** on first write-path call (re-entrant safe). |
| Table `tier_1_dev_log_lines` | Columns: `logical_line_id`, `fragment_index`, `fragment_count` (DL15, RS6 unique with `fragment_index`); DL9 fields `run`, `call`, `called_by`, `position`, `part`, `where`, `moment`; DL12 `outcome` text, `changed_json` text, optional `full_data_pointer`; `payload_json` text; **`display_line_number` INTEGER NOT NULL** with **UNIQUE** per object; **`storage_insert_seq` INTEGER PRIMARY KEY AUTOINCREMENT** (insert order, **never** RS4 poll). Index on `display_line_number` for read-after-N. |
| Schema decision | **Option D (locked):** both `display_line_number` (DL11 display order, assigned in file 3) and `storage_insert_seq` (forensics / DL11-a stories). Poll uses display column only (RS7). |
| Does not | Assign display numbers, insert rows, poll, sort full table on read. |

**`append_tier_1_line_rows_to_sqlite.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Transactional write model** with DL11-aware display assignment (RS8). Rejected: assign display as `MAX(display_line_number)+1` only (breaks DL11-a); full table re-sort on every poll; tier 2 rows. |
| Product job | In one SQLite **transaction** per append batch: merge incoming deduped line rows with existing tree fields; assign each new row a **`display_line_number`** via `assign_display_line_number_for_incoming_dev_log_rows` (rank **k** in display order); `INSERT` new fragments. `storage_insert_seq` comes from **AUTOINCREMENT** on insert only. Return count of newly inserted fragments. |
| Input | New line rows only (coordinator dedupe upstream). Each row carries DL9 tree fields, DL12 fields when applicable, DL15 fragment fields, `payload_json`. `run` must match this object's recording key. |
| **DL11 comparator** (total order for display rank) | Primary: walk call tree using `called_by`, then `position`, then `call` (DL11). Same `call` frame: `function_went_in` before other moments before `function_came_out`; tie-break remaining moments by `where` ascending; same `logical_line_id`: `fragment_index` ascending. Comparator runs on stored tree fields only — not on `storage_insert_seq`. Siblings with the same `position` are ordered by the number after the last `-` in their call id (the whole id when it has no `-`), compared as a number. `build_call_tree_layout_from_dev_log_lines` uses the same order. A call's caller and position are read from that call's `function_went_in` row, because the other rows of a call carry position 0; while that row has not arrived, the call is placed from its other rows and moves when it arrives. A call whose caller has no rows yet is placed after every call whose caller is known, ordered by caller id compared as plain text, then `position`, then the number after the last `-` in its call id; it moves under its caller when the caller's rows arrive. Rows that form a loop (bad data) are placed last, ordered by call id as plain text. |
| **Fast path (RS8)** | When every incoming row's comparator rank is **after** every existing row and the incoming rows do not change the order of rows already numbered, assign `display_line_number` as `MAX+1`, `MAX+2`, … in comparator order among the incoming batch only. **No** `UPDATE` on existing rows. |
| **Shift path (RS8)** | When no existing row changes order and any incoming row ranks before or between existing rows: process incoming rows in **ascending** display rank **k**. For each row: shift in two steps inside the transaction: first `UPDATE tier_1_dev_log_lines SET display_line_number = -(display_line_number + 1) WHERE display_line_number >= k`, then `UPDATE tier_1_dev_log_lines SET display_line_number = -display_line_number WHERE display_line_number < 0`. Then `INSERT` with `display_line_number = k`. Preserve `UNIQUE(display_line_number)` inside the transaction. Incoming rows are processed in ascending rank **k** on the merged-bucket tree of RS8. |
| **Fallback** | The same transaction renumbers `display_line_number` to `1..n` for every row of the bucket after merge-sort (mini renumber) in either of two cases: (a) the incoming rows change the order of rows already numbered, because a shift opens a gap but cannot move rows that are already numbered; (b) one batch holds many incoming rows at mixed ranks such that repeated shifts are disproportionate, meaning the estimated number of rows the shifts touch is larger than the number of rows in the bucket after the append. The renumber to `1..n` is also two-step (negative first, then positive). Use only inside this append transaction; still RS8; never the default path; never the only non-fast path. |
| RS6 | `INSERT` only when `(logical_line_id, fragment_index)` is absent; skip or fail duplicate inside this object. |
| On failure | Roll back transaction; return failure to door; no partial inserts. |
| Called by | `tier_1_run_store_durable_object` write path after `ensure_schema_ready`. |
| Does not | Validate envelope, coordinator dedupe, poll, schema DDL, change recording key, tier 2. |

**`read_tier_1_lines_after_display_number.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Read model** for tier 1 poll. Rejected: sort full table by tree on every poll (plan 1 live cost); poll on `storage_insert_seq`. |
| Product job | Given integer **N**, return rows with `display_line_number > N` ordered by `display_line_number` ascending (RS4, RS7). |
| RS4b | Caller (workbench program) dedupes by `(logical_line_id, fragment_index)` when serving the page after display shifts (DL11-a). The dedupe covers the lines the answer carries. The drawn map does not depend on it. |
| Does not | Assign display numbers, insert, DL11 comparator on read. |

**Open inside `run_store/`.** Exact gate golden line names for DL11-a comparator (tests open item 1).

### `workbench_program/` (one Worker: whiteboard at one address + facade)

**Catalog persistence (locked).** Tier 1 home metadata (WR1, WR2, attempt rows, notes) lives in one **workbench home catalog Durable Object** with SQLite. It is **not** the dev log service coordinator (DL32). It does **not** store dev log line bodies (RS1). Catalog object id **`workbench_home_catalog_singleton`** per deployment.

**Screen split (locked).** The workbench program **computes** row layout, box placement, tiny pictures, and compare marks (screen §1 rule 3). The whiteboard page **renders** precomputed payloads and holds poll cursor **N** (WB20, RS4).

| File | Product job | Main rules |
|---|---|---|
| `serve_workbench_program_worker.ts` | Worker `fetch`: static whiteboard assets and dispatch browser and starter binding APIs. | PR2, ST5 |
| `workbench_home_catalog_durable_object.ts` | Catalog DO door: binding-only methods for counters, attempt rows, notes. | WR1, WR2, DL32 |
| `initialize_workbench_home_catalog_sqlite_schema.ts` | Idempotent DDL once per catalog object on first write. | WR1 |
| `give_next_attempt_number_for_thing.ts` | Return next attempt integer for a thing name; persist counter in catalog DO. | WR2 |
| `record_tier_1_attempt_metadata_from_starter.ts` | After starter mints recording key (WR3): store thing, attempt number, recording key, start metadata. | WR2, WR3, GT10 |
| `apply_run_ended_outcome_to_attempt_metadata.ts` | When a `run ended` line is observed for a recording key, set attempt outcome on catalog row. | DL18, WR6 |
| `call_run_store_binding_for_tier_1_read_after_n.ts` | Binding adapter: run-store read path after display number **N**. | RS4, RS7, ST5 |
| `call_dev_log_service_binding_for_tier_2_read_or_delete.ts` | Binding adapter: tier 2 read-after-**N** and delete scratch bucket on tab close. | WR11, ST5 |
| `dedupe_watch_line_fragments_after_display_shift.ts` | Drop duplicate `(logical_line_id, fragment_index)` in poll batches. | RS4b |
| `read_tier_1_or_tier_2_watch_lines_for_page.ts` | Orchestrate adapter → dedupe → line batch JSON for poll. | RS4, RS4b |
| `build_call_tree_layout_from_dev_log_lines.ts` | From dev log rows, compute run-page picture layout; shared for tiny pictures and compare. | DL11, screen §7 |
| `build_home_bar_run_and_compare_screen_payloads.ts` | Home day rows, running bar, run strip and sides, compare columns and mark types. | WR1, WR11, screen §2–6 |
| `assemble_poll_tick_response_for_browser.ts` | Merge watch lines, screen deltas, and reachability for ~2×/s poll tick. | WB7, screen §3.41 |
| `start_tier_1_thing_again_from_workbench.ts` | Run again and run with edited input: background tier 1 via starters and story harness. | WR4, GT10 |
| `read_or_save_attempt_note_plain_text.ts` | Load and save one plain-text note per attempt in catalog. | screen §12 |
| `expose_active_workbench_profile_to_page.ts` | Active profile flags for the page (scratch allowed, view depth, WB19 visibility). | WR8, CFG6, DL28 |
| `run_component_story_through_private_door.ts` | Run one component story live: open the tier 1 recording, call the component's private door inside it, wait for the answer, then close the recording (H). Holds no story content. | Laptop live watch, GT10 |
| `fetch_new_ephemeral_scratch_keys_for_poll_from_dev_log_service.ts` | Adapter: dev log service `list_new_ephemeral_watch_keys_for_poll_since_generation`; merges into poll tick. | Laptop live watch G, ST5 |

### Module specification — `workbench_program/`

**`serve_workbench_program_worker.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Adapter**: single Worker `fetch` entry for the bench address (PR2). Rejected: separate API origin; Vite dev server for pages; browser calling run store or dev log service bindings (ST5). |
| Product job | Answer every request to the workbench program address: serve whiteboard static assets, or run JSON APIs for the page and **binding-only** starter ceremony routes. |
| Static assets | Return bundled or bound HTML, CSS, and client TypeScript for home and run pages with correct content types. Same deployment on laptop and simulation (PR2). |
| API routes | Browser: poll tick, notes, scratch tab close, run again, profile flags. Starters (binding): `give_next_attempt_number_for_thing`, `record_tier_1_attempt_metadata_from_starter`. |
| Dispatch | Match path and method; call the module for that job; 404 when unmatched. |
| Does not | Mint recording keys (WR3). Append dev log batches (RS3). Run DL11 layout (file 11). Open SQLite on run-store objects from browser requests. |

**`workbench_home_catalog_durable_object.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Durable Object singleton** for home-screen metadata only. Rejected: catalog in dev log coordinator (DL32); catalog in per–recording-key run store (RS1); in-memory-only catalog that loses WR1 on redeploy. |
| Product job | **Binding-only** door from workbench program Worker: attempt counters, attempt rows, notes, queries for home and bar. |
| Security | Not callable from browser or Tend product code. Internal body selects operation; object id **`workbench_home_catalog_singleton`**. |
| Write path | → `initialize_workbench_home_catalog_sqlite_schema.ensure_schema_ready` → files 4–6 or 15 SQL modules. |
| Does not | Store tier 1 or tier 2 line bodies; dedup ledger; mint recording keys. |

**`initialize_workbench_home_catalog_sqlite_schema.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Schema gate** before first catalog write. Rejected: DDL from caller input; line bodies in catalog tables. |
| Product job | Idempotent `CREATE TABLE IF NOT EXISTS` on catalog DO SQLite; `workbench_home_catalog_meta` with `schema_version`. **Ensure runs once per catalog object** on first write-path call (re-entrant safe). |
| Table `tier_1_attempt_counter_per_thing` | `thing_name` TEXT PRIMARY KEY; `next_attempt_number` INTEGER NOT NULL (next value to assign; WR2 monotonic). |
| Table `tier_1_attempt_metadata` | One row per tier 1 attempt: `recording_key` TEXT PRIMARY KEY; `thing_name` TEXT NOT NULL; `attempt_number_for_thing` INTEGER NOT NULL; `started_at` text ISO timestamp; `how_started` text when known; `outcome` text nullable until `run ended`; `outcome_error_message` text nullable; `note_plain_text` text default empty; UNIQUE (`thing_name`, `attempt_number_for_thing`). Index on `thing_name`, `started_at` for home-day queries. |
| Does not | Insert attempt rows, bump counters, read run store. |

**`give_next_attempt_number_for_thing.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Allocator** for WR2. Rejected: starters maintaining their own counters; restarting attempt number for a thing. |
| Product job | Given non-empty `thing_name`, in one catalog DO transaction: if no counter row, insert `next_attempt_number = 2` and **return 1**; else read `next_attempt_number`, return that integer, then increment stored counter by one. |
| Called by | Starters at tier 1 begin (`begin_tier_1_watched_recording_for_thing` path) via workbench program binding route only (GT10). |
| Does not | Mint recording key (WR3). Record metadata row (file 5). Append dev log lines. |

**`record_tier_1_attempt_metadata_from_starter.ts`**

| Topic | Rule |
|---|---|
| Product job | After starter minted recording key (WR3), insert `tier_1_attempt_metadata` row: thing name, attempt number from ceremony, recording key, `started_at`, `how_started` from the same begin arguments passed to starters (gate, story, manual, or equivalent — stored on catalog row and on `WatchedRecordingContext`). |
| Validation | Reject duplicate `recording_key`; reject attempt number not equal to last allocated value for that thing unless a later plan rule defines reclaim (none in plan 1). |
| Called by | Starters immediately after WR3 mint and before watched product code runs (GT10). |
| Does not | Mint recording key. Assign attempt number without prior file 4 call for same ceremony. |

**`apply_run_ended_outcome_to_attempt_metadata.ts`**

| Topic | Rule |
|---|---|
| Product job | When workbench program sees a `run ended` line for tier 1 (from poll ingest or dedicated update path), set `outcome` and optional `outcome_error_message` on the catalog row for that `recording_key` (DL18, WR6). |
| Idempotency | Second `run ended` for same key: ignore or fail closed per gate test; never downgrade a finished row without a deliberate later rule. |
| Called by | `assemble_poll_tick_response_for_browser` or `read_tier_1_or_tier_2_watch_lines_for_page` when processing new lines; not from Tend product code. |
| Does not | Emit `run ended` (starters). Update tier 2 scratch state (WR11). |

**`call_run_store_binding_for_tier_1_read_after_n.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Binding adapter** to tier 1 run-store Durable Object (RS1, ST5). Rejected: browser HTTP to run store; SQL opened from product code. |
| Product job | Given `recording_key` and integer **N**, resolve run-store binding on `env`; `idFromName(recording_key)`; invoke run-store **read path** with `display_line_number > N` (RS4, RS7). Return row array from `read_tier_1_lines_after_display_number`. |
| Authority | Object name is the recording key; request body must not select a different key than the binding target (same rule as run-store door). |
| On failure | Propagate binding or DO failure to caller; do not synthesize lines. |
| Called by | `read_tier_1_or_tier_2_watch_lines_for_page` tier-1 branch only. |
| Does not | RS4b dedupe (file 9). Apply `run ended` to catalog (file 6). Append (RS3). |

**`call_dev_log_service_binding_for_tier_2_read_or_delete.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Binding adapter** to dev log service Worker (DL35, ST5). Rejected: browser calling dev log service; HTTP batch append from workbench program. |
| Product job | Two operations via `env.DEV_LOG_SERVICE.fetch(Request)` with plan-locked JSON body: `operation: scratch_read_lines_after_display_number` plus `ephemeral_watch_key` and **N**; or `operation: scratch_delete_bucket` plus `ephemeral_watch_key` (WR11 tab close). URL path on the `Request` is not used for routing (DL35). Handled by `serve_dev_log_service_worker` → subfolder read/delete modules. |
| Read authority | Non-empty `ephemeral_watch_key` must match the bucket being read; service rejects mismatch. |
| Delete | Idempotent delete of missing bucket is acceptable; bucket must not affect home catalog rows (WR11). |
| On dev log unreachable | Fail to caller so poll tick can surface home empty-state copy (screen §3.41) without page calling dev log directly. |
| Called by | `read_tier_1_or_tier_2_watch_lines_for_page` (read); scratch tab close API from `serve_workbench_program_worker` (delete). |
| Does not | Append batches (RS3). Tier 1 run store reads. Mint ephemeral keys (DL34 wrap). |

**`dedupe_watch_line_fragments_after_display_shift.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Pure filter** (RS4b). Rejected: dedupe inside run store on read; dedupe only by line text without fragment keys. |
| Product job | Given an array of watch line rows (tier 1 or tier 2) and the set of `(logical_line_id, fragment_index)` the page already accepted, return only rows whose pair is **not** already in that set. When DL11-a shifted `display_line_number`, the same fragment may arrive again with a new display number; this prevents double draw. |
| Tier coverage | Same logic for tier 1 poll results and tier 2 scratch poll results (RS4b). |
| Does not | Change **N** on the client. Re-sort tree (run store and append path own order). |

**`read_tier_1_or_tier_2_watch_lines_for_page.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Facade orchestration** for watch lines (ST5). Rejected: page holding run-store or scratch bindings; poll on `storage_insert_seq`. |
| Product job | Parse poll body: `which_watched_recording_tier`, `recording_key_for_tier_1` or `ephemeral_watch_key_for_tier_2`, integer **N**, client-known fragment keys for dedupe. Tier 1 → file 7 → file 9. Tier 2 → file 8 read branch → file 9. |
| `run ended` | For tier 1, when any returned row is `run ended`, call file 6 for that `recording_key` before or after dedupe in the same tick (same ceremony). |
| Output | JSON line batch for the page: new rows only, post-dedupe, ordered by `display_line_number` ascending. Each row object uses the watch-line field names in the poll response table under **`workbench/whiteboard/`**. |
| Called by | `assemble_poll_tick_response_for_browser` and any single-purpose line poll route on the workbench program Worker. |
| Does not | Build picture layout (file 11). Home rows (file 12). Append lines (RS3). |

**`build_call_tree_layout_from_dev_log_lines.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Layout engine** (DL11, screen §7). Rejected: three separate layout implementations for home tiny picture, run page, and compare; layout computed in the browser (WB20). |
| Product job | Given dev log line rows for one watch (one recording key or one ephemeral watch key), or, for compare, the matched tree of several attempts of the same thing (calls matched by the same caller and the same function in the caller's order, never by call number; screen §5.3), all tree fields present (DL9), rows already in **display order**, produce a versioned layout model: boxes, edges, areas, crossing marks, pile/fold metadata — no HTML. Column = caller depth; row within caller = call order (screen §7.19–21). Same path → same layout (screen §7.24). |
| Comparator use | Read-side tree placement uses the same `called_by`, `position`, `call` walk as append ordering; does not re-sort by network arrival. |
| Outputs | Full run-page layout; **scaled** layout for home attempt tiny pictures (screen §3.25); compare's one shared map (screen §5.3). |
| Called by | `build_home_bar_run_and_compare_screen_payloads` when a picture or compare column needs geometry. |
| Does not | Poll (files 7–10). Choose home day or filter. Store lines. |

**`build_home_bar_run_and_compare_screen_payloads.ts`**

| Topic | Rule |
|---|---|
| Product job | Build screen-specific DTOs the page renders without recomputing: **home** rows for day and filter (screen §3); **running bar** tabs and counts (screen §2, WR11); **run page** strip and map payloads (screen §6–7, no side columns on the map); **compare** flip payload and three mark types (screen §5.7–11). |
| Data sources | Catalog DO queries for thing rows, attempt metadata, notes pointer; for each open run or scratch tab, the whole record of that tab, read with N = 0 on every poll (file 7 or file 8), for the strip, map and walk; file 10's new rows feed only `new_dev_log_lines`; file 11 for pictures; first/last call payloads from lines for input/output strips. |
| Home freeze | When client reports home rows frozen (screen §3.38–39), skip heavy home rebuild until refresh or return-to-home. |
| Running tier 1 | Attempts with null `outcome` in catalog plus `run ended` detection from poll; never guess finished without that line (screen §2.17–19, WR6). |
| Scratch tabs | Never in the running count or the running group (screen §2.11); no home row changes on scratch open/close (WR11). |
| Compare | Load lines per selected `recording_key`; first selected attempt is baseline for diff marks; marks only between attempts of the **same** thing (screen §5.11). Match calls across the attempts and ask file 11 for one shared layout; send that layout and every attempt's box contents in one payload, so the page flips between attempts without asking again (screen §5.3–5.4). |
| Called by | `assemble_poll_tick_response_for_browser` and on-demand routes (day change, compare mode). |
| Does not | Allocate attempts (file 4). Delete scratch buffer (file 8). Start runs (file 14). |

**`assemble_poll_tick_response_for_browser.ts`**

| Topic | Rule |
|---|---|
| Product job | ~2×/s (RS4, screen §1 rule 4): one JSON response merging per-open-tab watch lines from file 10, screen slices from file 12 (the strip and map slices of each open run or scratch tab on every poll, other slices when views need update), and **reachability** when dev log service or run-store binding fails (screen §3.41). |
| Client state in request | Open run/scratch tabs, tier, keys, **N**, known fragment keys, home freeze flag, visible screen kind. |
| Order | Scratch-key discovery slice (laptop live watch G) → for each watching tab → file 10; file 12 (strip and map slices always for an open run or scratch tab, other slices conditional); health probe without exposing dev log URL to browser (ST5). |
| Called by | Browser poll route on `serve_workbench_program_worker`. |
| Does not | Serve static assets. Run tier 1 ceremony. Mint scratch keys on `/health`. |

**`start_tier_1_thing_again_from_workbench.ts`**

| Topic | Rule |
|---|---|
| Product job | **Run again** (screen §3.42) and **Run with this input** (screen §12): start tier 1 in the background via `starters/` and `story_runner/` (GT10, PR5) — same ceremony as gate/story (file 4 → WR3 in starters → file 5). Return quickly so UI shows new running tab. |
| Input | Thing name; optional edited input for re-run with new data. Gate rows use manifest test id as thing name (WR4). |
| Rejected | Mint recording key here (WR3). Tier 2 scratch start. Block until `run ended`. |
| Called by | Browser action routes on workbench program Worker. |
| Does not | Poll lines. Build home layout. |

**`read_or_save_attempt_note_plain_text.ts`**

| Topic | Rule |
|---|---|
| Product job | Load and save one **plain-text** note per tier 1 attempt (screen §12); stored on catalog row `note_plain_text` keyed by `recording_key` or `(thing_name, attempt_number_for_thing)`. |
| Scope | Tier 1 only; tier 2 scratch has no attempt note row (WR11). |
| Called by | Browser Notes button route; catalog DO via file 2 door. |
| Does not | Change dev log lines. Delete attempts (WR1). |

**`expose_active_workbench_profile_to_page.ts`**

| Topic | Rule |
|---|---|
| Product job | Read active workbench profile from `workbench/config/` (PR4) and return flags the whiteboard needs: whether scratch watches are allowed (WR8, CFG6), view depth / quiet vs full controls (DL28, WB19), poll interval hint when profile names one. |
| Called by | Initial page load and poll tick when profile may change (rare). |
| Does not | Enforce scratch on append (dev log service file `enforce_active_profile_for_scratch`). Change profile on disk from this module. |

**Open inside `workbench_program/`.** Home thumbnail line-load caps if gate tests require them. Poll JSON field names, pathnames, and HTTP dispatch are locked under **`workbench/whiteboard/`** in this file.

### `workbench/starters/` (tier 1 open and close only)

| File | Product job | Main rules |
|---|---|---|
| `call_workbench_program_for_next_attempt_number.ts` | Binding to workbench program file 4 (WR2). | WR2, GT10 |
| `mint_tier_1_recording_key.ts` | WR3: call `mint_time_ordered_unique_string` in runtime. | WR3, WR10 |
| `register_tier_1_attempt_metadata_with_workbench_program.ts` | Binding to workbench program file 5 after mint. | WR2, WR3, GT10 |
| `build_tier_1_watched_recording_context_for_ceremony.ts` | `WatchedRecordingContext.create` for tier 1. | DL17 |
| `begin_tier_1_watched_recording_for_thing.ts` | Public open: 4 → mint → 5 → context → `run_inside_watched_recording_context(work)`. | DL17, GT10, WR4 |
| `end_tier_1_watched_recording_with_outcome.ts` | Public close: `run ended` (DL18) then hold flush + push (GT10, DL6 gate path). | DL18, WR6, GT10 |

### Module specification — `workbench/starters/`

**`call_workbench_program_for_next_attempt_number.ts`**

| Topic | Rule |
|---|---|
| Product job | Binding `Request` to workbench program starter route; given `thing_name`, return next attempt integer (WR2). |
| Called by | `begin_tier_1_watched_recording_for_thing` only. |
| Does not | Mint key; register metadata. |

**`mint_tier_1_recording_key.ts`**

| Topic | Rule |
|---|---|
| Product job | Call `mint_time_ordered_unique_string`; return recording key string for this attempt (WR3). |
| Called by | Begin orchestrator after attempt number, before metadata register. |
| Does not | Implement generator algorithm (WR10 runtime file). |

**`register_tier_1_attempt_metadata_with_workbench_program.ts`**

| Topic | Rule |
|---|---|
| Product job | Binding to workbench program record-metadata route with thing, attempt #, recording key, `started_at`, `how_started`. |
| Called by | Begin orchestrator after mint, before context build. |
| Does not | Allocate attempt number without same-ceremony file 4 call. |

**`build_tier_1_watched_recording_context_for_ceremony.ts`**

| Topic | Rule |
|---|---|
| Product job | Build validated tier 1 `WatchedRecordingContext` from thing, attempt, key, `how_started`. |
| Does not | Open ALS; emit lines. |

**`begin_tier_1_watched_recording_for_thing.ts`**

| Topic | Rule |
|---|---|
| Product job | Public export: inputs `thing_name`, `how_started`, `env`, async `work` callback. Run files 4→mint→5→context→`run_inside_watched_recording_context(work)`. |
| Caller contract | Callers must invoke `end_tier_1_watched_recording_with_outcome` inside `work` (typically `try`/`finally`) while ALS still holds tier 1 context — not after `begin` returns. |
| Called by | Component `tests/gate/` harness (GT10, WR4), `story_runner/`, paths from workbench program file 14. |
| Does not | Call `end`; mint inside wrap. |

**`end_tier_1_watched_recording_with_outcome.ts`**

| Topic | Rule |
|---|---|
| Product job | `record_semantic_dev_log_line` for `run ended` with `finished` \| `error` \| `stopped` (message when error); then `hold_dev_log_lines_until_send` flush → `push_dev_log_batch_to_dev_log_service`. **Await** flush completion before returning (DL6 gate path). When `ctx.waitUntil` is available on the same entry, may register flush there instead of blocking return (consumer `fetch` paths). |
| Outcomes | `finished` normal end; `error` uncaught failure with message; `stopped` harness-aborted when plan names that case. |
| Idempotency | Second `run ended` in one attempt: gate must fail or ignore per locked test (apply catalog idempotency aligns with file 6). |
| Called by | Inside `work` callback from begin. |
| Does not | Update catalog outcome directly (workbench program file 6 on poll). |

**Open inside `starters/`.** Exact starter-only binding route path strings on workbench program Worker (GT10; not browser poll routes). Shared ULID vs UUID v7 pick (WR10) at translate time.

### `workbench/whiteboard/` (browser: home, run page, compare)

**Client stack (locked).** Plan 1 ships **HTML, CSS, and TypeScript modules** for the whiteboard. Wrangler serves those files from the workbench program address (PR2). Runtime JavaScript comes from the same esbuild bundle path as other Workers code (PR7). `tsc --noEmit` type-checks the TypeScript sources (PR6).

| Choice | Locked decision | Rejected for plan 1 |
|---|---|---|
| Page framework | No React, Vue, Svelte, or Astro as the whiteboard application framework | A second dev server (Vite or Astro dev) for the page (PR2) |
| Live updates | HTTP poll about twice per second through the workbench program only (ST5, WB20, RS4) | WebSocket from page to lines or stores; page calling run store or dev log service (ST5) |
| Layout | Page renders **precomputed** JSON from `workbench_program/` files 11–12 | Browser DL11 layout, home geometry, or compare diff marks (WB20) |
| Map drawing | TypeScript updates the DOM (HTML elements and SVG) from server payloads | A canvas game engine or a large chart library required for the call map |

Vitest may depend on Vite on disk **only** as Vitest's transitive test-runner dependency (GT6, stack appendix). That dependency does **not** authorize Vite to serve or build whiteboard pages (PR2).

**Poll tick contract (locked).** One poll route on the workbench program Worker returns one JSON response per tick. The page never splits watch lines, bar, home, and map across separate origins.

| Topic | Rule |
|---|---|
| Cadence | About twice per second when a watch tab is open or the home screen needs updates (RS4, screen §1.4). Interval may follow profile hint from `expose_active_workbench_profile_to_page`. |
| Poll cursor **N** | Per open watch tab, **N** is the last **`display_line_number`** the page has drawn (RS4, RS7). **N** is not `storage_insert_seq`, not internal `call` id, and not walk **step** index. On-screen walk copy uses **step** and **call** only (screen part 10); it never labels poll **N** in the UI. |
| Request body | **Poll request JSON** (snake_case, locked field names below). |
| Server order | For each watching tab: `read_tier_1_or_tier_2_watch_lines_for_page` (files 7–10) → `build_home_bar_run_and_compare_screen_payloads` (file 12, optionally calling file 11): `run_strip_screen_slice` and `run_map_layout_slice` are rebuilt from the whole record on every poll for each open run or scratch tab. Other slices are rebuilt when their views need update → `assemble_poll_tick_response_for_browser` (file 13) merges lines, screen slices, profile flags when needed, and reachability (screen §3.41). |
| Response body | **Poll response JSON** (snake_case, locked field names below). |
| Tier 2 scratch | Scratch tabs poll while open. Scratch is **not** in the running count or running tab group (screen §2.11–13). A scratch tab may stay open after the HTTP request that opened it finished (screen §2.10). Tab close calls workbench program delete for that ephemeral key and stops polling that tab (WR11). **Curl acceptance (laptop live watch):** when the dev log service accepts a new tier‑2 batch for a product route, poll may advertise the new ephemeral key so the client opens a scratch tab without a pasted hash; keys in `ephemeral_watch_keys_closed_by_user_this_session` must not reopen; `/health` must not advertise keys. |
| Tier 1 running | Running count and running tabs are tier 1 only, with at most three visible and "+N more" for overflow (screen §2.13). Home freeze skips heavy home rebuild until refresh or return-to-home (file 12); a **running** attempt tile may still receive tiny-picture updates from poll ticks while frozen. |
| Forbidden | Page imports for run store, dev log service, or scratch buffer modules. Layout math for DL11, home rows, or compare marks in the browser (WB20). |

**Poll and action JSON validation (plan 1).** Workbench program `fetch` doors check required fields, enum strings, and integer **N** with explicit TypeScript guards at translate time. **Defer** a shared schema library (for example Zod) until a gate test needs one schema reused by browser and Worker; until then, manual checks plus flip tests on malformed bodies are enough.

**Poll request JSON (POST `/workbench/poll_tick`).** All keys **snake_case**. Omit optional objects when unused.

| Field | Type | Meaning |
|---|---|---|
| `poll_client_request_version` | `1` | Wire version for this plan. |
| `which_screen_is_visible` | enum | `home`, `run_tab`, `compare_tab`, `compare_choosing`. |
| `whether_home_rows_are_frozen` | boolean | Home freeze (screen §3.38–39). |
| `open_watch_tabs` | array | One object per tab the client is watching for new lines. |
| `open_watch_tabs[].which_watched_recording_tier` | enum | `tier_1` or `tier_2`. |
| `open_watch_tabs[].recording_key_for_tier_1` | string | Required when tier is `tier_1`. |
| `open_watch_tabs[].ephemeral_watch_key_for_tier_2` | string | Required when tier is `tier_2`. |
| `open_watch_tabs[].display_line_number_after_which_to_read` | integer ≥ 0 | Client poll cursor **N** for this tab (RS4). |
| `open_watch_tabs[].client_known_logical_line_fragment_pairs` | array | RS4b dedupe set: objects `{ logical_line_id, fragment_index }`. |
| `compare_selection_when_visible` | object, optional | When `which_screen_is_visible` is compare-related. |
| `compare_selection_when_visible.list_of_recording_keys_in_flip_order` | string[] | Selected attempts, same thing only (screen §5.11). |
| `compare_selection_when_visible.which_recording_key_is_baseline` | string | First-selected baseline key. |
| `walk_ui_state_when_finished_run` | object, optional | When the active tab is a **finished** tier 1 run (walk mode). |
| `walk_ui_state_when_finished_run.walk_step_index` | integer ≥ 0 | UI step index; **not** poll **N**. |
| `walk_ui_state_when_finished_run.total_walk_step_count` | integer | Server may echo or override from lines when strip slice is built. |
| `ephemeral_watch_keys_closed_by_user_this_session` | string[] | Ephemeral keys for scratch tabs Swaraj closed this browser session; poll must not put these back in `new_ephemeral_watch_keys_to_open_tabs_for` (laptop live watch G). |
| `last_poll_generation_seen_for_scratch_discovery` | integer ≥ 0, optional | Client watermark for scratch-key discovery; omit on first poll when zero. |
| `last_dev_log_service_start_id_seen` | string, optional | Start id from the previous poll response; lets discovery continue after the dev log service restarts. |

**Poll response JSON (200 from same route).**

| Field | Type | Meaning |
|---|---|---|
| `poll_server_response_version` | `1` | Wire version. |
| `reachability` | object | Binding health for the page (screen §3.41). |
| `reachability.whether_run_store_binding_reachable` | boolean | |
| `reachability.whether_dev_log_service_binding_reachable` | boolean | |
| `reachability.reachability_message_for_page` | string, optional | Product copy when a binding fails. |
| `per_tab_new_watch_lines` | object | Map keyed by `recording_key_for_tier_1` or `ephemeral_watch_key_for_tier_2`. |
| `per_tab_new_watch_lines.<key>.new_dev_log_lines` | array | New rows only, post-dedupe, ascending `display_line_number`. |
| `per_tab_new_watch_lines.<key>.highest_display_line_number_in_batch` | integer, optional | Hint for client **N** advance. |
| `bar_screen_slice` | object, optional | Tabs, running strip, overflow (screen §2). |
| `home_screen_slice` | object, optional | Home rows and chrome when rebuilt. |
| `run_strip_screen_slice` | object, optional | Active run tab strip. |
| `run_map_layout_slice` | object, present on every tick while a run or scratch tab is visible | Precomputed layout + box contents (WB20); **SVG/HTML** paint inputs only. |
| `compare_flip_screen_slice` | object, optional | One shared map + per-attempt box payloads (screen §5). |
| `profile_flags_slice` | object, optional | When profile flags changed since last tick. |
| `new_ephemeral_watch_keys_to_open_tabs_for` | string[] | New tier‑2 ephemeral keys since client's scratch-discovery watermark, excluding keys in `ephemeral_watch_keys_closed_by_user_this_session` (laptop live watch G). Client adds each key as an open scratch tab and then includes it in `open_watch_tabs` on later ticks. |
| `poll_generation_for_scratch_discovery` | integer | Monotonic generation the client echoes as `last_poll_generation_seen_for_scratch_discovery` on the next tick. |
| `dev_log_service_start_id` | string | Opaque id the dev log service mints once each time it starts; the client echoes it as `last_dev_log_service_start_id_seen`. |

**Watch line row objects** inside `new_dev_log_lines` carry the same field names as tier 1 SQLite / tier 2 buffer rows: `logical_line_id`, `fragment_index`, `fragment_count`, DL9 tree fields (`run`, `call`, `called_by`, `position`, `part`, `where`, `moment`), DL12 `outcome`, `changed_json`, optional `full_data_pointer`, `payload_json`, and **`display_line_number`**.

**GET `/workbench/active_profile` response.** JSON object with snake_case keys the page needs: `which_simulation_profile_is_active`, `whether_scratch_watches_are_allowed`, `which_view_depth_on_whiteboard`, `whether_whiteboard_shows_simulation_start_and_scale_controls`, `how_many_milliseconds_between_whiteboard_polls`, and related CFG booleans from the active `.jsonc` profile.

**Non-poll POST bodies (snake_case).**

| Route | Required fields |
|---|---|
| `/workbench/scratch_delete_bucket` | `ephemeral_watch_key_for_tier_2` |
| `/workbench/run_again` | `thing_name` |
| `/workbench/run_with_edited_input` | `thing_name`, `edited_input_json` |
| `/workbench/attempt_note_read` | `recording_key_for_tier_1` |
| `/workbench/attempt_note_save` | `recording_key_for_tier_1`, `note_plain_text` |
| `/workbench/run_component_story` | `component`, `story_id` |
| WB19 simulation routes (plan 1 stub) | Any body → JSON `{ outcome: not_available_yet, reason_plain_text: … }` until open item 8 |

**HTTP dispatch on the workbench program address (locked behaviour).** Every browser or starter request hits `serve_workbench_program_worker.ts` `fetch(request)`. The Worker reads `request.method` and the **pathname** from `request.url` (the part after the host, for example `/` or `/whiteboard/app.js`). The **full URL** string includes scheme and host; routing uses **method + pathname**, not the address bar alone.

| Order | When method and pathname match | Body | Server calls | Response |
|---|---|---|---|---|
| 1 | `GET` and pathname is `/` or the configured whiteboard **shell** path | None (normal browser navigation sends no body) | Read static **index** HTML from whiteboard assets | `200` `text/html` |
| 2 | `GET` and pathname matches a whiteboard **static asset** (`.css`, `.js`, fonts, icons) | None | Read that file from bound or bundled assets; set matching `Content-Type` | `200` bytes of file |
| 3 | `GET` and pathname is **`/workbench/active_profile`** | None | `expose_active_workbench_profile_to_page` | `200` JSON |
| 4 | `POST` and pathname is **`/workbench/poll_tick`** | Poll request JSON (table above) | `assemble_poll_tick_response_for_browser` | `200` poll response JSON |
| 5 | `POST` on **`/workbench/scratch_delete_bucket`**, **`/workbench/run_again`**, **`/workbench/run_with_edited_input`**, **`/workbench/attempt_note_read`**, **`/workbench/attempt_note_save`**, **`/workbench/run_component_story`** | Action JSON (table above) | Matching modules in `workbench_program/` (`run_component_story_through_private_door.ts` for `/workbench/run_component_story`) | `200` or error JSON |
| 6 | Starter **binding** routes only (not browser) | JSON per GT10 ceremony | Files 4–5, etc. | JSON |
| 7 | Anything else | — | — | `404` |

**POST `/workbench/run_component_story` answer.** JSON with snake_case keys: `thing_name`, `attempt_number_for_thing`, `recording_key`, `outcome` (`finished` or `error`) and `error_message` (present only when `outcome` is `error`). An unknown component or story id opens no attempt: the answer has only `outcome` = `error` and an `error_message` that names the known ids.

**Rejected:** Using `GET` with a body for poll. Using one pathname for both HTML and JSON without `Content-Type` distinction. Browser calling run store or dev log service URLs.

**Whiteboard client files (locked table).** Static shell plus TypeScript listed below. Optional **lazy** dynamic `import()` for map paint modules after first run-tab open (fixed URL or path in bar does not change this).

| File | Product job | Main rules |
|---|---|---|
| `index.html` | One HTML shell: regions for bar, home, run strip, map mount, compare mount. Loads one client bundle entry. | WB1, screen §1 |
| `whiteboard_layout.css` | Shared layout and typography for bar, home, run, compare (greys, borders; screen parts). | WB18, screen §1.6–7 |
| `boot_whiteboard_client_on_first_load.ts` | After bundle runs: resolve DOM mount points; `fetch` active profile once; create empty tab/poll state; start poll loop. | ST5, CFG |
| `hold_open_tabs_and_poll_cursor_state.ts` | In-browser memory: open tabs, tier, keys, **N** per watch tab, RS4b dedupe keys, home freeze, visible screen kind, compare selection; **`ephemeral_watch_keys_closed_by_user_this_session`** set and scratch-discovery watermark for poll (laptop live watch G). | RS4, RS4b, screen §2–5 |
| `run_poll_loop_against_workbench_program.ts` | Timer from profile or default ~500 ms; build poll JSON from state; `POST` poll route; on `200`, hand JSON to applier; on failure, surface reachability copy path. | RS4, ST5 |
| `apply_poll_tick_json_to_screen.ts` | Parse tick JSON; call bar, home, run strip, map, compare renderers only for slices present; when `new_ephemeral_watch_keys_to_open_tabs_for` is non-empty, open scratch tabs for those keys (not in closed set) before applying line slices. | WB20, laptop live watch G |
| `render_top_bar_from_tick_payload.ts` | Paint bar, tabs, running strip, overflow list from server slice. | screen §2 |
| `render_home_rows_from_tick_payload.ts` | Paint home filters, day chrome, rows and tiles from server slice; emit clicks for open attempt, run again, compare choosing. | screen §3 |
| `render_run_strip_from_tick_payload.ts` | Paint run strip under bar on active run tab. | screen §6 |
| `paint_run_map_from_layout_payload.ts` | Paint the call map with **HTML and SVG** elements from precomputed layout and box DTOs only (not Canvas); optional lazy-loaded chunk. | WB20, screen §6–9 |
| `render_compare_flip_from_tick_payload.ts` | Compare tab: one map, flip attempts from server slice. | screen §5 |
| `handle_notes_and_run_again_actions.ts` | Non-poll `fetch` for notes load/save, run again, run with edited input, compare enter; does not mutate **N** directly. | screen §12, §3.42 |
| `send_scratch_tab_close_to_workbench_program.ts` | On scratch tab close: `fetch` delete route; remove tab from state; stop poll branch for that key. | WR11 |
| `handle_walk_and_map_keyboard.ts` | Finished-run next/previous and map pan/zoom/follow keys; updates walk step UI; does not compute layout. | WB4, WB13, screen §6, §10 |

### Module specification — `workbench/whiteboard/`

**`boot_whiteboard_client_on_first_load.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Client entry** (PR2). Rejected: second dev server; importing run store or dev log modules (ST5). |
| Product job | Run once per full page load of the whiteboard shell. |
| Given | Browser has parsed `index.html` and executed the bundle. Workbench program address is the page origin. |
| Call chain | `hold_open_tabs_and_poll_cursor_state.create_empty` → `fetch` profile route → `hold_open_tabs_and_poll_cursor_state.set_profile_flags` → `run_poll_loop_against_workbench_program.start` |
| Does not | Poll before state exists. Paint home without first tick or profile error path. |

**`hold_open_tabs_and_poll_cursor_state.ts`**

| Topic | Rule |
|---|---|
| Pattern | **In-memory client repository** for UI session. Rejected: persisting **N** or line bodies in `localStorage` as source of truth; server fields editable from devtools as authority. |
| Product job | Single source for poll request body and which renderers run after each tick. |
| Given | Profile flags from boot. Tab open/close and navigation events from renderers and handlers. |
| Called by | Boot, poll loop, renderers (user clicks), scratch close, walk keyboard handler. |
| Does not | `fetch` network (callers own HTTP). Layout math (WB20). |

**`run_poll_loop_against_workbench_program.ts`**

| Topic | Rule |
|---|---|
| Product job | Repeat on interval until page unload: read state → `POST` poll route → `apply_poll_tick_json_to_screen`. |
| Given | Active profile poll interval hint when present. |
| Call chain | `hold_open_tabs_and_poll_cursor_state.snapshot_for_poll_request` → `fetch` poll URL → `apply_poll_tick_json_to_screen` |
| Does not | Start tier 1 runs. Delete scratch buckets. |

**`apply_poll_tick_json_to_screen.ts`**

| Topic | Rule |
|---|---|
| Product job | Fan-out tick slices to bar, home, strip, map, compare renderers; update **N** and dedupe sets from new line batches when draw succeeds. |
| Does not | Parse dev log rows into layout. Skip updating **N** when draw failed. |

**`paint_run_map_from_layout_payload.ts`**

| Topic | Rule |
|---|---|
| Product job | Idempotent paint from server layout DTOs: boxes, edges, areas, marks, live highlights when slice says so. Use **HTML and SVG** in the DOM only — not Canvas, not WebGL. |
| Lazy load | May split behind dynamic `import()`; first open of run or compare tab may fetch extra client chunk (PR7 bundle rules). |
| Rejected | Recomputing DL11 positions. Reading line store APIs (ST5). Canvas or chart-library map engines. |

**Whiteboard client runtime (locked).** One in-browser session object lives in `hold_open_tabs_and_poll_cursor_state.ts`. Every other client module either mutates that object, reads a snapshot for poll JSON, or paints the DOM from tick slices. Painters never call `fetch`. Only boot (profile GET), the poll loop (poll POST), action handlers, and scratch close perform HTTP.

**Call graph (client only).**

```text
index.html → app bundle → boot → state.create_empty → profile GET → poll.start
poll loop → state.snapshot → poll POST → apply_tick
apply_tick → render_top_bar | render_home_rows | render_run_strip | paint_run_map | render_compare_flip
apply_tick → state.update_N_and_dedupe (after successful draw)
render_* clicks → state | handle_notes_and_run_again_actions | send_scratch_tab_close
handle_walk_and_map_keyboard → state (walk step index; map chrome only)
```

**Session fields (conceptual).** In-memory only: profile flags; tabs with tier and keys; per-tab poll cursor **N** and RS4b dedupe set; visible screen kind; home freeze; compare selection; **walk_step_index** when walking a finished run. The poll loop maps these to the **Poll request JSON** field names above (`open_watch_tabs`, `walk_ui_state_when_finished_run`, etc.).

**`index.html`**

| Topic | Rule |
|---|---|
| Product job | Shell with mount ids: `whiteboard-bar`, `whiteboard-home`, `whiteboard-run`, `whiteboard-run-strip`, `whiteboard-map`, `whiteboard-compare`, `whiteboard-reachability`. One module script entry. |
| Does not | Embed attempt data or server secrets. |

**`whiteboard_layout.css`**

| Topic | Rule |
|---|---|
| Product job | Greys, borders, patterns per screen parts; `.wb-from-code` versus `.wb-ui-word`; scratch stripe exclusive to tier 2 tabs. |
| Does not | Encode business logic. |

**`render_top_bar_from_tick_payload.ts`**

| Topic | Rule |
|---|---|
| Product job | Patch bar DOM from server bar slice; wire Home, tab select, tab close, running overflow. |
| Called by | `apply_poll_tick_json_to_screen` when tick includes bar slice. |
| Calls | `hold_open_tabs_and_poll_cursor_state` on interaction; `send_scratch_tab_close` for tier 2 ×. |
| Does not | `fetch`. |

**`render_home_rows_from_tick_payload.ts`**

| Topic | Rule |
|---|---|
| Product job | Patch home rows, filters, calendar chrome, tiles from home slice; respect `homeFrozen` (skip when frozen unless tick forces running-thumbnail update). |
| Called by | `apply_poll_tick_json_to_screen` when visible screen needs home and slice present. |
| Calls | `hold_open_tabs_and_poll_cursor_state`; `handle_notes_and_run_again_actions` for Run again. |
| Does not | Layout math; catalog queries. |

**`render_run_strip_from_tick_payload.ts`**

| Topic | Rule |
|---|---|
| Product job | Patch strip for active tier 1 run tab. |
| Called by | `apply_poll_tick_json_to_screen` when run tab active and strip slice present. |
| Calls | `handle_notes_and_run_again_actions` for Notes and Compare with…. |
| Does not | Paint map. |

**`render_compare_flip_from_tick_payload.ts`**

| Topic | Rule |
|---|---|
| Product job | Compare tab flip and mark rendering; delegates map paint to `paint_run_map_from_layout_payload` with attempt-specific box contents. |
| Called by | `apply_poll_tick_json_to_screen` when compare tab active. |
| Does not | Cross-thing diff marks (screen §5.11). |

**`handle_notes_and_run_again_actions.ts`**

| Topic | Rule |
|---|---|
| Product job | Non-poll routes: notes load/save, run again, run with edited input, compare enter from run page. |
| Called by | Renderers on button click. |
| Calls | `fetch` workbench program action routes; may read `hold_open_tabs_and_poll_cursor_state` for keys. |
| Does not | Advance **N** directly. |

**`send_scratch_tab_close_to_workbench_program.ts`**

| Topic | Rule |
|---|---|
| Product job | POST scratch delete route; `hold_open_tabs_and_poll_cursor_state.remove_tab`. |
| Called by | Bar close on tier 2 tab. |
| Does not | Delete tier 1 catalog rows. |

**`handle_walk_and_map_keyboard.ts`**

| Topic | Rule |
|---|---|
| Product job | Keyboard and map tool events for walk (finished run) and pan/zoom/follow; updates walk step index in state. |
| Called by | Document listeners registered from boot or strip. |
| Does not | Compute layout; run while live strip hides walk controls. |

**Open inside `workbench/whiteboard/`.** Optional golden stopwatch for WB13 in addition to Vitest WB13-a. Deeper `surface` versus `detail_2` on-map copy for simulation profile only if product text grows beyond part 13 and DL10 table (plan 1 needs no extra copy).

## Plan 1 workbench security block (factory six questions)

Answers apply to **workbench plan 1 only**, not Tend product components. Full T-A/T-B suites grow when Situation Registrar exists. `knowledge_base/software_factory_with_coding_agents.md` holds the complete factory security index.

1. **Branches touched (of 17):** 1 (input to whiteboard — edited JSON on run-again; XSS if DOM building is unsafe), 7 (network — same-origin poll and actions only; DL35 binding-only batch path), 8 (Bloom/Bob isolation — gate tests TS; workbench catalog is not multi-tenant product data), 9 (build — Wrangler pipeline, no agent-written secrets in repo), 11 (audit — dev log lines are builder evidence, not customer PII in plan 1 fixtures), 17 (builder UI — workbench is operator tooling).
2. **Actors and data:** Builder browser → workbench program Worker → bindings → run store / dev log service / catalog DO. Tend product code never talks to the page. Watched Workers push batches; page never appends (ST5, RS3).
3. **Cross-shop failure (plan 1):** TS4 Bloom must not read Bob's store. Unrelated to whiteboard poll; gate enforces simulated business modules.
4. **AI as attacker (plan 1 scope):** No product AI in plan 1. Risk is **implementing agent** weakening ST5 or minting keys in the page — rejected by WB10, GT5, WR3.
5. **Kill switch:** CFG profile off; `whether_all_moment_kinds_are_recorded` off (DL8); stop dev log service; disable scratch (WR8). Simulation WB19 Stop — behaviour open item 8.
6. **New outward reach:** Workbench must not add public Internet batch URLs (DL35), browser run-store access, or Playwright (forbidden).

**Controls locked in this plan:** ST5 facade; catalog and run-store DO doors binding-only; tier 2 scratch delete on tab close; reachability copy when bindings fail (screen §3.41); forbidden imports in ST table; shape validation on dev log batches at service door.

## Structure at the repository root (Project-X, beside `workbench/`)

| Folder | Product job | Main rules |
|---|---|---|
| `simulated_businesses/bloom/` | Bloom simulated shop: own storage and business context APIs. | TS, ST2 |
| `simulated_businesses/bob/` | Bob simulated shop: own storage and business context APIs. | TS, ST2 |
| Each Tend component folder (for example `situation_registrar/`) | Tend product code; when watched, own `wrangler.toml` (`main` names the entry), `workbench.toml`; own `tests/gate/` and `tests/stories/` when that component has checks. A new program's `workbench.toml` starts with `component_name` and `ignore_folders = ["tests"]`. | ST6, WB10, PR9–PR11, PR8b |

**Rejected for this plan.**
- Top-level `workbench/ephemeral_scratch_buffer/`.
- Top-level `backend/`, `frontend/`, `src/`, or `lib/` under `workbench/`.
- A top-level repository `tests/` folder (ST2).
- Bloom, Bob, or simulated businesses inside the workbench package tree (PR13, ST2).
- A workbench-only CLI product separate from Wrangler (PR5, PR12).
- The page opening the run store or tier 2 buffer directly.

**Open inside structure.** What a pre-Registrar stub Worker is called and where it lives. Whether that stub is a module under `workbench/tests/gate/`, under `starters/`, or a small practice entry beside the gate manifest, is not locked yet.

---

## Tests the conversation holds

These are all the tests the conversation wrote. The test IDs were given when this file was written, because the conversation gave none. "Exact yet?" says whether the expected result is a value a machine can compare.

| Test ID | Checks | Given | When | Then | Exact yet? |
|---|---|---|---|---|---|
| RS4-a | RS4, allowed | The run store holds line 1 `went in`, line 2 `changed`, line 3 `came out` | The page asks what comes after number 1 | Exactly line 2, then line 3 | Yes |
| RS4-b | RS4, edge | The same three lines | The page asks what comes after number 3, the last line | Not written. Swaraj's own exercise | No |
| CL3-a | CL3, forbidden | `business_calendar_clock_for_priya` is Thursday 09:00. `wait_timer_clock_for_same_situation` is Thursday 08:00 | Only the first clock is advanced to Thursday 10:00 | The second clock still reads Thursday 08:00 | Yes |
| CL3-b | CL3 and CL4 | As CL3-a, with one follow-up tied to the first clock | The first clock is advanced to 10:00, and the alarms tied to it are fired | That follow-up fires once. Nothing tied only to the second clock fires | Needs the names of the things that fire |
| CL2-a | CL2, allowed | The clock is Thursday 09:59. A follow-up is scheduled for 10:00 | The clock is advanced to Thursday 10:00, and the alarm is fired by the test helper | The clock reports 10:00, and the alarm handler ran once, on a stub Worker | Needs the clock's name and a date |
| CL6-a | CL6, forbidden | `business_calendar_clock_for_priya` is Thursday 10:00. No story flag | The clock is moved to Thursday 09:00 | Refused | Needs the exact words |
| CL6-b | CL6, allowed | The same, with a story ID that the plan lists as allowing backward time on that clock | The same step | Accepted, and the result matches the story | No such story is named |
| TS4-a | TS4, forbidden | Bloom and Bob are loaded. Bob has record `B-1`, only in Bob's store | Test code acting as Bloom asks for `B-1` | **Refused** with product refusal (`outcome: refused`). Nothing of Bob's is in the response | Yes |
| DL1-a | DL1, allowed | Logging is on | A made-up call is logged | Its lines are in the run store with the right fields | Needs the field values |
| DL4-a | DL4, something downstream failing | Gate Vitest pool uses a minimal watched stub Worker: development-shaped profile, logging on, `env.DEV_LOG_SERVICE` bound. **Healthy case:** service accepts batches (or a test double that simulates accept). **Down case:** the same binding rejects every batch POST (simulated outage). Stub **business** handler returns HTTP **200** with body exactly `{"outcome":"ok","gate_probe":"dl4_logging_must_not_change_http_answer"}` (JSON, no extra whitespace). | One `GET` (or plan-defined method) hits the wrapped stub; the request path produces at least one dev log batch attempt | **Status 200.** Response body byte-identical to the healthy case body above (same JSON string). Measured healthy status on 9 November: 200 | Yes |
| DL8-a | DL8 | A reference consumer Worker is built **production-shaped** (`whether_instrumentation_runs` false and/or `WRANGLER_COMMAND` deploy per DL31; minify on) | Gate script reads the emitted bundle file as UTF-8 text | None of these substrings appear: `record_dev_log_moment`, `push_dev_log_batch_to_dev_log_service`, `hold_dev_log_lines_until_send`, `apply_dev_log_depth_and_stage_gate`, `record_semantic_dev_log_line` | Yes |
| DL11-a | DL11, allowed | A child call ends before its parent, so the child's lines arrive first | The run store is read in display order | The order matches the tree from `called_by` and `position`, not arrival | Needs named lines |
| RS3-a | RS3, forbidden | A component's code. In this plan, sample code | The scan reads its imports | No import of the run store | Yes, once the sample exists |
| RS6-a | RS6 | One run | 300 lines are sent | 300 are stored, with no duplicates | Yes |
| WB10-a | WB10, forbidden | The run store cannot be reached | The same request is sent as when the store is healthy | The same status and body. No waiting on the store | Needs the status and body |
| WB13-a | WB13, edge | A finished run with many walk steps | Client apply path runs once (Vitest, no browser) | Wall time from handler entry to DOM patch complete ≤ 100 ms | Yes (threshold in test) |
| CFG2-a | CFG2 and WB19 | The quiet laptop profile, then the full simulation profile | The whiteboard is opened under each | Hidden under the first, shown under the second | Yes |
| ST5-a | ST5, forbidden | Whiteboard client modules under `workbench/whiteboard/` | Gate scans imports and HTTP call sites | No import of run-store, log-service, or scratch-buffer paths. Poll, profile, and action requests use only workbench program relative routes (`/workbench/…`) | Yes |
| SD4-a | DL6 on the deploy | The deployed simulation | A batch is sent with `ctx.waitUntil`; and one without | With: the lines are in the run store. Without: the conversation says it "must fail review" | The second half is not a machine check yet |

**How RS4-a was judged.** It was checked against three broken versions of the code. "Some lines came back" passed all three. Only the exact answer caught every one.

---

## The sweep: what the plan forgot, and what was ruled

| Gap | Ruling in the conversation |
|---|---|
| The same dev log batch arrives twice | No duplicate lines in the run store (RS6). How a repeat is recognised is Open 6 |
| An empty batch | "Refused or no-op"; it must not crash. Not picked (Open 5) |
| A clock is not set in the Given | The test fails at set-up, at once |
| Two timers fire at the same instant on one clock | The order is locked "when first story needs it" (Open 10) |
| A test loads Bloom without Bob | TS1 fails the gate |
| The profile's file is missing | The workbench refuses to start, with a plain error that names `which_simulation_profile_is_active` |
| A line over 2 MB | Split across rows (DL15) |
| WB19 under the quiet profile | Hidden. Shown under the full profile (CFG2) |
| A backward step on the wrong clock; a story allows clock A but the test moves clock B; two stories conflict | Each backward case cites one story ID in its locked Given (CL6) |
| The dev log service goes down in the middle of a run | Named. No rule or test written |
| 1,200 lines in one batch | Named. Measured on 9 November: the call took 7,536 ms, and all lines were stored. No rule written |
| Cloudflare's limit on calls to internal services, 1,000 on the free plan and 10,000 by default on the paid plan | Named. No rule written |
| A test picks the business from a header or the request body | Named. No rule written |
| The same ID exists in both businesses | Named. No rule written |
| The same instant set twice on one clock | Named. No rule written |
| Time zones: the Given states the zone, such as IST | Named. No rule written |

---

## What this plan will not do

Build nothing that no rule asks for.

1. GitHub Actions, or any gate on a build server. The gate is local.
2. A settings page inside the workbench.
3. A WebSocket or server-sent events to the whiteboard. Polling only.
4. Vite, or any server that reloads the page by itself.
5. Playwright, or any automated browser test.
6. Reading the terminal's output, or a file made from it, as the developer's view.
7. Cloudflare's tail collector for the whiteboard.
8. The whiteboard in beta or production. The dashboard for those is the workbench's plan 2.
9. Sign-in, onboarding or access control on the bench.
10. A component's code calling the run store directly (RS3).
11. The Situation Registrar's business logic, or proof of its stories end to end.
12. Measuring load, or anything at the scale of the Registrar's full replay (its plan 7).

---

## The screens: what they do

The workbench has two screens: the home screen and the run page. This section says what is on each one, what every mark means, how it moves, and what the page and the workbench's program each do.

**Two words used here.** **The page** is what runs in the browser. **The workbench's program** is what runs behind it and answers the page.

**Pictures.** Scrappy pages that show these screens are in `screen_tries/`, beside this file. Part 14 says which page, and which part of it, shows what. The words in this section are the rule. Where a page differs from them, the words win.

### 1. Rules that hold on every screen

1. Nothing is drawn beforehand. A thing appears on a screen only after a record of it has arrived. A class or a function that has not been called is not on the screen.
2. Names and data are shown exactly as they are in the code and in the records. Nothing is renamed, summarised or reworded. The only change allowed is where a line breaks.
3. The page does the least work. It asks the workbench's program, and it shows the answer. The program does all the working out: it groups runs into rows, numbers attempts, counts, decides where every box goes, and draws every tiny picture.
4. The page asks the program for what has changed about twice a second. Nobody reloads a page to see something new.
5. Nothing jumps. What is already on the screen does not move or change place by itself. The one exception is in part 7, point 26. Folding (part 9) moves boxes only when the user clicks.
6. Every state is shown by a word, together with a border style or a pattern. No state is shown by colour alone. The screens must read correctly in greys.
7. Everything that comes from the code or the records is set in a fixed-width typeface: class names, function names, file names and data. Words that the workbench itself says are set in the ordinary typeface.
8. The screens are made for a wide laptop screen. There is no layout for a phone.
9. There is no settings page.

### 2. The bar on top of every page

The same bar is at the top of the home screen, of every run page, and of the compare tab.

**What is in it, from left to right.**

1. The home button. It reads "⌂ Home". It always opens the home screen.
2. The tabs that were opened. Each run page that is opened becomes one tab, and so does each compare tab and each scratch watch.
3. Pushed to the far right edge: what is running now. First a count, then one tab for each running tier 1 run, at most three.

**An opened tab.**

4. It shows the name of the thing in bold, then "attempt" and the attempt number in a lighter tone, then a "×" that closes it. A compare tab shows "compare" and how many attempts, such as "3 attempts". The "×" is a target about 20 by 20 pixels and darkens when the pointer rests on it.
5. The tab being looked at has a lighter fill than the others, and a heavy dark line along its top edge.
6. An opened tab never moves and never closes by itself. A run that was being watched keeps its tab after it finishes.
7. The opened tabs are still there after the page is reloaded.
8. Each tier 1 run page has its own address, so the browser's back button and bookmarks work. A tier 2 scratch watch page has its own address keyed by the ephemeral watch key.

**Scratch watch tabs.**

9. A tier 2 scratch watch opens as a tab in the bar by itself. The whole tab is filled with thin diagonal grey stripes, and it stays striped when it is the tab being looked at. No other tab or mark on any screen uses that pattern. The tab reads `scratch` in the ordinary typeface on a light backing, then the command or trigger text in fixed-width type when the workbench knows it, otherwise the words `unknown trigger`. The tab does not show the word `attempt` or an attempt number.
10. A scratch watch tab may be open at the same time as tier 1 tabs. It stays open after the request it watched has finished. Closing a scratch watch tab deletes its ephemeral watch key and its in-memory lines. The home screen rows do not change when a scratch tab opens or closes.

**What is running now.**

11. The count reads, for example, "2 running". It counts only tier 1 watched recordings that have not yet received a `run ended` line. Scratch watches are never counted and never appear in this group. When nothing is running it reads "nothing running", in a lighter tone.
12. A running tier 1 tab has a dashed border. It shows the word "running" in a small filled label, then the name of the thing in bold, then, in a lighter tone, the attempt number, how long it has been running, and how it was started when that is known. For example: "attempt 6 · 0:04 · from a terminal".
13. At most three running tabs are shown. When more tier 1 runs are running, a button "+N more ▾" follows them, where N is how many are not shown. Clicking it opens a list under the button, one row per run not shown, with the same words as a running tab. Clicking a row opens that run.
14. A running tab appears by itself when a run starts. Nothing else on the screen moves when a run starts.
15. Clicking a running tab opens that run as an opened tab, on the left.
16. When a tier 1 run receives a `run ended` line, its running tab disappears and the count drops.

**How a tier 1 run ends.**

17. For tier 1 only, the workbench learns that an attempt has ended only from a `run ended` line (DL18). It never watches the terminal.
18. For tier 1, the strip and the running tab use the `outcome` on that line: `finished`, `error`, or `stopped`. When `outcome` is `error`, the error message from the line is shown.
19. For tier 1, when no `run ended` line has come, the workbench never guesses. The run's tab keeps its place and says how long ago the last record arrived, for example "last record 45 s ago".

**How a tier 2 scratch watch ends.**

20. Tier 2 does not use `run ended`. Watching ends when the user closes the scratch tab. The workbench program deletes the ephemeral buffer and stops polling it (WR11). Closing the tab does not change home rows.

### 3. The home screen

The home screen shows what ran on one day, and it is where a thing is started again. It is not where a run is watched.

**The line above the rows.**

1. On the left it says which rows are showing. There are four choices, written side by side: "what ran today", "all stories", "other tests" and "files". The one in use is bold and dark. The others are lighter. On a day that is not today, the first choice reads "what ran this day".
2. On the right are the day controls, in this order: a button "‹" for one day back; the day being shown, written out in words in large bold type, such as "Tuesday 10 November 2026"; a button "›" for one day forward; and a button "calendar ▾".
3. When the day being shown is today, the words "· today" follow the date, and the "›" button is faint and does nothing.
4. When the day being shown is not today, two things sit just before the day controls: the words "This is not today." in a small filled label, and a button "Back to today".
5. The home screen opens on today.

**The calendar.**

6. Clicking "calendar ▾" opens the calendar under that button, with its right edge at the right edge of the screen. While it is open, the button is filled dark. The calendar lies over the right-hand end of the rows, so it never covers the newest attempts.
7. The calendar is a white card with a dark border, rounded corners and a deep shadow. It shows one month. Its top line holds "‹", the month and year in bold, such as "November 2026", and "›".
8. Under that is a grid of seven columns, Monday to Sunday, with the short names of the days above it.
9. Each day shows its number. A day that had runs also shows, in small type under the number, how many, such as "17 runs".
10. A day that had runs is in a box with a light fill, and its number is bold. It can be picked.
11. A day that had no runs is faint, has no box, and cannot be picked. A day that has not come yet looks the same.
12. The day being shown is filled dark, with light type.
13. Today has a heavy dark border, and the word "today" follows its count.
14. A day of the month before or after, shown to fill the grid, is fainter. If it had runs, its box is dashed.
15. Under the grid, one line explains the marks: "A day in a box had runs. A faint day had none and cannot be picked."
16. Picking a day closes the calendar and shows that day.

**A row.**

17. One row is one thing that ran: a story, a small test, or a file. All the runs of that thing on the day being shown sit in its row.
18. The program decides which runs share a row by one test only: the same name is the same thing. A run that nothing names is named by the first function that was entered.
19. Each row is a block with a thin border and rounded corners. The gap between two rows is larger than the gap between two attempts inside a row, so the eye reads each row as one group.
20. The left part of a row has a fixed width of about 220 pixels. From top to bottom it holds:
    - the kind of thing, in small capitals: "STORY", "TEST" or "FILE";
    - its name, large, bold and fixed-width, such as "NEW-13" or "main.ts";
    - its line of plain words, such as "Bloom's code path is handed Bob's situation ID". For a file, this is its path;
    - on one line, a button "Run again", then a count in a lighter tone, such as "3 attempts today · 12 in all". On a day that is not today the count reads "3 attempts this day · 12 in all". "Run again" is quiet: a thin grey border and no fill. It fills dark with light type when the pointer rests on it.
21. The row whose latest attempt is newest is on top.

**An attempt.**

22. The latest attempt of the row sits right beside the left part, as a large tile. The row's older attempts on the day being shown follow it to the right, newest first, as small tiles.
23. The large tile is about 250 pixels wide, with a thin border and rounded corners. From top to bottom it holds:
    - a tiny picture of the path its run took, about 70 pixels high;
    - "attempt" and its number, in bold, with the word for its ending when the run did not finish (point 27), and at the right a small mark "✎ note" when the attempt has a note;
    - one fixed-width line with its start time, its number of calls and how long it took, such as "14:27 · 8 calls · 0.4 s";
    - one lighter line saying how it was started, when that is known: "from a terminal", "from VS Code", "from the workbench" or "by a coding agent". When it is not known, this line is absent.
24. A small tile is about 104 pixels wide. From top to bottom it holds: a tiny picture about 34 pixels high; "attempt" and its number, with the word for its ending when the run did not finish; and its start time in fixed-width type.
25. The tiny picture is the run's map from the run page, made small. Calls are small white rectangles joined by thin lines. A filled dark dot at the left is the input, with a line into the first call. A hollow dot under it is the output, with a line from the first call. The call where an error happened is filled dark. The program draws it from the run's records. Two attempts that took the same path have the same tiny picture.
26. An attempt that is still running has a dashed dark border, and the word "running" in a small filled label beside its number. Its tiny picture shows the calls so far, and it grows. Its line of facts reads, for example, "14:31 · 4 calls so far".
27. An attempt that finished shows no word about its ending. An attempt that ended another way shows one word beside its number, in an outlined label: "error", "stopped", or "no ending record". Its tile has a heavier border.
28. When a row has more than six older attempts on the day, the oldest are gathered into one tile after the small tiles. That tile has a dashed border and a grey fill. It says how many it holds and the times they cover, such as "3 older" and "14:10 to 14:11".
29. Resting the pointer on an attempt gives it a darker border and a soft ring. Clicking it opens its run page as a tab.
30. An attempt number never restarts. The seventh attempt at a story is attempt 7, on whatever day it runs.

**Earlier and later days.**

31. If the thing has a later attempt on another day, a tile sits at the newer end of the row, before the large tile. It has a dashed border and a grey fill. It reads "◂ later attempt", then that attempt's number, then its day, such as "attempt 10" and "Thursday 12 November".
32. If the thing has an earlier attempt on another day, a tile of the same kind sits at the older end of the row, after the last small tile. It reads "earlier ▸", then the number, then the day.
33. If the thing's first attempt is on the day being shown, the tile at the older end has a dotted border and reads "nothing earlier" and "attempt 1 was the first".
34. Clicking an earlier or a later tile shows that day.

**Which rows are shown.**

35. "what ran today" shows a row for each thing that ran on the day being shown.
36. "all stories" shows a row for every story that has run at least once. A story that has never run has no row. "other tests" shows a row for every small test. "files" shows a row for every file that has run at least once, from anywhere.
37. A "Run again" button that cannot run is never shown.

**Staying current.**

38. While the home screen is open, its rows do not move or change by themselves.
39. When new attempts exist that the rows do not show, a quiet line above the rows says so, such as "2 new attempts, show them". Clicking it brings the rows up to date. The rows are also brought up to date each time the home screen is returned to from another tab.
40. On a day with no runs, the screen says in one sentence that nothing ran, and names the last day that had runs.
41. If the dev log service cannot be reached, the screen says that. It never shows an empty screen that could be read as "nothing ran".

**Starting a thing again, and keeping runs.**

42. Clicking "Run again" tells the program to start that thing. The new run then appears as every tier 1 run does: as a running tab in the bar, and as a new attempt in its row.
43. Finished tier 1 attempts are kept forever. There is no way to delete a tier 1 attempt from the home screen. Tier 2 scratch watches never appear on home rows and are not counted in attempt totals such as "12 in all".
44. Gate test rows use the test id from the plan manifest as the thing name (WR4). One gate test execution is one attempt on that row.

### 4. Choosing attempts to compare

Comparing tier 1 runs always uses distinct attempts. Each selected attempt has its own attempt number and its own recording key. The workbench loads each attempt's lines from its run store object. Re-running the same story creates another attempt on that story's home row; compare selects two or more of those attempts. Tier 2 scratch compare uses multiple scratch tabs and ephemeral watch keys (WR11), not attempt numbers.

1. Comparing is hidden until it is asked for. It is started in two ways: by right-clicking an attempt on the home screen, or by the button "Compare with…" on a run page.
2. Right-clicking an attempt on the home screen opens a small menu with one item: "Compare with others…".
3. Choosing that item puts the home screen into choosing. The home screen stays exactly as it is, with three additions:
   - a heavy dark border runs round the whole screen;
   - at the top of the border, in the middle, a small dark flag reads "Choosing attempts to compare";
   - at the bottom of the border, in the middle, a dark bar holds, from left to right: the count in bold, such as "3 attempts selected"; a button "Compare", filled light so that it is the strongest thing in the bar; a button "Cancel"; and the words "Click an attempt to select it. Esc also cancels."
4. Clicking "Compare with…" on a run page opens the home screen on the day of that attempt, in choosing.
5. While choosing, every attempt shows a round mark in its top right corner. An empty mark is a white circle with a grey edge. It means not selected.
6. The attempt that was right-clicked, or whose run page had the button, is selected from the start. It holds the number 1.
7. Clicking an attempt selects it. A selected attempt has a heavy dark border and a grey fill. Its round mark is filled dark and holds a number in light type. The number is the order it was picked in: 1 for the first, 2 for the second, and so on.
8. Clicking a selected attempt again unselects it. The attempts picked after it are renumbered, so the numbers always run 1, 2, 3 with no gap.
9. Attempts may be selected from different rows.
10. While choosing, clicking an attempt does not open it. The "Run again" buttons turn faint and do nothing.
11. The "Compare" button is faint and does nothing until at least two attempts are selected.
12. "Cancel", or the Escape key, leaves choosing and selects nothing.
13. "Compare" leaves choosing and opens the compare tab.

### 5. The compare tab

1. The compare tab shows the selected attempts one at a time, on one map, where the run page's map would be. The workbench does not judge them. It shows them, and it marks what differs.
2. Under the bar, one line holds the sentence "Each attempt is compared with the first one you selected."; a key to the three marks, each with a small sample: "the data differs", "called only in this attempt", and "not called in this attempt"; and, at the right, in a small filled label, which attempt is showing, such as "showing attempt 12 · press Space to flip".
3. Attempts of the same thing share one layout. The workbench program matches calls across the attempts by the same caller and the same function, in the order the caller made them, never by call number. A matched call sits in the same place in every attempt. A call that an attempt did not make keeps its place in that attempt as an empty outline (point 9).
4. The Space key shows the next selected attempt, in the order they were selected, and after the last it shows the first again. The number keys 1 to 9 show that attempt directly. Flipping changes only what the boxes and the input and output nodes show. No box moves, and the map keeps its position and its zoom.
5. The map is moved and zoomed as the run page's map is (part 6).
6. Clicking a box opens a card on the right, placed as a pinned card is (part 11). It holds the call's data for every selected attempt side by side, one column per attempt, in the order selected, one key to a line. A line that differs from the first attempt is bold, on a grey band, with a heavy dark bar at its left. Clicking the input or the output node opens the same kind of card for the input or the output.

**The three marks.**

7. **The data differs.** A line of data that differs from the same line in the first attempt has a heavy dark bar at its left, a grey band behind it, and bold type. In a box, the line shows the part of the value that differs, with "…" before it, and it may wrap onto a second line so that it is never cut off. When the input or the output differs, the line under its node has a heavy dark border with a heavier left edge.
8. **Called only in this attempt.** A call that was made in one attempt and not in the other is a box with a heavy dark border and a fill of thin slanted stripes. At the right of its first line, a small filled label reads "only in this attempt".
9. **Not called in this attempt.** In the attempt where that call was not made, an empty outline sits in the place the box would have had. The outline is dotted and has no fill. It holds the function's name in a lighter tone, and under it, in slanted type, "not called in this attempt". No arrow leads to it.
10. The marks are shown in the first attempt as well as in the others, so both sides of a difference are marked.
11. Marks are shown only between attempts of the same thing. Attempts of different things, a scratch watch beside a story included, are shown with nothing marked, and each is shown in its own layout when it is flipped to.

### 6. The run page: what is on it

The run page shows one attempt.

**The strip.** Under the bar is a strip. From left to right it holds:

1. The state of the run, as one word in a small label. A running run has "running" in a dark filled label. A finished run has "finished" in a light grey label with dark type. A run that ended another way has "error", "stopped" or "no ending record".
2. Which thing this is: "Story", "Test" or "File" in bold, then its name, then its line of plain words.
3. The attempt number, with a button "◂" before it for the previous attempt of the same thing, and a button "▸" after it for the next. A button with nowhere to go is faint and does nothing. These buttons change the attempt shown in this same tab.
4. For a finished run, the walking controls of part 10. While a run is live they are not shown.
5. For a running run, how long ago the last record came, in the same words as the tab, for example "last record 45 s ago".
6. On the far right, two buttons: "Notes" and "Compare with…".

**The map.**

7. Under the strip, the map fills the rest of the screen, edge to edge. There are no side columns. The input and the output are round nodes on the map (part 7, points 27 to 31).
8. A finished run's page opens showing the whole run, scaled to fit the screen.
9. When a finished run is opened, three seconds are enough to see its real input, its real final output, and the path between them. The input and output are read from the one-line previews under their nodes. The run page never shows a large "passed" or "failed" headline.

**Moving around the map.**

10. Two fingers on a trackpad slide the map in any direction. A mouse slides it by dragging the empty background, and Shift with the mouse wheel slides it sideways.
11. A pinch zooms the map only, around the point under the fingers. The bar, the strip and the cards keep their size. The page catches the pinch, so the browser never zooms the whole page. Ctrl with the mouse wheel does the same as a pinch.
12. At the top left of the map, a small group of tools holds: "whole run", "−", the zoom in percent, "+", and in words what the zoom shows. The keys "+" and "−" zoom, and "0" shows the whole run. Double-clicking a box zooms to it.
13. The map has three zoom levels. Below 45%, it shows names only: each box shows its number and its function name in large type, and the names of the parts grow so that they stay readable. From 45% to 80%, it shows names and tags: the class name, the function name, and the labels "error" and "refused". From 80%, it shows names and data: the box's moments, as in part 7. A box keeps one size on the map at every zoom; only what it shows inside changes.
14. The arrows keep the same thickness on the screen at every zoom.
15. At the bottom left of the map sits the whole run, small: its areas and boxes, and a rectangle with a dark edge for the part the screen shows now. Clicking or dragging in it moves the map there. While walking, the box of the current step is filled dark in it.
16. The map's background has a faint grid of dots, which shows the map moving while it slides.
17. A sideways swipe that reaches the edge of the map never makes the browser go back a page.

### 7. The run page: the picture

**A box.**

1. A box is one call of one function. A function that is called twice gives two boxes.
2. A box is a white rectangle with a thin dark border and slightly rounded corners.
3. Its first line holds its number, in a small dark filled label with light type, then the name of its class in small, lighter, fixed-width type. The number is the order in which the call went in. The first call of the run is 1.
4. Its second line holds the name of its function, in bold fixed-width type. A name too long for the box wraps onto the next line. It is never cut off.
5. Under a thin rule come its moments, one to a line. Each line starts with a small lighter label and continues with the data in fixed-width type:
   - "went in": the data the call was given;
   - "changed": what the call saved, written as the field, what it was, an arrow, and what it became, such as `businesses_loaded: [] → ["bloom","bob"]`. This line is present only when the call saved a change;
   - "came out": the data the call gave back.
6. In a box, each moment takes one line. Data too long for the line is cut at its end with "…". The whole of it is in the card of part 11.

**A line.**

7. A line joins the box of a call to the box of a call it made. It means "this call made that call".
8. A line leaves the middle of the right edge of the caller's box. All the lines of one caller leave from that same point.
9. A line arrives at the left edge of the box of the call that was made, at the height of that box's function name.
10. When the two ends are at the same height, the line is straight. Otherwise it is a smooth curve that leaves level, bends, and arrives level.
11. Where the line arrives, a small solid arrowhead points into the box of the call that was made. The arrow says which way the call went. The data goes in along the line, and the answer comes back along the same line. No second line is drawn for the answer.
12. An ordinary line is thin and mid grey, and so is its arrowhead.
13. A call that crosses from one part of the code into another has a thick dark line, a larger dark arrowhead, and a box with a heavier border. Beside the line, words say what was crossed, such as "this call crosses from the workbench into Tend".

**An area.**

14. An area is one part of the code. It is a rounded rectangle drawn behind the boxes of the calls made inside that part, with a small margin round them.
15. At its top left, an area holds the name of its part in bold, then, in a lighter tone, what kind of part it is.
16. A part that belongs to the workbench has a dashed edge and a light fill, and reads "workbench machinery, not Tend". A part that is a component of Tend has a solid edge and a slightly darker fill, and reads "a component of Tend".
17. Calls of the same part that sit next to each other share one area. When a run leaves a part and later enters it again, that part gets a second area with the same name.
18. The dev log service and the run store are never drawn, neither as boxes nor as areas.

**Where a box goes.**

19. The first call of the run sits in the first column, at the top.
20. A call sits one column to the right of the call that made it. So left to right is who called whom.
21. The first call a caller makes sits level with the caller. Each later call of that caller sits below everything the earlier ones drew. So top to bottom is the order.
22. Rows are spaced so that boxes never touch. There is extra room above the first box of an area, for the area's name.
23. The map may be larger than the screen in any direction. It is moved and zoomed as part 6 says.
24. A box's place depends only on which call made it, and on the order in which that caller made its calls. It never depends on which record arrived first. So the same path always gives the same picture.
25. A run keeps its arrangement for good. A finished run looks exactly as it did when its last call came out. It is never tidied or re-centred.
26. When calls happen one after another, no box that is drawn ever moves. When two calls of one caller run at the same time, and the upper one needs more room, the lower one and everything it drew slide down smoothly to make room. This is the only time anything in the picture moves by itself.

**The input and the output.**

27. The input is a round node, about 64 pixels across, filled dark, with the word "input" in light type. It sits to the left of the first call. A heavy dark arrow joins it to the first call and arrives at the first call's function name.
28. The output is a round node of the same size, white with a heavy dark edge, with the word "output". It sits under the input. A heavy dark arrow leaves the lower left of the first call and arrives at the output node.
29. Under each node, one fixed-width line shows its data on one line, cut at its end with "…". When the map is zoomed out to names only, these lines are hidden and the nodes grow so they stay easy to see.
30. Until the first call has come out, the output node and its arrow are faint. Its line reads "nothing yet: call 1 has not come out" while a run is live, and "not yet, at this step" while walking.
31. Resting the pointer on a node for about a third of a second opens a card beside it with the whole of its data, as for a box (part 11). Clicking the node pins that card. The input's pinned card is where the input is changed (part 12).

### 8. The run page while a run is live

**How things appear.**

1. A box appears at the moment the record of its call going in is shown. It fades in over about a third of a second.
2. The line to a box fades in over about half a second, and is complete at the moment the box appears.
3. An area fades in over about half a second, together with the first call made inside it. When another call is about to appear inside it, the area grows to hold that call, over about a third of a second, just before the call appears.
4. A box is held back until the box of the call that made it is on the screen. Records can arrive out of order, and a box never appears with no line leading to it.

**The two highlights.** A call is alive from the moment it goes in until the moment it comes out. While it is alive, its box carries one of two highlights.

5. **Working now.** The call is running its own code. A ring is drawn round the box, a little outside its border. The ring is solid, dark and thick, and it breathes: a soft glow round it swells for a little under a second, fades for a little under a second, and repeats. Where the call's answer will be, the box says "working now…" in slanted type.
6. **Waiting.** The call has made another call and is waiting for it. The ring is dashed, thinner, lighter, and still. Where the answer will be, the box says "waiting for a call it made…" in slanted, lighter type.
7. A call goes from working to waiting each time it makes a call, and back to working each time that call comes out.
8. In a run where calls happen one after another, exactly one box is working at any moment. Every call above it, back to the first, is waiting.
9. The line to a call is drawn heavy and dark for as long as that call is alive. When the call comes out, the line returns to its ordinary weight.
10. When a call comes out, its ring disappears at once, and its answer appears in place of the words. If the call saved a change, its "changed" line appears at the moment the change was saved.

**The rest of the screen while the run is live.**

11. The input node appears together with the first call.
12. Until the first call comes out, the output node is faint, as part 7, point 30 says. When the first call comes out, its line shows the output.
13. When the run finishes, the word "running" in the strip becomes "finished", the run's tab leaves the running group of the bar, and the walking controls appear.
14. The map follows the call that is working: it glides, over about a quarter of a second, to keep that call's box on the screen. When the map is slid or zoomed by hand, following stops, and a button "follow the run (F)" appears at the bottom middle of the map. Clicking it, or pressing F, starts the following again.

### 9. Calls that end badly, folded calls, and piles

**Calls that end badly.**

1. A call that ended with an error shows the word "error" and the error's message, where its answer would be.
2. A call that refused on purpose shows the word "refused" and the rule it refused by. A refusal is not shown as an error.
3. A call that had no answer by the time the run ended shows "never came out".

**Folding.**

4. Every call is drawn unless it is folded away by hand. Nothing is left out to save room.
5. A box that made calls has a small flag inside its top right corner. While the calls it made are shown, the flag reads "−". Resting the pointer on it says "Fold away the calls it made".
6. Clicking "−" folds the box. The boxes of the calls it made, and everything they drew, leave the map, and the boxes below slide up smoothly, over about a third of a second, to close the gap. The flag then reads "+" and how many calls are inside, such as "+6", in light type on a dark fill. Resting the pointer on it says "Open the calls it made".
7. Clicking "+6" brings the calls back. The boxes below slide down smoothly to make room, and the flag reads "−" again.

**A pile.**

8. When one caller calls the same function more than 5 times in a row, those calls are drawn as one box, called a pile.
9. A pile looks like a pile of cards: behind the box, two more edges show, each shifted a little down and to the right.
10. A pile's number label holds the range of the calls' numbers, such as "3 to 14". It shows the class and the function once. In place of the moments it reads, in bold, how many times, such as "called 12 times in a row", and then an underlined mark: "▸ open to see each one".
11. Clicking that mark draws each call as its own box.

### 10. Walking a finished run

1. A finished run opens complete, at its last step, with every box drawn and nothing faint.
2. A step is one record: a call going in, a change being saved, or a call coming out. A run with 23 calls and one saved change has 47 steps.
3. The walking controls sit together in the strip, inside one outline, so that they are the strongest thing in the strip. From left to right: a button "◂ previous"; a counter in bold, such as "step 42 of 47"; a button "next ▸"; and a button "to the end ▸▸". The counter always says **step**, never **line** or poll **N** (RS4 **N** is `display_line_number` on the wire only).
4. Beside them, the strip says in words what the step is, such as "Step 42: call 22 went in."
5. "previous" goes back one step, and "next" goes forward one step. The left and right arrow keys do the same. "to the end" goes to the last step and shows the whole run.
6. After a press, the screen shows the new step within a tenth of a second.
7. The map follows the box of the step, as part 8, point 14 says, with the same "follow (F)" button when the map has been moved by hand.

**What the picture shows at a step.** It shows the run as it was at that moment, with nothing removed.

8. The call that the step belongs to has a thick solid dark border and a soft ring round it. This is the working highlight, standing still. At the right of its first line, a small filled label reads "this step". If the call has not come out at this step, its answer reads "has not come out yet, at this step".
9. A call that had gone in and was waiting at this step has a dashed border, and its answer reads "waiting for a call it made, at this step".
10. A call that had come out by this step looks as it does in the finished picture.
11. A call that had not gone in yet at this step is faint, at about a third of its strength, and so is the line to it. It does not vanish, so nothing moves.
12. The line to the call of this step is drawn heavy and dark.
13. If the first call had not come out at this step, the output node is faint as part 7, point 30 says, and its card says "Not yet, at this step." and the step at which the output comes, such as "Call 1 comes out at step 47."

### 11. The card of one call

**Resting the pointer on a box.**

1. When the pointer rests on a box for about a third of a second, a card opens beside the box. A pointer that only passes over a box opens nothing.
2. While the pointer is on a box, the box has a darker border and a soft ring, and it is drawn in front of the other boxes.
3. The card opens to the right of a box that is in the left half of the visible map, and to the left of a box that is in the right half. It is placed level with the box, and it is moved as little as needed to stay on the screen.
4. The card overlaps the edge of its box by a few pixels, so the pointer can move from the box onto the card without the card closing.
5. The card stays open while the pointer is on the box or on the card. It closes about a third of a second after the pointer has left both.
6. The card is white, with a dark border, rounded corners and a deep shadow, so that it reads as lying over the map. It is about 560 pixels wide. If it is taller than about three quarters of the screen, it scrolls inside. Its last line says, in slanted type, "Click the box to pin this card."

**What the card holds, from top to bottom.**

7. The call's full name, class and function joined by a dot, in bold fixed-width type, such as `SituationRegistrar.read_one_situation`.
8. One lighter line with the file the function is in, the lines it takes up, and which call made it. For example: "situation_registrar/SituationRegistrar.ts · lines 12 to 23 · call 4, called by call 1". For the first call it ends "call 1, started the run".
9. The data, in blocks side by side under small headings in capitals: "WENT IN", then "CHANGED" when the call saved a change, then "CAME OUT". Each block shows the whole of its data, with one key to a line. A change is written as the field, then "from" and what it was, then "to" and what it became.
10. Under the heading "THE CODE OF THIS FUNCTION", the code of the function, in fixed-width type. Each line has its line number at its left, in a lighter tone.
11. A line of code that did something in this run has a grey band behind it, and bold words at its end saying what it did: "◂ calls 5" on the line that made call 5; "◂ came out" on the line the answer left from; "◂ changed businesses_loaded" on the line that saved a change. One line can say more than one thing, such as "◂ calls 8, and came out".
12. The code is the code as it was when this attempt ran. If only the code as it is now can be shown, the card says that the file has changed since this attempt.
13. A call to an AI model has a box marked "AI". Its card holds what the model was given, what it answered, and its reasoning when the model returns one, in place of the code.

**Pinning a card.**

14. Clicking a box pins its card.
15. A pinned card sits over the right side of the map, about 470 pixels wide, from just under the top of the map to just above its bottom, with a heavy dark border and a deep shadow. When the clicked box lies where the card goes, the map glides so that the box sits in the part of the map the card does not cover.
16. Its top line holds a small filled label "pinned"; for a finished run, a button "go to this step", which goes to the step at which that call went in; and at the far right "× close (Esc)".
17. Under the top line comes everything of points 7 to 12, with the words "the code as it was when attempt 13 ran" after the file and lines, holding the number of the attempt being shown.
18. The box whose card is pinned has a dark outline a little outside its border.
19. Clicking "× close (Esc)", or pressing the Escape key, closes the pinned card.

### 12. Changing the input, and notes

**Changing the input and running again.**

1. Clicking the input node pins its card (part 11). The input in it is already a text box holding the recorded input. There is no "Edit" button.
2. Above the box, one line reads "✎ Type in the box to change the input, then run again with it." The box shows a text cursor. It has a dashed outline while the pointer rests on it, and a soft ring while typing in it.
3. Under the box, from left to right: a button "Run with this input", filled dark when it can be pressed; a button "Undo changes"; and, at the right in a lighter tone, "Ctrl+Enter runs".
4. "Run with this input" is greyed out and does nothing until the text differs from the recorded input and is valid JSON. One line under the buttons always says why, in words: "Nothing changed yet, so there is nothing new to run."; or "Not valid JSON yet, so it cannot run: " followed by the reader's message about where the text is wrong; or "Changed. Running makes attempt 15 of NEW-13 with this input. Attempt 14 stays exactly as it is.", with the real numbers and name.
5. "Undo changes" is greyed out until the text has changed. Clicking it puts the recorded input back.
6. Clicking "Run with this input", or pressing Ctrl+Enter (Cmd+Enter on a Mac) while in the box, starts the thing again with the edited data. This makes the next attempt of the same thing, with the next attempt number. The starting is done by the workbench's program, in the background. The new attempt is shown in the same tab, live, in place of the one that was there.
7. While typing in the box, every key belongs to the text. The arrow keys move the text cursor and do not step through the run. The Escape key leaves the box.
8. The earlier attempt is never changed. It is reached again with the "◂" button beside the attempt number.
9. The output node's card shows the output and cannot be changed.

**Notes.**

10. Clicking "Notes" opens the note of the attempt being shown. There is one note for each attempt. It is plain text, and it is saved with the attempt.
11. On the home screen, an attempt that has a note shows a small mark.

### 13. The simulation controls

These controls exist only under the full simulation profile (WB19). Under the quiet laptop profile none of this part is shown, and nothing else on any screen differs between the two profiles.

1. A strip sits under the bar, on every screen, with a heavy dark line along its bottom.
2. From left to right it holds: the word "SIMULATION" in small capitals; a button "▶ Start", filled dark, which reads "■ Stop" and has no fill while the simulation runs; the word "agents" and three choices side by side, "10", "1,000" and "50,000", the chosen one filled dark; the words "view by" and two choices, "business" and "situation"; and, at the far right, "🔒 address locked · only builders can open it".
3. "view by business" groups what the home screen shows by business, and "view by situation" groups it by situation, so that thousands of runs stay readable.
4. A box of an agent that is about to give a human's input holds a button "✋ step in as a builder" and, in a lighter tone, "you type this answer instead of the agent". Clicking it turns that line into a small filled label "you are stepping in", a text box, and a button "send as" followed by the human the agent plays, such as "send as Bloom's owner".

### 14. Pictures of these screens

The pages are in `screen_tries/`, beside this file. Each is plain HTML, CSS and JavaScript with made-up data, opened straight from the disk. None of it is the product's code. Only the files and the parts named below show these rules. Every other try in that folder, and every other part of a named file, is not the rule. Where a page differs from the words of this section, the words win.

| Page | The part that shows the rule | What it shows |
|---|---|---|
| `try_10_map_round_2.html` with `try_10_map_round_2.css` | The map, its tools, the whole-run overview, the three zoom levels, following, the hover card, the pinned card, walking. Not its side columns for input and output | Parts 6, 7, 10 and 11 |
| `try_11a_input_and_output_as_round_nodes.html` with the parts of `try_11_input_and_output.css` under ".io-node", "11a" and "the input is a text box" | The input and output nodes, and the pinned input card that is edited in place | Part 7, points 27 to 31, and part 12 |
| `try_12_the_bar_three_ways.html` with `try_12_the_bar_three_ways.css` | Version A only, and the striped scratch tab. Versions B and C are not the rule | Part 2 |
| `try_13c_home_latest_attempt_first.html` with `try_13_home_shared.css` and `try_13_home_shared.js` | The rows, the large latest tile, the small older tiles, the tiny pictures with their input and output dots | Part 3, points 17 to 33 |
| `try_14_compare_three_ways.html` with `try_14_compare_three_ways.css` | Mode 3, "one map you flip", its key line, its three marks and its card. Modes 1 and 2 are not the rule | Part 5 |
| `try_15_live_run_on_the_map.html` with `try_15_live_run_on_the_map.css` | The live look: boxes fading in, the breathing ring, nothing drawn before its call. This page has faults; part 8 is the rule | Part 8 |
| `try_16_fold_simulation_controls_and_calendar.html` with `try_16_fold_simulation_controls_and_calendar.css` | Section 1, the right-hand map (the flag reads "−"); section 2, option 2a; section 3, option 3a. All other options on the page are not the rule | Part 9, points 5 to 7; part 13; part 3, points 1 to 16 |

The shared files `try_06_to_09_one_made_up_run.js`, `try_06_to_09_shared_parts.css` and `try_11_input_and_output_shared.js` hold the made-up run, the shared look and the shared input and output content that the pages above load. Colour is not part of any rule. Every page reads in greys.

---

## Laptop live watch with watched Tend consumers

This section locks how the workbench, dev log service, and a watched Tend consumer (first customer: Situation Registrar Bloom write story) behave on the **local** stage when **three separate** `wrangler dev` programs run. Vitest monolith Workers pools **do not** satisfy **You see** for this bar.

### DONE MEANS (authoritative — copy for choreography)

DONE MEANS, with the three separate wrangler dev programs running:

- Story: Swaraj runs the Bloom write story, a new attempt appears on Home, and opening it shows the steps inside the registrar, including the save. Running it again shows the full steps again.
- Curl: Swaraj sends a curl request to the registrar, and a temporary scratch tab opens by itself showing the same steps.

### What Swaraj types (locked)

| Command, from the repository root | What it does | Address |
|---|---|---|
| `npm run workbench-on-laptop` | Starts two separate `wrangler dev` programs: the workbench program and the dev log service. Stopping the command stops both. The launcher is `workbench/scripts/start_workbench_programs_on_laptop.mjs`; if one program fails to start, it stops the other and exits 1. | `http://localhost:8787` and `http://localhost:8788` |
| `npm run registrar-on-laptop` | Starts the Situation Registrar with `wrangler dev`, running the logged copy of its code (B). It replaces `dev:watched-consumer`, which runs the code with no logging. | `http://localhost:8789` |
| `npm run registrar-story` | Runs the Bloom write story live. Another story id may follow `--`. | — |

The three programs may start in any order. The Vitest registrar stories keep running under `npm run registrar-story-checks`; they are not a way to see a story.

**Which runs are kept.**

- A run started by `npm run registrar-story` is a **story**: tier 1, a new attempt on Home, kept.
- A run started by curl, or by a request to one file running under `wrangler dev`, is **temporary**: tier 2, a scratch tab, never on Home.
- A story has a row on Home only after it has run at least once.

**The curl command (locked).** Each use makes a new situation and does the full save:

```bash
N=$(date +%s%N); curl -X POST http://localhost:8789/situation/accept_write -H 'content-type: application/json' -d '{"when":"t1","raw_write":{"shape_version":2,"situation_id":"S-bloom-curl-'$N'","built_on_version":0,"idempotency_key":"idem-bloom-curl-'$N'","written_by":"conversation_manager","change_kind":"arrival_needs_work","causer_person_id":"person-bloom-meera","numbers_first_recorded":[],"why":"new_arrival","partners":{},"payload":{"arrival_reference":"arr-1"}}}'
```

### Three-process laptop topology (locked)

| Process | Worker name | Role |
|---|---|---|
| 1 | `workbench-program` | Whiteboard UI, Home catalog, tier 1 poll reads, story ceremony |
| 2 | `workbench-dev-log-service` | Batch receive, owns the tier 1 run store, tier 2 scratch buckets, scratch-key discovery for poll |
| 3 | `situation-registrar-watched-consumer` | Logged copy of the registrar code, situation Durable Object, `DEV_LOG_SERVICE` append only |

### Mechanism fixes (required, in log-travel order)

**A — Worker flush inside recording and batch scope.** Dev log batches must flush while `run_with_dev_log_batch_buffer` and `run_inside_watched_recording_context` are still active. **Rejected:** flush in an outer `finally` after those scopes have exited (batch and context ALS empty → zero lines sent). `ctx.waitUntil` may still wrap the flush promise, but the flush must read a non-empty buffer and snapshot inside the inner scope.

**B — Development-shaped bundle uses instrumented sources (PR8b, DL31).** Required, not optional. `npm run registrar-on-laptop` runs `wrangler dev .workbench-instrumented/registrar_watched_worker_entry.ts --config wrangler.toml`; `main` in `wrangler.toml` stays `registrar_watched_worker_entry.ts`. The rules for the output tree, its imports and `watch_dir` are in the `write_instrumented_source_tree.ts` module specification. **Rejected:** bundling originals while an instrumented tree exists beside them; symlinks; a build that starts itself again.

**C — Situation Durable Object restores context and flushes its own logs (WR7).** For both story and curl, the registrar Worker entry calls the situation Durable Object through `call_durable_object_with_recording_door`. The exported situation class is wrapped by `wrap_durable_object_class_for_recording_door`. The door restores the recording context and the calling call, runs the product method, and flushes the object's own lines. The save steps are visible on the board. **Rejected:** a wrapper that returns the class unchanged; product code running in the Durable Object without restored context.

**D — One call tree across programs.** Call ids are unique in the whole recording, and the Durable Object's first call hangs under the Worker call that made it (`maintain_call_tree_state_for_run.ts`). A call id is never shown on the screen and never used as the call's number. `build_call_tree_layout_from_dev_log_lines` numbers calls 1, 2, 3 in call-tree order, and that is the number the screen shows. A line that arrives before its caller's line is placed correctly once the caller arrives (WB7).

**E — One tier‑1 run store namespace across processes (locked).** On the laptop with three separate `wrangler dev` programs, `workbench_program/wrangler.toml` binds `RUN_STORE` with `script_name = "workbench-dev-log-service"` (same pattern as simulation: dev log service **owns** the run-store Durable Object class; workbench program reads the same namespace). Unlike simulation, the laptop program keeps its `v1` migration and its class export, so the old local run-store files stay on disk. Tier‑1 appends go to that store; tier‑1 poll reads from that store. **Existing local data:** do not delete or wipe `.wrangler/state` or seed data as part of implementing this rule. Attempt rows already in the Home catalog keep their `recording_key` strings. Lines that were appended only to a **previous** workbench-program-local run-store SQLite file before this binding are **not** migrated automatically; opening those old attempts may show empty or stale maps until Swaraj re-runs those things. New tier‑1 attempts after the binding land in the shared store and poll non-empty when the path is correct. Scratch (tier‑2) lines remain in the dev log service ephemeral buckets, not in run store SQLite.

**F — Workbench program reads scratch via `DEV_LOG_SERVICE` binding.** `workbench_program/wrangler.toml` includes `[[services]]` `DEV_LOG_SERVICE` → `workbench-dev-log-service`. Tier‑2 poll reads use that binding (ST5).

**G — Raw curl opens scratch tab by itself (no weakening).** Flow: registrar curl (product route, not `/health`) → tier‑2 scratch watch → dev log service accepts batch and **reports new ephemeral watch keys** to the workbench program poll path → poll response includes those keys → whiteboard client opens a striped scratch tab **without** Swaraj pasting a hash. **Rejected:** requiring a manual `#/scratch/{key}` for the curl acceptance path. **Rejected:** reopening a scratch tab Swaraj closed (client must remember closed scratch keys for the session and ignore rediscovery for those keys). **`/health` opens no recording:** the consumer calls `wrap_worker_handler_for_watched_run(handler, { paths_never_watched: ["/health"] })`, and the wrap runs those paths with no recording, so no key and no line exist. **Rejected:** asking the dev log service to recognise a health check. Discovery continues after the dev log service restarts, through its start id (poll tables).

**H — A story run, in order.**

1. `npm run registrar-story` sends `POST /workbench/run_component_story` to the workbench program with `{ "component": "situation_registrar", "story_id": "<id>" }` and waits for the answer. The default story id is `bloom_write_story_checks_save_freshness_then_starts_delivery`.
2. The workbench program opens a new tier 1 recording with `begin_tier_1_watched_recording_for_thing`. The thing name is the story id.
3. Inside that recording, it calls the component's private door and waits.
4. The registrar runs the story. The private door returns only when the story body has returned, open work in the registrar Worker is zero, the Durable Object door has answered (so the situation Durable Object's lines have logging accept), and the final flush of the Worker's lines has logging accept.
5. The workbench program calls `end_tier_1_watched_recording_with_outcome`, still inside the recording.
6. The command prints the story name, attempt number and outcome. It exits 0 only when the outcome is `finished`.

Each run uses a **new** `situation_id` and a **new** `idempotency_key`, made by the registrar's story code. The outcome is `finished` only when the product answered `situation_write_save_done`; any other answer, **including `already_saved`**, ends the attempt as `error` with the product's words. "Run again" on the story's Home row starts the same run: `things_the_workbench_can_run_again.ts` lists each component's story ids with the binding of its private door, and `POST /workbench/run_component_story` uses the same list.

If the workbench program is not running, the command says so, names `npm run workbench-on-laptop`, and exits 1. If the registrar is not running, the attempt ends as `error`, and the message names `npm run registrar-on-laptop`.

**Rejected:** closing the recording before the registrar is called; opening an attempt and leaving it running when a program is missing; Vitest as a way to run this story.

### Private door for stories — WorkerEntrypoint (locked)

| Topic | Rule |
|---|---|
| Export | `RegistrarStoryEntrypoint`, a named `WorkerEntrypoint` in `situation_registrar/registrar_story_entrypoint_for_workbench.ts`, exported from the Worker entry file. This file holds the story's write body and makes its new ids. It imports no test file |
| Binding | In `workbench_program/wrangler.toml`: `binding = "SITUATION_REGISTRAR_STORIES"`, `service = "situation-registrar-watched-consumer"`, `entrypoint = "RegistrarStoryEntrypoint"` |
| Method | `run_story({ story_id, recording_door_wire })` |
| `recording_door_wire` | Same three fields as the Durable Object door wire. `build_recording_door_wire.ts` in `dev_log_runtime/` builds both: it reads the active recording and calls `reserve_position_for_call_into_another_program()`. `run_component_story_through_private_door.ts` and `call_durable_object_with_recording_door.ts` are its only callers |
| Answer | `{ outcome: "finished" \| "error", error_message?: string, situation_id: string }` |
| What it runs | Restores the recording, then calls the same request handler that a curl request reaches, so a story and a curl show the same steps |
| Drain | `run_story` runs the same drain as `wrap_worker_handler_for_watched_run` (`this.ctx.waitUntil`) and answers after the final flush has logging accept |
| Unknown story id | Answers `error` and names the known ids |
| Story content | Lives in the registrar, not in the workbench |
| Production | No beta or production Worker binds this entrypoint |

**Rejected:** `Host`, a header, or a public HTTP body as proof of a tier 1 recording. A public request to the registrar is always tier 2.

### The live check (locked)

`npm run laptop-live-check` starts the three real `wrangler dev` programs, checks the rows below, then stops them. It uses its own ports, its own `--persist-to` folder and its own `WRANGLER_REGISTRY_PATH`, so it never touches Swaraj's running programs or saved runs. It runs no Vitest and puts no component in another component's Worker.

| ID | Do | Exact result |
|---|---|---|
| LW1 | Delete the output tree in a temporary copy of the consumer, start the registrar | It starts. In the bundle Wrangler writes under `.wrangler/tmp/` while it runs, every registrar file named by the bundle is under `.workbench-instrumented/`, and the running program has `record_dev_log_moment` calls in them. |
| LW2 | Run the compile pipeline three times | The file count is the same each time. No folder named `.workbench-instrumented` exists inside the output tree. |
| LW3 | Edit one original source while the registrar runs | Exactly one rebuild, and the running program shows the edit. |
| LW4 | Send the locked curl | The answer is `situation_write_save_done`. The next poll with no open tabs returns exactly one new scratch key. |
| LW5 | Poll again with that key open | Lines include `function_went_in` for `handle_registrar_watched_request`, `accept_situation_write`, and at least one function from each of `write_checks`, `situation_save`, `save_path_freshness` and `notice_delivery`. |
| LW6 | Read the call ids from LW5 | Each call id has exactly one `function_went_in`. Every `called_by` other than `0` is the id of a call in the same recording. `accept_situation_write` is below `handle_registrar_watched_request`. |
| LW7 | `GET /health` on the registrar | No new scratch key. |
| LW8 | Poll with the LW4 key in the closed list; then delete its bucket and poll from generation 0 with an empty closed list | The key is not returned either time. |
| LW9 | Restart the dev log service, send the curl again, poll with the old generation and start id | Exactly one new scratch key. |
| LW10 | Run `npm run registrar-story` twice | Both exit 0. Home holds one row for the story with attempts 1 and 2 and two recording keys. Both attempts have `outcome` `finished` and contain the functions named in LW5. |
| LW11 | Read each LW10 attempt from the run store by `storage_insert_seq` | The line with the highest number is `run ended`. |
| LW12 | Before any story has run | Home has no row for the story. |
| LW13 | Stop the registrar, run `npm run registrar-story` | Exit code 1. The attempt ends as `error` and its message names `npm run registrar-on-laptop`. |
| LW14 | Send the curl with a forged `x-workbench-recording-door` header | The lines are tier 2 under a new scratch key. No Home row appears. |

The live check does not replace **You see**. Swaraj looks at both paths in the browser. Three things are checked in the browser only: the scratch tab opens by itself, a closed scratch tab stays closed while new curls open new tabs, and an already open tab is not opened twice.

### Poll — new scratch keys (locked)

`assemble_poll_tick_response_for_browser` fills `new_ephemeral_watch_keys_to_open_tabs_for` and `poll_generation_for_scratch_discovery` from `fetch_new_ephemeral_scratch_keys_for_poll_from_dev_log_service` → dev log service `list_new_ephemeral_watch_keys_for_poll_since_generation`. The whiteboard client opens tabs for those keys except keys whose tab is already open and keys in `ephemeral_watch_keys_closed_by_user_this_session`. `per_tab_new_watch_lines` still fetches line bodies only for tabs already in `open_watch_tabs` after the client adds the new scratch tab.

For an open scratch tab the poll reads the whole bucket from display number 0 every poll and builds the same map, strip and walk as tier 1. The poll reader for scratch tabs and the tab drawing both belong to step 6 of piece 10.

---

## What the conversation has not locked

The implementing agent must not decide any of these without Swaraj.

1. **Tests for most rules.** The factory gives each rule a family. The test table in this file is incomplete. Every other rule has a check type and no test yet.
2. **Exact values in the tests above** wherever "Exact yet?" is not **Yes**.
3. **Exact refusal copy** for clock backward (CL6), missing profile, clock not set, empty batch, and other refusals where the plan names **refused** but not the sentence. TS4 cross-business wording is locked to **refused** with `outcome: refused` (TS4-a).
4. **Two timers at the same instant on one clock:** which fires first.
5. **Named-clock → Durable Object alarm on real Cloudflare** (SD3). Laptop tests use `runDurableObjectAlarm`; simulation deploy still needs a locked mechanism.
6. **DL11-a gate fixtures** and RS8 **fallback renumber** path tests (append logic is locked; golden line names are not).
7. **Public contracts** for `dev_log_runtime`, `dev_log_call`, clock helpers, Bloom/Bob create-read entrypoints, and story runner: inputs, outputs, side effects, and errors — **except** laptop Bloom registrar path locked above (poll scratch discovery and entrypoint invoke are locked in **Laptop live watch**).
8. **WB19 phase 2:** what Start/Stop do; address lock; builder answer routing; grouping by business and situation. Plan 1 only renders controls and stubs HTTP with **not available yet**.
9. **Story execution target** for Tend components other than the Situation Registrar. The registrar's is locked in **Laptop live watch**.
10. **SD2:** how the gate runs against deployed simulation addresses; which tests carry `requires_simulation`.
11. **Starter binding route path strings** on the workbench program Worker (GT10 only; browser routes are locked).
12. **ULID vs UUID v7** pick for WR10 at first translate.

---

## Stack appendix

Only this section changes if the technology changes.

| Choice | Notes |
|---|---|
| TypeScript for product code; HTML, CSS, and TypeScript for the whiteboard | — |
| Cloudflare Workers and Durable Objects with SQLite; `wrangler dev` on the laptop; real Cloudflare for the simulation | — |
| `tsc` on original sources (PR6, PR8a); Wrangler esbuild for the bundle; custom `[build]` runs bin `run_workbench_compile_pipeline_before_wrangler` (PR8, PR18, DL22, DL31) | — |
| Consumer `workbench.toml` for instrument globs; bench profile files under `workbench/config/` (PR4, PR10) | — |
| No Vite to serve or build pages | — |
| The page polls through the workbench program only (ST5) | — |
| Tier 1 recording context uses `AsyncLocalStorage.run` at starters and Durable Object logging door wrappers | — |
| No Playwright | — |
| Explicit TypeScript guards at HTTP doors; defer shared schema library (Zod) until a gate test needs it | Poll JSON table under `workbench/whiteboard/` |
| Vitest with Cloudflare Workers integration runs gate tests (GT6); Vite package may appear only as Vitest transitive dependency | Vite dev server or Vite build for whiteboard pages (PR2) |
| npm workspaces for the central install (PR3) | — |
| `.jsonc` bench profiles under `workbench/config/profiles/`; active profile via `WORKBENCH_ACTIVE_PROFILE` | — |

### Stack Level 3 (locked choices and rejects)

Criteria: PR2 one address; ST5; WB20 server layout; DL35 binding-only batches; PR6 types before bundle; gate runnable without Playwright; Swaraj reads code.

| Technology | Role in plan 1 | Rejected alternative | Why locked |
|---|---|---|---|
| Cloudflare Workers | HTTP entry (`fetch`) for workbench program, dev log service, watched consumers | Separate Node HTTP servers, Vite dev server for UI | PR2, PR12 |
| Durable Objects + **SQLite** storage backend | Per–recording-key run store; home catalog DO; dev log coordinator per DL32 | KV-only new namespaces; browser SQLite | Cloudflare docs (2025–2026): new DO namespaces use SQLite; plan RS7 schema |
| Service bindings `env.*.fetch(Request)` | Watched → dev log batch; workbench → run store / dev log scratch read-delete | Public `/batch` URLs; CORS to internal DB | DL35, ST5 |
| `wrangler dev` | Local multi-Worker address (facts PR2) | Custom local proxy | Measured plan facts |
| TypeScript + `tsc --noEmit` | Human and agent readable sources; pre-bundle types | Plain JS only | PR6, factory |
| esbuild via Wrangler | Client and Worker bundles | Hand-written JS | PR7 |
| HTML/CSS/vanilla TS modules | Whiteboard shell + poll client | React/Vue/Astro for pages | PR2, WB20, locked whiteboard stack table |
| Vitest + Workers test integration (Vite on disk only as Vitest dependency) | GT6 gate | Playwright UI tests; Vite as page dev server | Forbidden Playwright; PR2 no Vite for pages |
| ULID or UUID v7 (one pick at translate) | WR10 keys | Ad-hoc random strings | WR10 |
| npm workspaces | PR3 monorepo | Separate installs per package | PR3 |

**Cloudflare platform alignment (docs checked 30 November 2026).** Durable Objects declare `storage: "sqlite"` in Wrangler `exports` for new classes. Plan 1 ships **explicit** `wrangler.toml` bindings (ST table). `ctx.exports` auto-bindings (compatibility_date ≥ 2025-11-17) may appear in tests but are not the only door. Wrangler **Previews** isolate DO namespaces per preview when configured. Simulation deploy still requires SD3 alarm evidence on real Cloudflare (open item 5 above).

## Implementation handoff (coding agent)

**Law for product rules, tests, modules, and folders** is this `low_level_spec.md`, not chat history.

**How to implement (methodology, not in this file):** read `implementation_pieces.md` in this folder (§ **Implementation method** and the active **Piece N** §), then `knowledge_base/software_factory_with_coding_agents.md` **Stage 3**, then the Cursor **`/code`** skill (`knowledge_base/skills/implement-spec-piece/SKILL.md`). Do not treat this section as a second copy of Stage 3.

**Must read in full for the active piece:** this `low_level_spec.md`; for piece 8+, section **The screens: what they do** and part **14** mapping to `screen_tries/`.

**Must not read as law:** old handoffs; `try_02`–`try_05` unless part 14 names them; `project_plan_1_conversation.md` over this file; `environments_simulation_and_whiteboard.md` where this spec wins on conflict.

**Open before whole-repo green:** open items **1–3, 4–6, 7–10, 11–12** in **What the conversation has not locked**. **Whiteboard client** may start once root **PR5** scripts exist.

**Continuity when implementing in slices:** read **Poll tick contract** and JSON tables before `workbench/whiteboard/`; read **Wrangler binding names** before any `wrangler.toml`; read **CFG profile files** before `workbench/config/`; read **module specs** for the folder you touch; read **open list** before assuming a gap is yours to invent.

**Suggested invocation (Swaraj):**

```text
/code

Implement workbench spec 01 piece [N] only.

Law: knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md
Pieces: knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md
```

The agent owns implementation planning (patterns, classes, naming from module specs) inside the piece. The agent does not invent product rules, silent test **Then** values, or open-item decisions.

---

## Facts the implementer needs

Measured on the laptop with wrangler 4.157.0 on 5 and 9 November 2026. The test code was deleted. Nothing has run on real Cloudflare.

| Fact | Where it matters |
|---|---|
| The dev log service broken on purpose: the caller answered 200, and the next line was stored. Not running at all: the caller answered 200 to 20 of 20 | DL4 |
| 300 of 300 lines stored, no duplicates, about 6 ms after sending | RS6 |
| One send per line cost about 6 ms each. 100 and 1,200 lines from one call took 683 ms and 7,536 ms | DL5 |
| Sends without `ctx.waitUntil`: 50 of 50 stored on the laptop. Cloudflare's docs say unfinished work may be cancelled after the response | DL6 |
| 300 switched-off calls with an expensive line: 36 to 39 ms with the switch read while running; 0 ms with the switch fixed when building. The built file was 121 bytes, with no dev log code in it | DL7, DL8 |
| Arrival order is not the order things happened. A Durable Object's lines are handed over when its call ends, so inner calls arrive first | DL11 |
| Linking calls under load: with 60 messages at once to one object, the runtime's `AsyncLocalStorage` linked 240 of 240 calls correctly. One plain variable linked 183 of 240 | DL9 |
| Cloudflare's docs limit one stored row to 2 MB. The laptop did not enforce it: rows of 2.5 MB were read | DL15 |
| The whiteboard's program read full rows from another program's object after 15 idle seconds | RS5 |
| One Cloudflare program can serve page files and its own code from one address. Wrangler uploads page files exactly as they are | PR2 |
| One dev command can run several Workers. The first answers at localhost:8787, and the others are reached from it | PR2, DL3 |
| Cloudflare's test tool keeps storage apart per test file, not per test | GT6, TS1 |
| Durable Objects work on Cloudflare's free plan, SQLite kind only | SD1 |
| One run store at simulation volume may be too slow: research gives about 200 to 500 saves a second for one Durable Object. This is measured in the Registrar's plan 7, not here | RS1 |
| The Registrar's plan 7 must separate the dev log's own traffic from Tend's when it measures load | DL10 |

---

## Sources

- `environments_simulation_and_whiteboard.md`, at the root: "The dev log (9 November 2026)", "How the whiteboard works (5 November 2026)", "What each line says", "Whiteboard requirements", "Conditions to test later, and when".
- `knowledge_base/software_factory_with_coding_agents.md`: "Stage 2 — Low-level spec" (how tests come from rules), "Stage 3 — Implement the spec" (the gate, golden walkthrough, what green means).
- `story_registry.md`, at the root: the stories. NEW-13 is the story of Bloom's path being handed Bob's ID.
- `agent_memory/feedback_product_names.md`: names say what a thing is in product terms.
- `agent_memory/teachings/`: lesson 3 (what a test is), lesson 4 (reading TypeScript), lesson 6 (a Cloudflare project).
- `knowledge_base/implementation_specs/workbench/README.md`: the workbench specs index.
- `screen_tries/`, beside this file: the scrappy pages that show the screens.
