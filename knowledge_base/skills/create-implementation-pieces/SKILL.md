---
name: create-implementation-pieces
description: >-
  Derive or refresh implementation_pieces.md from a low_level_spec.md:
  cut pieces by verify size, implementer session capacity, and integration tax;
  build order, per-piece checkpoints, gate commands, Exact ownership, open items.
  Use when Swaraj asks to create implementation choreography, piece file from
  spec, or split a low-level spec for Stage 3 /code. Does not change law.
disable-model-invocation: true
---

# Create `implementation_pieces.md` from `low_level_spec.md`

You **author choreography**, not law. Output is `implementation_pieces.md` beside the Spec. **Never** edit rule text, Exact Given/When/Then, or module specs in `low_level_spec.md` unless Swaraj explicitly locks a change in conversation and asks you to update the Spec.

**Canonical path:** this file under `knowledge_base/skills/create-implementation-pieces/`. Cursor/agent stubs must point here and stay thin.

**Stage 2 vs Stage 3.** Spec authoring (Stage 2) finishes purpose → responsibilities → how it works → Exact. This skill runs **after** that law exists. Choreography schedules **test-ready-first** for implement (Stage 3). Do not write choreography that implies “thin Exact before module law,” or that outcome-only ready rows finish algorithm modules.

**Factory:** `knowledge_base/software_factory_with_coding_agents.md` — Stage 3. This skill is the **how to cut and write** `implementation_pieces.md` reference named there.

**Algorithm / mechanism.** When Exact or module law names paths or **Rejected:** strategies, the piece § must not imply that outcome-only Exact rows finish that module. Point implementers at `/code` § **Mechanism law vs outcome tests**; list missing mechanism Then rows under open / test readiness until Swaraj locks them.

---

## When to use

- New Spec has `low_level_spec.md` but no `implementation_pieces.md`.
- Build order or open items changed; choreography must be reconciled.
- After a planning conversation: translate **piece cut** and **human checkpoints** into choreography (conversation is source; file records).

**Stop** if piece order is not yet locked: either the Spec has a build-order table (“What is in this plan, and the order it is built” or equivalent), **or** Swaraj locked the cut in conversation (Level 3 options → lock). Derive order with him first; then write. Prefer recording the same order in both Spec (thin build-order table) and choreography when he says write both; if he asks for pieces only, conversation lock is enough for this file.

---

## How to cut pieces (before writing sections)

Pieces exist so **one Spec** can be built in **verify-sized** sessions. They are **not** a ritual of “always many,” and they are **not** a license for many Spec folders.

**Cut criteria (all three):**

1. **Verify size for Swaraj** — he can review Gate / machine + You see for that piece without holding the whole Spec in his head.
2. **Implementer session capacity** — one focused `/code` chat can finish the piece’s modules **and** mid-module mechanism audits without hollowing named algorithms.
3. **Integration tax** — each cut creates deferred Exact rows, stubs/fixtures at seams, and a later piece that must prove folders talk. Count that cost; do not invent cuts that only add stitch work.

**One piece is legal** when the whole Spec fits one faithful implement session under those three criteria.

**Many pieces** when folders, Mechanism Exact density, or review size would break a single session (example shapes: workbench’s many product surfaces; three-folder allowance Spec cut as counter → gateway → ask_the_model).

**Anti-cuts:** Do not copy workbench’s piece **count**. Do not open a second Spec to shrink conversation. Do not defer required **module** code because a **test** waits on a later piece.

Lock the cut with Swaraj (Level 3 when options compete) **before** writing `implementation_pieces.md`.

---

## Read order (law file)

Read the full `low_level_spec.md` once. Extract into notes:

1. **Build order** — from Spec table if present, else from conversation lock (piece number, name, product description, rule / Exact ranges).
2. **Rules / Exact** — numbered rules and Exact test table (**Exact yet?**); which IDs are Yes vs open Deferral.
3. **Structure / folders** — folder map, file tables, forbidden folders; component root if locked.
4. **Module specs** — folder → product job (for **Repo paths** and **Spec modules** per piece).
5. **Open items** — named pins (do not invent).
6. **Implementation handoff** — if present, it must **point** at this choreography file + factory Stage 3 + `/code`, not restate methodology.
7. **Gate / stack** — any locked gate command names; otherwise choreography names a local gate the first piece creates.

**ROUTING / architecture:** For workbench Specs, use `knowledge_base/implementation_specs/ROUTING.md` for workbench vs Tend. For other Specs, do not invent workbench folder law; cite only paths that Spec needs.

**Reference shape (structure, not piece count):**  
`knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md`

---

## Required sections in output file

Every `implementation_pieces.md` must include:

