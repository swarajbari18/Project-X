# Workbench implementation specs

**What it is.** The workbench is everything Tend is built on, tested with, and watched through. It is a developer tool, not part of Tend. Every Tend component uses it, the Situation Registrar included.

**Decided, Swaraj, 9 November 2026.** It is its own product area in the knowledge base, separate from Registrar specs.

| # | Spec | Status |
|---|---|---|
| 1 | [The bench and the whiteboard](spec_01_bench_and_whiteboard/low_level_spec.md) | Spec 01 pieces 1–9 implemented and Stage 4 accepted; law hygiene (status line, open items) still in conversation when needed |
| 2 | [Dashboard for beta and production](spec_02_beta_and_production_dashboard/low_level_spec.md) | After Situation Registrar |

**Piece-by-piece implementation:** [implementation_pieces.md](spec_01_bench_and_whiteboard/implementation_pieces.md) for spec 01. Invoke Cursor **`/code`** with that file and `low_level_spec.md`.

**Whiteboard design context:** `environments_simulation_and_whiteboard.md` at repository root; **spec wins** on conflict.