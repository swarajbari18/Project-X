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
- **`workbench.toml`** is the consumer project's file that names the watched program (`component_name`), whether instrumentation runs, which folders and files to ignore, which paths are never watched, which names are not secrets, the alarm trigger words, and the story door file. Only the build-time mark step reads it. Wrangler does not read it.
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
| GT3 | Flip check: with an expected value deliberately made wrong, the test must fail. The broken version is made in memory, while the test loads the product: one named piece of a product file's text is replaced by the wrong one, for that run only. The piece occurs exactly once in the file. The run prints the file and the text, how many times it occurs, and that the replaced code ran; if one of the three is missing, the row errors. A fault switch that stands in a product file serves its row until that row makes its broken version in memory. The broken version is switched on inside the test itself; no saved copy of old code is read. | Gate |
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
| DL18 | `run ended` closes a tier 1 run with `finished`, `error` or `stopped`; a `run ended` whose outcome is none of the three is kept, ends the run, and shows `ending not known`. `stopped` is written only when a person stops the story. No clock and no restart ever ends a run; only a person does, with the Stop button or from the terminal. The first ending stands, and a later one is ignored. The workbench program never writes `no ending record`, at its start or at any other time. An attempt whose run has no `run ended` line stays `running` after any restart, and a person can still stop it. Home shows `no ending record` only for an attempt row whose recording key has no run-store object at all once the component's door has answered: nothing of the run was ever kept. An attempt already listed as `finished` stays so, and nothing stored is rewritten. | Gate |
| DL19 | The dev log service appends tier 1 deliveries to the run store object whose name equals the recording key on the delivery. The dev log service appends tier 2 deliveries only to the in-memory buffer named by the delivery's ephemeral watch key. Tier 2 deliveries never open a run store object. | Gate |
| DL20 | Tier 2 deliveries route only by the ephemeral watch key on the delivery. The service never merges tier 2 lines by arrival time or by an empty key. | Gate |
| DL32 | The store decides "already saved", in the same transaction as the save. There is no separate ledger. | Gate |
| DL33 | `ephemeral_scratch_buffer` holds many in-memory buffers keyed by ephemeral watch key. Two scratch watches never share one buffer bucket. | Gate |
| DL34 | When tier 2 opens, machinery assigns an ephemeral watch key with UUID version 7 (WR10) before product code runs. A tier 2 delivery carries that key. The service responds 400 when a tier 2 delivery omits or mismatches the key. | Gate |
| DL35 | `serve_dev_log_service_worker.ts` exports `ReceiveDevLogLines`, a named `WorkerEntrypoint` whose `fetch(request)` answers a batch delivery and the three workbench operations (`scratch_read_lines_after_display_number`, `scratch_delete_bucket`, `list_new_ephemeral_watch_keys_for_poll_since_generation`), the latter three chosen by the body's `operation`. Its default export answers `GET /health` with 200 and answers 404 to everything else. Every `[[services]]` binding named `DEV_LOG_SERVICE` sets `entrypoint = "ReceiveDevLogLines"`. `GET /health` stays on the open address, because the launcher waits for it before it starts the workbench program. Until piece 10.2 the open address is the named stand-in: it still accepts a batch POST and the three workbench operations. The test that fails until then is T14. | Gate |
| DL10 | Three **view** depths, separate from **recording**. **Surface** shows components and agents and crossings. **Detail 1** shows function-level went in and came out, refusals, saves, and throws. **Detail 2** adds the other kinds of table 1.4. Development and simulation **record** every marked kind when `whether_all_moment_kinds_are_recorded` is on. The whiteboard **draws** only what `which_view_depth_on_whiteboard` allows. Beta and production record none (DL8). | Gate for the switch, Golden in the simulation |
| DL11 | Every line takes the next `position` from one counter per call, in the order the lines are made. Inner calls use the same counter. Order is `called_by`, then `position`, then the number after the last dash of the call id. `run ended` (call "0", no call) is ordered after the call tree, in the order it was made. The source line number is never used for order. | Gate |
| DL12 | `refused` is a mark on the line of an answer shaped `{ ok: false, outcome: "refused", reason_kind }`. `saved` is a mark on the `function_came_out` line of the product function whose answer carries the change record. Neither is written by hand. | Gate and Golden |
| DL13 | In a watched build, every eligible syntactic unit in the paths DL26 lists receives the marks for its kinds (DL25). A test folder is skipped only because `workbench.toml` lists it in `ignore_folders`. | Golden |
| DL15 | A value's text is cut into pieces of at most 512 KiB (UTF-8 bytes), never inside a character. Text travels with every code unit kept: a lone surrogate travels as its JSON escape (`\udXXX`, which `JSON.stringify` writes for it), and no cut falls inside an escape, a UTF-8 sequence or a surrogate pair. A function name or a place that does not fit is carried in pieces by the same rule as values, and read back whole. One delivery is at most 2 MiB. Nothing is refused or lost for its size. | Gate |
| DL16 | The profile setting `whether_all_moment_kinds_are_recorded` is the only recording switch. Off means no recording opens. Hiding a kind on the screen never changes what is recorded. | Gate |
| DL22 | Marked code: every function, method, getter, setter, constructor and generator with a body, including unnamed callbacks, methods in object literals and functions held in fields. `.d.ts` files and type-only code are not marked. A watched function keeps its result, its promise, its thrown error and its `this`. Watching does not change what a watched function returns or throws, never replaces a promise the function returned, and never adds an `await` to a function that had none. An unnamed callback's box shows `callback of <the called function's text>`, for example `callback of orders.map`; when that call has more than one callback argument, each shows `callback N of <the called function's text>`, with N that argument's place in the call, for example `callback 2 of retry`. The callback's own argument text is never the name. `new` is the call form, not the called function's text: for `new Promise(fn)` the box reads `callback of Promise`, as `orders.map` gives `callback of orders.map`. A callback belongs to no class, so its box carries no class prefix and reads exactly this text; a class name on a box is a method's own class. Every marked function with a body has a non-empty box name. A named function or method keeps its own name, and a named function expression keeps its name. A function held in a variable, property or field takes the holder's name. A function that is a named parameter's default value takes the parameter's name. A function in a return statement takes `returned by <nearest enclosing function>`; when that function has no written name it uses that function's own fallback box name, so the tail is never empty, as in `returned by unnamed function at line <that function's line>`. Any other unnamed function takes `unnamed function at line <line>`. This applies to arrow functions, anonymous function expressions and unnamed function declarations. `returned by ` with an empty tail is never allowed. | Gate |
| DL24 | A watched build marks every kind of table 1.4. There is no postponed part of the list. | Gate |
| DL25 | The kinds of moment are those of table 1.4, and all of them are always marked. | Gate and Golden |
| DL26 | **Path resolver.** Consumer root is the directory containing `workbench.toml`. Watched paths are every `.ts` file under that root except the ignores. The built-in ignores are `node_modules`, `.wrangler`, `dist` and `.workbench-instrumented`; every other ignore comes from the `ignore_folders` and `ignore_files` lists in that program's `workbench.toml`, which the reader returns exactly as written; a missing list is an empty list. A new program's `workbench.toml` lists `tests`; `tests` is not a built-in ignore. Enumeration uses the workbench's own folder walk. Symbolic links are not followed. Resolved paths must not escape the consumer root. | Gate |
| DL27 | **`ResolvedWatchPlan`.** The resolve step returns a validated class instance (`static create`): `consumer_root_absolute`, `relative_ts_paths_sorted`, `whether_instrumentation_runs`, `component_name`. Downstream pipeline steps accept only that type. | Gate |
| DL28 | **Record versus view.** Recording is controlled by `whether_all_moment_kinds_are_recorded` (DL16). View is controlled by `which_view_depth_on_whiteboard` and drill-in. The screen shows `surface`, `detail_1` or `detail_2`. Changing it needs no rebuild. | Gate and Golden |
| DL29 | After 500 rounds of one loop in one call, nothing inside later rounds is recorded. Callbacks run by one outside call count as rounds. After 10,000 lines made directly by one call, that call records only its own ending. Each limit writes one line when it is reached. `loop_ended` gives the real number of rounds and how many saves, refusals and errors were not recorded. | Gate |
| DL30 | No secret enters a line. Hiding happens while the copy is made. It hides by field name, by known key shape, and by the program's own secret values. A known key shape is text starting `sk-`, `sk_live_`, `sk_test_`, `rk_live_`, `pk_live_`, `ghp_`, `gho_`, `github_pat_`, `xoxb-` or `xoxp-`; `AKIA` followed by 16 capital letters or digits; `AIza`; `eyJ` followed by two dots (a JSON web token); or an `Authorization` value starting `Bearer` or `Basic`. A value matching one is hidden as `[hidden: looks like a key]`. A secret of the program's own is hidden wherever it appears, whatever its shape. What is shown is `[hidden: payment_key]` for a hidden field name, or `[hidden: looks like a key]` for a hidden shape or value. If hiding fails, the whole value becomes `[not shown: hiding failed]`. A harmless value may be hidden. | Gate |
| DL31 | The build step runs for `wrangler dev`, and for a deploy with `WORKBENCH_STAGE=simulation`. Any other deploy is made from the originals and removes the copy's entry file, so the copy can never be deployed by mistake. Any other stage name fails the build. | Gate |
| DL36 | A line holds a full copy of each value as it was at that moment (table 1.3). Each different value is stored once per program, not once per run. A line that holds a stored value's mark is sent only after every delivery that carries that value's text is settled: stored, or given up after its second try. This holds across pushes, not only inside one. A text in several pieces is in the store only when all its pieces are there. | Gate |
| DL37 | Each object gets a number the first time a run sees it. The same object keeps its number. An object seen first in a run that did not make it is marked "made before this run". | Gate |
| DL38 | The code as it was is stored once per build: file texts, functions, places and start-up values. A build is one UUID version 7 per compile-pipeline run, minted by the one generator WR10 names, written into the copy as `THE_BUILD_ID` and carried on every delivery as `build`. A rebuild makes a new build id; a run keeps the build id it started with. Start-up values are the names and values of each watched file's top-level variables as they are when that file has finished loading in the running program; they are copied by table 1.3 and hidden by DL30 exactly as line values are. | Gate |
| DL39 | A line that could not be delivered is tried once more, then dropped. A delivery that is given up never stops the deliveries after it (T9). The reader counts the gaps inside each program's numbers from that run's own lowest stored number to its highest and says "N lines of this run were not saved". A program that stays alive numbers its next run after the earlier run's last number, so numbers before the run's own lowest stored number are never counted as missing. | Gate |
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
| `number` | 1, 2, 3… for each program, with no gaps among the numbers made; a program that stays alive continues the count on its next run. A saved run can have gaps where a delivery was lost; DL39 counts the gaps within the run's own lowest and highest stored numbers |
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

**Stored values.** A stored value is written where the value was as `{"$stored_value": 7}`: one object, one key `$stored_value`, whose value is the value number. Only a mark that the copy wrote is a mark: a product text, or an object of the product, that reads the same is drawn as it is, also inside a long stored text. A value number counts within one program, so a mark always reaches the box and the card together with its program, and the text is looked up by both; a mark inside a text belongs to that text's program. The pieces of a kept run's values are rows of the run store's `line_values`; the pieces of a temporary run's values are kept with its bucket. A delivery carries `values` as `(number, piece, pieces, text)`, each different value once per program. A line that holds a mark is sent only after the deliveries that carry its text are settled (DL36, DL39), and a text in several pieces is in the store only when all its pieces are there: every piece from 0 to `pieces − 1`. When a line is in the store and its text is not, the text was given up; this holds in a live run too. A later line that uses the same value sends the text again (T10), and the page then shows it, also on the lines that said it was not saved.

For a kept run and a temporary run alike, the page asks for every value whose mark it draws and whose text it does not hold, wherever its line stands, also at or below the poll cursor N (RS4). A mark inside a text the page holds is asked for the same way. It asks with `{ program, value_number }` objects in `value_numbers_the_page_does_not_hold`. Until an answer to that question has come, the box and the card show `…`. When the answer has come and holds no whole text, they say exactly: `This text was not saved.` When the store that keeps the text cannot be reached, the page shows the words of screen §3.41 for that store: the run store for a kept run, the log service for a temporary run. The text stays `…`. The mark itself is never drawn: a mark inside a text is drawn as the text it names, in the box and in the card. The box keeps its rule: one line, cut at its end. The card shows the whole text.

**Table 1.4 — the kinds**

| Kind | `data` |
|---|---|
| `function_went_in` | `given`; `on` for a method; `level` from 2 up, when it is inside itself; from piece 10.4 `called_at_line`, the line of the call expression in the caller's file, absent for the first call of a recording |
| `function_came_out` | `answer` (settled value) or `left_by_error`; `on`; `refused`; `saved` (table, row, field, old, new); from piece 10.4 `left_from_line`, the line of the return or throw that ran, or the function's last line when it ran off its end |
| `outside_call_went_in` | `on`, `given`, `into_program` |
| `outside_call_came_out` | `answer` or `left_by_error`; `on_after` if changed |
| `constructor_born` | `object`, `given`, `made_through`, `checked_by`. One line per object, written when the outermost constructor is done. It carries every constructor's arguments in chain order: `given` holds each constructor's inputs by name, in the order the function declares them, joined by `, `, with the constructors in the order they were called. `object` is the object's copy text (table 1.3). The object text lists fields in the order they were set; `given` lists constructor arguments in the order the constructors were called. The two orders are different facts and are never confused. `made_through` is `Class.staticMethod` when the `new` runs inside a static method of the class, and absent otherwise. `checked_by` is the name of the check that ran before `new` inside the static `create` method, and absent when the object was made by `new` directly |
| `getter_read` | `on`, `answer`. One line. A getter that throws ends its line by error, with `left_by_error` in place of `answer` |
| `setter_write` | `on`, `given`. One line. A setter that throws ends its line by error, with `left_by_error` |
| `field_changed` | `on`, `old`, `new` or `deleted`. Every write to a watched object's own data field is marked, from any code, including writes inside the class and in its constructors. `deleted` is `true` for `delete` and absent otherwise; when it is `true`, `new` is absent |
| `local_changed` | `old` (not the first time), `new`, `belongs_to`. One state per open call per variable. Every write counts: `let` and `var` assignment, parameter reassignment, loop update, `catch` binding and destructured name. "First time" is the first write of that variable in that frame |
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

The text of a copied value: a text is JSON-quoted (`"rose"`); a number, `true`, `false`, `null`, `undefined`, `NaN` and `Infinity` are their own words; a list is `[item,item]`; a plain object is `{key:value,key:value}`, a key JSON-quoted only when it is not a plain name; a map is `Map{key=>value}`, a set `Set{item}`, a date `Date(ISO text)`, an error `Name: message{fields}`, bytes `[bytes: base64]`; an object of a watched class is `ClassName #N{fields}`; a function is `[function reserve]`; a request is `METHOD path · body not read`, a response `status · body not read`; a promise is `[promise #12]`; an object inside itself is `[same object as #5 above]`; a getter on a plain object is `[getter, not run]`; another platform object or a Proxy is `ClassName #N`; a value that cannot be copied is `[could not be copied: reason]`. A text over 200 characters is written as the stored-value mark. This is the one text rule: every stored value and every Then that reads it uses it.

`on_after` is written when the copied text of the receiver after the call differs from its copied text before the call. Both texts are made by the same copy code. Object identity never decides it: a map or set changes in place and keeps its identity.

An error appears twice on purpose when a getter or setter throws and the caller does not catch it: the getter's or setter's own line ends by error, and the caller's line ends by error too. They are two true moments. Each line holds its own ending; nothing is deduplicated.

**The `saved` mark.** The save returns a change record that the runtime reads; the runtime never parses SQL, never reads the row again around the write, and imports nothing from the workbench into the save. Piece 10.5 builds the reading side and proves it with its own watched sample product. The registrar's save returning the record belongs to registrar piece 6.2, and the live row that reads the real registrar save's record runs after 6.2.

The `saved` mark sits on the `function_came_out` line of the product function whose answer carries the change record. That answer is an object with a field `changes_saved`: a list of `{ table, row, field, old, new }`, where `old` and `new` are copied by the value-text rule. The runtime reads `changes_saved` from the answer it already copies, with no second read. An answer without `changes_saved` has no `saved` mark.

One mark per record. The `saved` mark goes only on the line of the innermost function whose answer first carries that `changes_saved` list. A caller that passes the same answer on shows it in its own copied answer, but gets no second mark. The runtime remembers records it has already marked with a `WeakSet` keyed by the list object.

Each entry is `{ table, row, field, old, new }`. `table` and `field` are plain text. `row` is the row's key, copied by the value-text rule. `old` is absent for a new row, `new` is absent for a deleted row, and both are present for a change. An entry carrying neither is a fault, and the runtime records it as a refused mark with `reason_kind` `change_entry_has_neither_old_nor_new`, never silently. Its screen words, drawn for the owner like every refused mark's, are "a saved change had no old or new value".

`changes_saved` is product data, the save's honest statement of what it wrote, and not a workbench hook. It is named, typed and tested in the product's own shapes, and the product never imports the workbench (DL1).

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
| RS9 | A run stored in the old form stays readable forever. New runs use the new form. No run holds both. A run is read from the store its attempt row names in `run_kept_in`, never from the other one because an answer was empty (point E). | Gate |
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
| WB13 | Pressing next changes the screen within a tenth of a second. The step repaints only the strip text, the affected box faces/classes, the arrows, the output node and the cards; it never rebuilds the top bar, the home screen or the whole map. A poll whose answer changes nothing the screen shows repaints nothing. A held arrow key does not repeat the step; each real click or key press steps once. **Gate check WB13-a** measures the real populated client apply path (many boxes, steps and a pinned card) in Vitest (no browser) and checks the patch scope. A golden stopwatch walk is additional, not a substitute. | Gate |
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
| Whiteboard page (browser) | Workbench program HTTP routes on same origin only | Run store, dev log service, `ephemeral_scratch_buffer`, simulated businesses, Durable Object SQLite from product paths, the code record |
| Workbench program | Run store (tier 1 reads), code record read for the card, dev log service binding (tier 2 read/delete), catalog DO, starters binding ceremony routes | Append dev log batches (RS3); browser-exposed batch URLs |
| Dev log service | Run store append path, code record write and read, `ephemeral_scratch_buffer/` | Whiteboard, starters, browser |
| Watched Workers (runtime marks in the copy) | Dev log machinery → `env.DEV_LOG_SERVICE`. From piece 10.2 this is the private entrypoint `ReceiveDevLogLines` (DL35). Until piece 10.2 the copy still POSTs a batch to the open address. The test that fails until 10.2 is T14. | Run store (RS3); the code record; workbench whiteboard; importing workbench from product files |
| Starters | Workbench program (attempt number, metadata), recording context machinery, watched code entry | Run store append, the code record, whiteboard, page |
| Simulated businesses module | Its own storage only | Other components' stores except through explicit test APIs |
| Files under a component's `tests/gate/` | Starters, simulated businesses, clocks, bench Workers as that component's tests name | Product code under test importing another business's store |
| Files under a component's `tests/stories/` | Story runner, starters, simulated businesses, as each story test names | — |
| Tend product components | Product APIs only | Run store, the code record, workbench program, whiteboard, dev log service internals, any workbench import (WB10, PR11) |

