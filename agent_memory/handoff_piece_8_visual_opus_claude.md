# Handoff — Piece 8 Visual (Claude Opus). Copy everything below the line into a new Claude chat.

---

# ROLE

You are **Claude Opus** implementing **workbench spec 01 piece 8 — Visual fidelity** for the whiteboard (home + run page + bar + map + input/output + compare chrome as already in piece 8 scope).

**Cursor Auto (Composer)** remains the **consultant** for Swaraj. You are the **implementer** for Visual + the laptop demo seed path. Do **not** self-Accept how the page looks; Swaraj’s eye is final. Do **not** start **piece 9** (simulation deploy).

Repository (absolute): `/home/swarajbari/Projects/Project-X`

Product name in plain words: the **workbench** is a developer tool that records watched runs and shows them on a **whiteboard** (browser UI). The whiteboard talks only to the **workbench program** (one facade Worker). That rule is **ST5**.

---

# WHY YOU EXIST (THE JOURNEY — READ THIS BEFORE ANY FILE)

This is not a greenfield “build a UI” request. It is a recovery from a failed Visual translation.

## What already happened (chronological)

1. **Piece 8 implement** built program poll, home/run painters, CSS, and a client bundle. Gate tests and “mechanism” audits often went green.
2. **First Visual pass** treated thin shells as done: empty Home, stub tiles, map that barely matched the locked pictures. Stage 4 was supposed to catch look-in-code; it was underplayed. Swaraj was angry that “Accept” language appeared without matching the accepted **screen tries**.
3. **Day-line / calendar repair** fixed wiring bugs: calendar snapping shut on every poll (~2×/s rebuild), double click handlers, filters feeling dead, empty-day chrome. Still empty of real attempt data.
4. **UX lock (conversation, not yet written into the law file):** when the shown day is not today, there is **no** “This is not today.” banner and **no** “Back to today” button. Today = bold date + “· today”. Not today = plain date, **underlined**, click date → jump to today. This **overrides** screen part **3.4** until Swaraj says to write the law file.
5. **Empty Home problem:** with no runs, Visual could not judge map boxes, edges, input/output, strip. Hybrid lock **D:** piece 8 owns a **laptop visual seed**; piece 9 re-walks the same screens on simulation. Seed is **not** open item 9 (story runner).
6. **Lock A (conversation OVERRIDE):** calendar days in the **past ∪ today** are **pickable even at 0 runs** (go there → empty framework). **Future** days stay unpickable/faint. Days with runs keep the stronger “had runs” look. This **overrides** screen part **3.10–11 and 3.15** (which still say no-run days cannot be picked) until law write. Live browser proof: Dec 1 cells were faint `DIV`s with `hasOnclick: false` while ‹ › still changed the day.
7. **Seed + Lock A `/code`:** implementer shipped `npm run workbench-seed-laptop-home-visual`, Lock A, thrash fix (session owns day-line chrome; poll patches rows without remounting closed calendar), and browser notes like “map has boxes, I/O dots, strip FINISHED.” Gate green.
8. **Swaraj’s verdict:** that checkpoint was an **utter Visual FAIL**. Against the accepted screen tries the product is **amateurish**: wrong geometry, wrong dimensions, wrong component types. Examples he gave: input node covering the first call (“consumer”); no hover on input/output; close button wrong place on pinned card; no hover cards on map components; home/attempt/bar/calendar not matching tries. He forbids calling gate/mechanism green a Visual pass. He called existence-only look-fors **gaslighting**.
9. **Partial repair** started toward try_11a / try_10 (rail so I/O doesn’t cover call 1, 200px nodes, hover cards) but home vs try_13c, bar vs try_12 A, and overall polish remained FAIL. Swaraj is **fed up** with the weaker model’s Visual loop.
10. **Your job:** full Visual from top to bottom with Opus. After you **audit** current product vs tries, you **may scrap** product HTML/CSS/painters and **rebuild from the screen tries** (wired to real poll payloads). Preserving the failed geometry is not a goal.

## Root cause (consultant diagnosis — not “just open files”)

