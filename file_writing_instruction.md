When Swaraj asks for a Level 1, Level 2 or Level 3 document, preserve the shared walkthrough: carry his raw thoughts, my interpretation, the challenges, corrections and working decisions into the document instead of turning it into an abstract formal specification.
Before writing, briefly acknowledge what Swaraj said earlier, what I misunderstood or corrected, and what we decided; keep unresolved questions and provisional conclusions visible.
The document must sound like the conversation with Swaraj and must not decide for him or introduce formal architecture-document language unless he explicitly asks for that style.

## The audit order when writing a knowledge-base file or a low-level spec

Swaraj set this order on 1 November 2026. He wants the record readable by him, technically right, and faithful to what was said.

1. Write the file completely.
2. Check that it reads clearly. Read-only subagents, at the default model, each take a section and check it against `conversation with swaraj.md` and this file. Reread the whole file yourself at the same time.
3. Check the facts yourself, and verify outside facts against their sources.
4. Apply the fixes, then audit again with the same subagents.
5. Only then compare the file with the whole conversation. This step "should either expose thing or expose that you have done a great job". It is not a formality: it has found his own statements left out, and a point wrongly marked Decided.
6. Report what each audit found, including the last one.

Where a file uses status words, write **Decided** only for his own words or his yes. Keep his quotes word for word.

## After any write in the architecture folder

Run two more read-only audits: one against `conversation with swaraj.md`, and one against the rest of `knowledge_base/architecture/`, so the parts still agree. A component's file shows its behaviour across every kind of story, not one happy path. The plain text is for people; codes and references for agents stay in hidden comments.
