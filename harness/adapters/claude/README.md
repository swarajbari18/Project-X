# Claude Code adapter

## What it wires

- Claude Code in this repository receives `AGENTS.md` (generated universal core) and `agent_memory/MEMORY.md` through project instructions/AutoMem. Keep `.claude/settings.local.json` local: it may hold `outputStyle`, `autoMemoryDirectory`, and local permissions, but never rule text.
- `.claude/settings.local.json` has no `UserPromptSubmit` rule hook. The old hook's paragraph moved into `core/law.md` and `core/collaboration.md`, which subagents inherit through `AGENTS.md` (the old hook never reached subagents). `.codex/hooks.json` is removed.
- `harness/adapters/claude/settings.template.json` is a safe starting point for another machine. Replace the absolute path with that machine's `agent_memory` directory. It contains no hook and no model override.
- Generated skill copies live in `.claude/skills/` (code, create-implementation-pieces, product-design-loop). Do not keep a Cursor-specific build-piece skill; its useful guidance moved to `core/roles/` and `core/workflow.md`.
- `harness/adapters/claude/CLAUDE.md` is an optional user-level template that points at the project's generated `AGENTS.md`; it contains no rules itself.

## Subagent model and effort

`~/.claude/settings.json` must not force a subagent model or effort. The prior `CLAUDE_CODE_SUBAGENT_MODEL` and `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` env entries were removed to remove that contradiction; other settings stay untouched. If a harness call needs a different model, Swaraj says so; never override silently. The old pending subagent-effort check is closed by this removal: if Swaraj later asks to check effort, read the first subagent log's effort field and report the level plainly, then remove the temporary check.

## Context

The lead or launcher should run `python3 tool/load_context.py --role <role> --task <task> --harness claude --model <model>` and pass the role file and required reads in the prompt. Reply-reflection subagents need the full draft and absolute paths in the task prompt; they do not receive a hidden hook.
