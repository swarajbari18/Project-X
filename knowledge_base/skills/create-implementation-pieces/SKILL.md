---
name: create-implementation-pieces
description: >-
  Derive or refresh implementation_pieces.md from a low_level_spec.md:
  build order, per-piece checkpoints, gate commands, locked tests, open items.
  Use when Swaraj asks to create implementation choreography, piece file from
  spec, or split a low-level spec for Stage 3 /code. Does not change law.
disable-model-invocation: true
---

# Create `implementation_pieces.md` from `low_level_spec.md`

You **author choreography**, not law. Output is `implementation_pieces.md` beside the spec. **Never** edit rule text, test Given/When/Then, or module specs in `low_level_spec.md` unless Swaraj explicitly locks a change in conversation and asks you to update the spec.

**Stage 2 vs Stage 3.** Spec authoring (Stage 2) is purpose → responsibilities → how it works → **then** Exact (`software_factory_with_coding_agents.md` Spec authoring order; `feedback_spec_authoring_design_before_exact.md`). This skill runs **after** that law exists. Choreography schedules **test-ready-first** for implement (Stage 3). Do not write choreography that implies “thin Exact before module law,” or that outcome-only ready rows finish algorithm modules.

**Factory:** `knowledge_base/software_factory_with_coding_agents.md` — Stage 3 assumes this file exists before `/code`.

**Algorithm / mechanism (2 December 2026).** When extracting rules and module specs, if Check = Gate and the text names paths or **Rejected:** strategies, the piece § must not imply that outcome-only Exact rows finish that module. Point implementers at `/code` § **Mechanism law vs outcome tests**; list missing mechanism Then rows under open / test readiness until Swaraj locks them.

---

## When to use

- New component spec has `low_level_spec.md` but no `implementation_pieces.md`.
- Build order or open items changed in the spec; choreography must be reconciled.
- After a planning conversation: translate **piece order** and **human checkpoints** into choreography (conversation is source; file records).

**Stop** if there is no **What is in this plan, and the order it is built** (or equivalent) table in the law file — derive piece order with Swaraj in conversation first.

---

## Read order (law file)

Read the full `low_level_spec.md` once. Extract into notes:

1. **Build order table** — piece number, name, product description, rule ID ranges.
2. **Rules sections** — each `### N. …` block (PR, CFG, TS, …): rule IDs and **Check** column (Gate / Golden / Visual).
3. **Structure tables** — `Structure inside workbench/`, repository root layout, forbidden folders.
4. **Module spec tables** — folder → product job (for **Repo paths** per piece).
5. **Tests the conversation holds** — Test ID, **Exact yet?**, which rules (for **Locked Vitest IDs** table).
6. **What the conversation has not locked** — numbered open items.
7. **Implementation handoff** — any spec-local instructions for coding agents.
8. **Stack appendix** — gate commands (e.g. `npm run …`, `tsc`, Wrangler).

Do **not** treat `knowledge_base/architecture/` as source for workbench piece boundaries; use `knowledge_base/implementation_specs/ROUTING.md`.

When the law file has **Implementation handoff**, it should **point** to `implementation_pieces.md` § **Implementation method**, factory Stage 3, and `/code` — **not** restate methodology (no duplicate “tests first” prose in the law file). Methodology lives in factory, choreography, and skills only.

---

## Required sections in output file

Use the workbench spec 01 file as the **reference shape**:

`knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md`

Every `implementation_pieces.md` must include:

| Section | Purpose |
|---------|---------|
| **What “piece N done” means** | Done = per-piece § only; rule-family column is orientation; `/goal` must paste gate + you see |
| **Law, choreography, and where to read** | Law file path; ROUTING; architecture only when needed |
| **How to invoke** | `/code` and optional `/goal` templates with law + pieces paths |
| **Build order** | Table with **Done (= § below)** column linking to anchors |
| **Implementation method (Stage 3)** | **Spec-complete modules, test-ready-first**; anti-cheat; local gate when plan says so |
| **Per-piece checkpoint** | Stage 3 steps; test-ready-first; module implement; deferrals in `gate_test_deferrals.tsv` (not manifest) |
| **Gate command by piece** | Exact shell commands; when the root gate script changes behaviour |
| **Locked Vitest IDs — when each piece may use them** | From spec test table; **Exact yet? = Yes** or conversation lock |
| **Test readiness and deferrals** | Per-piece (at least cross-piece IDs); ready vs `deferred_until_piece_N` |
| **Manifest growth** | No invented test IDs; `gate_test_deferrals.tsv` for not-ready IDs; piece 5+ rules |
| **Open items mapped to pieces** | From spec open list — do not invent |
| **Per-piece definitions** | One `### Piece N — …` per build-order row |

