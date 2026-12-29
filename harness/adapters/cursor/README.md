# Cursor adapter

- Cursor auto-reads `AGENTS.md` (generated universal core). It does not read `agent_memory/MEMORY.md` automatically: the launcher or lead passes the generated index and the task manifest's required reads in the prompt.
- Generated skill copies live in `.cursor/skills/` (code, create-implementation-pieces, product-design-loop). Do not hand-edit them; edit `skills/*/SKILL.md` and run `python3 tool/build_instructions.py`.
- Cursor agents started by an orchestrator use `--model auto` on every start and resume; never use Max mode and do not switch models per request. Independence comes from fresh context and evidence, not model choice. (This is Cursor-specific; other harnesses keep their own adapter model policy.)
- Use a fresh session per role or stage; never run two commands on one chat ID at once. A continue prompt must verify the chat remembers its unique name; `NO MEMORY` stops work until the folder or ID is fixed.
- Worktrees are allowed for isolation and deliberately broken copies; never hand-copy the project. Agents never push, merge, deploy, or force-push.
- For wrapped `cursor`/`Task` tool calls, `description`, `subagent_type`, `run_in_background`, and `prompt` go inside the `arguments` object. Flat fields fail with `prompt` undefined; fix the shape and respawn. After two spawn failures, run the audit checklist yourself and say so in the report.
- For a screen piece's Stage 4 V6 live-page check, the harness's built-in `cursor-ide-browser` may be used for objective DOM/CSS/timing evidence (no Playwright, no CDP `Input.*`); never judge taste or the eye layer. Any other browser automation needs a sandbox and Swaraj's permission. No Playwright.
- The old `build-piece-with-cursor-agents` orchestration loop is retired from `.claude/skills/`; its generic flow lives in `core/workflow.md` and `core/roles/`. Use `core/templates/consultation.md` and `core/templates/implementation.md`.
