# Grok adapter

- Grok auto-reads `AGENTS.md` (generated universal core) and never auto-reads `agent_memory/MEMORY.md`. Every Grok prompt from the lead must include the generated MEMORY index and the manifest's required reads by absolute path, plus the role file.
- Read canonical skills from `skills/*/SKILL.md` when the task uses one; do not rely on stale copies. The task manifest lists the skill.
- Prompts are self-contained: full state brief, locked facts, traps, allowed scope, and the `SESSION_CONTEXT.json` instruction version. Never paste a raw transcript.
- Cursor-only rules (such as `--model auto`) do not apply to Grok. Do not override model/effort unless Swaraj says so; do not hide limits or cost in prompts to builders.
- For a screen piece's Stage 4 V6 live-page check, use built-in browser tools if available for objective DOM/CSS/timing evidence; never judge taste/eye (that belongs to Swaraj), and if no browser tool is available report the limit and give the eye checklist. No Playwright; other browser automation needs a sandbox and Swaraj's permission. Worktrees are allowed for isolation and deliberately broken copies; never hand-copy; never push/merge/deploy/force-push.
