---
name: feedback-implementation-prompt-chat-only
description: "Filled workbench implementation prompts live in chat only; never write implementation_prompt_piece_*.md unless Swaraj explicitly asks"
metadata:
  node_type: memory
  type: feedback
---

Swaraj, 1 December 2026: when asking for a maker / implementation prompt (from `implementation_prompt_template.md`), the deliverable is **always the copy-paste block in the chat**. He does **not** want files created for this. A prior agent wrote `implementation_prompt_piece_06.md` under the spec folder; he deleted it without copying and corrected the rule.

**Why the mistake happened:** `feedback_handoff_prompts.md` still says a saved file is *optional* — the agent treated optional as helpful and mirrored an earlier repo path pattern (`implementation_prompt_piece_06.md` already existed from a prior session). That contradicts Swaraj’s habit: he copies from chat, not from disk (`feedback_he_has_read_nothing.md`).

**How to apply:**

1. **Primary deliverable** = one fenced ` ```text ` block in the reply (full prompt, not a pointer to a path).
2. **Do not** create `implementation_prompt_piece_NN.md`, handoff `.md`, or any other file when the task is “give me the implementation prompt” / “fill the template for piece N”.
3. **Do not** say “open the file at …” as a substitute for pasting the prompt.
4. Write a file **only** when Swaraj explicitly says to save it to the repo (same bar as plans: conversation first, write when he says so).

Swaraj, 1 December 2026: wants the **complete** paste-in prompt in chat only (whole piece, not Phase A–E). `implementation_prompt_template.md` has no suggested-phases placeholder.

Related: [[feedback-handoff-prompts]], [[feedback-he-has-read-nothing]], [[feedback-plan-made-from-conversation-never-pasted-back]], [[feedback-ask-before-acting]].