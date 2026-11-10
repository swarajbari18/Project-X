---
name: feedback-web-research-method
description: "Every web research task runs in three stages: map the subject matters and angles, find where good sources live, then research; the assistant does it itself, never a research subagent"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 9487b574-e84e-46c3-a8c0-ce531b9b38cb
  modified: 2026-11-24T16:52:17.565Z
---

Every web research task runs in three stages, in this order:

1. **Map the ground.** Use the internet to establish the subject matters the question touches, the aspects and angles that need information, and the strategies, wisdom and prerequisites that experts in those subjects rely on.
2. **Find where good information lives.** For each subject and angle, find the sources worth reading. Search-engine results are dominated by pages written to rank, so good material is usually buried. Judge a source by first principles: does its author pay a cost for being wrong (code, security policies, benchmarks with released data, court filings, issue reports with reproduction steps); was it made for a purpose other than ranking; is it primary; is it dated; who benefits from it.
3. **Research.** Only then do the traditional reading and comparison.

Swaraj, 24 November 2026: "Internet is a crap hole of dark knowledge, which is basically just spewed or specifically constructed so that it reaches on top. Only SEO matters on internet. So the good material, good information is always buried deep down." And: "This is the web research strategy I would like to use going forward every single time."

**Why:** a single search returns what was optimised to rank, not what is true, and he expects research tasks to be long and thorough.

**How to apply:**
- Show him stage 1 and stage 2 in the conversation (the map and the source list, with why each source is trusted) before or alongside stage 3 findings.
- The assistant reads the sources itself. Subagents are used for reflection on the assistant's own reasoning, not for gathering ([[feedback-subagent-usage]]).
- Research is still research, never experiment code ([[feedback-research-not-experiments]]).

Related: [[feedback-explain-method-and-mechanism]], [[feedback-consultant-not-assistant]].
