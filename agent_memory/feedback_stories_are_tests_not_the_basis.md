---
name: feedback-stories-are-tests-not-the-basis
description: "Design from requirements and fundamentals; propose several options; walk the stories through each option as test cases; refine where they break; then the trade-off matrix; Swaraj, 28 Oct, 4 Nov and 5 Dec 2026"
metadata:
  node_type: memory
  type: feedback
  originSessionId: a2210a34-6992-46da-8726-820c789ac2db
  modified: 2026-12-05T08:44:14.338Z
---

Swaraj, 5 December 2026: "We don't build for the story, we use these stories as test cases. So we build and propose the architecture with our logical reasoning and requirements in mind, multiple options, and then we run these type of stories like a walkthrough and try to find out where they are breaking or what is lacking, and then we refine the different options that we came up with, and then we do a proper trade-off analysis."

The same rule, earlier: 4 November, in `story_registry.md` (stories "do not inspire build. They confirm whether our build is correct or not. These are tests, not the thing that we're engineering for"); 28 October, in the Level 2 memory-and-knowledge tests and conversation record ("You engineer the solution based on the fundamentals that are required, and then you use the urgent [Arjun] situation and other… situation… to test your concept and your architecture by walking through and hypothesize. If that is failing, then you go back to the drawing board").

**Why:** a design built from one story fits that story and breaks on the next; the 26 to 27 October memory proposal was rejected for exactly this. He has had to restate the method three times.

**How to apply:**
- Derive what the design must do from the Product Vision, Level 1 and Level 2 first, and from every neighbouring part's needs.
- Propose at least two real options, each with a mechanism walk.
- Choose stories that attack the options: from `story_registry.md`, the Level 2 test files, and any he brings. Walk every option through every story, step by step, and mark pass or fail with the reason. A walk passes on its process, not its result. At each step, check that Tend understood what the words mean in this business ("the Diwali sale") before it searched, routed, planned or acted. A right result without that understanding is a FAIL.
- Refine the options where they break; only then build the decision matrix and recommend.
- Propose his new stories for the story registry; write them only with his yes.

Related: [[feedback-judge-a-part-by-its-neighbours]].