**Wrangler binding names (locked).** Use explicit `wrangler.toml` **service** and **durable_object** bindings (not public HTTP). No gate test locks `ctx.exports` loopback for one Worker.

| Binding name in `env` | Target | Used by |
|---|---|---|
| `DEV_LOG_SERVICE` | Dev log service Worker, entrypoint `ReceiveDevLogLines` (DL35) | Watched Workers batch append (DL35); workbench program tier 2 read/delete |
| `RUN_STORE` | Run store Durable Object class of `workbench-dev-log-service` | Dev log service tier 1 append; workbench program tier 1 read for an attempt row marked `run_kept_in = "shared run store"` |
| `CODE_RECORD_OF_ONE_BUILD` | Code-record Durable Object class `CodeOfOneBuildDurableObject` of `workbench-dev-log-service` (SQLite) | Dev log service writes it and reads it to learn whether it holds a build's record; workbench program reads it for the card. Watched Workers, starters, the page and Tend product code never call it |
| `OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM` | The workbench program's own `Tier1RunStoreDurableObject` class, with no `script_name` | Only the old-run read, for an attempt row without the `run_kept_in` mark |
| `WORKBENCH_HOME_CATALOG` | Home catalog Durable Object class | Workbench program files 2–6, 15 |
| `WORKBENCH_PROGRAM` | Workbench program Worker | Gate harness and `workbench/starters/` ceremony (GT10); not the browser |
| `SITUATION_REGISTRAR_STORIES` | Entrypoint `RegistrarStoryEntrypoint` of Worker `situation-registrar-watched-consumer` | Workbench program story run (`run_component_story_through_private_door.ts`); never bound in beta or production |

**Durable Object singleton id strings (locked).** `workbench_home_catalog_singleton` for catalog. Run store uses **`idFromName(recording_key)`** per attempt, not a singleton.

**The coordinator is removed (DL32).** The dev log coordinator is removed with its ledger. Nothing under `workbench/` or `situation_registrar/` names `DEV_LOG_COORDINATOR` or `DevLogServiceCoordinator`. The class file and its gate helper are deleted; the binding and its migration entry are removed from the wrangler files that declare it, and the simulation config gets a `deleted_classes` migration because the simulation deployed it. The gate's `DL32-a` row is removed: the store's own "already saved" is kept by RS6-a and T8 (DL32).

**`wrangler.toml` binding sketch (plan 1, explicit names).** Each Worker names bindings exactly as the table above. Durable Object **classes** export from their module files; **service** bindings point at sibling Workers. Run-store stub access always uses `env.RUN_STORE.idFromName(recording_key)` — never a fixed singleton id.

| Consumer Worker | `[[durable_objects.bindings]]` / `[[services]]` |
|---|---|
| Dev log service | `RUN_STORE` → run-store class; `CODE_RECORD_OF_ONE_BUILD` → code-record class; (no browser routes). |
| Workbench program (laptop three-process) | `WORKBENCH_HOME_CATALOG` → catalog class; `DEV_LOG_SERVICE` → dev log service Worker; `RUN_STORE` → run-store class of `workbench-dev-log-service`, with `script_name = "workbench-dev-log-service"`; `CODE_RECORD_OF_ONE_BUILD` → code-record class of `workbench-dev-log-service`, with `script_name = "workbench-dev-log-service"`; `OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM` → its own `Tier1RunStoreDurableObject` class, with no `script_name`; `SITUATION_REGISTRAR_STORIES` → `RegistrarStoryEntrypoint` of `situation-registrar-watched-consumer`. Story invoke uses a service binding to the watched consumer WorkerEntrypoint. |
| Workbench program (Vitest pool / single-worker harness) | May use loopback `RUN_STORE` on the same Worker when `script_name` is not used; does not replace laptop three-process law |
| Watched consumer | `DEV_LOG_SERVICE` (entrypoint `ReceiveDevLogLines`, DL35) → dev log service Worker only for batch append; **named `WorkerEntrypoint`** for story invoke from workbench program, from piece 10.3 |

`ctx.exports` auto-bindings (compatibility_date ≥ 2025-11-17) may supplement loopback in tests; **plan 1 ships the explicit table above** so gate fixtures do not depend on preview-only behaviour.

`CodeOfOneBuildDurableObject` gets a `new_sqlite_classes` migration in every Wrangler file that declares the class: `workbench/dev_log_service/wrangler.toml`, `workbench/tests/gate/wrangler_for_gate_vitest.toml` and `workbench/simulation_deploy/wrangler.simulation.dev_log_service.toml`. `workbench/workbench_program/wrangler.toml` and `workbench/simulation_deploy/wrangler.simulation.workbench_program.toml` bind it with `script_name` only. `situation_registrar/wrangler.toml` declares nothing for it.

---

## Structure inside `workbench/`

This table locks **top-level** folders under `workbench/` and each folder's product job. It does not yet list every file, type, or function.

| Folder | Product job | Main rules |
|---|---|---|
| `workbench/config/` | Bench profiles and switches: quiet laptop versus full simulation (CFG, PR4). Not the consumer's `workbench.toml`. | CFG, PR4 |
| `workbench/clocks/` | Named movable time for the bench and the simulation. | CL |
| `workbench/dev_log_machinery/` | Level B in the Worker: `moment_kinds/`, `dev_log_runtime`, recording context, recording door (WR7). Build-only: `dev_log_transformer` and the compile pipeline entry the package exposes (Node, DL22, PR8, PR10). | DL, WR7, PR8 |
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

### `moment_kinds/` (new)

| File | Job | On failure |
|---|---|---|
| `list_of_moment_kinds.ts` | The only list of moment kinds. Each entry is `{ moment_kind, least_view_depth_that_draws_it, words_for_the_screen, what_it_does_to_a_call }`: the depth is `surface`, `detail_1` or `detail_2`; the words are the small lighter label of the box line; the call field is `opens`, `closes` or `neither`. In piece 10.2 the entries are exactly `function_went_in · detail_1 · went in · opens`, `function_came_out · detail_1 · came out · closes`, `outside_call_went_in · detail_1 · went in · opens`, `outside_call_came_out · detail_1 · came out · closes`, `run ended · detail_1 · run ended · neither`. Piece 10.5 adds exactly these five entries, for the five table 1.4 rows still unbuilt: `constructor_born · detail_2 · object made · neither`, `getter_read · detail_2 · getter read · neither`, `setter_write · detail_2 · setter wrote · neither`, `field_changed · detail_2 · field changed · neither`, `local_changed · detail_2 · local changed · neither`. Saves and refusals add no kind: `saved` and `refused` are marks (DL12). A line that opens a call whose part differs from its caller's part is drawn at `surface` as well. | A kind with no entry or no example fails the gate |
| One folder per kind | `what_this_kind_records.ts`, `mark_this_kind_in_source.ts`, `make_this_line.ts`, `example_and_check.ts` | — |
| Every kind of table 1.4 | Every kind of table 1.4 has its folder; a kind that no syntax makes (`run ended` now, the limit kinds from piece 10.6) has a `mark_this_kind_in_source.ts` that marks nothing and says so. | A kind with no folder |

The order of the entries in the list is fixed, and the marks are disjoint: one syntax node is marked by exactly one kind. Order therefore never decides which kind marks a node. A gate row reads that one node is marked by exactly one kind.

Adding or changing a kind touches that folder and one line of the list (DL41). `moment_kinds/` is created in piece 10.2. Until then the old injector still makes the lines. The test that fails until 10.2 is MK1.

### `dev_log_transformer/` (Node only, not deployed)

| File | Job | On failure |
|---|---|---|
| `compile_pipeline_command_entry.ts` | DL31, then runs the files below in order | Names the file, exits 1 |
| `read_workbench_toml_for_watch_globs.ts` | `component_name`, `whether_instrumentation_runs`, `ignore_folders`, `ignore_files`, `paths_never_watched`, `names_that_are_not_secrets`, `alarm_trigger_words`, `story_door_file` | Missing name: names the file, and the program does not start |
| `resolve_watched_source_paths_from_globs.ts` | Our own folder walk (DL26, DL27) | No files: build fails |
| `mark_every_moment_in_one_source_file.ts` | One pass that asks each kind to mark its own syntax. A call whose target cannot be resolved counts as outside code. It appends to each watched file in the copy one call that hands that file's top-level names and values to the runtime when the file has finished loading | Names file and line |
| `wrap_what_the_entry_file_exports.ts` | Wraps exports in the copy. Reads `main` from `wrangler.toml`. When `story_door_file` is not empty, it adds to the entry copy an export of the story door adapter, which extends `RegistrarStoryEntrypoint`; the story door is not passed through the product-export wrap | No such file: build fails |
| `build_the_code_record.ts` | Runs before the copy is written. Writes the code record of the build (file texts, functions, places) into the copy as a generated module, so the running program holds it with its start-up values. | Build fails |
| `write_instrumented_source_tree.ts` | The copy, with imports corrected. Files that are not `.ts` but are imported are copied too | Build fails |

Until piece 10.2 the compile pipeline still uses `inject_went_in_and_came_out_calls.ts` as the mark step. The test that fails until 10.2 is MK1. Piece 10.2 removes that file and writes `mark_every_moment_in_one_source_file.ts`.

**`compile_pipeline_command_entry.ts`**

| Topic | Rule |
|---|---|
| Invoked by | Wrangler `[build].command` only (PR8, PR18), as npm bin `run_workbench_compile_pipeline_before_wrangler`. |
| Consumer root | `process.cwd()` equals the consumer root because `[build].cwd` is that directory (PR10). Plan 1 takes no argv. |
| Order | DL31 decides whether the copy is made. Then read toml, resolve paths, mint the build id and write it into the copy as `THE_BUILD_ID`, mark each listed `.ts` from original sources, wrap what the entry file exports, build the code record, and write the copy. |
| Settings in the copy | The build step writes the recording settings of the active profile into the copy's entry file as one literal object handed to `watch_a_program_entry`: `whether_all_moment_kinds_are_recorded`, `maximum_moment_lines_per_watched_call`, `maximum_loop_iterations_logged_per_loop`, `maximum_unsent_bytes_held_by_one_program`, `known_secret_field_names_for_redaction`, and from `workbench.toml` `names_that_are_not_secrets`, `paths_never_watched` and `alarm_trigger_words`. No other setting enters the copy: the view depth and the simulation controls are read by the workbench program, and the log service's memory cap is read by the log service. |
| Skip | Any deploy that is not `WORKBENCH_STAGE=simulation` is made from the originals and removes the copy's entry file. Any other stage name fails the build (DL31). |
| On failure | stderr names the file; exit 1; Wrangler aborts the build. |

**`read_workbench_toml_for_watch_globs.ts`**

| Topic | Rule |
|---|---|
| Consumer root | Directory containing `workbench.toml`. |
| Keys | `component_name`, `whether_instrumentation_runs`, `ignore_folders`, `ignore_files`, `paths_never_watched`, `names_that_are_not_secrets`, `alarm_trigger_words`, `story_door_file`. |
| Missing keys | A missing `paths_never_watched` or `names_that_are_not_secrets` is an empty list; a missing `alarm_trigger_words` or `story_door_file` is empty text. `situation_registrar/workbench.toml` sets `paths_never_watched = ["/health"]`, `names_that_are_not_secrets = ["token"]`, `alarm_trigger_words = "notice delivery retry"` and `story_door_file = "registrar_story_entrypoint_for_workbench.ts"`. |
| Ignores | The built-in ignores are `node_modules`, `.wrangler`, `dist` and `.workbench-instrumented`. Every other ignore comes from the lists; the reader returns exactly what they hold. A missing list is an empty list. `tests` is listed by a new program and is not a built-in ignore. |
| Component name | When `component_name` is missing or empty, the build fails with a message that names the `workbench.toml` file, and the program does not start. |
| On failure | Parse error or invalid config fails the build with a message naming the consumer root. |

**`resolve_watched_source_paths_from_globs.ts`**

| Topic | Rule |
|---|---|
| Enumeration | The workbench's own folder walk from the consumer root (DL26). |
| Symlinks | Not followed. |
| Security | Reject any resolved path that escapes the consumer root after normalization. |
| Coverage | Every `.ts` under the consumer root except the ignores; not limited to the import graph from `main` (PR8b). |
| Output | `ResolvedWatchPlan.create(...)` only (DL27). |
| On failure | Zero paths when instrumentation is on fails the build. |

**`write_instrumented_source_tree.ts`**

| Topic | Rule |
|---|---|
| Output layout | Mirror consumer root layout under `.workbench-instrumented/` at the consumer root. The output tree is generated: nothing under it is edited by hand or judged as source, and the build regenerates it. |
| Copy-through | Every `.ts` file under the consumer root is present: marked content for paths in `ResolvedWatchPlan`, original content for other `.ts` files. Files that are not `.ts` but are imported are copied too. The walk skips `node_modules`, `.wrangler` and the output directory itself. A file in the output tree whose original no longer exists is removed. |
| Imports that leave the consumer root | A relative import that points outside the consumer root is rewritten so that it reaches the same file from the output tree. Relative imports that stay inside the consumer root are unchanged and reach the copies. |
| Wrangler | `main` in the consumer's `wrangler.toml` stays the original path. The consumer's laptop command passes the copy of that entry file to Wrangler: `wrangler dev .workbench-instrumented/<main> --config wrangler.toml`. |
| Originals | Original sources on disk are not overwritten. The original entry file imports nothing from the workbench (PR11). |
| `watch_dir` | Consumer `[build].watch_dir` lists the original source files and folders by name, including the consumer's `workbench.toml`, so an edit to it rebuilds. It never lists the consumer root or the output directory. One edit to an original source gives one rebuild. |
| Rejected | Permanent manual symlinks; bundling originals while the copy exists. |

### `dev_log_runtime/` (bundled into watched Workers in watched builds)

| File | Job | On failure |
|---|---|---|
| `copy_a_value_for_a_line.ts` | Table 1.3, object numbers, each value once | A mark in place of that value |
| `hide_secrets_while_copying.ts` | DL30 | The whole value is hidden |
| `maintain_call_tree_state_for_run.ts` | Frames, call ids, positions, open work | No line |
| `run_call_inside_its_frame.ts` | Opens, runs and closes a call, also for generators and outside calls | The body runs as written |
| `make_one_line.ts` | The only way to make a line: check, number, position, time, data | No line |
| `keep_within_the_limits.ts` | DL29, DL40 | No limit line, and recording goes on |
| `hold_dev_log_lines_until_send.ts` | Holds, drains, closes | See push |
| `push_dev_log_batch_to_dev_log_service.ts` | Splits at 2 MiB. Two tries, then drops and reports it in the next delivery. A value counts as sent only when its delivery was accepted. When an answer says the build's code record is not kept, it sends the record too, in deliveries of its own, file by file, each within 2 MiB, in order behind the lines | Never throws |
| `recording_door.ts` | Writes and reads the door value | The call goes through unwatched, and the page shows the gap |
| `watch_a_program_entry.ts` | In piece 10.2 it wraps the default `fetch` export and every exported class of the entry file. `alarm`, queue and scheduled entries are wrapped in piece 10.7; until then T23 fails. | The product runs unwatched |
| `run_inside_watched_recording_context.ts` | Runs a callback inside `AsyncLocalStorage` with a validated `WatchedRecordingContext`. Starters use it. Tend product modules do not import it | No recording opens |
| `read_watched_recording_context.ts` | `WatchedRecordingContext` validated snapshot, ALS read, door serialize and deserialize | As the field table below |
| `mint_time_ordered_unique_string.ts` | UUID version 7 (WR10) | — |
| `assign_display_line_number_for_incoming_dev_log_rows.ts` | Shared RS8 DL11 display-rank assignment. The three paths stay. Order is DL11 | — |

`make_one_line.ts` is the only way to make a line. `record_dev_log_moment`, `record_semantic_dev_log_line`, `apply_dev_log_depth_and_stage_gate` and `dev_log_call` are not part of a watched build after piece 10.2. Until piece 10.2 they remain as the stand-in that 10.1 still uses. The test that fails until 10.2 is MK1. No file of the old path remains in use: every gate script, gate helper, harness entry and live check that imported a removed module is removed or rewritten on the new path.

**`run_inside_watched_recording_context.ts`**

| Topic | Rule |
|---|---|
| Product job | Execute `work` inside `AsyncLocalStorage.run` so `read_watched_recording_context` sees the supplied `WatchedRecordingContext`. |
| Input | `WatchedRecordingContext` from `WatchedRecordingContext.create(...)` only; callback `work`. |
| Consumers | From piece 10.2, `watch_a_program_entry.ts` for a temporary run, and `workbench/starters/` for a kept run. Until piece 10.2 the copy still uses `wrap_worker_handler_for_watched_run` for a temporary run. The test that fails until 10.2 is MK1. Tend product modules do not import this file. |
| Does not | Mint tier 1 recording keys, assign attempt numbers, or send `run ended`. A temporary run's ephemeral watch key is minted before this function runs. |

**`read_watched_recording_context.ts`**

| Topic | Rule |
|---|---|
| Product job | Define `WatchedRecordingContext`, validate with `create`, read the active snapshot from `AsyncLocalStorage`, serialize and deserialize for the door. |
| Storage | One `AsyncLocalStorage<WatchedRecordingContext>` module instance. `run_inside_watched_recording_context` calls `als.run(snapshot, work)`. This file reads with `als.getStore()`. |
| **`WatchedRecordingContext` fields** | `which_watched_recording_tier`: `tier_1` or `tier_2`. `recording_key_for_tier_1`: non-empty when `tier_1`; empty when `tier_2`. `ephemeral_watch_key_for_tier_2`: non-empty when `tier_2`; empty when `tier_1` (DL34). `thing_name_for_home_row`: a tier 1 test id or story id (WR4); empty for a temporary run, because a temporary run never becomes a home row. `attempt_number_for_thing`: a tier 1 integer of 1 or more from the workbench program (WR2); a temporary run uses `0`. `how_this_run_was_started_when_known`: tier 1 `from_a_terminal`, `from_vs_code`, `from_the_workbench`, `by_a_coding_agent`, or `gate`; tier 2 `scratch_http_fetch`, `alarm_retry`, or empty. `trigger_words_for_temporary_run`: the command that opened a temporary run, such as `POST /situation/accept_write`, or the component-declared alarm trigger words and the situation id for an alarm-origin retry temporary run, such as `notice delivery retry · S-bloom-...` (when the component declares no alarm words, the words are `alarm retry`); empty for tier 1. |
| **`WatchedRecordingContext.create`** | Private constructor (PR17). `create` refuses `tier_1` with an empty recording key, a missing thing name, or `attempt_number_for_thing` below 1. It refuses `tier_2` with a non-empty recording key or an empty ephemeral watch key. |
| **`read_watched_recording_context`** | Returns the current snapshot when `getStore()` is set. Returns the absent mark when no scope is open. It does not throw. |
| **`whether_watched_recording_context_is_active`** | True when `getStore()` is defined. A mark reads this before it copies a value (DL7). |
| **`serialize_watched_recording_context_for_do_door`** | A JSON string from a validated instance only. The shape matches the field table above. |
| **`deserialize_watched_recording_context_from_do_door`** | `JSON.parse`, then `WatchedRecordingContext.create`. From piece 10.2, `recording_door.ts` does this. Until piece 10.2, `restore_recording_context_at_durable_object_door.ts` does this. The test that fails until 10.2 is MK1. |
| Missing context | No throw. No line is made (DL7, DL4). |
| Security | Product code never supplies a recording key (DL17). Deserialize runs only on the workbench door path. The minimum check is `create`. |
| Does not | Mint keys, assign attempt numbers, flush batches, or call the run store (RS3). |
| Called by | `run_inside_watched_recording_context`, `make_one_line.ts` from piece 10.2, and the door. Until piece 10.2 the old line maker also reads it. The test that fails until 10.2 is MK1. |