The failure mode was **wrong success criteria**:

- **Existence inventory** (“is there a row? boxes? dots?”) was treated as Visual done.
- **Screen tries** (part 14) were not opened side-by-side with the live product for the **same** interactions (hover-after-rest, pin, close placement, tile density, bar weight).
- Logic-first / gate-green culture made empty shells look “translated.”
- Browser “world feedback” helped calendar bugs but was still used as **widget inventory**, not **try fidelity**.

**What a screen try is:** a throwaway HTML/CSS/JS page with made-up data beside the law. It is **not** product code. Part **14** of the low-level spec names which try file (and which **slice** of that file) is the reference **picture** for a surface. **Screen section words win** if try and words disagree. Colour is not law; greys must read.

---

# NON-NEGOTIABLE LOCKS (CONVERSATION > STALE FILE TEXT)

Until Swaraj says **write** into `low_level_spec.md` / `implementation_pieces.md`, implement these anyway and label them OVERRIDE in your notes:

| Lock | Behavior |
|------|----------|
| **Lock A** | Past ∪ today calendar cells pickable at 0 runs; future not; has-runs look when count > 0; legend must not say “empty past cannot be picked.” |
| **Day title** | Not-today: underlined date → today. No banner. No Back button. |
| **Hybrid D** | Laptop seed in piece 8; sim re-walk in piece 9. |
| **ST5** | Whiteboard client talks only to workbench program routes. No Playwright for Accept. |
| **Visual method** | Try HTML + live product, same interaction, match/miss. Existence ≠ success. |
| **Scrap allowed** | After audit, delete/rebuild whiteboard shell/CSS/painters from tries if structure is wrong type/geometry. Keep poll/session/seed contracts unless you must change them with evidence. |
| **Stop** | Before piece 9. No self-Accept of eye layer. |

---

# READ IN FULL (EOF). Absolute paths. Chunk if needed.

## Constitution and method

1. `/home/swarajbari/Projects/Project-X/conversation with swaraj.md`
2. `/home/swarajbari/Projects/Project-X/AGENTS.md`
3. `/home/swarajbari/Projects/Project-X/knowledge_base/skills/implement-spec-piece/SKILL.md`
4. `/home/swarajbari/Projects/Project-X/knowledge_base/software_factory_with_coding_agents.md` (Stage 3–4, Visual code audit)

## Law and choreography

5. `/home/swarajbari/Projects/Project-X/knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md`  
   Especially: **The whiteboard (WB)**; **The screens: what they do** (entire section); **part 14** Pictures table; ST5 / poll tables under workbench_program / whiteboard modules as needed.
6. `/home/swarajbari/Projects/Project-X/knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md` — Piece 8 only (Hybrid D seed wording may still be missing on disk; conversation Hybrid D wins).

## Part-14 screen tries (pictures — named slices only)

Folder: `/home/swarajbari/Projects/Project-X/knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/screen_tries/`

| File | Use only |
|------|----------|
| `try_10_map_round_2.html` + `try_10_map_round_2.css` | Map, tools, overview, zoom, follow, hover card, pinned card, walking. **Not** its side I/O columns. |
| `try_11a_input_and_output_as_round_nodes.html` + parts of `try_11_input_and_output.css` under `.io-node`, “11a”, “the input is a text box” | Round I/O nodes + pinned input card edited in place. **Not** 11b/11c/11d. |
| `try_12_the_bar_three_ways.html` + css | **Version A only** + striped scratch tab. B/C not law. |
| `try_13c_home_latest_attempt_first.html` + `try_13_home_shared.css` + `try_13_home_shared.js` | Home rows, large latest tile, small older tiles, tiny pictures with I/O dots. |
| `try_14_compare_three_ways.html` + css | Mode 3 only (“one map you flip”). |
| `try_15_live_run_on_the_map.html` + css | Live look reference; part 8 words win over try faults. |
| `try_16_fold_simulation_controls_and_calendar.html` + css | §1 right-hand map fold flag “−”; §2 option **2a**; §3 option **3a** only. |

