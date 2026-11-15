---
name: project-subagent-effort-check
description: "Subagents are forced to Haiku 5.5 and must run at Haiku's default effort, not xhigh; check the effort field in the first subagent log written after 2026-11-30"
metadata:
  node_type: memory
  type: project
  originSessionId: c3526bce-b7cf-4823-ae10-c0d0c992019e
  modified: 2026-11-30T11:30:12.547Z
---

Swaraj wants subagents on Haiku 5.5 at Haiku's default effort. On 2026-11-30 the `claude-haiku-5-5` entry (`effortLevel: "xhigh"`) was removed from `modelSettings` in `/home/swarajbari/.claude/settings.json`. `CLAUDE_CODE_SUBAGENT_MODEL` and `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` stay. The main session (Opus 5.5) still has `effortLevel: "xhigh"`.

**Why:** a subagent may take its effort from the main session instead of from its own model's setting. Until a log shows the result, it is not known which one applies.

**How to apply:**
- The first time subagents run in a session started after 2026-11-30, read the newest file in `/home/swarajbari/.claude/projects/-home-swarajbari-Projects-Project-X/<session>/subagents/` and count its `effort` field values.
- A level other than `xhigh` means the change worked. Tell Swaraj the level, then delete this note.
- `xhigh` means subagents copy the main session's effort. Bring that to Swaraj with options. The program reads a `CLAUDE_CODE_SUBAGENT_EFFORT` environment variable as the subagent default. It takes a level name such as `high`, or `inherit`.
- `CLAUDE_EFFORT` is not a setting. Claude Code writes it into Bash and hook environments to report the current turn's effort.

Related: [[feedback-subagent-usage]].