**Call frames.** Each call is a frame that never changes after it is made. A call runs its whole body inside its own frame. Every line takes the next `position` from one counter per call, in the order the lines are made. Inner calls use the same counter (DL11). A call made inside a callback hangs under the callback's box. The callback's box hangs under the outside call that runs it, and that outside call hangs under the function that made it. Every drawn box has its true parent. The Bloom chain is `handle_accept_write` → `request.json().then` → the callback of `request.json().then` → `accept_situation_write`: the callback hangs under `request.json().then`, which hangs under `handle_accept_write`, and `accept_situation_write` hangs under the callback. A getter, setter or constructor opens no call of its own. Calls made inside them belong to the call that used them. A generator or async generator opens its frame when the generator function is called, and every `next`, `throw` and `return` runs inside that frame. Watching does not change what a watched function returns or throws.

**Open work.** A call is open from the moment it goes in until the moment it comes out. A generator call does not count as open work: it is resumed, not waited for. Open work is how many calls of one run in this program are open. `run_call_inside_its_frame.ts` opens and closes each call on this count, and `maintain_call_tree_state_for_run.ts` keeps it. The end starter waits until it is zero before it writes `run ended`; a story run returns only when open work in the watched Worker is zero. A call's late callbacks appear after its ending, because that is when they happened.

**Level and owner.** `level` is counted when a call opens: how many frames of the same function are already open on its chain, so the outermost is 1, and a function inside itself is 2, 3. `belongs_to` is the call id of the frame that declares the changed variable: the build step resolves the declaring function, and the runtime matches it to the open frame. `run_call_inside_its_frame.ts` writes both when it makes the line.

**Send while running (DL43).** Lines are sent at most 500 ms after the first moment the code waits. The final send still happens at the end. Until piece 10.7 a program still sends its lines only after the product's work has ended. The test that fails until 10.7 is S1. Until then the live curl path still shows a map because the curl finishes.

**Recording door (WR7).** A call into another watched program carries the recording by itself. The mark on the outside call adds it. A door value that came from outside is always removed. A forged door header does not pass (T15).

### `dev_log_service/` (its own Worker; receives batches from watched Workers)

| File | Job |
|---|---|
| `serve_dev_log_service_worker.ts` | `ReceiveDevLogLines`, the named `WorkerEntrypoint` for batches and the three workbench operations; the default export answers `GET /health` and 404 to everything else (DL35) |
| `receive_dev_log_batch_from_watched_worker.ts` | Check, then scratch profile, then store, then answer |
| `validate_batch_envelope_against_rules.ts` | Whole delivery good, or refused |
| `ephemeral_scratch_buffer/` | The same line shape, in memory: append, read after display number, delete. The bucket keeps the places of the build its lines use, and they live and die with the bucket. The bucket keeps the temporary run's trigger words; the first accepted delivery that carries them sets them, and a later delivery's words are kept when the first had none. The bucket keeps the build's code record beside its places and trigger words, first write wins, and the record is deleted with the bucket. The read answer returns the trigger words, whether the build's code record is kept (`code_record_of_this_build_is_kept`) and, where the read names it, the places |
| `enforce_active_profile_for_scratch.ts` | Refuse a temporary run when the profile has scratch off |
| `append_tier_1_batch_to_run_store.ts` | Hand a tier 1 delivery, with its place table, to the run store object named by the recording key |
| `build_batch_acceptance_response.ts` | The service answers of the table below |
| `dedupe_lines_before_append.ts` | Stand-in until piece 10.2: asks the coordinator whether a line was already saved. Piece 10.2 removes this file. The test that fails until then is 10.2-scratch-key-not-saved. |
| `dev_log_service_coordinator.ts` | Stand-in until piece 10.2: the coordinator Durable Object. Piece 10.2 removes this file and the `DEV_LOG_COORDINATOR` binding. The test that fails until then is 10.2-scratch-key-not-saved. |
| `record_ephemeral_watch_key_for_poll_discovery.ts` | On the first accepted tier 2 delivery for a key, register that key for poll discovery and give it the next generation number. Deleting the bucket removes the key for good, until the service stops |
| `list_new_ephemeral_watch_keys_for_poll_since_generation.ts` | Given the client's last generation and last service start id, return new keys, the current generation, and this service's start id. When the start id differs, treat the client's generation as 0. The start id is made on first use, not at the top of the file |

| Service answer | When |
|---|---|
| 200 with `accepted_line_count` (0 if all were known) | Stored |
| 204 | No lines |
| 400 | Anything faulty; nothing is stored |
| 403 | Temporary runs are off |
| 507 | Temporary memory is full |
| 500 | The store failed; nothing is stored |

Every delivery answer carries `code_record_of_this_build_is_kept`: true when the service holds the code record of the delivery's build, false when it does not.

**Piece 10.1 stand-in on the open address.** Until piece 10.2 the log service's open `fetch` still accepts a batch POST and the three workbench operations: `scratch_read_lines_after_display_number`, `scratch_delete_bucket`, and `list_new_ephemeral_watch_keys_for_poll_since_generation`. A JSON body with `operation` is a workbench operation. An unknown or malformed workbench operation answers 400 and never falls through to batch receive. `GET /health` answers 200. A delivery that arrives later for a deleted key is answered 200 with `accepted_line_count` 0; its lines are not kept, and the key is not listed again. When the log service cannot be reached, a poll returns no new keys and sends the client's generation and start id back unchanged. Piece 10.2 moves receive behind `ReceiveDevLogLines`. From piece 10.2 the three workbench operations are reached only through the service binding, behind that private door. The one named function that answers those three operations stays. The open address then answers `GET /health` only, and 404 to everything else. The test that fails until 10.2 is T14.

Receive order after piece 10.2: check, then scratch profile, then store, then answer. The store decides "already saved" in the same transaction as the save (DL32). There is no coordinator. Until piece 10.2 the receive path still uses the coordinator as a stand-in. The test that fails until then is 10.2-scratch-key-not-saved.

### `run_store/` (tier 1 only)

**New form, `schema_version` 2**, from piece 10.2.

| Table | Holds |
|---|---|
| `lines` | `storage_insert_seq`, the line's fields, `display_line_number` (unique); unique on (`program`, `number`) |
| `line_values` | `program`, `value_number`, `piece`, `pieces`, `text`; unique on (`program`, `value_number`, `piece`) |
| `places` | `build`, `place_number`, `file`, `line`, `function`, `class`, `name`, `kind_word`, `source_text_of_the_test`, `written_types`, `written_inside`, `asks_an_ai_model`; unique on (`build`, `place_number`) |
| `programs` | `program`, `part`, `build`, `hangs_under`, `lines_made` |

- Reads: lines after N; calls only, with the number of lines inside each; the lines inside one call after a display number; the value pieces asked for; the places of the build the lines use; the build id of the recording.
- A read before any save answers an empty list.
- `CodeOfOneBuildDurableObject` is named by build id, and its first write wins. The service asks for the record only when it does not have it. A temporary run's record is kept in that run's ephemeral bucket, beside its places and trigger words, and is deleted with the bucket.
- The code record's rows: file texts keyed (`build`, `file`), the file being the same relative path a place's file uses; functions keyed (`build`, `file`, function name, class name, start line), holding the line where each ends; places keyed (`build`, `place_number`); start-up values keyed (`build`, `file`, name). A second write of one row changes nothing.
- RS8 three paths stay. Order is DL11.
- RS9: a run stored in the old form stays readable forever. New runs use the new form. No run holds both.
- Old-run read: `join_the_fragments_of_each_dev_log_line_into_one_line.ts` stays for old runs only. It joins the old table's fragments and never reads a run in the new form. The test is T17.
- RS10: one `run ended` for each run.

From piece 10.2 the run store writes only the new form. The old `tier_1_dev_log_lines` table stays for runs saved before it: a store object whose `schema_version` is 1 answers reads from it, and no new line is written to it (RS9). A store object with no schema row or with `schema_version` 2 answers from the new tables. No run holds both. The old table is never dropped.

The four run-store files keep their jobs on the new tables: `tier_1_run_store_durable_object.ts`, `initialize_run_store_sqlite_schema.ts`, `append_tier_1_line_rows_to_sqlite.ts` and `read_tier_1_lines_after_display_number.ts`. Append uses RS8 and DL11, and the store decides "already saved" in the same transaction as the save (DL32, RS6). A read before any save answers an empty list. Old-form reads stay in the old table; new runs never write it (RS9).

| File | Job | On failure |
|---|---|---|
| `tier_1_run_store_durable_object.ts` | Binding-only door: append (lines and places), or read (lines, places and value pieces). The object name is the recording key. | 400 when the key is missing; 404 on an unknown path |
| `initialize_run_store_sqlite_schema.ts` | Idempotent schema. From piece 10.2, `schema_version` 2 and the tables above. | The write does not run |
| `append_tier_1_line_rows_to_sqlite.ts` | One transaction: save the places of the build if not saved, skip a line already stored, assign `display_line_number` by RS8, insert | Nothing of that batch is stored |
| `read_tier_1_lines_after_display_number.ts` | Lines with `display_line_number > N`, in display order; the lines inside one call after a display number when the read names a call; the value pieces asked for; the places of the build; the build id of the recording | An empty list before any save |
| `code_of_one_build_durable_object.ts` | The code record of one build in SQLite, named by build id: file texts, functions, places and start-up values. Owned and exported by the dev log service Worker; binding-only door; every row is first-write-wins. | The write does not run |

### `workbench_program/` (one Worker: whiteboard at one address + facade)

**Catalog persistence (locked).** Tier 1 home metadata (WR1, WR2, attempt rows, notes) lives in one **workbench home catalog Durable Object** with SQLite. It is **not** where "already saved" is decided (DL32). It does **not** store dev log line bodies (RS1). Catalog object id **`workbench_home_catalog_singleton`** per deployment.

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
| `dedupe_watch_line_fragments_after_display_shift.ts` | Drop duplicate poll rows. Until piece 10.2 the key is `(logical_line_id, fragment_index)`. From piece 10.2 the key is (`program`, `number`). The test that fails until 10.2 is T7. | RS4b |
| `read_tier_1_or_tier_2_watch_lines_for_page.ts` | Orchestrate adapter → dedupe → line batch JSON for poll. | RS4, RS4b |
| `build_call_tree_layout_from_dev_log_lines.ts` | From dev log rows, compute run-page picture layout; shared for tiny pictures and compare. It makes the card's code block and bands from the stored code record. | DL11, screen §7, WB21 |
| `build_home_bar_run_and_compare_screen_payloads.ts` | Home day rows, running bar, run strip and sides, compare columns and mark types; it carries the card's code field into the poll payload. | WR1, WR11, screen §2–6, WB21 |
| `home_day_line_for_poll_and_home_screen.ts` | Home day-line poll fields and calendar-day helpers. Today, and the day a kept run belongs to, are the laptop's local civil day; a day key is `YYYY-MM-DD` on that civil calendar (screen §3). | RS4, screen §3 |
| `assemble_poll_tick_response_for_browser.ts` | Merge watch lines, screen deltas, and reachability for ~2×/s poll tick. | WB7, screen §3.41 |
| `start_tier_1_thing_again_from_workbench.ts` | Run again and run with edited input: background tier 1 via starters and story harness. | WR4, GT10 |
| `things_the_workbench_can_run_again.ts` | For each component, the story ids the workbench can run again and the binding of its private door. `POST /workbench/run_component_story` uses that list. | WR4, GT10 |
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
| API routes | Browser: poll tick, notes, scratch tab close, run again, profile flags, and from piece 10.7 `POST /workbench/stop_story_run`. Starters (binding): `give_next_attempt_number_for_thing`, `record_tier_1_attempt_metadata_from_starter`. |
| Dispatch | Match path and method; call the module for that job; 404 when unmatched. |
| Poll time zone | The poll route refuses a poll that does not carry `laptop_time_zone_for_civil_day` with 400 before it reads anything or draws a day. The refusal's words are open item 3; the test reads the status and that no day is drawn. |
| Does not | Mint recording keys (WR3). Append dev log batches (RS3). Run DL11 layout (file 11). Open SQLite on run-store objects from browser requests. |

**`workbench_home_catalog_durable_object.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Durable Object singleton** for home-screen metadata only. Rejected: a catalog that decides "already saved" (DL32); catalog in per–recording-key run store (RS1); in-memory-only catalog that loses WR1 on redeploy. |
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
| Table `tier_1_attempt_metadata` | One row per tier 1 attempt: `recording_key` TEXT PRIMARY KEY; `thing_name` TEXT NOT NULL; `attempt_number_for_thing` INTEGER NOT NULL; `started_at` text ISO timestamp; `how_started` text when known; `terminal_start_id` text, the id the terminal made for this start, empty when another door started it; `run_kept_in` text, `shared run store` when the attempt's lines are in the shared run store, empty for a run saved before it; `outcome` text nullable until `run ended`; `outcome_error_message` text nullable; `note_plain_text` text default empty; UNIQUE (`thing_name`, `attempt_number_for_thing`). Index on `thing_name`, `started_at` for home-day queries. |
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
| Product job | After starter minted recording key (WR3), insert `tier_1_attempt_metadata` row: thing name, attempt number from ceremony, recording key, `started_at`, `how_started` from the same begin arguments passed to starters (`from_a_terminal`, `from_vs_code`, `from_the_workbench`, `by_a_coding_agent`, or `gate` — stored on catalog row and on `WatchedRecordingContext`). |
| Validation | Reject duplicate `recording_key`; reject attempt number not equal to last allocated value for that thing. Plan 1 defines no reclaim of an attempt number. |
| Called by | Starters immediately after WR3 mint and before watched product code runs (GT10). |
| Does not | Mint recording key. Assign attempt number without prior file 4 call for same ceremony. |

**`apply_run_ended_outcome_to_attempt_metadata.ts`**

| Topic | Rule |
|---|---|
| Product job | When workbench program sees a `run ended` line for tier 1 (from poll ingest or dedicated update path), set `outcome` and optional `outcome_error_message` on the catalog row for that `recording_key` (DL18, WR6). It reads them from the line's `data.outcome` and `data.error_message`; there is no outcome column. The story runner and the seed runner call it after `end_tier_1_watched_recording_with_outcome` returns. |
| Idempotency | A second `run ended` for the same key is answered "already ended", with the stored outcome, and changes nothing (RS10). |
| Called by | `assemble_poll_tick_response_for_browser` or `read_tier_1_or_tier_2_watch_lines_for_page` when processing new lines; `run_component_story_through_private_door.ts` (the story runner) and `seed_one_finished_tier_1_attempt_for_laptop_home_visual.ts` (the seed runner) after `end_tier_1_watched_recording_with_outcome` returns; not from Tend product code. |
| Does not | Emit `run ended` (starters). Update tier 2 scratch state (WR11). |

**`call_run_store_binding_for_tier_1_read_after_n.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Binding adapter** to tier 1 run-store Durable Object (RS1, ST5). Rejected: browser HTTP to run store; SQL opened from product code. |
| Product job | Given `recording_key` and integer **N**, resolve run-store binding on `env`; `idFromName(recording_key)`; invoke run-store **read path** with `display_line_number > N` (RS4, RS7). Return the rows and the places from `read_tier_1_lines_after_display_number`, so a box shows its function and class name. When the poll has a box open, the same call passes the call id and the highest display number the page holds for it, and the read returns only the lines inside that call after that number. When the page asks for value pieces, the same call passes their numbers, and the read returns those pieces. |
| Authority | Object name is the recording key; request body must not select a different key than the binding target (same rule as run-store door). |
| On failure | Propagate binding or DO failure to caller; do not synthesize lines. |
| Called by | `read_tier_1_or_tier_2_watch_lines_for_page` tier-1 branch only. |
| Does not | RS4b dedupe (file 9). Apply `run ended` to catalog (file 6). Append (RS3). |

**`call_dev_log_service_binding_for_tier_2_read_or_delete.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Binding adapter** to dev log service Worker (DL35, ST5). Rejected: browser calling dev log service; HTTP batch append from workbench program. |
| Product job | Two operations via `env.DEV_LOG_SERVICE.fetch(Request)` with plan-locked JSON body: `operation: scratch_read_lines_after_display_number` plus `ephemeral_watch_key` and **N**; or `operation: scratch_delete_bucket` plus `ephemeral_watch_key` (WR11 tab close). URL path on the `Request` is not used for routing (DL35). Handled by `serve_dev_log_service_worker` → subfolder read/delete modules. The read answer carries the bucket's trigger words, the places, whether the build's code record is kept, and, where the read names a call and a display number or value numbers, only those lines or pieces. |
| Read authority | Non-empty `ephemeral_watch_key` must match the bucket being read; service rejects mismatch. |
| Delete | Idempotent delete of missing bucket is acceptable; bucket must not affect home catalog rows (WR11). |
| On dev log unreachable | Fail to caller so poll tick can surface home empty-state copy (screen §3.41) without page calling dev log directly. |
| Called by | `read_tier_1_or_tier_2_watch_lines_for_page` (read); scratch tab close API from `serve_workbench_program_worker` (delete). |
| Does not | Append batches (RS3). Tier 1 run store reads. Mint ephemeral keys (DL34 wrap). |

**`dedupe_watch_line_fragments_after_display_shift.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Pure filter** (RS4b). Rejected: dedupe inside run store on read; dedupe only by line text without fragment keys. |
| Product job | Given an array of watch line rows (tier 1 or tier 2) and the set of keys the page already accepted, return only rows whose key is **not** already in that set. When a DL11 correction shifts `display_line_number`, the same line may arrive again with a new display number; this prevents double draw. Until piece 10.2 the key is `(logical_line_id, fragment_index)`. From piece 10.2 the key is (`program`, `number`). The test that fails until 10.2 is T7. |
| Tier coverage | Same logic for tier 1 poll results and tier 2 scratch poll results (RS4b). |
| Does not | Change **N** on the client. Re-sort tree (run store and append path own order). |