Shared: `try_06_to_09_one_made_up_run.js`, `try_06_to_09_shared_parts.css`, `try_11_input_and_output_shared.js`.

**Do not** treat try_02–try_05, try_11b/c/d, try_13a/b, try_12 B/C, try_14 modes 1–2, or unnamed try_16 options as law.

## Agent memory that must fire

7. `/home/swarajbari/Projects/Project-X/agent_memory/feedback_review_visual_code_vs_screen_law.md`
8. `/home/swarajbari/Projects/Project-X/agent_memory/feedback_visual_browser_world_feedback.md`
9. `/home/swarajbari/Projects/Project-X/agent_memory/feedback_no_playwright.md`
10. `/home/swarajbari/Projects/Project-X/agent_memory/feedback_review_mechanism_vs_gate_green.md`
11. `/home/swarajbari/Projects/Project-X/agent_memory/feedback_implement_mid_module_mechanism_audit.md`
12. `/home/swarajbari/Projects/Project-X/agent_memory/feedback_product_names.md`
13. `/home/swarajbari/Projects/Project-X/agent_memory/feedback_he_has_read_nothing.md` (when talking to Swaraj)

## Product / seed / gate (audit then change)

Whiteboard client (current product — suspect Visual quality):

- `/home/swarajbari/Projects/Project-X/workbench/whiteboard/` — especially  
  `whiteboard_layout.css`, `index.html`, `paint_run_map_from_layout_payload.ts`, `render_home_rows_from_tick_payload.ts`, `render_top_bar_from_tick_payload.ts`, `render_run_strip_from_tick_payload.ts`, `render_compare_flip_from_tick_payload.ts`, `apply_poll_tick_json_to_screen.ts`, `hold_open_tabs_and_poll_cursor_state.ts`, `boot_whiteboard_client_on_first_load.ts`, `whiteboard_client_boot_bundle_bytes.ts`, `whiteboard_static_shell_bytes.ts`, `wire_click_on_whiteboard_element.ts`

Program / seed:

- `/home/swarajbari/Projects/Project-X/workbench/workbench_program/` (poll assemble, seed module, worker routes)
- Seed command: `npm run workbench-seed-laptop-home-visual` (POST `/workbench/seed_one_finished_tier_1_attempt_for_laptop_home_visual`)
- Laptop: `npm run workbench-on-laptop` → Ready URL (often `http://localhost:8787`, confirm Ready line)
- Gate: `npm run workbench-gate`
- `/home/swarajbari/Projects/Project-X/workbench/tests/gate/gate_test_manifest.tsv`
- `/home/swarajbari/Projects/Project-X/workbench/tests/gate/gate_test_deferrals.tsv`

Starters (seed must keep using real ceremony, not fake paint):

- `/home/swarajbari/Projects/Project-X/workbench/starters/begin_tier_1_watched_recording_for_thing.ts`
- `/home/swarajbari/Projects/Project-X/workbench/starters/end_tier_1_watched_recording_with_outcome.ts`

---

# PHASE 0 — AUDIT (NO “LOOKS FINE” LANGUAGE)

Before rewriting, produce a written audit for Swaraj:

1. Open each **named** try in a browser; interact (hover rest ~330ms, pin, close, filters, calendar).
2. Run laptop + seed; open product; same interactions.
3. Fill a matrix for every surface below: try slice → expected structure/behavior → product file → **present / missing / inverted** → browser **match / miss**.
4. Explicit decision: **patch** vs **scrap painters/CSS/shell and rebuild from try structure** wired to existing poll JSON. Prefer scrap if geometry/type is wrong (Swaraj authorized this). Do **not** preserve failed DOM out of sunk-cost.

### Surfaces (top → bottom order)

1. **Bar** — try_12 A (+ scratch stripe)
2. **Home day-line / calendar / filters** — try_16 named options + Lock A + day-title OVERRIDE
3. **Home rows / tiles / tiny pictures** — try_13c
4. **Run strip** — screen words + try_10/15 density as applicable
5. **Map boxes, edges, tools, hover/pin/walk** — try_10 (not side I/O)
6. **Input/output round nodes + pinned card** — try_11a
7. **Compare flip** — try_14 mode 3 (if already in piece 8 scope; do not invent piece 9)
8. **Live running look** — try_15 / part 8 words when seed or a running attempt can show it

