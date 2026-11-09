---
name: feedback-iterate-without-writing-code
description: "Swaraj Bari's main principle: the best way to move fast is to iterate without writing a single line of code; he is not a reviewer; the coding agent translates and does not engineer"
metadata:
  node_type: memory
  type: feedback
  originSessionId: b79a241c-a589-4d8d-930f-991872c29598
  modified: 2026-11-12T14:07:46.703Z
---

Swaraj Bari, 12 November 2026: "the best way to move fast is to iterate without even writing a single line of code." He called it "our main principle, which guides every other thing", and asked for it to be recorded as his principle. It is the first rule in `AGENTS.md`. (`CLAUDE.md` no longer exists; `AGENTS.md` is the file every session loads.)

His words the same day:
- "I am not a reviewer. You do not hold that these are the exact words I'm going to change, and this is what I would write. You do not show that to me. We have a conversation about, oh, this is what it is, it has to be like this, it has to be like that, like a collaboration."
- "Once every detail is decided upon, then you go and implement and do edits or whatever. ... even plan has to be like that. Every single thing has to be like that."
- "The purpose of a coding agent is translation, not engineering. That is why software factory mentions translation and translating the plan file."
- "There's a gap between what I tell and what is recorded. That gap is open to misinterpretation. So articulation is something that has to be extremely tight, and that is the reason why I do a lot of conversation before writing any file."

**Why:** he said it after an audit showed the workbench's plan 1 tied a "run" to a story, when he meant any time code runs. What he says and what gets written drift apart, and a coding agent then builds the drifted version.

**Later the same day, after an audit of the workbench's plan 1:** "I have never said that the boxes have to be stay in the same place. You just interpreted things. Do not do that. If there is a gap, please explain that there is a gap before writing fucking something. Ask me for answers, and after, only after every single fucking detail of the picture is clear, do write something." The rule he meant was an assistant's proposal of 5 November. He had approved ten such proposals with one sentence, and the plan then carried them as agreed rules. The assistant then asked him a question built on that rule, as if it were his.

- A rule he approved in bulk, or under one closing "i agree", is not his words. Before relying on any rule, say whether he said it or an assistant wrote it. Never build a question on an assistant's rule as if it were his decision.
- A bulk approval of finished text is the reviewer role he rejects. Do not ask for one, and do not treat an old one as settling a point he now questions.
- He also judged plan 1's wording: written to show technical ability, in the machine's words and rule codes, not his. A plan says what he said, in words he would use.

**How to apply:**
- When something in a plan must change, do not draft the new wording and present it. Say what is wrong, what the choices are and what each one costs, and work it out with him. Edit only after every detail is settled in the conversation.
- An audit reports findings in the conversation. It changes no file.
- Never hand a coding agent something to decide. If the plan leaves a choice open, the plan is not finished.
- When recording what he said, keep his meaning whole. Check each written rule against his words for a narrower reading than he gave.

Related: [[feedback-plan-made-from-conversation-never-pasted-back]], [[feedback-consultant-not-assistant]], [[feedback-recall-not-revisit]], [[project-factory-learning-first]], [[project-plan-1-conversation]].
