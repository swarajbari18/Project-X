---
name: feedback-files-requirements-not-history
description: "Agent-facing files and the plan hold present-tense requirements. Git holds history; do not narrate how a file changed."
metadata:
  node_type: memory
  type: feedback
---

Plan files, `AGENTS.md`, `conversation with swaraj.md`, and agent memory notes are read by agents. They must state what is required now, in plain rules.

**Do not write in those files:**
- timelines of how the file evolved;
- "Added on" / "Decided on" stamps that only mark edits;
- who said what, unless the rule itself requires attribution inside the product;
- undecided points (those stay in conversation until agreed, then become rules or stay out);
- labels like Open, Agreed, Decided as status columns.

**Do write:**
- rules and constraints the translating agent must follow;
- replacements that delete the old rule entirely when something is overridden.

The public git history is the story. The file is the current contract.

Related: [[feedback-plan-file-is-for-the-coding-agent]], [[feedback-plan-made-from-conversation-never-pasted-back]].