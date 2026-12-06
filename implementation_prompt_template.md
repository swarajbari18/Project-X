# Implementation prompt template (workbench and other `implementation_specs`)

**How you use this file**

1. Open a **new** agent chat.
2. Attach this template **and** ask the agent: *“Fill this template for workbench spec 01 piece [N] only; output a single copy-paste block for me to run in a fresh implement chat.”*
3. The filling agent reads `implementation_pieces.md` § Piece N and `low_level_spec.md`; it must **not** widen done beyond that §.
4. Paste the filled block into a **new** chat, attach the `@` files listed at the bottom, run it.

**How the filling agent should think**

- **[PIECE_NUMBER]** — Integer 1–9 from `implementation_pieces.md` build order. One piece only.
- **[PIECE_NAME]** — Heading from `### Piece N — …` in `implementation_pieces.md`.
- **[DONE_BULLETS]** — Copy or tight paraphrase of **Gate / machine** and **You see** for that piece only. Never paste the “Rule families (orientation)” row as done.
- **[NOT_REQUIRED]** — From **Not in scope** and cross-piece notes (e.g. CFG2-a until piece 8).
- **[LAW_READ_LIST]** — From piece § **Law to read** plus any module folders you will touch.
- **[EVIDENCE_COMMANDS]** — Usually `npm run workbench-gate` from repo root; add any piece-specific checks from Gate / machine.
- **[DELIVERABLES]** — From **Repo paths** + Gate / machine; concrete files and behaviours.
- **[OPEN_ITEMS]** — From **Blocks piece N** / open-items table; what must not be invented.

Paths below use this repo root: `/home/swarajbari/Projects/Project-X`. For another spec, change **[SPEC_ROOT]** and **[COMPONENT_SLUG]**.

---

## Filled prompt (copy everything below the line into the implement chat)

```text
/goal [COMPONENT_SLUG] spec [SPEC_NN] piece [PIECE_NUMBER] only — [PIECE_NAME].

Done (authoritative — from [SPEC_ROOT]/implementation_pieces.md § Piece [PIECE_NUMBER]):
[DONE_BULLETS]

Not required for this piece:
[NOT_REQUIRED]

Evidence when complete:
[EVIDENCE_COMMANDS]
[OPTIONAL_EXTRA_EVIDENCE — e.g. file exists, specific test ID]

Stop before piece [NEXT_PIECE_NUMBER]. UpdateGoal complete only after every evidence line is verified.

---

/code

Implement [COMPONENT_SLUG] spec [SPEC_NN] piece [PIECE_NUMBER] only. Follow Stage 3 in the skill. Do not start piece [NEXT_PIECE_NUMBER].

Skill (method):
/home/swarajbari/Projects/Project-X/.cursor/skills/code/SKILL.md

Law:
[SPEC_ROOT]/low_level_spec.md
Read for this piece: [LAW_READ_LIST]

Pieces (choreography — done = § Piece [PIECE_NUMBER] only):
[SPEC_ROOT]/implementation_pieces.md

Routing:
/home/swarajbari/Projects/Project-X/knowledge_base/implementation_specs/ROUTING.md

Factory Stage 3:
/home/swarajbari/Projects/Project-X/knowledge_base/software_factory_with_coding_agents.md

Repo root:
/home/swarajbari/Projects/Project-X

Assumes:
[PREREQUISITE_ASSUMPTION — e.g. “Pieces 1–(N−1) checkpoints met; npm run workbench-gate currently passes.”]

Build this piece:
[DELIVERABLES]

Do not invent product rules or test IDs:
[OPEN_ITEMS]

Report: what commands ran, pass/fail, what I should look at on disk, what stays open for later pieces. Stop for human checkpoint.
```

---

## Placeholder reference (for the agent that fills the template)

| Placeholder | What to write | How to think |
|-------------|---------------|--------------|
| `[COMPONENT_SLUG]` | e.g. `workbench` | Folder under `knowledge_base/implementation_specs/` |
| `[SPEC_NN]` | e.g. `01` | Spec folder name segment |
| `[SPEC_ROOT]` | Absolute path to spec folder | e.g. `.../workbench/spec_01_bench_and_whiteboard` |
| `[PIECE_NUMBER]` | `1`–`9` | Single piece; if user asked “next”, compute N from repo/git conversation, else ask |
| `[PIECE_NAME]` | e.g. `The config` | From pieces file heading |
| `[NEXT_PIECE_NUMBER]` | `PIECE_NUMBER + 1` | Stop boundary |
| `[DONE_BULLETS]` | Bullet list | Only Gate / machine + You see from `[SPEC_ROOT]/implementation_pieces.md` § Piece N |
| `[NOT_REQUIRED]` | Bullet list | Not in scope + tests deferred to later pieces |
| `[LAW_READ_LIST]` | Comma or bullets | Rule sections + module spec folders from piece § |
| `[EVIDENCE_COMMANDS]` | Shell commands | From “Gate command by piece” + piece § Gate / machine |
| `[OPTIONAL_EXTRA_EVIDENCE]` | Bullets or “none” | Locked Vitest IDs if piece lists them with Exact yet? Yes |
| `[PREREQUISITE_ASSUMPTION]` | One sentence | Prior pieces; current gate state |
| `[DELIVERABLES]` | Bullet list | Repo paths + behaviours to implement |
| `[OPEN_ITEMS]` | Bullet list | Spec “What the conversation has not locked” that applies; do not close in code |

---

## Cursor `@` attachments (implement chat)

Attach the filled prompt plus:

- `@[SPEC_ROOT]/low_level_spec.md`
- `@[SPEC_ROOT]/implementation_pieces.md`
- `@/home/swarajbari/Projects/Project-X/.cursor/skills/code/SKILL.md`

Optional for routing confusion:

- `@/home/swarajbari/Projects/Project-X/knowledge_base/implementation_specs/ROUTING.md`

---

## Workbench spec 01 default paths (shortcut)

| Role | Path |
|------|------|
| Law | `/home/swarajbari/Projects/Project-X/knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md` |
| Pieces | `/home/swarajbari/Projects/Project-X/knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md` |
| Code skill | `/home/swarajbari/Projects/Project-X/.cursor/skills/code/SKILL.md` |

---

## Example: filling agent instruction (you say this in the templating chat)

```text
Read /home/swarajbari/Projects/Project-X/implementation_prompt_template.md
and /home/swarajbari/Projects/Project-X/knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md.

Fill the template for workbench spec 01 piece 3 only.
Output one fenced ```text block I can paste into a new chat with /goal and /code.
List the @ attachments under the block.
Do not implement code in this chat.
```