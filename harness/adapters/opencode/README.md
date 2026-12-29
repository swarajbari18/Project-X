# OpenCode adapter

Root `opencode.json` is generated from `harness/adapters/opencode/opencode.json`.

## What it wires

- OpenCode auto-reads `AGENTS.md` from the repo root. The generated `AGENTS.md` contains the universal core and role map.
- `instructions` adds `agent_memory/MEMORY.md`, the generated note index. Every session and its `general`/`explore` children inherit it (verified in the instruction audit).
- `skills` points at canonical `skills/`. OpenCode registers each directory with `SKILL.md` under its directory name: `code`, `create-implementation-pieces`, `product-design-loop`.
- `commands.code` makes `/code <request>` submit a prompt that mentions the `code` skill (`@code`) and the Stage 3 method. The agent loads the canonical skill through OpenCode's skill tool.
- Role files are not auto-injected per role; run `python3 tool/load_context.py --role <role> --task <task> --harness opencode --model <model>` and give the returned manifest or required reads to the worker.

## Verification

- `python3 tool/self_test.py` validates the config, skill paths, command template, generated `AGENTS.md`/`MEMORY.md`, and runs `opencode debug config --standalone` if the binary is installed (no model call, no running session).
- Do not rely on OpenCode auto-loading repo skills from `.claude`/`.agents` alone; `skills` is explicit and canonical.
- Do not hand-edit root `opencode.json`; edit `harness/adapters/opencode/opencode.json` and run `python3 tool/build_instructions.py`.