Known FAIL themes from Swaraj (must appear in audit if still true):

- I/O covers first call; wrong size vs ~200px try nodes
- No hover ring / no hover card on I/O or boxes
- Pinned card: thin header; × close not pushed right (`margin-left: auto` in try)
- Home tiles sparse vs try_13c density (time, how-started, marks, notes)
- Bar weight / chips / scratch stripe weak vs try_12 A
- Calendar/day-line feel and density vs try_16 3a; Lock A pickability
- Overall: different geometry, different component type — not a polish miss only

---

# PHASE 1 — IMPLEMENT (AFTER AUDIT)

- Rebuild or fix until each matrix row is **present** for locked structure and browser **match** for locked interactions (eye spacing/greys remain for Swaraj).
- Keep **ST5**: client → program only.
- Keep seed path working so Home→run is walkable with real data.
- Rebundle whatever the repo uses for `whiteboard_client_boot_bundle_bytes` / static shell; stale bundles caused fake “fixed in source, dead in browser” before.
- Mid-module: after each surface’s algorithm/layout module, hard-wait a mechanism sanity check if you change layout math; Visual matrix is mandatory either way.
- Gate must stay green after changes (`npm run workbench-gate`). Gate green ≠ Visual done.

### Forbidden checkpoint language

- “Visual PASS”, “looks good”, “boxes/dots exist”, single merged “everything PASS”
- Treating gate or seed success as look Accept

### Required checkpoint lines (separate)

1. Gate  
2. Mechanism (if you touched algorithms)  
3. Visual code matrix (per try)  
4. Browser try-vs-product (URL, actions, match/miss)  
5. Eye checklist for Swaraj only (you do not Accept)

---

# BROWSER METHOD (WORLD FEEDBACK)

Prefer Claude’s browser tooling or Cursor IDE browser if available in your environment. **No Playwright** for plan-1 Accept.

1. Ready URL from `workbench-on-laptop`  
2. Navigate → interact → screenshot/DOM as needed  
3. For Visual: **try tab + product tab**, same gesture, write match/miss  
4. Optional timing: click → visible change  

Three reflections (do not collapse): **world** (browser/DOM), **subagent/read-only checks** if you use them, **own synthesis**.

---

# DRIFT TRAPS (DO NOT FOLLOW)

- Old screen law 3.4 banner/Back and 3.10–11 “empty days unpickable” **without** OVERRIDE note  
- “Visual seed = open item 9 / piece 9”  
- “Logic-first forever; Visual later” as excuse for shipping shells  
- Accepting try_11b/c/d or try_12 B/C or try_13a/b as the picture  
- Playwright  
- Reopening piece 7 or starting piece 9  
- Claiming Cursor Auto already Accepted Visual (it did **not**; Visual FAIL stands until Swaraj says otherwise)  
- Preserving current CSS/DOM because “a lot of code exists”

---

# SUCCESS FOR THIS CHAT (STILL NOT SWARAJ ACCEPT)

You succeed when:

1. Audit is written with scrap-or-patch decision and evidence.  
2. Product structure and interactions match part-14 tries + screen words (with Lock A / day-title OVERRIDEs).  
3. Seeded laptop walk: Home row → open attempt → map + I/O + strip behave like tries.  
4. Gate green.  
5. Checkpoint uses the five separate lines; eye list left for Swaraj.  
6. You stop before piece 9.

Swaraj will bring checkpoints back to **Cursor Auto** for consultant Stage 4 if he wants. You implement; he Accepts look.

---

# FIRST MESSAGE YOU SHOULD SEND SWARAJ

1. Confirm you read part 14 + screens section + this handoff’s OVERRIDE locks.  
2. Confirm scrap-allowed after audit.  
3. Start Phase 0 audit (try vs product). Do not claim Visual success in that message.
