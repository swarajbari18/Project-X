# Harnesses and inheritance

Every active harness reads the generated `AGENTS.md`. Additional files are inherited differently; adapters under `harness/adapters/` document and wire each harness. No adapter contains normative rules; rules live in `core/`.

| Harness | Universal core | Index/notes | Skills | Role/context |
|---|---|---|---|---|
| OpenCode | `AGENTS.md` auto-read | `opencode.json` adds `agent_memory/MEMORY.md` | `skills` config maps canonical `skills/`; `code` command loads the code skill | launcher/lead passes `SESSION_CONTEXT.json`; custom role settings are optional |
| Claude Code | `AGENTS.md` auto-read in this repo; `CLAUDE.md` template points to it | `.claude/settings.local.json` AutoMem points to `agent_memory/`; generated `MEMORY.md` is read-only advice | generated copies in `.claude/skills/` | launcher/lead passes role file + manifest; no hidden hook rule |
| Cursor | `AGENTS.md` auto-read | none automatic; launcher passes generated `MEMORY.md` and manifest | generated copies in `.cursor/skills/` | launcher/lead passes role file + manifest; Cursor agents use `--model auto`, never Max |
| Grok | `AGENTS.md` auto-read | none automatic; launcher passes generated `MEMORY.md` and manifest | read `skills/*/SKILL.md` or generated copies via manifest | launcher/lead passes role file + manifest |
| Codex | `AGENTS.md` if configured | none automatic; launcher passes manifest | read from `skills/` | no repo hook; old `.codex/hooks.json` removed |

## Hidden rules removed

- The `UserPromptSubmit` hook that printed a compressed "Rules from Swaraj" paragraph lived in `.claude/settings.local.json` (ignored) and was duplicated in tracked `.codex/hooks.json`. Its rules are now in `core/law.md` and `core/collaboration.md`, which every subagent inherits through `AGENTS.md`. The hook text is removed from both settings files; `.claude/settings.local.json` keeps only local permissions/output preferences; `.codex/hooks.json` is removed.
- The forced-Haiku subagent override in `~/.claude/settings.json` contradicted the rule that model and effort are never overridden. It was removed from that machine-local file, preserving all other settings. The tracked Claude template has no override.
- `~/.claude/CLAUDE.md` is empty and is not a rule source.

## Generated files

`tool/build_instructions.py` generates `AGENTS.md`, `agent_memory/MEMORY.md`, root `opencode.json`, copies of the canonical skills under `.agents/skills/`, `.cursor/skills/`, and `.claude/skills/`, and OpenCode's `code` command. Never hand-edit them; run the generator and `--check`.

## Archive

`harness/archive/` holds historical rationale moved out of active routing (for example the old software-factory study). It is not law and no active file may cite it as a rule source.
