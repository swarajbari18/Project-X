---
name: experimentation-programme
description: Where the experimentation programme on Tend's conversation manager stands - what understanding is about, what is agreed, how prompts to a model and the results page must be made, the next step (29 December 2026)
type: project
applies_to:
- lead
- reviewer
taught_by: Swaraj Bari, 2026-12-25; updated 2026-12-29
status: active
---

The programme looks for how to guide a small, fast model so that it thinks at very high quality. It is not a search for the cheapest model. The work is in the folder `/home/swarajbari/Projects/Project-X-Experimentation`, branch `experimentation`. Its changes are not committed.

**What understanding is about.** The situations of the business, never the message. A message is only evidence for what changes in them.

**Agreed with Swaraj.** Understanding is one LLM call and does not know that memory exists. Memory's check runs once after it, and returns a flag for code and a finding in words. There is at most one second look. The words of the understanding constitution are in `experimentation/understanding_constitution.md`. The way the context is made is in `experimentation/plans/01_a_realistic_context_for_understanding.md`.

**Stories.** Fifteen stories in `experimentation/stories/`, one business each, with 161 moments and 126 twins (the same moment with one fact changed). The guide is `what_a_story_is.md`. No model has been run on them. `experimentation/walks/` and `experimentation/understanding/stories/` are not these stories; do not build on them, and do not delete them without his word.

**Prompts given to a model carry no artificial limits (Swaraj, 29 December 2026).** No word count or length cap in the question. He never asked for one. With "in at most 80 words" in the question, the model reached its answer and then kept rewriting and counting words to fit; the saved thinking shows it. If a length is ever wanted, he decides it.

**The results page must be workbench-quality product design (Swaraj, 29 December 2026).** He cannot see what is happening from chat alone, so the page is how he sees the experiment. It must let him compare, see several runs, thinking traces and answers at once and at a glance, without going back and forth and without having to learn a procedure. It follows the product design modules in `knowledge_base/product design and engineering learning/` and is held to the bar of the workbench screens. The aim is a page good enough that he would say "make this part of the workbench", to be polished and rebuilt there later. Designing this page is part of the experimentation. **Be communicative** all the way: say what is being run, shown and decided, because he does not read the code.

**Results that hold.** A reading test of three layouts of the same records ended in a tie: blocks 277 of 279, paragraphs 266 of 267, JSON 272 of 272. Read the thinking behind wrong answers before trusting a score. A question that names a reader makes a model suggest actions, which is not understanding's job. With records in front of it, Inkling 2 Mini looks for the answer among the open matters, and misses that something new may begin.

**Next.** Talk through with him, before any code, what he needs to see and compare on the page, and the exact question the model gets. Then the first run of a small model on the fifteen stories' moments, seen on that page.

**Waiting for Swaraj, one at a time.** The exact question for the model, and which fields of a situation it sees. Which moments are tested first. Whether dates in the context carry their year. Whether understanding sees its own first note on the second look. The wording of principle 1. Six design-test passages that still expect the old behaviour. The points that Level 2 leaves open. His SubQ account has no credit.

**How to apply:** start from the situations, in stories, prompts and judgements alike. He designs the questions, prompts and judgements, sees the exact text before each run and the raw answers after it. Keys stay in his key broker, which only he unlocks. See `core/law.md` (main principle and web research method).
