---
name: feedback-judge-a-part-by-its-neighbours
description: "A part's Level 3 choices and its plan must include what every neighbouring part needs from its data and notices (how often, how fresh, what if late); flag meeting points early; Swaraj, 5 Dec 2026"
metadata:
  node_type: memory
  type: feedback
  originSessionId: a2210a34-6992-46da-8726-820c789ac2db
  modified: 2026-12-05T05:39:01.853Z
---

Swaraj, 5 December 2026, after a Cursor learning chat on the Situation Registrar cycled for hours on storage: "The main problem here was not, while deciding the level 3 technologies for registrar, was not that the registrar requirements weren't met. ... The requirements of the interaction between registrar and memory and knowledge were not met." And: "when we are designing one component at a time ... we don't focus on how it interacts with all the other components that are in the product. And so we get this extremely underwhelming spec". And: "this should have been flagged earlier by the agent itself." And: "whatever cannot be completed because of some dependencies of other components not existing yet can at least be mocked".

**Why:** on the workbench, meeting points between pieces were left to the implementing agent, which made black boxes. On the registrar, the 4 November storage decision checked the readers of the business-wide list of waits, not the readers of the registry. Memory and knowledge's rule that its fixed lookups ("needed" items, including the sender's open situations) never lag, and the rule that a second message a second apart sees the situation the first created, lost their mechanism once the registry became a copy updated "a moment after each save". The registrar's rule "a decision reads the situation itself" cannot serve a discovery question such as "which situations does Meera have open?", because answering it is how a part learns which situation to read.

**How to apply:**
- Before Level 3 or a plan for any part, list every other part that reads or writes the same data or receives its notices, and for each: the question, how often, how fresh, and what happens if the answer is late or the store is down.
- Judge each store or product choice against that whole list, not against the part in hand (the same rule as [[feedback-research-not-experiments]] for repository-wide tools).
- The plan carries the neighbours' needs as rules and tests, with a stand-in for any neighbour not yet built.
- Flag a meeting point the moment it appears; do not wait for Swaraj to find it.
- Bring facts already in the knowledge base (decisions, research, lesson arithmetic) into the conversation when they bear on the question, instead of re-deriving them.

Related: [[feedback-stage2-spec-conversation-procedure]], [[feedback-research-not-experiments]], [[feedback-level-3-before-open-items]], [[feedback-consultant-not-assistant]], [[project-situation-record-rulings]].

**Stage 2:** neighbours are Phase A and step 3 of every per-file loop in factory Stage 2 — not optional orientation.
