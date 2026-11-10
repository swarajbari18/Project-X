---
name: open-labels-check-the-record
description: "Before writing \"Open\" on any architecture item, check the construction record. A point the owner decided, accepted, agreed, settled, or recorded is decided. Correct the label and do not ask again."
metadata:
  node_type: memory
  type: feedback
  originSessionId: c6eba849-7c8b-42bb-bfaa-50957ae77b71
  modified: 2026-11-24T17:56:51.689Z
---

Before writing "Open" on an item in the Tend architecture files, check the construction record and the Section 10 status lines. If the owner decided the item, accepted a recommendation, or a line says "decided", "settled", "agreed", or "recorded", the item is decided. Say which record decides it, correct the label, and do not ask again.

**Why:** The owner found that an earlier pass kept labelling settled points as open and asked about them again. That wasted the owner's time and created confusion.

The same holds for corrections. On 29 Oct 2026 Claude "fixed" routing so it looked at past situations only on explicit references to earlier work. That overturned the 3 Oct agreed picture (`architecture/how_tend_finds_the_right_situation.md`: "a small set of his own finished situations that could be that purchase"), and was caught only during readability audits. Before tightening or removing any rule, search the agreed records for it.

The same holds for questions. On 1 Nov 2026, during the stack talk, Claude ended a front-end answer by asking "tree or graph?" for the journey view. The architecture already decides that: owners see a straight line by default, with a switch to the map. Swaraj said: "are asking question for the answer of which are already present in knowledge base and the architecture … Just tell me the programming languages and what frameworks should we use based on our product." For a stack or framework choice he wants a short, direct recommendation, the reasons tied to the product, and why the alternatives lose, so he can decide. Don't end with a question the record already answers.

The same holds on 24 Nov 2026, in the landing-page work. Claude ended with "do customers mostly write to the business's own number and email, or to individual staff on their personal phones?" Swaraj: the communication layer and conversation manager already handle every channel and keep one context per customer, so "this question is invalid for us"; it was also off purpose ("I told you after this is done, we will probably think about the product name"); and "When I say subagents are for audit, why are you not asking the subagents about the question you are asking me?"

**How to apply:** Before any question reaches Swaraj, give it to a reflection subagent with two checks: does the knowledge base already answer it, and does it serve the step in hand? Ask him only if both pass. When the record has no decision, make the call yourself. Say it in plain words, mark it "call, not yet confirmed", and move on. Ask the owner only about a fact that only the owner can know. Keep decided, open, and provisional items visibly separate. Write in short sentences, and do not use codes or pointers to other files in the visible text.
