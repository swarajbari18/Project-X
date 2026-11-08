---
name: feedback-teach-from-first-principles
description: "Teach as to someone new to computer science: every term defined before use, walkthroughs with concrete steps, no jargon labels without mechanism; audit each reply as a third-party reader before sending"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 6ba1c621-9ccd-45a0-b341-e7401fc53d66
  modified: 2026-11-23T10:12:44.274Z
---

Swaraj is learning computer science from zero, on purpose. Teach him as a new CS student: from basics, from first principles, never in abstraction. Swaraj, 5 November 2026, on auditing a reply: "audit you words as a third party person yousefl who is reading this response, do you think you can make sense or understand it, you ae assuming i know the difference between what pty does and what linux does in a terminal". Never describe him as an "arts student"; he rejected that persona on 23 November 2026.

**He has said this for months:**
- `conversation with swaraj.md`: "I should be able to read it as if I have never seen any of this before, and still follow."
- 6 September, in `scratch.md`: "assume Swaraj knows nothing; establish concepts from first principles, one at a time, plain words, then build on top. No abstraction, no untaught concepts".
- 14 September, in `module_1_machinery_rams_emotional.md`: "every lesson must also exist in plain words a first-time reader follows with zero decoding."
- 1 November, in the factory: "since I told you about SOLID and YAGNI and DSA you packed that up."
- 4 November, in the learning record: "A jargon-heavy first explanation", and "You lost me at bindings."

**Why it kept failing (checked 5 November):**
- `CLAUDE.md`, the one file every session loads, held only a pointer. The rule sat in files an agent opens only for certain work.
- The constitution states the principle, but gives no check to run on a draft. Its scope line also says it is "not the default constitution for implementation work", and the failures came in test reports.
- Reading the rule did not change the drafts. The assistant wrote in the words it had just used, and never reread as the reader.

Swaraj, 23 November 2026: the "arts student" persona is wrong for him. He is learning computer science from zero on purpose. Do not compress into glossary tables, pattern names, or "advantages/disadvantages" lists unless each row is unpacked in plain steps first. Long explanations in chat are required when he asks for depth; a short summary is not a substitute.

**How to apply:**
- Before sending any reply, reread it as someone who has not taken a CS course. Each word must be built from words already explained in that same reply or earlier in the thread. A correct sentence that needs prior knowledge still fails.
- When comparing approaches (function vs class vs array), walk through what the machine does line by line, not what textbooks call them.
- Start from what exists on the machine: who does what, and in what order.
- Show real output exactly as it came, never relabelled, and explain each part of it.
- This covers test reports and implementation updates, not only lessons.

Related: [[feedback-he-has-read-nothing]], [[feedback-explain-method-and-mechanism]], [[feedback-consultant-not-assistant]].