**`read_tier_1_or_tier_2_watch_lines_for_page.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Facade orchestration** for watch lines (ST5). Rejected: page holding run-store or scratch bindings; poll on `storage_insert_seq`. |
| Product job | Parse poll body: `which_watched_recording_tier`, `recording_key_for_tier_1` or `ephemeral_watch_key_for_tier_2`, integer **N**, client-known line identities for dedupe, the call whose inside is open and the highest display number the page holds for it, and the value numbers the page asks for. Tier 1 → file 7 → file 9. Tier 2 → file 8 read branch → file 9. |
| `run ended` | For tier 1, when any returned row is `run ended`, call file 6 for that `recording_key` before or after dedupe in the same tick (same ceremony). |
| Which run store | For tier 1, the attempt row's `run_kept_in` decides: `shared run store` reads only `RUN_STORE`; no mark reads only `OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM`, in whatever form it holds (old table through `join_the_fragments_of_each_dev_log_line_into_one_line.ts`, new tables directly). An unreachable store sets the run-store-unreachable words; it is never a reason to read the other store. |
| Output | JSON line batch for the page: new rows only, post-dedupe, ordered by `display_line_number` ascending. Each row object uses the watch-line field names in the poll response table under **`workbench/whiteboard/`**. |
| Called by | `assemble_poll_tick_response_for_browser` and any single-purpose line poll route on the workbench program Worker. |
| Does not | Build picture layout (file 11). Home rows (file 12). Append lines (RS3). |

**`build_call_tree_layout_from_dev_log_lines.ts`**

| Topic | Rule |
|---|---|
| Pattern | **Layout engine** (DL11, screen §7). Rejected: three separate layout implementations for home tiny picture, run page, and compare; layout computed in the browser (WB20). |
| Product job | Given dev log line rows for one watch (one recording key or one ephemeral watch key), or, for compare, the matched tree of several attempts of the same thing (calls matched by the same caller and the same function in the caller's order, never by call number; screen §5.3), all tree fields present (DL9), rows already in **display order**, produce a versioned layout model: boxes, edges, areas, crossing marks, pile/fold metadata — no HTML. Column = caller depth; row within caller = call order (screen §7.19–21). Same path → same layout (screen §7.24). For the card of one call, it makes the code block from the stored file text of the function, every line numbered, and one band for each recorded moment of that call: the line number and the words. |
| Comparator use | Read-side tree placement uses the same `called_by`, `position`, `call` walk as append ordering; does not re-sort by network arrival. |
| Box and picture size | Every box is 300 pixels wide and 144 pixels high, and rows are 182 pixels apart: `column_width` stays 300, `box_height` is 144, `row_step` is 182, and no box grows for its name. The small whole-run picture fits at most 420 pixels wide and 150 pixels high: its scale is `min(420 / world_width, 150 / world_height)`. |
| Outputs | Full run-page layout; **scaled** layout for home attempt tiny pictures (screen §3.25); compare's one shared map (screen §5.3). Every box carries the build id of its recording. |
| Called by | `build_home_bar_run_and_compare_screen_payloads` when a picture or compare column needs geometry. |
| Does not | Poll (files 7–10). Choose home day or filter. Store lines. |

**`build_home_bar_run_and_compare_screen_payloads.ts`**

| Topic | Rule |
|---|---|
| Product job | Build screen-specific DTOs the page renders without recomputing: **home** rows for day and filter (screen §3); **running bar** tabs and counts (screen §2, WR11); **run page** strip and map payloads (screen §6–7, no side columns on the map); **compare** flip payload and three mark types (screen §5.7–11). It fills `scratch_trigger_words` on each temporary tab and on the temporary-run strip from the read of that tab. For the card, it reads `CODE_RECORD_OF_ONE_BUILD` named by the box's build id and carries `code_of_the_card_shown` into the run page payload. |
| Data sources | Catalog DO queries for thing rows, attempt metadata, notes pointer; for the tab being looked at only, the whole record of that tab's calls and boxes, read with N = 0 on every poll (file 7 or file 8), for the strip, map and walk, together with the places of its build; file 10's new rows feed only `new_dev_log_lines`; file 11 for pictures; first/last call payloads from lines for input/output strips. |
| Home freeze | When client reports home rows frozen (screen §3.38–39), skip heavy home rebuild until refresh or return-to-home. |
| Running tier 1 | Attempts with null `outcome` in catalog plus `run ended` detection from poll; never guess finished without that line (screen §2.17–19, WR6). |
| Scratch tabs | Never in the running count or the running group (screen §2.11); no home row changes on scratch open/close (WR11). |
| Compare | Load lines per selected `recording_key`; first selected attempt is baseline for diff marks; marks only between attempts of the **same** thing (screen §5.11). Match calls across the attempts and ask file 11 for one shared layout; send that layout and every attempt's box contents in one payload, so the page flips between attempts without asking again (screen §5.3–5.4). |
| Called by | `assemble_poll_tick_response_for_browser` and on-demand routes (day change, compare mode). |
| Does not | Allocate attempts (file 4). Delete scratch buffer (file 8). Start runs (file 14). |

**`assemble_poll_tick_response_for_browser.ts`**

| Topic | Rule |
|---|---|
| Product job | ~2×/s (RS4, screen §1 rule 4): one JSON response. Scratch-key discovery runs first. The page sends the tab being looked at first. The program draws the first tab it is sent. The assemble job and the poll draw only the tab being looked at. Reachability words are those of screen §3.41. |
| Client state in request | Open run/scratch tabs, tier, keys, **N**, known fragment keys, home freeze flag, visible screen kind. |
| Order | Scratch-key discovery slice (laptop live watch G) first → for each watching tab, new lines only → file 12 draws the strip and map of the tab being looked at only; other slices when views need update; health probe without exposing a batch URL to the browser (ST5). |
| Called by | Browser poll route on `serve_workbench_program_worker`. |
| Does not | Serve static assets. Run tier 1 ceremony. Mint scratch keys on `/health`. |

**`start_tier_1_thing_again_from_workbench.ts`**

| Topic | Rule |
|---|---|
| Product job | **Run again** (screen §3.42) and **Run with this input** (screen §12): start tier 1 in the background via `starters/` and `story_runner/` (GT10, PR5) — same ceremony as gate/story (file 4 → WR3 in starters → file 5). Return quickly so UI shows new running tab. The things it can start come from `things_the_workbench_can_run_again.ts`, which holds each component's story ids; `POST /workbench/run_component_story` uses that list before it opens an attempt. |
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

Poll JSON field names, pathnames, and HTTP dispatch are locked under **`workbench/whiteboard/`** in this file. The home tiny picture has no line-load cap: it draws the run's boxes from its lines.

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
| Product job | Waits for open work, writes `run ended` with `finished` or `error` (message when error), sends, then closes. **Await** flush completion before returning (DL6 gate path). When a person stops the story, the workbench program writes `run ended: stopped` itself (WR6, WR12). |
| Outcomes | `finished` normal end; `error` uncaught failure with message. `stopped` is not written by this file (DL18, WR12). |
| Idempotency | A second `run ended` in one attempt is answered "already ended" and changes nothing (RS10, T16). |
| Called by | Inside `work` callback from begin. |
| Does not | Update catalog outcome directly (workbench program file 6 on poll). |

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
| Server order | Scratch-key discovery first. The page sends the tab being looked at first. The program draws the first tab it is sent. For each watching tab, new lines are read. The strip and map slices are rebuilt from the whole record of the tab being looked at only. Other slices are rebuilt when their views need update. |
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
| `open_watch_tabs[].client_known_line_identities` | array | The lines the page already holds: objects `{ program, number }` (RS4b). Until piece 10.2 the field is `client_known_logical_line_fragment_pairs` with objects `{ logical_line_id, fragment_index }`; the test that fails until 10.2 is T7. |
| `compare_selection_when_visible` | object, optional | When `which_screen_is_visible` is compare-related. |
| `compare_selection_when_visible.list_of_recording_keys_in_flip_order` | string[] | Selected attempts, same thing only (screen §5.11). |
| `compare_selection_when_visible.which_recording_key_is_baseline` | string | First-selected baseline key. |
| `walk_ui_state_when_finished_run` | object, optional | When the active tab is a **finished** tier 1 run (walk mode). |
| `walk_ui_state_when_finished_run.walk_step_index` | integer ≥ 0 | UI step index; **not** poll **N**. |
| `walk_ui_state_when_finished_run.total_walk_step_count` | integer | Server may echo or override from lines when strip slice is built. |
| `ephemeral_watch_keys_closed_by_user_this_session` | string[] | Ephemeral keys for scratch tabs Swaraj closed this browser session. Closing a scratch tab puts its key here. Poll must not put these back in `new_ephemeral_watch_keys_to_open_tabs_for` (laptop live watch G). |
| `last_poll_generation_seen_for_scratch_discovery` | integer ≥ 0, optional | Client watermark for scratch-key discovery; omit on first poll when zero. The page moves it forward only when a poll answer has been applied. |
| `last_dev_log_service_start_id_seen` | string, optional | Start id from the previous poll response; lets discovery continue after the dev log service restarts. The page moves it forward only when a poll answer has been applied. |
| `call_id_whose_inside_is_open` | string, optional | The call whose box the person has opened. The answer carries the lines inside that call only (RS4). |
| `highest_display_line_number_page_holds_inside_the_open_call` | integer ≥ 0 | Required when `call_id_whose_inside_is_open` is present. The highest display number the page holds for that call; 0 on the first poll after opening. The answer carries only lines inside that call after this number (RS4). |
| `call_id_whose_card_is_shown` | string, optional | The call whose pinned card is shown. When set, the answer carries `code_of_the_card_shown` for it (from piece 10.4). |
| `call_id_whose_following_card_is_shown` | string, optional | The call whose following card is shown, whether or not a pinned card is also open. When set, the answer carries `code_of_the_following_card_shown` for it. |
| `value_numbers_the_page_does_not_hold` | array, optional | Top-level field of the poll request; the workbench program reads it there. Objects `{ program, value_number }` for stored values the page asks for (DL36). The text is looked up by both the program and the value number. |
| `laptop_time_zone_for_civil_day` | string | Required. The page always sends the laptop's time zone. Today, and the day a kept run belongs to, is the laptop's local civil day. There is no setting. When it is missing, the poll is refused with 400, so no other day can be shown as today. |

**Poll response JSON (200 from same route).**

| Field | Type | Meaning |
|---|---|---|
| `poll_server_response_version` | `1` | Wire version. |
| `reachability` | object | Binding health for the page (screen §3.41). |
| `reachability.whether_run_store_binding_reachable` | boolean | |
| `reachability.whether_dev_log_service_binding_reachable` | boolean | |
| `reachability.reachability_message_for_page` | string, optional | Exact words of screen §3.41 when a binding fails. |
| `per_tab_new_watch_lines` | object | Map keyed by `recording_key_for_tier_1` or `ephemeral_watch_key_for_tier_2`. |
| `per_tab_new_watch_lines.<key>.new_dev_log_lines` | array | New rows only, post-dedupe, ascending `display_line_number`. |
| `per_tab_new_watch_lines.<key>.highest_display_line_number_in_batch` | integer, optional | Hint for client **N** advance. |
| `per_tab_new_watch_lines.<key>.trigger_words_for_temporary_run` | string, optional | A temporary run's trigger words are the method and the path of the request that opened it (`POST /situation/accept_write`), or the component's declared alarm trigger words and the situation id for a retry alarm that no story started (such as `notice delivery retry · S-bloom-...`; when none are declared the words are `alarm retry`). Absent for a kept run and when the workbench does not know it. |
| `value_pieces_for_page` | array, optional | Objects `{ program, value_number, piece, pieces, text }` for the values the page asked for (DL36). |
| `bar_screen_slice` | object, optional | Tabs, running strip, overflow (screen §2). |
| `home_screen_slice` | object, optional | Home rows and chrome when rebuilt. |
| `run_strip_screen_slice` | object, optional | Active run tab strip. |
| `run_map_layout_slice` | object, present on every tick while the tab being looked at is a run or scratch tab | Precomputed layout + box contents (WB20); **SVG/HTML** paint inputs only. The assemble job and the poll draw only the tab being looked at. When a box is open, it holds `lines_inside_the_call_whose_inside_is_open` in DL11 order, only the lines after the number the page holds for that call. |
| `code_of_the_card_shown` | object, optional | Present only when the request sets `call_id_whose_card_is_shown`: `build`, `file`, the function's first and last line, the stored text of those lines each with its number, and the bands for that call's recorded moments, each band a line number and its words. A band's line number is its moment's place row's line; a kind adds no field of its own for it. From piece 10.4. No other tick carries code, so the box slice stays within RS4's budget. |
| `code_of_the_following_card_shown` | object, optional | Present only when the request sets `call_id_whose_following_card_is_shown`, in the same shape as `code_of_the_card_shown`. |
| `compare_flip_screen_slice` | object, optional | One shared map + per-attempt box payloads (screen §5). |
| `profile_flags_slice` | object, optional | When profile flags changed since last tick. |
| `new_ephemeral_watch_keys_to_open_tabs_for` | string[] | New tier‑2 ephemeral keys since client's scratch-discovery watermark, excluding keys in `ephemeral_watch_keys_closed_by_user_this_session` (laptop live watch G). Client adds each key as an open scratch tab and then includes it in `open_watch_tabs` on later ticks. |
| `scratch_trigger_words_for_new_temporary_runs` | object, optional | Map from each newly listed ephemeral watch key to its trigger words, so the first paint of its striped tab shows the trigger words already known, never `unknown trigger`. |
| `poll_generation_for_scratch_discovery` | integer | Monotonic generation the client echoes as `last_poll_generation_seen_for_scratch_discovery` on the next tick. |
| `dev_log_service_start_id` | string | Opaque id the dev log service mints once each time it starts; the client echoes it as `last_dev_log_service_start_id_seen`. |

**Watch line row objects** inside `new_dev_log_lines` carry the fields of table 1.2 and **`display_line_number`**. Until piece 10.2 they still carry the old fields `logical_line_id`, `fragment_index`, `fragment_count`, `run`, `call`, `called_by`, `position`, `part`, `where`, `moment`, `payload_json`. The test that fails until 10.2 is MK1.

**GET `/workbench/active_profile` response.** JSON object with snake_case keys the page needs: `which_simulation_profile_is_active`, `whether_scratch_watches_are_allowed`, `which_view_depth_on_whiteboard`, `whether_whiteboard_shows_simulation_start_and_scale_controls`, `how_many_milliseconds_between_whiteboard_polls`, and related CFG booleans from the active `.jsonc` profile.

**Non-poll POST bodies (snake_case).**

| Route | Required fields |
|---|---|
| `/workbench/scratch_delete_bucket` | `ephemeral_watch_key_for_tier_2` |
| `/workbench/run_again` | `thing_name` |
| `/workbench/run_with_edited_input` | `thing_name`, `edited_input_json` |
| `/workbench/attempt_note_read` | `recording_key_for_tier_1` |
| `/workbench/attempt_note_save` | `recording_key_for_tier_1`, `note_plain_text` |
| `/workbench/run_component_story` | `component`, `story_id`, `terminal_start_id` (optional; the terminal sender always sends it) |
| `/workbench/stop_story_run` | `recording_key`, or `terminal_start_id` (the id the terminal made for this start) (WR12). From piece 10.7. |
| WB19 simulation routes (plan 1 stub) | Any body → JSON `{ outcome: not_available_yet, reason_plain_text: … }` until open item 8 |

**HTTP dispatch on the workbench program address (locked behaviour).** Every browser or starter request hits `serve_workbench_program_worker.ts` `fetch(request)`. The Worker reads `request.method` and the **pathname** from `request.url` (the part after the host, for example `/` or `/whiteboard/app.js`). The **full URL** string includes scheme and host; routing uses **method + pathname**, not the address bar alone.

| Order | When method and pathname match | Body | Server calls | Response |
|---|---|---|---|---|
| 1 | `GET` and pathname is `/` or the configured whiteboard **shell** path | None (normal browser navigation sends no body) | Read static **index** HTML from whiteboard assets | `200` `text/html` |
| 2 | `GET` and pathname matches a whiteboard **static asset** (`.css`, `.js`, fonts, icons) | None | Read that file from bound or bundled assets; set matching `Content-Type` | `200` bytes of file |
| 3 | `GET` and pathname is **`/workbench/active_profile`** | None | `expose_active_workbench_profile_to_page` | `200` JSON |
| 4 | `POST` and pathname is **`/workbench/poll_tick`** | Poll request JSON (table above) | `assemble_poll_tick_response_for_browser` | `200` poll response JSON |
| 5 | `POST` on **`/workbench/scratch_delete_bucket`**, **`/workbench/run_again`**, **`/workbench/run_with_edited_input`**, **`/workbench/attempt_note_read`**, **`/workbench/attempt_note_save`**, **`/workbench/run_component_story`**, and from piece 10.7 **`/workbench/stop_story_run`** | Action JSON (table above) | Matching modules in `workbench_program/` (`run_component_story_through_private_door.ts` for `/workbench/run_component_story`) | `200` or error JSON |
| 6 | Starter **binding** routes only (not browser) | JSON per GT10 ceremony | Files 4–5, etc. | JSON |
| 7 | Anything else | — | — | `404` |

**POST `/workbench/run_component_story` answer.** JSON with snake_case keys: `thing_name`, `attempt_number_for_thing`, `recording_key`, `outcome` (`finished` or `error`) and `error_message` (present only when `outcome` is `error`). The route uses the component's story ids from `things_the_workbench_can_run_again.ts` before it opens an attempt. An unknown component or story id opens no attempt: the answer has only `outcome` = `error` and an `error_message` that names the known ids.

**Rejected:** Using `GET` with a body for poll. Using one pathname for both HTML and JSON without `Content-Type` distinction. Browser calling run store or dev log service URLs.

**Whiteboard client files (locked table).** Static shell plus TypeScript listed below. Optional **lazy** dynamic `import()` for map paint modules after first run-tab open (fixed URL or path in bar does not change this).

| File | Product job | Main rules |
|---|---|---|
| `index.html` | One HTML shell: regions for bar, home, run strip, map mount, compare mount. Loads one client bundle entry. | WB1, screen §1 |
| `whiteboard_layout.css` | Shared layout and typography for bar, home, run, compare (greys, borders; screen parts). | WB18, screen §1.6–7 |
| `boot_whiteboard_client_on_first_load.ts` | After bundle runs: resolve DOM mount points; `fetch` active profile once; create empty tab/poll state; start poll loop. | ST5, CFG |
| `hold_open_tabs_and_poll_cursor_state.ts` | In-browser memory: open tabs, tier, keys, **N** per watch tab, RS4b dedupe keys, home freeze, visible screen kind, compare selection, the call whose inside is open and the highest display number held for it; **`ephemeral_watch_keys_closed_by_user_this_session`** set and scratch-discovery watermark for poll (laptop live watch G). The watermark and the start id move forward only when a poll answer has been applied. A new scratch key is skipped if it was closed this session or is already open. Closing a scratch tab puts its key in the closed set. | RS4, RS4b, screen §2–5 |
| `run_poll_loop_against_workbench_program.ts` | Timer from profile or default ~500 ms; build poll JSON from state; `POST` poll route; on `200`, hand JSON to applier; on failure, surface reachability copy path. | RS4, ST5 |
| `apply_poll_tick_json_to_screen.ts` | Parse tick JSON; call bar, home, run strip, map, compare renderers only for slices present; when `new_ephemeral_watch_keys_to_open_tabs_for` is non-empty, open scratch tabs for those keys (not in closed set) before applying line slices. | WB20, laptop live watch G |
| `render_top_bar_from_tick_payload.ts` | Paint bar, tabs, running strip, overflow list from server slice. | screen §2 |
| `render_home_rows_from_tick_payload.ts` | Paint home filters, day chrome, rows and tiles from server slice; emit clicks for open attempt, run again, compare choosing. | screen §3 |
| `render_run_strip_from_tick_payload.ts` | Paint run strip under bar on the tab being looked at: a kept run as screen §6, a temporary run as screen §6 temporary-run strip. | screen §6 |
| `paint_run_map_from_layout_payload.ts` | Paint the call map with **HTML and SVG** elements from precomputed layout and box DTOs only (not Canvas); optional lazy-loaded chunk. | WB20, screen §6–9 |
| `render_compare_flip_from_tick_payload.ts` | Compare tab: one map, flip attempts from server slice. | screen §5 |
| `handle_notes_and_run_again_actions.ts` | Non-poll `fetch` for notes load/save, run again, run with edited input, compare enter; does not mutate **N** directly. | screen §12, §3.42 |
| `send_scratch_tab_close_to_workbench_program.ts` | On scratch tab close: `fetch` delete route and wait for the answer. Only when the delete succeeds does the tab leave state, its key go into the closed set, and the poll branch for that key stop. If the delete fails, the tab stays and the page says: The close did not finish. | WR11, screen §2.10 |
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
| Product job | Fan-out tick slices to bar, home, strip, map, compare renderers; update **N** and dedupe sets from new line batches when draw succeeds; move the highest display number held for the open call forward only when its inside lines are drawn. |
| Does not | Parse dev log rows into layout. Skip updating **N** when draw failed. |

**`paint_run_map_from_layout_payload.ts`**

| Topic | Rule |
|---|---|
| Product job | Idempotent paint from server layout DTOs: boxes, edges, areas, marks, live highlights when slice says so. It draws the card's code block: every line with its number, the bands behind the lines they mark, and the words at their end. Use **HTML and SVG** in the DOM only — not Canvas, not WebGL. |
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

**Session fields (conceptual).** In-memory only: profile flags; tabs with tier and keys; per-tab poll cursor **N** and RS4b dedupe set; visible screen kind; home freeze; compare selection; **walk_step_index** when walking a finished run; the call whose inside is open and the highest display number held for it; the value numbers the page asks for. The poll loop maps these to the **Poll request JSON** field names above (`open_watch_tabs`, `walk_ui_state_when_finished_run`, etc.).

**`index.html`**

| Topic | Rule |
|---|---|
| Product job | Shell with mount ids: `whiteboard-bar`, `whiteboard-home`, `whiteboard-run`, `whiteboard-run-strip`, `whiteboard-map`, `whiteboard-compare`, `whiteboard-reachability`. One module script entry. |
| Does not | Embed attempt data or server secrets. |

**`whiteboard_layout.css`**

| Topic | Rule |
|---|---|
| Product job | Greys, borders, patterns per screen parts; `.wb-from-code` versus `.wb-ui-word`; scratch stripe exclusive to tier 2 tabs. Opened tabs sit in `.opened-tabs-group` with `overflow-x: auto`. `html` and `body` use `overflow-x: hidden`, so the page never scrolls sideways. The running group stays at the right edge. The card's code uses fixed-width type, line numbers in a lighter tone, a grey band behind a marked line, and the words at its end in bold. |
| Does not | Encode business logic. |

**`render_top_bar_from_tick_payload.ts`**

| Topic | Rule |
|---|---|
| Product job | Patch bar DOM from server bar slice; wire Home, tab select, tab close, running overflow. Opened tabs sit in one group that scrolls sideways inside the bar. The page never scrolls sideways. "nothing running" or the running count stays at the right edge. A scratch tab that opens by itself is brought into that group's visible part, and the screen already showing does not change. |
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
| Product job | Patch strip for the tab being looked at. A kept run uses screen §6 points 1 to 6, and from piece 10.7 point 7. A temporary run uses the temporary-run strip of screen §6. When a temporary run's lines are gone, the strip says exactly: This temporary run's lines are gone. Close the tab. |
| Called by | `apply_poll_tick_json_to_screen` when a run or scratch tab is looked at and the strip slice is present. |
| Calls | `handle_notes_and_run_again_actions` for Notes and Compare with…, on a kept run only. |
| Does not | Paint map. Show Notes, Compare, an attempt number, or Stop on a temporary run. |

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
| Product job | POST scratch delete route and wait for the delete. On success, `hold_open_tabs_and_poll_cursor_state.remove_tab`. On failure, keep the tab and show: The close did not finish. |
| Called by | Bar close on tier 2 tab. |
| Does not | Delete tier 1 catalog rows. Remove the tab before the delete answer returns. |

**`handle_walk_and_map_keyboard.ts`**

| Topic | Rule |
|---|---|
| Product job | Keyboard and map tool events for walk (finished run) and pan/zoom/follow; updates walk step index in state. |
| Called by | Document listeners registered from boot or strip. |
| Does not | Compute layout; run while live strip hides walk controls. |

No extra on-map copy is required for `surface` in plan 1 (part 13, DL10 table). WB13-a is the check for WB13; there is no golden stopwatch.

## Plan 1 workbench security block (factory six questions)

Answers apply to **workbench plan 1 only**, not Tend product components. Full T-A/T-B suites grow when Situation Registrar exists. `knowledge_base/software_factory_with_coding_agents.md` holds the complete factory security index.

1. **Branches touched (of 17):** 1 (input to whiteboard — edited JSON on run-again; XSS if DOM building is unsafe), 7 (network — same-origin poll and actions only; DL35 binding-only batch path), 8 (Bloom/Bob isolation — gate tests TS; workbench catalog is not multi-tenant product data), 9 (build — Wrangler pipeline, no agent-written secrets in repo), 11 (audit — dev log lines are builder evidence, not customer PII in plan 1 fixtures), 17 (builder UI — workbench is operator tooling).
2. **Actors and data:** Builder browser → workbench program Worker → bindings → run store / dev log service / catalog DO. Tend product code never talks to the page. Watched Workers push batches; page never appends (ST5, RS3).
3. **Cross-shop failure (plan 1):** TS4 Bloom must not read Bob's store. Unrelated to whiteboard poll; gate enforces simulated business modules.
4. **AI as attacker (plan 1 scope):** No product AI in plan 1. Risk is **implementing agent** weakening ST5 or minting keys in the page — rejected by WB10, GT5, WR3.
5. **Kill switch:** CFG profile off; `whether_all_moment_kinds_are_recorded` off (DL16); stop dev log service; disable scratch (WR8). Simulation WB19 Stop — behaviour open item 8. A stuck story is stopped by the owner from the terminal or with a Stop button on the page (WR12). No clock stops it.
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

---

## The tests of this plan

These are the tests this plan holds. "Exact yet?" says whether the expected result is a value a machine can compare. Every row measures the effect itself and names the broken version it must fail on.

| Test ID | Checks | Given | When | Then | Exact yet? | Broken version |
|---|---|---|---|---|---|---|
| RS4-a | RS4, allowed | The run store holds line 1 `went in`, line 2 `changed`, line 3 `came out` | The page asks what comes after number 1 | Exactly line 2, then line 3 | Yes | A reader that returns some lines but not exactly line 2 then line 3 |
| RS4-b | RS4, edge | The same three lines | The page asks what comes after number 3, the last line | Not written. The owner's own exercise | No | A reader that returns line 3 again |
| CL3-a | CL3, forbidden | `business_calendar_clock_for_priya` is Thursday 09:00. `wait_timer_clock_for_same_situation` is Thursday 08:00 | Only the first clock is advanced to Thursday 10:00 | The second clock still reads Thursday 08:00 | Yes | One shared clock |
| CL3-b | CL3 and CL4 | As CL3-a, with one follow-up tied to the first clock | The first clock is advanced to 10:00, and the alarms tied to it are fired | That follow-up fires once. Nothing tied only to the second clock fires | Needs the names of the things that fire | A follow-up that fires twice, or a follow-up tied only to the second clock |
| CL2-a | CL2, allowed | The clock is Thursday 09:59. A follow-up is scheduled for 10:00 | The clock is advanced to Thursday 10:00, and the alarm is fired by the test helper | The clock reports 10:00, and the alarm handler ran once, on a stub Worker | Needs the clock's name and a date | The handler does not run, or runs twice |
| CL6-a | CL6, forbidden | `business_calendar_clock_for_priya` is Thursday 10:00. No story flag | The clock is moved to Thursday 09:00 | Refused | Needs the exact words | The clock moves backward with no story flag |
| CL6-b | CL6, allowed | The same, with a story ID that the plan lists as allowing backward time on that clock | The same step | Accepted, and the result matches the story | No such story is named | The allowed story is refused |
| TS4-a | TS4, forbidden | Bloom and Bob are loaded. Bob has record `B-1`, only in Bob's store | Test code acting as Bloom asks for `B-1` | **Refused** with product refusal (`outcome: refused`). Nothing of Bob's is in the response | Yes | Empty rows instead of a refusal |
| MK1 | DL36, DL11 | Watched copy runs `rename("rose")` | The stored `function_went_in` row for that call | `data.given` holds `flower "rose"` | Yes | Names only |
| MK2 | DL36 | An async function answers `"paid"` | The stored `function_came_out` row | `data.answer` is `"paid"` | Yes | The answer is the promise |
| MK3 | DL22 | `.filter(callback)` on rose, lily | The stored callback lines | rose → `true`, lily → `false`; each is its own callback box, and both hang under the filter call | Yes | Callbacks left out |
| MK4 | DL36 | `JSON.parse('{"flower":"rose"}')` | The stored outside-call lines | in: the text; out: `{flower:"rose"}` | Yes | One line only |
| MK5 | DL36 | `JSON.parse("not json")` | The stored `function_came_out` or outside-call ending | left by `SyntaxError` with its message | Yes | Error missing |
| MK6 | DL36 | `basket.set("rose", 12)` | The stored lines around that call | before `Map{"lily"=>2}`; after `Map{"lily"=>2,"rose"=>12}` | Yes | No "after" |
| MK7 | PR17, DL37 | `Order.create("rose", 1299)`, where `Order` has fields `flower` and `price` and `create` checks the price with `price_is_a_number` before `new` | The stored `constructor_born` row | `object`: `Order #1{flower:"rose",price:1299}`, made through `Order.create`, checked by `price_is_a_number` | Yes | Check not named |
| MK8 | DL37 | `new FlowerShop("Pune")`, where `FlowerShop extends Shop`; Shop's constructor takes `name` and sets `name` and `flowers` (an empty list); FlowerShop's constructor takes `city`, calls `super("Bloom")`, and sets `city` | The stored `constructor_born` row | one `constructor_born` line, written after FlowerShop's constructor is done; `object`: `FlowerShop #1{name:"Bloom",flowers:[],city:"Pune"}`; `given`: `city "Pune"` then `name "Bloom"`, in chain order | Yes | Logged too early |
| MK9 | DL37 | Two orders, made by the fixture as the first objects the run copies, each changed | The stored object numbers and the drawn `field_changed` line | `#1` and `#2`, both orders' `price` going 10 → 12; the drawn line shows that field, and the drawn line for the second order shows `Order #2` | Yes | No object numbers |
| MK10 | DL22 | `order.total` | The stored getter lines | one line, 2598 | Yes | Two lines |
| MK11 | DL36 | `order.new_price = 999` | The stored `setter_write` row | given `value 999` | Yes | Value missing |
| MK12 | DL36 | `delete order.discount`, whose value was 100 | The stored `field_changed` row | old 100, deleted `true`, no new | Yes | Looks like "nothing" |
| MK13 | DL36 | `shown` set, then changed | The stored `local_changed` rows | `"red"`; then `"red"` → `"red rose"` | Yes | Old value read late |
| MK14 | DL36 | nested `add_one` changes `calls` | The stored `local_changed` row | 0 → 1, belongs to call 1 | Yes | Owner missing |
| MK15 | DL25 | `switch (status)` with `"new"` | The stored `branch_taken` row | way `default` | Yes | Way missing |
| MK16 | DL25 | `? :` with 5 | The stored `branch_taken` row | `built_on === 6` is `false` | Yes | Not logged |
| MK17 | DL25 | `greet()` with a default | The stored line of that call | default used: `"friend"` | Yes | Not logged |
| MK18 | DL25 | A loop left by `break` | The stored `loop_ended` row | 2 rounds, `break` | Yes | No reason |
| MK19 | DL25 | A wait that fails | The stored `await_suspended` and `await_resumed` rows | waits, then "card refused" | Yes | Failure missing |
| MK20 | DL25 | `yield 101`, answered, closed early | The stored yield rows | 101, `"thanks"`, 102, `"stop"` | Yes | Value back or closing missing |
| MK21 | DL25 | Thrown on line 72, caught on line 77 | The stored `threw` and `caught` rows | the same error `#1` in both | Yes | `caught` missing |
| MK22 | DL25 | `finally` after a return | The stored `finally_ran` row | ran after a return | Yes | Always "the end" |
| MK23 | DL12 | A refusing answer | The stored answer line | `refused: built_on_old_version` | Yes | Mark missing |
| MK24 | WR7 | A call through `env` | The stored outside-call lines | the address in; 200 out | Yes | One line only |
| MK25 | DL12 | `UPDATE orders…` | The stored `saved` mark | `status`: `new` → `paid` | Yes | Old read after the save |
| MK26 | DL25 | `price_of` inside itself | The stored `function_went_in` rows | levels 1, 2, 3 | Yes | No level |
| MK27 | DL11 | Two calls at once | The stored `called_by` fields | rose under call 2, lily under call 3 | Yes | One shared caller |
| MK28 | DL38 | A list at the top of a file | The stored code record of that build | kept once with the code | Yes | Not kept |
| T1 | DL8 | The registrar, built by real `wrangler deploy --dry-run --minify` | A machine reads the built file | 0 workbench files among its sources; none of these texts in the built file: `DEV_LOG_SERVICE`, `workbench-dev-log-service`, `x-workbench-recording-door`, `recording_context_snapshot`, `make_one_line`, `watch_a_program_entry`, `ReceiveDevLogLines`, `$stored_value`, and every moment-kind name in `list_of_moment_kinds.ts` | Yes | Today's entry file |
| T2 | DL8 | Run that built file and send one request | Count requests to the log service | 0 requests to the log service | Yes | A product file imports a workbench module |
| T3 | DL30 | `payment_key` holds a made-up key; the same key appears in a sentence; one of the program's own secrets, with an unknown shape, appears in a link | Read the stored rows | None of the three is stored | Yes | Each way of hiding switched off in turn |
| T4 | DL30 | Make hiding throw | Read the stored value | The whole value is hidden | Yes | The value is stored |
| T5 | DL29 | A loop of 1,200 rounds, each making one call | Read the stored rows | 500 rounds and 500 inner calls stored; one limit line; `loop_ended` says 1,200 | Yes | 1,200 stored, as today |
| T6 | DL29 | `.map` over 1,200 items | Read the stored callback rows | 500 callbacks stored | Yes | Callbacks not counted |
| T7 | DL11, RS8 | A fixture of exactly 13,879 lines. A test driver loop, not watched, runs 3,469 rounds; each round calls one watched function `t7_middle`, which calls one watched function `t7_inner`, and each call makes exactly its `function_went_in` and `function_came_out` (4 lines a round). Then the driver calls watched `t7_last`, which makes its 2 lines and calls nothing. The run's starter writes `run ended`. The lines are sent in 3 deliveries: 5,000, 5,000 and 3,879. | Read display order and which RS8 path ran | Order as made: for each round, `t7_middle` went in, `t7_inner` went in, `t7_inner` came out, `t7_middle` came out; then `t7_last` in and out; then `run ended`. Fast path each time. | Yes | Each call's own lines placed before its inner calls |
| T8 | RS6 | Send one delivery twice; also cut the answer off after the save | Read the stored rows | Each line stored once | Yes | No unique key |
| T9 | DL39 | The service fails twice for delivery 2 of 3 | Read stored rows and the page words | Deliveries 1 and 3 stored; the page names the exact number missing | Yes | Dropped silently |
| T10 | DL36 | The delivery that carries value 7 is dropped; a later line uses the same value | Read the later delivery and the page | Value 7 is sent again and shown | Yes | The line points to nothing |
| T11 | DL15 | One 3 MB text | Read the stored pieces back | 6 pieces or more, read back byte for byte | Yes | Cut inside a character |
| T12 | DL4 | Log the function that receives a request, then read its body in the product | Read what the product received | The product reads the whole body | Yes | Copying reads the body first |
| T13 | DL4 | Service down, slow, or answering 400 | Compare status, body and product rows | Same status, same body, and the same rows in the product's own database | Yes | The error reaches the product |
| T14 | DL35 | POST a delivery to the service's open port | Read the answer and the store | 404, nothing stored | Yes | Today's door accepts it |
| T15 | WR7 | Send a forged door header | Read the inner program's recording | The inner program gets the real value, or none | Yes | The forged value passes |
| T16 | DL18, RS10 | End a story twice | Read the stored `run ended` | The first outcome stays | Yes | The second overwrites it |
| T17 | RS9 | Open a run saved before the new form | Read the drawn map | The same boxes as before | Yes | The old table is not read |
| T18 | DL41 | Add a made-up kind | Count changed files and read the page | One folder and one list line change; the line appears on the page | Yes | Another file must change |
| T19 | DL40 | Make 40 MiB of lines with no wait | Read the product answer and the stored rows | The product answers the same; a limit line is stored | Yes | The program runs out of memory |
| T20 | WR11 | Fill temporary memory, then send a curl | Read old buckets and the page words | Old runs stay; the page says memory is full | Yes | An old run disappears |
| T21 | DL31 | Deploy with no stage; with `simulation`; with `beta` | Read which sources the build used | No copy used; copy used; build fails | Yes | The copy is deployed to beta |
| T22 | PR17 | Create a data object with a wrong input. The subject class is `WatchedRecordingContext`, called as `WatchedRecordingContext.create` with a `tier_1` input that has an empty recording key. The gate spec `refuse_a_product_data_class_with_a_public_constructor.spec.ts` also scans every product data class for a public constructor without `create`, and its broken version is a fixture class under `workbench/tests/gate/` with a public constructor. | Catch the throw and look for the object | `create` throws, and no object exists | Yes | Public constructor |
| T23 | DL42 | A story sets an alarm for 30 seconds later, the story ends, then the alarm rings | Read the finished attempt's stored rows, the alarm run's stored rows, and the two screens | The finished attempt's stored lines are unchanged. Its screen shows exactly: set an alarm · it rang 30 s later · open. Opening that line shows one kept run whose stored lines are only the alarm's. That run's screen says: set by attempt 3. The alarm run holds `joined_to_recording_key`, `joined_to_attempt_number`, `set_at` and `rang_at`. | Yes | Only `fetch` is wrapped; or the alarm's lines are appended to the finished attempt |
| S1 | DL43 | Start a story whose third function never answers, then poll while it waits | Read the stored rows | `function_went_in` of that function is stored within 1 s; the run is "running" | Yes | Lines sent only at the end, as today |
| S2 | WR12 | Ctrl+C on S1 | Read the stored `run ended` and the exit code | One `run ended: stopped`; exit code 1 | Yes | The run stays running |
| S3 | WR12 | Press Stop on S1 while a terminal waits | Read the stored line and the terminal | The same stored line; the terminal returns within 2 s with exit code 1 | Yes | The terminal hangs |
| S4 | RS10 | Send `finished` and `stopped` at the same moment, 50 times | Read the store, the page and the terminal | Exactly one ending each time; page, terminal and store agree | Yes | The last one wins |
| S5 | WR12 | Stop the registrar process, then press Stop | Read the stored ending | `stopped` | Yes | Stop waits for the registrar |
| S6 | WR12 | Stop the log service, then press Stop | Read the page words and the run state | "Could not stop: the log service is not running. Start it with `npm run workbench-on-laptop`."; the run is still running; Stop works after a restart | Yes | It says "stopped" although nothing was stored |
| S7 | RS10 | Press Stop twice within 100 ms | Read the stored endings and the second answer | One ending; the second answer is "already ended: stopped" | Yes | Two endings |
| S8 | RS10 | Deliver 12 lines after the ending | Read stored rows, the count, and the sender's answer | 0 stored; the count is 12; the sender gets 200 and does not retry | Yes | They are stored after the ending |
| S9 | WR12 | Ctrl+C before the attempt opens | Read the ending once the attempt opens | The attempt ends as `stopped` | Yes | It runs on |
| S10 | DL18 | Leave S1 for 10 minutes | Read the run state | Still "running" | Yes | A clock ends it |
| S11 | WR12, DL18 | Start a story, restart the workbench program, then press Stop on the old run still shown as running | Read the attempt word after the restart, the stored ending and the page | The attempt still shows `running` after the restart; then one `run ended: stopped`; the page says stopped; the open call shows "never came out" | Yes | The restarted program writes `no ending record`, or cannot stop the old run, or a second run is opened |
| MAP1 | screen §6.9; machine check on the page code | A finished run whose whole picture is wider than the map | Read the opening zoom and the drawn boxes | The run opens at 100 percent zoom, with step 1's box at the top left of the map's visible area. It is not shrunk to fit the whole run. 100 percent is the zoom at which a box's name is drawn at the page's normal text size. | Yes | Opens showing the whole run, scaled to fit |
| MAP2 | screen §8.14; machine check on the page code | Click "follow the run" on a finished run | Read the walk step and the zoom | Follow goes to step 1 at 100 percent zoom | Yes | Follow keeps the opening zoom |
| MAP3 | screen §7.4; machine check on the page code | A function name that needs three lines | Read the box size and the drawn name | Every box has the same width and height, tall enough for a name on three lines. The name wraps and is never cut off. | Yes | A name is cut off, or boxes differ in size |
| MAP4 | screen §6.16; machine check on the page code | Open a finished run | Read the small whole-run picture's width | The small picture is wider than the picture piece 10.1 draws | Yes | The 10.1 width stays |
| RS3-a | RS3, forbidden | A component's code. In this plan, sample code | The scan reads its imports | No import of the run store | Yes, once the sample exists | A sample that imports the run store |
| RS6-a | RS6 | One run | 300 lines are sent | 300 are stored, with no duplicates | Yes | A second send of the same lines stores them again |
| WB10-a | WB10, forbidden | The run store cannot be reached | The same request is sent as when the store is healthy | The same status and body. No waiting on the store | Needs the status and body | The product waits on the store, or answers differently |
| WB13-a | WB13, edge | A finished run with many walk steps, many boxes and a pinned card | The real Next/arrow handler runs once on the populated layout (Vitest, no browser) | Wall time from handler entry to DOM patch complete ≤ 100 ms; unaffected boxes keep their DOM nodes; unchanged polls do not repaint | Yes (threshold in test) | An apply path slower than 100 ms, a full map rebuild on a step, or a repaint on an unchanged poll |
| CFG2-a | CFG2 and WB19 | The quiet laptop profile, then the full simulation profile | The whiteboard is opened under each | Hidden under the first, shown under the second | Yes | Simulation controls shown under the quiet profile |
| ST5-a | ST5, forbidden | Whiteboard client modules under `workbench/whiteboard/` | Gate scans imports and HTTP call sites | No import of run-store, log-service, or scratch-buffer paths. Poll, profile, and action requests use only workbench program relative routes (`/workbench/…`) | Yes | A client module that calls the log service |
| SD4-a | DL6 on the deploy | The deployed simulation | A batch is sent with `ctx.waitUntil`; and one without | With: the lines are in the run store. Without: the lines are missing, and the send path fails review | The second half is not a machine check yet | A send with `ctx.waitUntil` whose lines never reach the run store |

