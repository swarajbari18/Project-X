# The Situation Registrar: plans

**What it is.** The Situation Registrar keeps each business problem's history, sends word to the right parts of Tend, keeps the list of every situation, and writes what other parts decide. It decides nothing itself. Think of a court's registrar: it keeps the record, checks that a filing is in the right form but never whether it is right, and serves notices, while the judge decides. The design's older files call it the situation record.

**Start with** [starting_point.md](starting_point.md). It holds the scope, Swaraj's rulings, and what still needs deciding.

**It is built after the workbench.** The workbench is the separate component every other component uses: the project, the test shops, the clock, the gate, the dev log and the whiteboard. Its plans are in `knowledge_base/plans/workbench/`.

| # | Plan | Status | Its record |
|---|---|---|---|
| 1 | [Versions](plan_01_versions/plan.md) | Not written | [record](plan_01_versions/record.md) |
| 2 | [Notices](plan_02_notices/plan.md) | Not written | [record](plan_02_notices/record.md) |
| 3 | [The book of waits](plan_03_book_of_waits/plan.md) | Not written | [record](plan_03_book_of_waits/record.md) |
| 4 | [The registry and people](plan_04_registry_and_people/plan.md) | Not written | [record](plan_04_registry_and_people/record.md) |
| 5 | [Corrections and links](plan_05_corrections_and_links/plan.md) | Not written | [record](plan_05_corrections_and_links/record.md) |
| 6 | [Erasure and ageing](plan_06_erasure_and_ageing/plan.md) | Not written | [record](plan_06_erasure_and_ageing/record.md) |
| 7 | [The full replay](plan_07_full_replay/plan.md) | Not written | [record](plan_07_full_replay/record.md) |

The number of plans is an estimate, and it may grow.

**Renumbered on 9 November 2026 (Decided, Swaraj).** Plan 1 and plan 9 moved to the workbench, and the rest moved up by one. Files written before that date use the old numbers:

| Old number | Now |
|---|---|
| 1. The bench and the first whiteboard | Workbench, plan 1: the bench and the whiteboard |
| 2. Versions | Registrar, plan 1 |
| 3. Notices | Registrar, plan 2 |
| 4. The book of waits | Registrar, plan 3 |
| 5. The registry and people | Registrar, plan 4 |
| 6. Corrections and links | Registrar, plan 5 |
| 7. Erasure and ageing | Registrar, plan 6 |
| 8. The full replay | Registrar, plan 7 |
| 9. The dashboard for beta and production | Workbench, plan 2 |

**Not yet ruled: how the Registrar's plans are cut.** Swaraj kept these plans as they are for now: "Do not redo the whole thing." The assistant's verdict, recorded so it is not lost: plans 1, 2 and 3 cut one save into three. The design saves a version, its waits and its notices in one transaction, so plan 1 cannot pass the stories it names (Priya's race and the unknown refund both need a wait saved in the same version). It proposed cutting along the Registrar's five steps instead: the save, delivery, the business's database, then work across situations. Swaraj rules on this before the Registrar's plan 1 is written.

**The order of work for each plan:** the lessons, then the plan, then the agent writes tests and code, then the machines check it and Swaraj reads it, then the record.

**Where we are (9 November 2026).** No plan is written, and Tend has no code yet. The workbench's plan 1 is being written first. `handoff_prompt_start_plan_1.md`, in this folder, is out of date, and must not be followed.
