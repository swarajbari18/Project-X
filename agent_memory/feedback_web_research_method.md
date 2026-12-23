---
name: feedback-web-research-method
description: "Web research: map → sources → research; lead correlates; crawl-only subagents may fetch; repo extract is not web research; 11 Dec 2026"
metadata:
  type: feedback
---

Every **web** research task runs in three stages, in this order:

1. **Map the ground.** Use the internet to establish the subject matters the question touches, the aspects and angles that need information, and the strategies, wisdom and prerequisites that experts in those subjects rely on.
2. **Find where good information lives.** For each subject and angle, find the sources worth reading. Search-engine results are dominated by pages written to rank, so good material is usually buried. Judge a source by first principles: does its author pay a cost for being wrong (code, security policies, benchmarks with released data, court filings, issue reports with reproduction steps); was it made for a purpose other than ranking; is it primary; is it dated; who benefits from it.
3. **Research.** Only then do the traditional reading and comparison.

Swaraj, 24 November 2026: "Internet is a crap hole of dark knowledge, which is basically just spewed or specifically constructed so that it reaches on top. Only SEO matters on internet. So the good material, good information is always buried deep down." And: "This is the web research strategy I would like to use going forward every single time."

Swaraj, 8 December 2026 (naming chapter): research has two parts — **getting** and **analysis**. Analysis always stays with the lead agent. Subagents may act as an intelligent crawl/fetch tool on multi-page sites (return quotes, links, raw hits) but must not correlate or conclude. That updates the older “never research subagents” line: **crawl-only fetch is allowed; correlating research is not.**

**Repo / Spec / knowledge-base / code reading is not web research.** Partitioned extract and claim/law audit of **this repository** (subagent modes 3 and 2 in `feedback_subagent_usage.md`) are allowed when the lead orchestrates them. The lead still owns merge, product decisions, and the message to Swaraj. Do not treat “do the research yourself” as a ban on read-only Spec-slice extraction Tasks.

**Why:** a single search returns what was optimised to rank, not what is true, and he expects web research tasks to be long and thorough. Fresh-context crawlers reduce missed pages; they must not replace the lead’s judgment. Repo extract reduces context overflow on large Specs without outsourcing Exact locks.

**How to apply:**

- Show him stage 1 and stage 2 in the conversation (the map and the source list, with why each source is trusted) before or alongside stage 3 findings for **web** work.
- The lead reads and correlates web material. Crawl-only subagents get exact URLs or queries and an extract schema; no synthesis.
- Reflection and repo extract/audit modes: [[feedback-subagent-usage]], [[feedback-stage2-phase-e-orchestration]].
- Research is still research, never experiment code ([[feedback-research-not-experiments]]).

Related: [[feedback-explain-method-and-mechanism]], [[feedback-consultant-not-assistant]], [[feedback-subagent-usage]], [[feedback-stage2-phase-e-orchestration]].