---


### The workbench feedback checks

| ID | Rule | Given | When | Then | Broken version proved |
|---|---|---|---|---|---|
| 10.7-retry-trigger | DL42, screen §2.9, §6 | A retry alarm that no story started runs as temporary work | Read the recording's trigger and draw its tab and strip | Both show the component's declared alarm words and the situation id, never `unknown trigger`; generic fallback is `alarm retry` | The alarm origin renders no trigger words or drops the situation id |
| 10.2-first-tick-trigger | screen §2.9, poll response | A poll discovers a new scratch key with its trigger words already known | Apply the poll and paint the bar and strip | The first paint shows the real words and the striped tab; no `unknown trigger` appears | The discovery list drops the words |
| 10.2-bar-overlay | screen §2.3a | Many opened tabs overflow and running tabs overflow to `+N more` | Read CSS and draw the bar | A thin absolute overlay indicator sits on the bottom border with no native scrollbar or layout height; Home stays left; the more list is inside a visible bar | The bar clips with overflow hidden or shows a native scrollbar |
| MAP5-box-overflow-hint | screen §7.5–6 | One fixed 300×144 box overflows and another fits | Draw both and read CSS/hint state | Moments clip inside the inner wrapper with one-line labels; only the overflowing box shows `… more`; clicking opens the full card | Overflow is never reported |
| 10.5-card-readability | screen §1.2, §11.9 | Card data holds nested objects, arrays and a stored-value mark inside JSON | Read the card blocks | Nested values are indented two spaces per level and the mark is never drawn escaped | Card blocks stay compact |
| 10.5-card-step-data | screen §10.7b, §11.20 | A call records a new-kind moment and a saved change at later steps | Read its boxes and cards at earlier and current steps | New-kind moments, saved changes and refusals appear only from their recorded step in both boxes and cards | Future data appears before its step |
| 10.6-card-follow-pin-step | screen §10.7a, §11.14–20 | Click a box, step, pin, open another, minimize, scroll, Escape | Read the following and pinned cards and DOM | Click opens unpinned following; stepping moves it and updates its exact step state; pin keeps a dedicated card; a following card opens beside it; minimize/restore, scroll preservation and Escape order hold | Box click opens no following card |
| 10.6-follow-sets-step-one | MAP2, screen §6.9, §8.14 | Finished populated multi-step run at rest with moved zoom | Click follow or press F | The walk goes to step 1 not at rest, the follow button hides, and the view returns to 100 percent zoom | Follow only moves the viewport |
| 10.6-card-scroll | screen §11.13a | Tall card whose pointer is over the code block | Read CSS and repaint | `.card-code` does not trap vertical scroll, keeps horizontal scroll, card allows vertical touch panning, and repaint keeps scroll position | The code block traps vertical scroll again |
| 10.7-missing-lines-baseline | DL39, table 1.2 | A worker that stayed alive numbers a later run's lines after the earlier numbers | Read the run store and page count | A contiguous later run reports 0 missing lines; a real gap inside the run is counted | The count assumes numbering starts at 1 |
| 10.6-unchanged-poll-skip | WB13, WB20 | A poll repeats the same screen payload | Apply it, then a changed payload | Nothing is repainted and the kept map slice stays; a changed payload repaints | Every poll repaints |
| 10.6-arrow-repeat-guard | WB13, screen §10.5 | A held arrow key repeats while a real press also steps | Send one real press, two repeats, one real press back | Repeats do nothing; each real press steps exactly once | A held arrow key repeats the step |

