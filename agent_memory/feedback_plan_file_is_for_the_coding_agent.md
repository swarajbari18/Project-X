---
name: feedback-plan-file-is-for-the-coding-agent
description: "A plan file is read by the coding agent: it holds only what is agreed, stated as rules; no history, no labels of who said what, no undecided or conflict notes; overridden lines are deleted; looks and motion are written out in words"
metadata:
  type: feedback
---

A low-level spec file (`low_level_spec.md`) holds only what is agreed, written as plain rules the coding agent implements. Everything else stays out of it.

**Why:** Swaraj, 12 November 2026, after the assistant wrote the workbench's screens into plan 1 with labels ("Said", "Accepted", "Not objected"), a list of undecided points, and a table of "older lines this section replaces": "If something is not decided, or if there are parts of conflicts or some older lines are removed, why the fuck are you writing that in the file? The file is going to be read by another agent. It should not know these things. It will pollute its context and it will go haywire." And: "If it is accepted, it is accepted. If I told you yes, then it is yes. Delete the older lines. Do not mark it." He also found the section too thin: "Did you explain how the arrows are supposed to come, how the highlights are supposed to be done, how the animations are supposed to be done?"

**How to apply:**
- Write rules only. No dates of who changed what, no quotes kept as proof, no "replaced on", no "not objected". Whether he said a thing or accepted the assistant's recommendation makes no difference in the file. That distinction is for the conversation, where the assistant still says it out loud.
- When a new rule overrides an older line, delete the older line. Do not leave it with a note. Afterwards search the file for anything that still points at the deleted line.
- Undecided points do not go in the file. Hold them in the conversation, and in the project memory note if they must survive the session.
- For a screen, write the look and the motion in words, completely: what each mark is, its border and fill described without colour names he has not chosen, where it sits, what words it carries, how it appears, how long each movement takes. Do not lean on a picture file to carry what the words leave out.
- A gap found while writing is not written. It goes back to him as a short recommendation, and enters the file only after his yes.

Related: [[feedback-iterate-without-writing-code]], [[feedback-plan-made-from-conversation-never-pasted-back]], [[project-plan-1-conversation]].
