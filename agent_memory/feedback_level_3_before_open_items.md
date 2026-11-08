---
name: feedback-level-3-before-open-items
description: "When a plan or design point is still open, run Level 3 (options, trade-offs, recommendation) before asking Swaraj to choose; never list open pins alone"
metadata:
  node_type: memory
  type: feedback
---

Swaraj, 24 November 2026: when the assistant surfaces "open" design pins, it must not stop there. It must perform **Level 3** analysis (compare options against plan rules and product vision, score trade-offs, name rejections) and deliver a **decision matrix with a clear recommendation**. He does not want to supply the extra articulation every time ("what do you want?").

**Level 3** (three-level framework): Level 1 is the problem; Level 2 is parts, rules, and responsibilities; **Level 3 is where a technology or mechanism is chosen** with explicit comparison of options and why the others were rejected (`knowledge_base/software_factory_with_coding_agents.md`). For workbench planning, "Level 3" also applies to **mechanism choices inside a module** (API placement, data shape, class vs module, security boundary), not only databases or queues.

**How to apply:**
- If the assistant would write "still open" or "pin for you" in conversation, **first** run Level 3 in the same message: criteria columns (product, security, gate testability, YAGNI, naming), options, recommendation.
- Ask Swaraj only when the recommendation needs his **product authority** (policy, scope, naming taste), not when engineering can decide from plan rules.
- After he agrees, record the decision in conversation; plan write only when he says **write**.
- Do not use Level 3 as an excuse to skip teaching: criteria and mechanism stay in plain language.

Related: [[feedback-consultant-not-assistant]], [[feedback-product-engineering-not-software]], [[feedback-product-names]], [[project-factory-learning-first]].