## The sweep: what the plan forgot, and what was ruled

| Gap | Ruling in the conversation |
|---|---|
| The same dev log batch arrives twice | No duplicate lines in the run store (RS6). The store decides "already saved" in the same transaction as the save (DL32, T8). |
| An empty batch | Answered 204. Nothing is stored. |
| A clock is not set in the Given | The test fails at set-up, at once |
| Two timers fire at the same instant on one clock | The order is locked when the first story needs it (open item 4) |
| A test loads Bloom without Bob | TS1 fails the gate |
| The profile's file is missing | The workbench refuses to start, with a plain error that names `which_simulation_profile_is_active` |
| A value over 2 MB | Cut into pieces of at most 512 KiB. One delivery is at most 2 MiB. Nothing is refused or lost for its size (DL15, T11). |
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
2. Names and data are shown exactly as they are in the code and in the records. Nothing is renamed, summarised or reworded. The only change allowed is where a line breaks; in a card, nested objects and arrays are laid out with two-space indentation, while a box keeps each moment on one line. A stored-value mark the copy wrote is drawn as the text it names, never as an escaped mark inside JSON.
3. The page does the least work. It asks the workbench's program, and it shows the answer. The program does all the working out: it groups runs into rows, numbers attempts, counts, decides where every box goes, and draws every tiny picture.
4. The page asks the program for what has changed about twice a second. Nobody reloads a page to see something new.
5. Nothing jumps. What is already on the screen does not move or change place by itself. There are two exceptions: the opened-tab group scrolls inside the bar (part 2, point 2), and the picture case in part 7, point 26. Nothing else on the screen moves by itself. Folding (part 9) moves boxes only when the user clicks.
6. Every state is shown by a word, together with a border style or a pattern. No state is shown by colour alone. The screens must read correctly in greys.
7. Everything that comes from the code or the records is set in a fixed-width typeface: class names, function names, file names and data. Words that the workbench itself says are set in the ordinary typeface.
8. The screens are made for a wide laptop screen. There is no layout for a phone.
9. There is no settings page.

### 2. The bar on top of every page

The same bar is at the top of the home screen, of every run page, and of the compare tab.

**What is in it, from left to right.**

1. The home button. It reads "⌂ Home". It always opens the home screen.
2. The tabs that were opened. Each run page that is opened becomes one tab, and so does each compare tab and each scratch watch. Those opened tabs sit in one group that scrolls sideways inside the bar. The page never scrolls sideways. "nothing running" or the running count stays at the right edge. A scratch tab that opens by itself is brought into that group's visible part, and the screen already showing does not change.
3. Pushed to the far right edge: what is running now. First a count, then one tab for each running tier 1 run, at most three.
3a. When the opened tabs overflow, the group shows a thin line-like scroll indicator on the bar's bottom border. It takes no layout space: Home stays fixed at the left, and the tabs, Home and running group never move down or shift. The native scrollbar is not drawn in the group. The "+N more ▾" list opens below the bar and is not clipped by it.

**An opened tab.**

4. It shows the name of the thing in bold, then "attempt" and the attempt number in a lighter tone, then a "×" that closes it. A compare tab shows "compare" and how many attempts, such as "3 attempts". The "×" is a target about 20 by 20 pixels and darkens when the pointer rests on it.
5. The tab being looked at has a lighter fill than the others, and a heavy dark line along its top edge.
6. An opened tab never moves and never closes by itself. A run that was being watched keeps its tab after it finishes.
7. The opened tabs are still there after the page is reloaded.
8. Each tier 1 run page has its own address, so the browser's back button and bookmarks work. A tier 2 scratch watch page has its own address keyed by the ephemeral watch key.

**Scratch watch tabs.**

9. A tier 2 scratch watch opens as a tab in the bar by itself. The whole tab is filled with thin diagonal grey stripes, and it stays striped when it is the tab being looked at. No other tab or mark on any screen uses that pattern. The tab reads `scratch` in the ordinary typeface on a light backing, then the command or trigger text in fixed-width type when the workbench knows it, otherwise the words `unknown trigger`. A newly discovered scratch tab shows its known trigger words on its very first paint, with no transient `unknown trigger`. A request that opened a scratch run shows its method and path, such as `POST /situation/accept_write`. A retry alarm that no story started shows the owning component's declared alarm trigger words and the situation id, such as `notice delivery retry · S-bloom-...` (when the component declares none, the words are `alarm retry`); it never says `unknown trigger`. The tab does not show the word `attempt` or an attempt number.
10. A scratch watch tab may be open at the same time as tier 1 tabs. It stays open after the request it watched has finished. Closing a scratch watch tab waits for the delete of its ephemeral watch key and its in-memory lines. Only when that delete succeeds does the tab leave. If the delete fails, the tab stays and the page says: The close did not finish. The home screen rows do not change when a scratch tab opens or closes. A scratch tab whose lines are gone stays until the owner closes it. Its strip says exactly: This temporary run's lines are gone. Close the tab. The map shows no boxes. Watching that key stops. The page still asks for new keys.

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

20. Tier 2 does not use `run ended`. Watching ends when the user closes the scratch tab, after the delete succeeds. The workbench program deletes the ephemeral buffer and stops polling it (WR11). Closing the tab does not change home rows. No Stop button is shown on a temporary run.

### 3. The home screen

The home screen shows what ran on one day, and it is where a thing is started again. It is not where a run is watched.

**The line above the rows.**

1. On the left it says which rows are showing. There are three choices, written side by side: "what ran today", "all stories" and "other tests". The one in use is bold and dark. The others are lighter. On a day that is not today, the first choice reads "what ran this day". Until piece 10.3 the line also offers "files", which can never show a row; piece 10.3 removes it, and 10.3-files-filter fails until then.
2. On the right are the day controls, in this order: a button "‹" for one day back; the day being shown, written out in words in large bold type, such as "Tuesday 10 November 2026"; a button "›" for one day forward; and a button "calendar ▾".
3. When the day being shown is today, the words "· today" follow the date, and the "›" button is faint and does nothing.
4. When the day being shown is not today, the date is shown underlined. Clicking that date goes back to today. There is no "This is not today." sentence and no "Back to today" button.
5. The home screen opens on today.

**The calendar.**

6. Clicking "calendar ▾" opens the calendar under that button, with its right edge at the right edge of the screen. While it is open, the button is filled dark. The calendar lies over the right-hand end of the rows, so it never covers the newest attempts.
7. The calendar is a white card with a dark border, rounded corners and a deep shadow. It shows one month. Its top line holds "‹", the month and year in bold, such as "November 2026", and "›".
8. Under that is a grid of seven columns, Monday to Sunday, with the short names of the days above it.
9. Each day shows its number. A day that had runs also shows, in small type under the number, how many, such as "17 runs".
10. A day that had runs is in a box with a light fill, its number is bold, and it shows how many runs it had. That stronger look stays. It can be picked.
11. Today and every past calendar day can be picked, even when that day had no runs. A past day with no runs has no box, its number is not bold, and it shows no count. A day that has not come yet cannot be picked.
12. The day being shown is filled dark, with light type.
13. Today has a heavy dark border, and the word "today" follows its count.
14. A day of the month before or after, shown to fill the grid, is fainter. If it had runs, its box is dashed.
15. Under the grid, one line explains the marks: "A day in a box had runs. Past days with no runs can still be opened. Future days cannot be picked."
16. Picking a day closes the calendar and shows that day.

**A row.**

17. One row is one thing that ran: a story, or a small test. All the runs of that thing on the day being shown sit in its row. A file run is temporary and never becomes a home row.
18. The program decides which runs share a row by one test only: the same name is the same thing. A run that nothing names is named by the first function that was entered.
19. Each row is a block with a thin border and rounded corners. The gap between two rows is larger than the gap between two attempts inside a row, so the eye reads each row as one group.
20. The left part of a row has a fixed width of about 220 pixels. From top to bottom it holds:
    - the kind of thing, in small capitals: "STORY" or "TEST";
    - its name, large, bold and fixed-width, such as "NEW-13";
    - its line of plain words, such as "Bloom's code path is handed Bob's situation ID";
    - on one line, a button "Run again", then a count in a lighter tone, such as "3 attempts today · 12 in all". On a day that is not today the count reads "3 attempts this day · 12 in all". "Run again" is quiet: a thin grey border and no fill. It fills dark with light type when the pointer rests on it.
21. The row whose latest attempt is newest is on top.

**An attempt.**

22. The latest attempt of the row sits right beside the left part, as a large tile. The row's older attempts on the day being shown follow it to the right, newest first, as small tiles.
23. The large tile is about 250 pixels wide, with a thin border and rounded corners. From top to bottom it holds:
    - a tiny picture of the path its run took, about 70 pixels high;
    - "attempt" and its number, in bold, with the word for its ending when the run did not finish (point 27), and at the right a small mark "✎ note" when the attempt has a note;
    - one fixed-width line with its start time, its number of calls and how long it took, such as "14:27 · 8 calls · 0.4 s";
    - one lighter line saying how it was started, when that is known: "from a terminal", "from VS Code", "from the workbench" or "by a coding agent". When it is not known, this line is absent;
    - when the attempt is an alarm run, the words `alarm run of attempt N`, where N is the story attempt it is an alarm run of, such as `alarm run of attempt 3`.
24. A small tile is about 104 pixels wide. From top to bottom it holds: a tiny picture about 34 pixels high; "attempt" and its number, with the word for its ending when the run did not finish; and its start time in fixed-width type. When the attempt is an alarm run, it also shows `alarm run of attempt N`, where N is the story attempt it is an alarm run of, such as `alarm run of attempt 3`.
25. The tiny picture is the run's map from the run page, made small. Calls are small white rectangles joined by thin lines. A filled dark dot at the left is the input, with a line into the first call. A hollow dot under it is the output, with a line from the first call. The call where an error happened is filled dark. The program draws it from the run's records. Two attempts that took the same path have the same tiny picture.
26. An attempt that is still running has a dashed dark border, and the word "running" in a small filled label beside its number. Its tiny picture shows the calls so far, and it grows. Its line of facts reads, for example, "14:31 · 4 calls so far".
27. An attempt that finished shows no word about its ending. An attempt that ended another way shows one word beside its number, in an outlined label: "error", "stopped", "no ending record", or "ending not known". Its tile has a heavier border. "no ending record" is shown only when the attempt's recording key has no run-store object at all after the component's door has answered: nothing of the run was ever kept. An attempt whose run has no `run ended` line stays "running" after any restart.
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
36. "all stories" shows a row for every story that has run at least once. A story that has never run has no row. "other tests" shows a row for every small test.
37. A "Run again" button that cannot run is never shown.

**Staying current.**

38. While the home screen is open, its rows do not move or change by themselves.
39. When new attempts exist that the rows do not show, a quiet line above the rows says so, such as "2 new attempts, show them". Clicking it brings the rows up to date. The rows are also brought up to date each time the home screen is returned to from another tab.
40. On a day with no runs, the screen says in one sentence that nothing ran, and names the last day that had runs. Today, and the day a kept run belongs to, is the laptop's local civil day. There is no setting.
41. Each unreachable store names itself. Only the log service down: "The log service cannot be reached, so this screen may be missing temporary runs. It is not saying that nothing ran." Only the run store down: "The workbench could not reach where runs are kept, so this screen may be missing runs. It is not saying that nothing ran." Both down: "The log service cannot be reached, and the workbench could not reach where runs are kept, so this screen may be missing runs. It is not saying that nothing ran." When the page cannot reach the workbench program: "Poll to the workbench program failed; try again when the bench is up." The screen never shows an empty screen that could be read as "nothing ran". When temporary memory is full, new lines are refused and the page says memory is full (WR11, T20).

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

The run page shows one attempt, or one temporary run. The assemble job and the poll draw only the tab being looked at.

**The strip.** Under the bar is a strip. From left to right it holds:

1. The state of the run, as one word in a small label. A running run has "running" in a dark filled label. A finished run has "finished" in a light grey label with dark type. A run that ended another way has "error", "stopped", "no ending record" or "ending not known".
2. Which thing this is: "Story" or "Test" in bold, then its name, then its line of plain words.
3. The attempt number, with a button "◂" before it for the previous attempt of the same thing, and a button "▸" after it for the next. A button with nowhere to go is faint and does nothing. These buttons change the attempt shown in this same tab.
4. For a finished run, the walking controls of part 10. While a run is live they are not shown.
5. For a running run, how long ago the last record came, in the same words as the tab, for example "last record 45 s ago".
6. On the far right, two buttons: "Notes" and "Compare with…".
7. From piece 10.7, a running story's strip has a **Stop** button, left of "Notes". It reads "Stopping…" and cannot be pressed until the next answer (WR12). A temporary run has no Stop button.

