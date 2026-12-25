# The Situation Registrar: specs

**What it is.** The Situation Registrar keeps each business problem's history, sends word to the right parts of Tend, keeps the list of every situation, and writes what other parts decide. It decides nothing itself. Think of a court's registrar: it keeps the record, checks that a filing is in the right form but never whether it is right, and serves notices, while the judge decides. The design's older files call it the situation record.

**Start with** [starting_point.md](starting_point.md) for orientation, and the rolling Spec law in [low_level_spec.md](low_level_spec.md).

**Same order number is not the same person:** [same_order_number_not_same_person.md](same_order_number_not_same_person.md) — who is speaking, what they may be told, and what the registrar promises for a number (lists situations; does not merge people).

**It is built after the workbench.** The workbench specs live in `knowledge_base/implementation_specs/workbench/`.

## Rolling Spec (law)

| Spec | Path | What it covers |
|---|---|---|
| Versions and notices | [low_level_spec.md](low_level_spec.md) | One Spec for the version save path, co-saved waits and notice rows, delivery, retry, second-copy-harmless, hearer table, and freshness meeting points on that path |

Agent-only index for hidden notes in the Spec: [code_index.md](code_index.md).

**Stage 3 choreography:** [implementation_pieces.md](implementation_pieces.md) — four verify-sized pieces under this one Spec (not more Spec folders).

## Later slices (estimate only — not separate Spec ownership of the save path)

Older folders under `spec_01_versions/` … `spec_07_full_replay/` were an estimate of how the component might be cut for conversation size. They are **not** a license to split co-save of version + notices into two Spec folders. Later product slices (book of waits business-wide copy, register and people as full modules, corrections, erasure, full replay) may become further sections of the rolling Spec or later Spec files only when the conversation locks that cut.

| Estimate label | Old folder | Notes |
|---|---|---|
| Versions / Notices | `spec_01_versions/`, `spec_02_notices/` | Absorbed into [low_level_spec.md](low_level_spec.md) |
| Book of waits | `spec_03_book_of_waits/` | Business-wide copy / lookups — named boundary; wait rows co-saved with a version stay in the rolling Spec |
| Register and people | `spec_04_registry_and_people/` | Full module later; freshness meeting points already in the rolling Spec |
| Corrections and links | `spec_05_corrections_and_links/` | Later |
| Erasure and ageing | `spec_06_erasure_and_ageing/` | Later |
| Full replay | `spec_07_full_replay/` | Later |
