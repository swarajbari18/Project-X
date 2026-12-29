---
name: project-workbench-compile-time-dev-log
description: 'Workbench dev log: compile-time instrumentation, Wrangler pre-bundle, instrumentation scope, and current plan work'
type: project
applies_to:
- lead
- builder
taught_by: Swaraj Bari, 2026-11-09
status: active
---

**Workbench plan 1 — dev log (current).**

Compile-time instrumentation is the chosen approach for `went in` and `came out` in development and simulation. Product code does not hand-write those calls. A TypeScript transformer (TypeScript Compiler API, workbench-owned, not OpenTelemetry as a product dependency) runs on watched sources before Wrangler bundles them. OpenTelemetry compile-time transformers are study references for visitor patterns and mitigations only.

**Dev build.** Each watched Worker project keeps `workbench.toml` (instrument globs) and sets Wrangler `[build].command` to bin `run_workbench_compile_pipeline_before_wrangler` with `[build].cwd` at consumer root (PR8, PR10, PR18). The pipeline transforms listed `.ts`, writes an instrumented tree, then Wrangler esbuild bundles that output. `tsc --noEmit` still runs on original sources (PR6, PR8a). Production-shaped builds skip the pipeline per DL31 (`WRANGLER_COMMAND` deploy, versions upload, types; no touch to `.workbench-instrumented/`).

**Runtime in Worker.** `dev_log_runtime` inside `workbench/dev_log_machinery/` serves injected calls through `record_dev_log_moment` only (no separate went-in/out files). Call-tree state, recording context read, depth gate, batch buffer, send to dev log service. `dev_log_call` is the manual surface for `changed`, `refused`, and component crossings. `dev_log_transformer` lives under the same folder tree but is a Node devDependency only; it is not deployed.

**Consumer wiring.** Worker entry lives in the Tend component or `tests/gate/` harness, not in `dev_log_machinery/`. Tend modules do not import workbench; the entry file may wrap the handler once (PR11). No separate workbench CLI (PR12).

**Instrumentation scope (watched globs).** Module-level functions, class methods, arrow functions assigned to `const`, and nested function declarations. Paths come from the consumer's `workbench.toml`.

**Whiteboard.** The run page remains call-tree centric (numbered calls, arrows as edges). Lines for object construction, instance identity, and object state travel are not in plan 1; they are a later product slice if needed.

**Planning mode.** File-level natural language structure for each folder is in progress; top-level `workbench/` folders are locked in the plan.

Related: `agent_memory/notes/project_plan_1_conversation.md`, `core/law.md`, `core/collaboration.md`.