# The Situation Registrar: specs

**What it is.** The Situation Registrar keeps each business problem's history, sends word to the right parts of Tend, keeps the list of every situation, and writes what other parts decide. It decides nothing itself. Think of a court's registrar: it keeps the record, checks that a filing is in the right form but never whether it is right, and serves notices, while the judge decides. The design's older files call it the situation record.

**Start with** [starting_point.md](starting_point.md). It holds the scope, Swaraj's rulings, and what still needs deciding.

**It is built after the workbench.** The workbench specs live in `knowledge_base/implementation_specs/workbench/`.

| # | Spec | Status | Record |
|---|---|---|---|
| 1 | [Versions](spec_01_versions/low_level_spec.md) | Not written | [record](spec_01_versions/record.md) |
| 2 | [Notices](spec_02_notices/low_level_spec.md) | Not written | [record](spec_02_notices/record.md) |
| 3 | [The book of waits](spec_03_book_of_waits/low_level_spec.md) | Not written | [record](spec_03_book_of_waits/record.md) |
| 4 | [The registry and people](spec_04_registry_and_people/low_level_spec.md) | Not written | [record](spec_04_registry_and_people/record.md) |
| 5 | [Corrections and links](spec_05_corrections_and_links/low_level_spec.md) | Not written | [record](spec_05_corrections_and_links/record.md) |
| 6 | [Erasure and ageing](spec_06_erasure_and_ageing/low_level_spec.md) | Not written | [record](spec_06_erasure_and_ageing/record.md) |
| 7 | [The full replay](spec_07_full_replay/low_level_spec.md) | Not written | [record](spec_07_full_replay/record.md) |

The number of specs is an estimate, and it may grow.

**Renumbered on 9 November 2026 (Decided, Swaraj).** Workbench spec 1 absorbed old Registrar plans 1 and 9; Registrar specs moved up. Older docs may use old numbers; see table in prior `README.md` history if needed.