**The strip of a temporary run.** From left to right it holds: the state word (`running` or `finished`), then `scratch`, then the trigger in fixed-width type, then the walking controls when no call is open, or "last record N s ago" while a call is open. Until piece 10.2 the trigger is `unknown trigger`. A machine check that expects the drawn tab and strip of the locked curl to show `POST /situation/accept_write` fails until piece 10.2, because they still show `unknown trigger`. From piece 10.2 the trigger is the command the workbench knows. For the locked curl that command is `POST /situation/accept_write`. A retry alarm that no story started shows the owning component's declared alarm trigger words and the situation id, such as `notice delivery retry · S-bloom-...` (when the component declares none, the words are `alarm retry`). When the workbench does not know the command, the trigger is `unknown trigger`. Not shown: Story/Test/File, an attempt number, the two attempt buttons, Notes, Compare with…. A temporary run is `running` while it has no call yet, or while any of its calls is still open. It is `finished` when every call has come out. A temporary run whose lines are gone is not `running`; its strip says exactly: This temporary run's lines are gone. Close the tab. The state word `finished` is not a `run ended` line (WR11).

**An alarm that rings after its story has ended.** From piece 10.7, the finished attempt's screen shows one line: "set an alarm · it rang 30 s later · open". Clicking it opens the alarm's own kept run. That run's screen says "set by attempt 3". The finished attempt's map stays as it was when the attempt ended.

**The map.**

8. Under the strip, the map fills the rest of the screen, edge to edge. There are no side columns. The map stays one column, laid out as part 7 says. The input and the output are round nodes on the map (part 7, points 27 to 31).
9. From piece 10.2: 100 percent zoom is `scale` 1: the zoom the readout shows as `100%` and at which a box's name is drawn at the page's normal text size. A finished run opens at `scale` 1 with step 1's box at the top left of the visible map, and "follow the run" goes to step 1 at `scale` 1. It is not shrunk to fit the whole run. Readability comes before seeing the whole run at once. The small whole-run picture at the bottom left gives the whole shape. The test that fails until 10.2 is MAP1.
10. When a finished run is opened, three seconds are enough to see its real input, its real final output, and the path between them. The input and output are read from the one-line previews under their nodes. The run page never shows a large "passed" or "failed" headline.

**Moving around the map.**

11. Two fingers on a trackpad slide the map in any direction. A mouse slides it by dragging the empty background, and Shift with the mouse wheel slides it sideways.
12. A pinch zooms the map only, around the point under the fingers. The bar, the strip and the cards keep their size. The page catches the pinch, so the browser never zooms the whole page. Ctrl with the mouse wheel does the same as a pinch.
13. At the top left of the map, a small group of tools holds: "whole run", "−", the zoom in percent, "+", and in words what the zoom shows. The keys "+" and "−" zoom, and "0" shows the whole run. Double-clicking a box zooms to it.
14. The map has three zoom levels. Below 45%, it shows names only: each box shows its number and its function name in large type, and the names of the parts grow so that they stay readable. From 45% to 80%, it shows names and tags: the class name, the function name, and the labels "error" and "refused". From 80%, it shows names and data: the box's moments, as in part 7. From piece 10.2, every box has the same width and height, tall enough for a name on three lines. A name wraps and is never cut off. A box keeps one size on the map at every zoom; only what it shows inside changes. Until piece 10.2 boxes may differ in size, because a box grows for its own name. The test that fails until 10.2 is MAP3.
15. The arrows keep the same thickness on the screen at every zoom.
16. At the bottom left of the map sits the whole run, small: its areas and boxes, and a rectangle with a dark edge for the part the screen shows now. Clicking or dragging in it moves the map there. While walking, the box of the current step is filled dark in it. From piece 10.2 this small picture is wider than the picture piece 10.1 draws. The test that fails until 10.2 is MAP4.
17. The map's background has a faint grid of dots, which shows the map moving while it slides.
18. A sideways swipe that reaches the edge of the map never makes the browser go back a page.

### 7. The run page: the picture

**A box.**

1. A box is one call of one function. A function that is called twice gives two boxes.
2. A box is a white rectangle with a thin dark border and slightly rounded corners.
3. Its first line holds its number, in a small dark filled label with light type, then the name of its class in small, lighter, fixed-width type. The number is the order in which the call went in. The first call of the run is 1.
4. Its second line holds the name of its function, in bold fixed-width type. A name too long for the box wraps onto the next line, and it is never cut off. From piece 10.2 every box is the same width and height, tall enough for a name on three lines; until then a box grows for its own name. The test that fails until 10.2 is MAP3.
5. Until piece 10.2 a box shows names only. From piece 10.2, under a thin rule come its moments, one to a line. Each line starts with a small lighter label and continues with the data in fixed-width type:
   - "went in": the data the call was given;
   - "changed": what the call saved, written as the field, what it was, an arrow, and what it became, such as `businesses_loaded: [] → ["bloom","bob"]`. This line is present only when the call saved a change. Until piece 10.5 this line is a stand-in. The test that fails until 10.5 is MK25;
   - "came out": the data the call gave back.
   From piece 10.5 each new kind of piece 10.5 takes one line of its own, led by its `words_for_the_screen` from the list: "object made", "getter read", "setter wrote", "field changed", "local changed", then its data.
   The test that fails until 10.2 is MK1, because a box still shows names only.
6. In a box, each moment takes one line; its label stays on one line and is never split across rows, and rows are separated so each moment reads as its own row. Data too long for the line is cut at its end with "…". The moments sit inside the box's fixed 300 by 144 area and anything beyond it is clipped inside the box, never drawn outside onto the map or over another box. Only a box whose moments do not fit shows a small "… more" hint at its lower corner; a box whose moments fit shows no hint. Clicking the box opens the card of part 11, which holds the whole data.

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
31. Resting the pointer on a node for about a third of a second opens a hover card beside it with the whole of its data, as for a box (part 11). Clicking the node opens its following card; a separate pin control pins it. A kept run's input card is where the input is changed (part 12).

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
14. The map follows the call that is working: it glides, over about a quarter of a second, to keep that call's box on the screen. When the map is slid or zoomed by hand, following stops, and a button "follow the run (F)" appears at the bottom middle of the map. Clicking it, or pressing F, starts the following again. From piece 10.2, "follow the run" goes to step 1 at 100 percent zoom. Until piece 10.2, follow keeps the zoom the run opened at. The test that fails until 10.2 is MAP2.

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

8. Calls of one function by one caller become one pile, drawn as one box.
9. A pile looks like a pile of cards: behind the box, two more edges show, each shifted a little down and to the right.
10. A pile's number label holds the range of the calls' numbers, such as "3 to 14". It shows the class and the function once. In place of the moments it reads, in bold, how many times, such as "called 12 times", and then an underlined mark: "▸ open to see each one".
11. Clicking that mark draws each call as its own box.

### 10. Walking a finished run

1. A finished run opens complete, at its last step, with every box drawn and nothing faint.
2. A step is one recorded moment of table 1.4, in DL11 order. A save is a mark on a line, not a step of its own (DL12). Until piece 10.5 a step is a moment of the kinds piece 10.2 marks. From piece 10.5 until piece 10.6 a step also includes the kinds piece 10.5 marks. Until piece 10.6 the kinds that piece 10.6 adds are not yet steps. The test that fails until 10.6 is MK15, which needs a `branch_taken` step.
3. The walking controls sit together in the strip, inside one outline, so that they are the strongest thing in the strip. From left to right: a button "◂ previous"; a counter in bold, such as "step 42 of 47"; a button "next ▸"; and a button "to the end ▸▸". The counter always says **step**, never **line** or poll **N** (RS4 **N** is `display_line_number` on the wire only).
4. Beside them, the strip says in words what the step is, such as "Step 42: call 22 went in."
5. "previous" goes back one step, and "next" goes forward one step. The left and right arrow keys do the same. "to the end" goes to the last step and shows the whole run.
6. After a press, the screen shows the new step within a tenth of a second.
7. The map follows the box of the step, as part 8, point 14 says, with the same "follow (F)" button when the map has been moved by hand.
7a. While a following card is open, a step moves the card to the call of the step now highlighted and shows that call's data and state at this step (part 11, point 20). A pinned card stays on its call and shows that call's state at this step.
7b. A step changes only the strip words/controls, the boxes and arrows the step affects, the output node and the cards; unrelated boxes keep their place and DOM. An unchanged poll does not repaint the screen. Holding an arrow key does not run through steps: one press is one step.

**What the picture shows at a step.** It shows the run as it was at that moment, with nothing removed.

8. The call that the step belongs to has a thick solid dark border and a soft ring round it. This is the working highlight, standing still. At the right of its first line, a small filled label reads "this step". If the call has not come out at this step, its answer reads "has not come out yet, at this step".
9. A call that had gone in and was waiting at this step has a dashed border, and its answer reads "waiting for a call it made, at this step".
10. A call that had come out by this step looks as it does in the finished picture.
11. A call that had not gone in yet at this step is faint, at about a third of its strength, and so is the line to it. It does not vanish, so nothing moves.
12. The line to the call of this step is drawn heavy and dark.
13. If the first call had not come out at this step, the output node is faint as part 7, point 30 says, and its card says "Not yet, at this step." and the step at which the output comes, such as "Call 1 comes out at step 47."

### 11. The card of one call

**Resting the pointer on a box.**

1. When the pointer rests on a box for about a third of a second, a card opens beside the box. A pointer that only passes over a box opens nothing. This hover card is a glance only: it is never pinned and closes when the pointer leaves.
2. While the pointer is on a box, the box has a darker border and a soft ring, and it is drawn in front of the other boxes.
3. The hover card opens to the right of a box that is in the left half of the visible map, and to the left of a box that is in the right half. It is placed level with the box, and it is moved as little as needed to stay on the screen.
4. The card overlaps the edge of its box by a few pixels, so the pointer can move from the box onto the card without the card closing.
5. The card stays open while the pointer is on the box or on the card. It closes about a third of a second after the pointer has left both.
6. The card is white, with a dark border, rounded corners and a deep shadow, so that it reads as lying over the map. It is about 560 pixels wide. If it is taller than about three quarters of the screen, it scrolls inside. Its last line says, in slanted type, "Click the box to open this card."

**What the card holds, from top to bottom.**

7. The call's full name, class and function joined by a dot, in bold fixed-width type, such as `SituationRegistrar.read_one_situation`.
8. One lighter line with the file the function is in, the lines it takes up, and which call made it. For example: "situation_registrar/SituationRegistrar.ts · lines 12 to 23 · call 4, called by call 1". For the first call it ends "call 1, started the run".
9. The data, in blocks side by side under small headings in capitals: "WENT IN", then "CHANGED" when the call saved a change, then "CAME OUT". Each block shows the whole of its data, with one key to a line. A nested object or array is indented with two spaces so it reads as structure; the words and values themselves are never changed. A stored-value mark is drawn as its text, never as an escaped mark inside JSON. A change is written as the field, then "from" and what it was, then "to" and what it became.
10. Under the heading "THE CODE OF THIS FUNCTION", the code of the function, in fixed-width type. Each line has its line number at its left, in a lighter tone.
11. A line of code that did something in this run has a grey band behind it, and bold words at its end saying what it did: "◂ calls 5" on the line that made call 5; "◂ came out" on the line the answer left from; "◂ changed businesses_loaded" on the line that saved a change. One line can say more than one thing, such as "◂ calls 8, and came out". From piece 10.4, "◂ calls N" sits on the called call's `called_at_line`, "◂ came out" on this call's `left_from_line`, and "◂ changed …" on the outside call's place line. From piece 10.5 each new kind of piece 10.5 has one block of its own in the card, headed by its `words_for_the_screen`, and its band reads "◂ changed <field>" for `field_changed` and "◂ <words_for_the_screen> <name>" for the others, such as "◂ getter read total".
12. The code is the code as it was when this attempt ran. If only the code as it is now can be shown, the card says that the file has changed since this attempt. A card whose run has no code record, as every run saved before piece 10.4, says exactly: This attempt ran before the workbench kept its code. It has no code block.
13. A call to an AI model has a box marked "AI". Its card holds what the model was given, what it answered, and its reasoning when the model returns one, in place of the code. The AI form is drawn only when the place's `asks_an_ai_model` is true. In plan 1 no mark sets it true.
13a. Scrolling a tall card: the wheel or touch scrolls the card vertically when the pointer or finger is over the code or any data inside the card; the code scrolls sideways when the content is wider than the card, without trapping vertical scrolling. Card touch panning stays enabled. A poll or step repaint keeps the pinned card's scroll position while it stays on the same call, and resets it only when a card opens on a new call.

**Opening a card, following it, and pinning it.**

14. Clicking a box opens a card for that call in the **following** state, over the right side of the map, about 470 pixels wide, with a heavy dark border and a deep shadow. It is not pinned. Clicking the input or output node opens the following card for that node. When the clicked box lies where the card goes, the map glides so that the box sits in the part of the map the card does not cover.
15. A following card's top line holds a small label "following"; a separate pin control labelled with a pin symbol and "pin"; for a finished run, a button "go to this step", which goes to the step at which that call went in; a button "minimize"; and at the far right "× close (Esc)". The pin control is distinct from the close and minimize controls. The top line stays visible when the card is minimized.
16. Clicking the pin control makes that card the **pinned** card: the pinned card stays on its call while the walk steps or another component or node opens. A pinned card's top line holds the label "pinned", the "go to this step" button for a finished run, "minimize" (or "restore" when minimized), and "× close (Esc)".
17. A pinned card sits over the right side of the map, about 470 pixels wide, from just under the top of the map to just above its bottom, with a heavy dark border and a deep shadow. The box whose card is pinned has a dark outline a little outside its border. While a pinned card is open, a following card sits immediately to its left and does not cover it.
18. Pressing Next or Previous, clicking the walk controls, or pressing an arrow key moves a following card to the call of the step now highlighted and shows that call's data and state at this step. If a pinned card is open, it stays on its call; when the step or another opened component needs a following card, a following card opens beside it. Opening another box or node moves the existing following card to that box or node (and keeps a pinned card where it is). If both cards are open, one following card serves the current step or opened component.
19. Minimizing a card hides its body and keeps only its top line in place; clicking "restore" brings the body back. Closing a card with "× close (Esc)", or pressing Escape, closes the following card first when one is open, then the pinned card, then the compare card. Escape after typing in the input box leaves the text box as part 12 says.
20. A card's data and state follow the step: at a step before the call went in, the card shows only the call's name and where line, the words `Not gone in yet, at this step.` and its code; at a step after it went in and before it came out, it shows the went-in and saved-change data up to that step and the words `Has not come out yet, at this step.` in place of the came-out block; once the call came out at that step, or at rest, it shows the whole recorded data. A changed block appears only from the step it was saved. The output node's card keeps the words of §10.13.
21. Under the top line comes everything of points 7 to 12, for the pinned card's call, with its data and code.

### 12. Changing the input, and notes

**Changing the input and running again.**

