# Instruction system: how to get the right files without grep

This directory is the single canonical source for agent rules, roles, templates, and the rule registry. It is written for agents and for Swaraj. It contains pointers and requirements; it does not repeat rules from another file.

## Files and ownership

| Path | What it owns |
|---|---|
| `core/law.md` | Universal conduct, product frame, mindset, memory, files, git, tools, safety |
| `core/collaboration.md` | Working with Swaraj: conversation constitution, teaching, communication, planning walk |
| `core/workflow.md` | Stages, orchestration, reviews, audits, handoffs, reports, memory routing, tooling, security |
| `core/environments.md` | Local/simulation/beta/production, simulation, whiteboard, logs, workbench/registrar environment rules |
| `core/roles/*.md` | Role contracts: lead, orchestrator, builder, coder, tester, reviewer, auditor, reflection, memory-curator |
| `core/templates/*.md` | Active prompt shapes: consultation, implementation, handoff, Stage 2 spec handoff, Phase E subagent handoff |
| `core/rules.yaml` | Rule registry: one row per rule with id, summary, owner file and anchor, roles, harnesses, `taught_by`, status |
| `skills/*/SKILL.md` | Canonical skills: code, create-implementation-pieces, product-design-loop |
| `agent_memory/notes/*.md` | Only project decisions/facts and habits with no owning core file, with frontmatter provenance |
| `agent_memory/MEMORY.md` | Generated index of notes; never select notes by hand |
| `agent_memory/running_notes.md` | Working state only; excluded from auto-load |
| `agent_memory/improvement_log.md` | Mistake → root cause → owning rule change → recurrence check |
| `agent_memory/teachings/` | Swaraj's learning record; not agent instructions |
| `harness/adapters/` | Real wiring and docs per harness; no duplicate normative rules |
| `tool/` | Build, lint, context loader, self-test |
| `AGENTS.md` | Generated universal core (law + collaboration + workflow + environments + role map); auto-read by harnesses |

## How a new agent gets its files

1. The harness or lead loads `AGENTS.md` and, where supported, `agent_memory/MEMORY.md` (see `harness/README.md`).
2. The lead or launcher runs `python3 tool/load_context.py --role <role> --task <task> --harness <harness> --model <model> [--scope path]`. It prints or writes `SESSION_CONTEXT.json` with the role file, required reads, allowed scope, skills, templates, instruction hash, date, harness, and model.
3. Read the role file and every required read in full. Read `AGENTS.md` once; do not search the tree for rules.
4. If a task needs a skill, read `skills/<id>/SKILL.md` or invoke the registered skill in the harness. Do not use stale copied paths.
5. Use `knowledge_base/STRUCTURE.md` and `knowledge_base/implementation_specs/ROUTING.md` only to locate product knowledge or task law; they are product maps, not rule sources.

## Changing a rule

1. Decide which file an agent follows when the rule matters; edit that file, not a copy or a new note. If two files disagree, fix the wrong one; do not explain the conflict in a third file.
2. Record or update the rule row in `core/rules.yaml` with owner, anchor, roles, harnesses, honest `taught_by`, and status.
3. If no file can own a genuine habit, add one note under `agent_memory/notes/` with frontmatter (`name`, `description`, `type`, `applies_to`, `taught_by`, `status`). Never restate an owning file's rule in a note.
4. Run:
   - `python3 tool/build_instructions.py` (regenerates `AGENTS.md`, `agent_memory/MEMORY.md`, `opencode.json`, skill copies, and OpenCode command)
   - `python3 tool/lint_rules.py` (run `--strict` before commit)
   - `python3 tool/self_test.py`
5. Do not hand-edit generated files. Do not leave hidden rules in local settings or hooks.
6. For a caught mistake, add a real entry in `agent_memory/improvement_log.md` and set the recurrence check.

## Where older material went

Old root templates and the old conversation/factory files were merged into `core/`. Old instruction rationale is archived under `harness/archive/` as non-normative history. Old notes are deleted once their rule lives in a core file; project notes moved to `agent_memory/notes/`. Product knowledge and specs stay under `knowledge_base/`; abandoned allowance spec material is archived under `knowledge_base/archive/`.