| Section | Purpose |
|---------|---------|
| **What “piece N done” means** | Done = per-piece § only; rule-family column is orientation; `/code` paste uses Gate + You see |
| **Law, choreography, and where to read** | Law path; this file; factory Stage 3; implement skill; ROUTING only when the Spec is workbench |
| **How to invoke** | `/code` template with law + pieces paths |
| **Build order** | Table with **Done (= § below)** column linking to anchors; state the cut rationale in one short line (verify size / capacity / integration) |
| **Implementation method (Stage 3)** | Spec-complete modules, test-ready-first; anti-cheat; mid-module mechanism audit; local gate when Spec says so |
| **Per-piece checkpoint** | Read → test-ready-first → modules → gate → You see → stop |
| **Gate command by piece** | Exact shell commands; when the same entry grows behaviour |
| **Locked Exact IDs — ownership** | From Spec Exact table; Exact yet? = Yes (or conversation lock); which piece owns which IDs |
| **Test readiness and deferrals** | Ready vs `deferred_until_piece_N` vs Exact yet? = No open pins |
| **Manifest growth** | No invented test IDs; manifest for ready IDs; `gate_test_deferrals.tsv` for deferred / open; paths for this component’s gate (not only workbench names) |
| **Open items mapped to pieces** | From Spec open list — do not invent |
| **Per-piece definitions** | One `### Piece N — …` per build-order row |

---

## Per-piece definition template

```markdown
### Piece N — {Name}

**Rule families (orientation):** {IDs — NOT the done definition}

**Law to read:** {Spec sections / module folders / open items for this piece}

**Repo paths:** {folders and key files from Spec structure/module tables; note if component root is briefing-time}

**Spec modules (required this piece):** {module folders that must exist — not optional because a test defers}

**Test readiness:**
- **Ready now:** {Exact IDs — Exact yet? = Yes owned by this piece}
- **Ready after conversation lock:** {IDs with open Then, if any}
- **Deferred → piece M:** {each ID or clear ID set + one-line reason — cross-piece / seam}
- **Deferred open:** {Exact yet? = No pins — e.g. open item h}

**Gate / machine:**
- {exact commands}
- {which ready IDs must be green for this checkpoint}

**You see:** {human-visible outcomes}

**Golden / Visual:** {if this Spec piece owns those checks; else none}

**Not in scope:** {deferred to later pieces — not “skip modules because tests defer”}

**Blocks piece N “done”:** {open items blocking faithful tests vs modules — separate, or none}

**/code scope:** {one sentence naming piece N and the Gate / You see done bar for the `/code` paste}
```

**Insights (any Spec):**

- Separate **orientation** from **done** (Gate + You see).
- **Gate evolves** under one root script name when possible; say when behaviour grows.
- Spec-complete modules, test-ready-first; open Then blocks faithful test, not module folders.
- Cross-piece Exact: list **Deferred → piece M** with reason; record in deferrals file while earlier pieces run.
- Manifest / deferrals discipline applies to **this component’s** gate layout (workbench uses `gate_test_manifest.tsv` / `gate_test_deferrals.tsv`; other Specs use the same roles under paths piece 1 creates).

---

## Dependency and ordering rules

- Piece order matches Spec build-order table **or** conversation lock; if both exist and disagree, stop and reconcile with Swaraj.
- Piece N assumes pieces `1 … N−1` at checkpoint.
- One piece per `/code` chat unless Swaraj names two.

---

## Anti-patterns (do not write)

- Defining done as “all orientation rule IDs green.”
- Skipping **Spec modules** because tests defer.
- Treating open Exact as permission to skip modules.
- Copying Stage 3 methodology into Spec **Implementation handoff** (pointer only).
- Copying full rule paragraphs into choreography.
- Inventing Exact IDs or Then values.
- Copying workbench piece **count** or workbench folder law into a non-workbench Spec.
- Cutting pieces without counting **integration tax**, or forbidding a **one-piece** cut when capacity allows.
- Empty skeleton piece §§.

---

## After writing

1. Tell Swaraj in a few lines: path, piece count, cut rationale, choices where Spec was ambiguous.
2. Do **not** paste the full file into chat.
3. Next step: review **Piece 1** §, then briefing / `/code` piece 1 when he starts build.

---

## Invocation (Swaraj)

```text
Create implementation_pieces.md from:
Law: knowledge_base/implementation_specs/{component}/{spec}/low_level_spec.md
Use skill: knowledge_base/skills/create-implementation-pieces/SKILL.md
Reference shape: workbench spec_01 implementation_pieces.md (structure, not piece count)
Cut: lock verify size + session capacity + integration tax first (one piece legal if Spec fits)
```
