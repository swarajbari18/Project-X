# Implementation specs (low-level)

Swaraj decided on 4 November 2026 that locked implementation law lives in the knowledge base, not at the repository root. On 30 November 2026 the folder was renamed from `plans/` to **`implementation_specs/`** to match what these files are: **low-level specs** for code, not high-level product architecture.

**How this folder is laid out**

- One folder per **product being built** (workbench, situation_registrar, …).
- Inside it, one folder per **spec** (`spec_01_*`, `spec_02_*`, …).
- Each spec folder holds:
  - **`low_level_spec.md`** — law: rules, module specs, locked tests, open items. No product code.
  - **`implementation_pieces.md`** — optional choreography for piece-by-piece builds (agent + human checkpoints). Present for workbench spec 01.
- **No per-spec `record.md`.** Factory Stage 5 is teachings in `agent_memory/teachings/` only. Stage 4 accept lives in consultant chat; do not add a diary file beside the law.

**Where high-level architecture lives**

- **Tend logical architecture:** `knowledge_base/architecture/` (sections 6–11, build views). Not implementation law.
- **Conceptual product questions:** `knowledge_base/Level 2/`.

**Where the method lives**

- `knowledge_base/software_factory_with_coding_agents.md` — learn, write spec, **implement spec**, review; teachings (Stage 5) separate from spec folders.
- Cursor **`/code`** skill — one piece per invocation; read spec + `implementation_pieces.md`.

**Components here**

| Folder | What it is |
|--------|------------|
| `workbench/` | Developer tooling; spec 01 bench + whiteboard; not part of Tend |
| `situation_registrar/` | First Tend component specs (when written) |
| `shared_language_model_allowance/` | Tend: how every caller shares one provider allowance; spec 01 send times and saved steps |