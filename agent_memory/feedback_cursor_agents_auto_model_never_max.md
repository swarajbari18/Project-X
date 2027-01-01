---
name: feedback-cursor-agents-auto-model-never-max
description: "Cursor agents always run with the auto model and never Max mode; credits are limited and pieces are small enough; 17 Dec 2026"
metadata:
  type: feedback
---

Every Cursor agent started by the orchestrator uses `--model auto`. Never use Max mode, and do not switch models per request.

**Why:** Swaraj, 17 December 2026: credits are limited; Cursor Auto already picks a model for each request; work is split into pieces so that no piece drifts and no piece needs Max mode. He rates Composer 2.5 highly for speed and accuracy on software engineering, with Grok models for harder reasoning.

**How to apply:** Pass `--model auto` on every start and every resume. Because Auto may give the builder and the reviewer the same model, independence comes from fresh context and evidence, not from model choice.

Related: [[feedback-orchestrator-asks-never-reads]], [[feedback-review-stage4-context-separation]].
