---
name: feedback-call-dynamic-tool-task-arguments
description: "CallDynamicTool for cursor/Task: subagent fields must live inside arguments; flat description/prompt causes prompt undefined"
metadata:
  node_type: memory
  type: feedback
---

When spawning reflection subagents, the lead agent calls **CallDynamicTool** with `namespace: cursor`, `toolName: Task`.

**Wrong shape (Task never receives `prompt`; error: `prompt: Invalid input: expected string, received undefined`):**

```json
{
  "namespace": "cursor",
  "toolName": "Task",
  "description": "...",
  "subagent_type": "generalPurpose",
  "prompt": "..."
}
```

**Required shape:**

```json
{
  "namespace": "cursor",
  "toolName": "Task",
  "arguments": {
    "description": "...",
    "subagent_type": "generalPurpose",
    "run_in_background": false,
    "prompt": "..."
  }
}
```

**Why:** Task's schema puts `description` and `prompt` inside the tool argument object. Fields placed beside `namespace` and `toolName` do not pass through; `prompt` is undefined at validation.

**How to apply:**

- Before substantive replies, run **at least two** Task calls in parallel with **`arguments.prompt`** set to the full draft reasoning (`feedback_subagent_usage`, `AGENTS.md`).
- On `prompt` undefined: inspect the last CallDynamicTool payload for a missing **`arguments`** wrapper before blaming the platform.
- Optionally call **GetDynamicTools** for `cursor` / **Task** when unsure.
- Do not ship long plan answers while citing "subagent tool error" when the invoke shape was wrong.

**Evidence:** Same chat session: calls with `arguments` succeeded; flat-shape calls failed. Reproduced with minimal `prompt: "Reply with exactly one word: OK"`.

**Implement chats:** `implementation_prompt_template.md` requires respawn-after-failure and forbids bypassing explore Tasks when KB/spec conflicts arise. Same `arguments` shape applies.

Related: [[feedback-subagent_usage]], [[feedback-explain-method-and-mechanism]], [[feedback-consultant-not-assistant]], [[feedback-level-3-before-open-items]].