1. Clicking the input node opens its following card (part 11); the separate pin control pins it. The input in it is already a text box holding the recorded input. There is no "Edit" button. The input card of a temporary run has no editor and no "Run with this input".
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
| `npm run workbench-on-laptop` | Starts two separate `wrangler dev` programs: the workbench program and the dev log service, one after the other. It builds the page bundle first. The launcher is `workbench/scripts/start_workbench_programs_on_laptop.mjs`. It starts the log service, waits up to 60 seconds for `GET /health` to answer 200, then starts the workbench program and waits up to 60 seconds for `GET /` to answer 200. Options: `--workbench-port`, `--log-service-port`, `--persist-to`. Defaults: 8787, 8788, and no `--persist-to`. With `--persist-to FOLDER`, each program gets its own subfolder, FOLDER/dev_log_service and FOLDER/workbench_program; the two subfolders stay whatever the start order, because the emulator keeps its own databases under fixed names inside a persist folder, so two programs on one folder would open the same files. With no option, each program keeps wrangler's default folder beside its own wrangler.toml. No existing folder is moved, renamed or deleted. If a port is already in use, it says which, starts nothing, and exits 1. If one program fails to start or dies, it stops the other, says which and why, and exits 1. Ctrl+C interrupts both, waits up to 10 seconds, then terminates what is left. It prints both addresses when both are ready. Stopping the command stops both. | `http://localhost:8787` and `http://localhost:8788` |
| `npm run registrar-on-laptop` | Starts the Situation Registrar with `wrangler dev`, running the logged copy of its code (B). | `http://localhost:8789` |
| `npm run registrar-story` | Runs `workbench/scripts/run_registrar_story_from_terminal.ts`, which POSTs to the workbench program and records one registrar story live on Home. An optional story id follows `--` (default `bloom_write_story_checks_save_freshness_then_starts_delivery`); `--workbench-port` sets the port (default 8787; the live rows pass the workbench program's live-check port). | `http://localhost:8787` |

The three programs may start in any order. The Vitest registrar stories keep running under `npm run registrar-story-checks` (`npm run story -w @project-x/situation-registrar`); they are not a way to see a story.

**Which runs are kept.**

- A run started by `npm run registrar-story` is a **story**: tier 1, a new attempt on Home, kept.
- A run started by curl, or by a request to one file running under `wrangler dev`, is **temporary**: tier 2, a scratch tab, never on Home.
- A story has a row on Home only after it has run at least once.
- A seed story attempt (`laptop_home_visual_seed_story`, `whiteboard_tour_seed_story`) is ordinary watched code: its lines travel through `DEV_LOG_SERVICE` like any watched program's, its calls and changes are marked like any watched code, it never passes `stopped` to the starter, and it ends with `run ended`, so Home shows its ending and never "running" forever. In piece 10.3 the seed makes attempt 1 of each seed story, ending `finished`; the waiting (`stopped`) seed shape belongs to piece 10.7 with S11.

**The curl command (locked).** Each use makes a new situation and does the full save:

```bash
N=$(date +%s%N); curl -X POST http://localhost:8789/situation/accept_write -H 'content-type: application/json' -d '{"when":"t1","raw_write":{"shape_version":3,"situation_id":"S-bloom-curl-'$N'","built_on_version":0,"idempotency_key":"idem-bloom-curl-'$N'","written_by":"conversation_manager","change_kind":"arrival_needs_work","belongs_to_person_id":"person-bloom-meera","caused_by":{"kind":"person","person_id":"person-bloom-meera"},"numbers_first_recorded":[],"why":"new_arrival","partners":{},"payload":{"arrival_reference":"arr-1"}}}'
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

**C — Situation Durable Object restores context and flushes its own logs (WR7).** For both story and curl, a call into the situation Durable Object carries the recording by itself. From piece 10.2 the mark on the outside call adds it, `recording_door.ts` writes and reads the door value, and `watch_a_program_entry.ts` wraps the exported class. The door restores the recording context and the calling call, runs the product method, and flushes the object's own lines. The save steps are visible on the board. **Rejected:** a wrapper that returns the class unchanged; product code running in the Durable Object without restored context. Until piece 10.2 the copy still uses `call_durable_object_with_recording_door.ts`, `wrap_durable_object_class_for_recording_door`, `restore_recording_context_at_durable_object_door.ts` and `build_recording_door_wire.ts`. LW5 stays true on that stand-in. The test that fails until 10.2 is MK1, because the old path still stores names only.

**D — One call tree across programs.** Call ids are unique in the whole recording, and the Durable Object's first call hangs under the Worker call that made it (`maintain_call_tree_state_for_run.ts`). A call made inside a callback hangs under the callback's box; the callback hangs under the outside call that runs it; that outside call hangs under the function that made it; every drawn box has its true parent. For the Bloom chain, `handle_accept_write` → `request.json().then` → the callback of `request.json().then` → `accept_situation_write`. Each offline check states its exact expected chain, never just "below", so a wrong parent still fails. **Rejected:** skipping unnamed callback and outside-call frames to hang a call under the nearest named function, which hides a recorded box and breaks the promise that the tree matches the boxes. A call id is never shown on the screen and never used as the call's number. `build_call_tree_layout_from_dev_log_lines` numbers calls 1, 2, 3 in call-tree order, and that is the number the screen shows. A line that arrives before its caller's line is placed correctly once the caller arrives (WB7).

**E — Two run store bindings in the workbench program, one read rule.** On the laptop with three separate `wrangler dev` programs, `workbench_program/wrangler.toml` binds `RUN_STORE` with `script_name = "workbench-dev-log-service"` (same pattern as simulation: the dev log service owns the run-store Durable Object class; the workbench program reads the same namespace). It also binds `OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM` to its own `Tier1RunStoreDurableObject` class with no `script_name`, kept with its `v1` migration and class export, so the old local run-store files stay on disk; only the old-run read uses it. Which store a tier 1 run is read from is decided by the attempt row's `run_kept_in` mark, never by an empty answer: every new attempt row carries `run_kept_in = "shared run store"`, and a poll for it reads only `RUN_STORE`; a row without the mark is a run saved before the shared store, and the poll reads it only from `OLD_RUN_STORE_IN_THE_WORKBENCH_PROGRAM`, in whatever form it holds (old table through `join_the_fragments_of_each_dev_log_line_into_one_line.ts`; new tables directly). A failure to reach one store is never a reason to read the other; it sets the run-store-unreachable words. **Existing local data:** `.wrangler/state` and seed data are not deleted. Attempt rows already in the Home catalog keep their `recording_key` strings. Scratch (tier 2) lines remain in the dev log service ephemeral buckets, not in run store SQLite. The test that fails until 10.3 is LW10. T17 is due in piece 10.2: after the new form exists, a run saved in the old form still opens with the same boxes.

**F — Workbench program reads scratch via `DEV_LOG_SERVICE` binding.** `workbench_program/wrangler.toml` includes `[[services]]` `DEV_LOG_SERVICE` → `workbench-dev-log-service`. Tier‑2 poll reads use that binding (ST5).

**G — Raw curl opens scratch tab by itself (no weakening).** Flow: registrar curl (product route, not `/health`) → tier‑2 scratch watch → dev log service accepts batch and **reports new ephemeral watch keys** to the workbench program poll path → poll response includes those keys → whiteboard client opens a striped scratch tab **without** Swaraj pasting a hash. **Rejected:** requiring a manual `#/scratch/{key}` for the curl acceptance path. **Rejected:** reopening a scratch tab Swaraj closed (client must remember closed scratch keys for the session and ignore rediscovery for those keys). **`/health` opens no recording:** from piece 10.2 `watch_a_program_entry.ts` runs `paths_never_watched` with no recording, so no key and no line exist. Until piece 10.2 the copy still calls `wrap_worker_handler_for_watched_run(handler, { paths_never_watched: ["/health"] })`. LW7 stays true on that stand-in. The test that fails until 10.2 is MK1, because the old path still stores names only. **Rejected:** asking the dev log service to recognise a health check. Discovery continues after the dev log service restarts, through its start id (poll tables).

**H — A story run, in order.**

1. `npm run registrar-story` runs `workbench/scripts/run_registrar_story_from_terminal.ts`. It mints a `terminal_start_id` (UUID version 7) and sends `POST /workbench/run_component_story` to the workbench program with `{ "component": "situation_registrar", "story_id": "<id>", "terminal_start_id": "<id>" }`, then waits for the answer. An optional story id follows `--`; the default is `bloom_write_story_checks_save_freshness_then_starts_delivery`. An optional `--workbench-port` sets the port; the default is 8787, and the live rows pass the workbench program's live-check port.
2. The workbench program opens a new tier 1 recording with `begin_tier_1_watched_recording_for_thing`. The thing name is the story id.
3. Inside that recording, it calls the component's private door and waits.
4. The registrar runs the story. The private door returns only when the story body has returned, open work in the registrar Worker is zero, the Durable Object door has answered (so the situation Durable Object's lines have logging accept), and the final flush of the Worker's lines has logging accept.
5. The workbench program calls `end_tier_1_watched_recording_with_outcome`, still inside the recording.
6. The command prints the answer's thing name, attempt number and outcome, and its error message when there is one. It exits 0 only when the outcome is `finished`.

Each run uses a **new** `situation_id` and a **new** `idempotency_key`, made by the registrar's story code. The outcome is `finished` only when the product answered `situation_write_save_done`; any other answer, **including `already_saved`**, ends the attempt as `error` with the product's words. The program stores `terminal_start_id` on the attempt row. "Run again" on the story's Home row starts the same run: `things_the_workbench_can_run_again.ts` holds, for each component, the story ids the workbench can run again and the binding of its private door, and `POST /workbench/run_component_story` uses that list before opening an attempt, so an unknown id opens no attempt and Run again knows its stories even when the registrar program is not running. The door keeps its own list of ids in `registrar_story_entrypoint_for_workbench.ts` and answers an unknown id with error naming its known ids.

If the workbench program is not running, the command says so, names `npm run workbench-on-laptop`, and exits 1. If the registrar is not running, the attempt ends as `error`, and the message names `npm run registrar-on-laptop`.

**Rejected:** closing the recording before the registrar is called; opening an attempt and leaving it running when a program is missing; Vitest as a way to run this story.

### Private door for stories — WorkerEntrypoint (locked)

| Topic | Rule |
|---|---|
| Export | `RegistrarStoryEntrypoint`, a named `WorkerEntrypoint` in `situation_registrar/registrar_story_entrypoint_for_workbench.ts`, exported from the Worker entry file. This file holds only the story body (a fresh `situation_id` and `idempotency_key`, the handler call) and the list of its story ids. It imports nothing from `workbench/` and no test file, and it never calls a Durable Object stub directly |
| Binding | In `workbench_program/wrangler.toml`: `binding = "SITUATION_REGISTRAR_STORIES"`, `service = "situation-registrar-watched-consumer"`, `entrypoint = "RegistrarStoryEntrypoint"` |
| Method | `run_story({ story_id, recording_door_wire })` |
| `recording_door_wire` | Same three fields as the Durable Object door wire. From piece 10.2, `recording_door.ts` in `dev_log_runtime/` builds both. `run_component_story_through_private_door.ts` and the outside-call mark are its only callers. Until piece 10.2 the copy still uses `build_recording_door_wire.ts`, `call_durable_object_with_recording_door.ts` and `restore_recording_context_at_durable_object_door.ts`. The test that fails until 10.2 is MK1. Until piece 10.3 the story door is not on the laptop path. The test that fails until 10.3 is LW10. |
| Answer | `{ outcome: "finished" \| "error", error_message?: string, situation_id: string }` |
| What it runs | The workbench-written adapter in the entry copy extends `RegistrarStoryEntrypoint`. Its `run_story(args)` restores the recording from `args.recording_door_wire` through `recording_door.ts`, runs `super.run_story(args)` inside it, then runs the drain. The product file's `run_story` makes a fresh `situation_id` and `idempotency_key` and sends `POST /situation/accept_write` through the same request handler that a curl request reaches, so a story and a curl show the same steps. It answers `finished` only when the product answered `situation_write_save_done`; any other answer is `error` with the product's words |
| Drain | The adapter runs the same drain as the watched entry (`this.ctx.waitUntil`) and answers after the final flush has logging accept |
| Unknown story id | Answers `error` and names its known ids |
| Story content | Lives in the registrar, not in the workbench |
| Production | No beta or production Worker binds this entrypoint |

**Rejected:** `Host`, a header, or a public HTTP body as proof of a tier 1 recording. A public request to the registrar is always tier 2.

### The live check (locked)

The live rows run from the scripts in `workbench/scripts/laptop_live_check/`. They start the three real `wrangler dev` programs, check the rows below, then stop them. Piece 10.1 runs `npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_the_curl_tab.ts` for LW4, LW7, LW8 and LW9, and `npx tsx workbench/scripts/laptop_live_check/run_the_page_checks_for_the_curl_tab_without_a_browser.ts` for the page checks. Those checks use the live-check ports (`WORKBENCH_LIVE_CHECK_PORT_BASE`, default 18787, and the next three), their own `--persist-to` folder for each program and their own `WRANGLER_REGISTRY_PATH`, so they never touch Swaraj's running programs or saved runs. They run no Vitest and put no component in another component's Worker. Piece 10.3 runs `npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_stories_on_home.ts` for LW10, LW11, LW12, LW13, 10.3-run-again, 10.3-seed-runs-end and 10.3-story-keeps-every-call: it uses the live-check ports, its own `--persist-to` folder for each program and its own `WRANGLER_REGISTRY_PATH`, is built from the 10.1 world helpers, runs LW12 first on its fresh folder, then LW10, LW11, LW13, then the three piece rows, and always stops what it started. The table below lists the rows; table order is not run order. LW2, LW3, LW5, LW6 and LW14 run from `npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_steps_one_to_four.ts`; LW1 runs there from piece 10.2. The offline-check runner discovers its checks by the file-name prefix `run_offline_checks_that_`: every rewritten check keeps that prefix, or it silently stops running.

| ID | Do | Exact result |
|---|---|---|
| LW1 | Delete the output tree in a temporary copy of the consumer, start the registrar | It starts. In the bundle Wrangler writes under `.wrangler/tmp/` while it runs, every registrar file named by the bundle is under `.workbench-instrumented/`, and the bundle has the marks written by `mark_every_moment_in_one_source_file.ts`: `run_call_inside_its_frame` calls and `make_one_line` calls. |
| LW2 | Run the compile pipeline three times | The file count is the same each time. No folder named `.workbench-instrumented` exists inside the output tree. |
| LW3 | Edit one original source while the registrar runs | Exactly one rebuild, and the running program shows the edit. |
| LW4 | Send the locked curl (shape 3) | The answer is `situation_write_save_done`. The next poll with no open tabs returns exactly one new scratch key. |
| LW5 | Poll again with that key open; then poll the alarm's own run joined to it | The curl's recording includes `function_went_in` for `handle_registrar_watched_request`, `accept_situation_write`, at least one function from each of `write_checks`, `situation_save` and `save_path_freshness`, and the step that stores the owed notice and sets the alarm; the alarm's joined run holds the `notice_delivery` functions. |
| LW6 | Read the call ids from LW5 | Each call id has exactly one `function_went_in`. Every `called_by` other than `0` is the id of a call in the same recording. `accept_situation_write` is below `handle_registrar_watched_request`. |
| LW7 | `GET /health` on the registrar | No new scratch key. |
| LW8 | Poll with the LW4 key in the closed list; then delete its bucket and poll from generation 0 with an empty closed list | The key is not returned either time. |
| LW9 | Restart the dev log service, send the curl again, poll with the old generation and start id | Exactly one new scratch key. |
| LW10 | Run `npm run registrar-story` twice | Both exit 0. Home holds one row for the story with four attempts and four recording keys: story attempts 1 and 3 have `outcome` `finished`, each contains the functions named in LW5's curl run; their alarm kept runs are attempts 2 and 4, each holds the `notice_delivery` functions and its Home tile reads `alarm run of attempt 1` for attempt 2 and `alarm run of attempt 3` for attempt 4. Each story attempt's alarm line opens the alarm's joined run. |
| LW11 | Read each LW10 attempt from the run store by `storage_insert_seq` | The line with the highest number is `run ended`. |
| LW12 | Before any story has run | Home has no row for the story. |
| LW13 | Stop the registrar, run `npm run registrar-story` | Exit code 1. The attempt ends as `error` and its message names `npm run registrar-on-laptop`. |
| LW14 | Send the curl with a forged `x-workbench-recording-door` header | The lines are tier 2 under a new scratch key. No Home row appears. |

The live check does not replace **You see**. No agent judges how a screen looks. The owner looks at both paths. **EYE CHECK:** send the locked curl. Look at the bar: a striped tab reading `scratch` opens by itself. Close that tab, send another curl: the closed tab stays closed, and a new tab opens. Send a curl while that new tab is already open: it is not opened twice.

### Poll — new scratch keys (locked)

`assemble_poll_tick_response_for_browser` fills `new_ephemeral_watch_keys_to_open_tabs_for` and `poll_generation_for_scratch_discovery` from `fetch_new_ephemeral_scratch_keys_for_poll_from_dev_log_service` → dev log service `list_new_ephemeral_watch_keys_for_poll_since_generation`. The whiteboard client opens tabs for those keys except keys whose tab is already open and keys in `ephemeral_watch_keys_closed_by_user_this_session`. `per_tab_new_watch_lines` still fetches line bodies only for tabs already in `open_watch_tabs` after the client adds the new scratch tab.

The page sends the tab being looked at first, whatever its tier. The assemble job and the poll draw only the tab being looked at. For that tab, when it is an open scratch tab, the poll reads the whole bucket from display number 0 every poll and builds the same map and walk as tier 1, with the temporary-run strip of screen §6.

Piece 10.1 makes LW4, LW7, LW8 and LW9 true, and re-runs LW2, LW3, LW6 and LW14, which pieces 6 to 8 made true. Piece 10.2 makes LW1 true and re-proves LW5 on the new line-making path. Piece 10.3 makes LW10 to LW13 true.

---

## What the conversation has not locked

The implementing agent must not decide any of these without Swaraj.

1. **Tests for rules that still have no Exact row.** MK1 to MK28, T1 to T23, S1 to S11 and MAP1 to MAP4 are locked. Clock tests whose Exact yet? is not Yes stay open.
2. **Exact values in the tests above** wherever "Exact yet?" is not **Yes**.
3. **Exact refusal copy** for clock backward (CL6), missing profile, clock not set, empty batch, a poll without its time zone, and other refusals where the plan names **refused** but not the sentence. TS4 cross-business wording is locked to **refused** with `outcome: refused` (TS4-a).
4. **Two timers at the same instant on one clock:** which fires first.
5. **Named-clock → Durable Object alarm on real Cloudflare** (SD3). Laptop tests use `runDurableObjectAlarm`; simulation deploy still needs a locked mechanism.
6. **RS8 fallback renumber** path tests. T7 locks the fast path on 13,879 lines. The fallback path still needs its own fixture.
7. **Public contracts** for clock helpers, Bloom/Bob create-read entrypoints, and story runner: inputs, outputs, side effects, and errors — **except** laptop Bloom registrar path locked above (poll scratch discovery and entrypoint invoke are locked in **Laptop live watch**). The machinery contracts are the module tables in this file.
8. **WB19 phase 2:** what Start/Stop do; address lock; builder answer routing; grouping by business and situation. Plan 1 only renders controls and stubs HTTP with **not available yet**.
9. **Story execution target** for Tend components other than the Situation Registrar. The registrar's is locked in **Laptop live watch**.
10. **SD2:** how the gate runs against deployed simulation addresses; which tests carry `requires_simulation`.
11. **Starter binding route path strings** on the workbench program Worker (GT10 only; browser routes are locked).
12. **What a pre-Registrar stub Worker is called and where it lives:** a module under `workbench/tests/gate/`, under `starters/`, or a small practice entry beside the gate manifest. Piece 5 settles it.

---

## Stack appendix

Only this section changes if the technology changes.

| Choice | Notes |
|---|---|
| TypeScript for product code; HTML, CSS, and TypeScript for the whiteboard | — |
| Cloudflare Workers and Durable Objects with SQLite; `wrangler dev` on the laptop; real Cloudflare for the simulation | — |
| `tsc` on original sources (PR6, PR8a); Wrangler esbuild for the bundle; custom `[build]` runs bin `run_workbench_compile_pipeline_before_wrangler` (PR8, PR18, DL22, DL31) | — |
| Consumer `workbench.toml` names the watched program, whether instrumentation runs, which folders and files to ignore, which paths are never watched, which names are not secrets, and the story door file; bench profile files under `workbench/config/` (PR4, PR10) | — |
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
| Durable Objects + **SQLite** storage backend | Per–recording-key run store; home catalog DO; from piece 10.4 also `CodeOfOneBuildDurableObject`. | KV-only new namespaces; browser SQLite; a separate ledger as the "already saved" guard after 10.2 | Cloudflare docs (2025–2026): new DO namespaces use SQLite; plan RS7 schema; DL32 |
| Service bindings `env.*.fetch(Request)` | Watched → dev log batch; workbench → run store / dev log scratch read-delete | Public `/batch` URLs; CORS to internal DB | DL35, ST5 |
| `wrangler dev` | Local multi-Worker address (facts PR2) | Custom local proxy | Measured plan facts |
| TypeScript + `tsc --noEmit` | Human and agent readable sources; pre-bundle types | Plain JS only | PR6, factory |
| esbuild via Wrangler | Client and Worker bundles | Hand-written JS | PR7 |
| HTML/CSS/vanilla TS modules | Whiteboard shell + poll client | React/Vue/Astro for pages | PR2, WB20, locked whiteboard stack table |
| Vitest + Workers test integration (Vite on disk only as Vitest dependency) | GT6 gate | Playwright UI tests; Vite as page dev server | Forbidden Playwright; PR2 no Vite for pages |
| UUID version 7 | WR10 keys | Ad-hoc random strings; ULID | WR10 |
| npm workspaces | PR3 monorepo | Separate installs per package | PR3 |

**Cloudflare platform alignment (docs checked 30 November 2026).** Durable Objects declare `storage: "sqlite"` in Wrangler `exports` for new classes. Plan 1 ships **explicit** `wrangler.toml` bindings (ST table). `ctx.exports` auto-bindings (compatibility_date ≥ 2025-11-17) may appear in tests but are not the only door. Wrangler **Previews** isolate DO namespaces per preview when configured. Simulation deploy still requires SD3 alarm evidence on real Cloudflare (open item 5 above).

## Implementation handoff (coding agent)

**Law for product rules, tests, modules, and folders** is this `low_level_spec.md`, not chat history.

**How to implement (methodology, not in this file):** read `implementation_pieces.md` in this folder (§ **Implementation method** and the active **Piece N** §), then `knowledge_base/software_factory_with_coding_agents.md` **Stage 3**, then the Cursor **`/code`** skill (`knowledge_base/skills/implement-spec-piece/SKILL.md`). Do not treat this section as a second copy of Stage 3.

**Must read in full for the active piece:** this `low_level_spec.md`; for piece 8+, section **The screens: what they do** and part **14** mapping to `screen_tries/`.

**Must not read as law:** old handoffs; `try_02`–`try_05` unless part 14 names them; `project_plan_1_conversation.md` over this file; `environments_simulation_and_whiteboard.md` where this spec wins on conflict.

**Open before whole-repo green:** open items **1–12** in **What the conversation has not locked**. **Whiteboard client** may start once root **PR5** scripts exist.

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