---

## Per-piece definition template

For each row in the build order table, write:

```markdown
### Piece N — {Name from law file}

**Rule families (orientation):** {IDs from build table — NOT the done definition}

**Law to read:** {rule section headings; module spec folders touched; relevant open items}

**Repo paths:** {folders and key files from structure/module tables}

**Spec modules (required this piece):** {module folders that must exist per law — not optional because a test defers}

**Test readiness:**
- **Ready now:** {test IDs — Exact yet? = Yes}
- **Ready after conversation lock:** {test IDs with open Then in spec}
- **Deferred → piece M:** {test IDs + one-line reason — cross-piece dependencies}

**Gate / machine:**
- {exact commands}
- {which **ready** test IDs must be green for this piece checkpoint}

**You see:** {human-visible outcomes — from conversation or spec “how we will know”}

**Golden / Visual:** {if any checks apply this piece}

**Not in scope:** {product behaviour deferred to later pieces — not “skip modules because tests defer”}

**Blocks piece N “done”:** {open items blocking **faithful tests** or **modules** — separate bullets, or “none”}

**/goal paste:** {one sentence Swaraj can copy into CreateGoal}
```

**Insights from workbench spec 01 (apply to other specs):**

- **Separate orientation from done.** The law file build table often lists many rule IDs per piece; **done** must be narrower (machine gate + human sees).
- **Gate evolves.** Early pieces may use `tsc` + layout scripts; later pieces rewire the same **root script name** (PR5-style) to Vitest manifest — say when in **Gate command by piece**.
- **Spec-complete modules, test-ready-first.** Every piece must list **Spec modules** and **Test readiness** (ready / lock-then-ready / deferred). Never imply “skip Vitest when open item 2” — open item 2 blocks **faithful Then**, not module folders.
- **Locked tests arrive late.** Early pieces may be machine checks only until Vitest exists; from piece 5+ use full gate when law says so.
- **Cross-piece tests.** Note when a locked ID needs two pieces (e.g. CFG2-a needs whiteboard → piece 8; DL1-a → piece 7). Put **Deferred → piece M** in the piece § and in **Test readiness and deferrals** summary.
- **Stubs.** If law allows stub until open item resolved, say so under **You see** or **Not in scope** (e.g. story runner open item 9).
- **Manifest deferrals.** Track deferred IDs in `gate_test_deferrals.tsv`, not in `gate_test_manifest.tsv` (GT1/GT4). Gate audit tool enforces three-column manifest only.

---

## Dependency and ordering rules

- Piece order **must match** the law file build-order table unless Swaraj reorders in conversation and updates **both** files.
- **Prerequisites:** piece N assumes pieces `1 … N−1` at checkpoint.
- **One piece per `/code` or `/goal`** unless Swaraj names two.

---

## Anti-patterns (do not write)

- Defining done as “all rule IDs in the orientation column green for piece N” when the law file spans multiple pieces.
- Saying piece N is done without **Spec modules** or implying tests are optional when **Test readiness** lists ready IDs.
- “When open item 2” as permission to skip Vitest — open item 2 blocks **Then** until Swaraj locks; modules still ship.
- Copying Stage 3 or “tests first” into `low_level_spec.md` **Implementation handoff** — handoff points at choreography and `/code` only.
- Copying full rule paragraphs into `implementation_pieces.md` (pointer to law IDs only).
- Inventing test IDs or Expected values not in the spec.
- Putting workbench folder law under `architecture/`.
- Creating empty skeleton files without per-piece content.

---

## After writing

1. Tell Swaraj in a few lines: path to file, piece count, and any choice where the law file was ambiguous (open items).
2. Do **not** paste the full file into chat (conversation already walked the structure).
3. Suggest next step: Swaraj reviews **Piece 1** § only, then `/code` piece 1 if not yet built.

---

## Invocation (Swaraj)

```text
Create implementation_pieces.md from:
Law: knowledge_base/implementation_specs/{component}/{spec}/low_level_spec.md
Use skill: knowledge_base/skills/create-implementation-pieces/SKILL.md
Reference shape: workbench spec_01 implementation_pieces.md
```