/** Static shell bytes served from the workbench program Worker (PR2).
 * Generated from on-disk index.html and whiteboard_layout.css by the whiteboard bundle step.
 * Edit those files; do not hand-maintain the embedded strings.
 */

export const WHITEBOARD_INDEX_HTML = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Workbench whiteboard</title>
    <link rel="stylesheet" href="/whiteboard/whiteboard_layout.css" />
  </head>
  <body>
    <div class="page" id="whiteboard-page">
      <header class="tab-bar" id="whiteboard-bar"></header>
      <div class="sim-strip" id="whiteboard-simulation-controls" hidden></div>
      <p class="reachability-line" id="whiteboard-reachability"></p>
      <section class="screen-region" id="whiteboard-home"></section>
      <section class="screen-region" id="whiteboard-run" hidden>
        <div class="run-strip" id="whiteboard-run-strip"></div>
        <div class="middle" id="whiteboard-map"></div>
        <aside class="notes-panel" id="whiteboard-notes" hidden></aside>
      </section>
      <section class="screen-region" id="whiteboard-compare" hidden></section>
    </div>
    <script type="module" src="/whiteboard/boot_whiteboard_client_on_first_load.js"></script>
  </body>
</html>
`;

export function make_the_whiteboard_layout_css(options: {
  whether_a_long_name_is_cut?: boolean;
  whether_the_bar_clips_the_more_list?: boolean;
  whether_the_code_block_traps_vertical_scroll?: boolean;
  whether_the_tab_rail_shows_native_scrollbar?: boolean;
} = {}): string {
  let css = `/* The whiteboard's one stylesheet (WB18, screen §1.6–7). Greys only: every state is a word plus a
   border or a pattern, never a hue. Every block below is copied from the part-14 picture that shows
   its rule (screen part 14), value for value; each block names its picture and its screen rule.
   Where two pictures draw the same element differently, the picture part 14 names for that rule wins;
   page-level placement follows the home picture (try_13c) so the day line lines up with the rows. */

/* ---------- the page (try_06_to_09_shared_parts.css) ---------- */

*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  height: 100%;
  width: 100%;
  max-width: 100vw;
  overflow-x: hidden;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 14px;
  line-height: 1.45;
  color: #111;
  background: #f1f1f1;
  /* A sideways swipe that reaches the page's edge must not mean "go back one page" (screen §6.17). */
  overscroll-behavior: none;
}

p,
dl,
dd,
pre {
  margin: 0;
}

pre,
.mono {
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}

button {
  font: inherit;
  color: inherit;
}

[hidden] {
  display: none !important;
}

.page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  width: 100%;
  max-width: 100vw;
  overflow: hidden;
}

.screen-region {
  position: relative;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.reachability-line {
  flex: 0 0 auto;
  padding: 6px 18px;
  font-size: 12px;
  font-weight: 650;
  background: #fff;
  border-bottom: 2px solid #111;
}

.reachability-line:empty {
  display: none;
}

/* ---------- the bar on top (screen §2; try_06_to_09_shared_parts + try_12 version A) ---------- */

.tab-bar {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: nowrap;
  align-items: flex-end;
  gap: 6px;
  min-height: 38px;
  min-width: 0;
  width: 100%;
  max-width: 100%;
  padding: 7px 14px 0;
  font-size: 12px;
  background: #cfcfcf;
  border-bottom: 1px solid #999;
  overflow: visible;
}

.opened-tabs-holder {
  position: relative;
  display: flex;
  align-items: flex-end;
  flex: 1 1 auto;
  min-width: 0;
}

.opened-tabs-group {
  display: flex;
  flex-wrap: nowrap;
  align-items: flex-end;
  gap: 6px;
  flex: 1 1 auto;
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.opened-tabs-group::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}

/* A thin line-like thumb on the bar's bottom border: it takes no layout space, so Home,
   tabs and the running group never move when the rail overflows. */
.tabs-scroll-indicator {
  position: absolute;
  left: 0;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background: #777;
  opacity: 0;
  pointer-events: none;
  transform-origin: left center;
  transition: opacity 120ms linear, transform 120ms linear;
}

.tabs-scroll-indicator.is-scrollable {
  opacity: 1;
}

.tab-bar:hover .tabs-scroll-indicator,
.opened-tabs-holder:hover .tabs-scroll-indicator {
  transform: scaleY(2);
}

.home-tab {
  flex: 0 0 auto;
}

.home-tab,
.opened-tab {
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  padding: 6px 12px 7px;
  background: #dedede;
  border: 1px solid #999;
  border-bottom: none;
  border-radius: 6px 6px 0 0;
}

.home-tab {
  font: inherit;
  font-weight: 650;
  cursor: pointer;
}

.home-tab.is-current,
.opened-tab.is-current {
  background: #fafafa;
  border-color: #555;
  box-shadow: inset 0 3px 0 #111;
}

.opened-tab {
  align-items: center;
  cursor: pointer;
  white-space: nowrap;
  flex: 0 0 auto;
}

.tab-thing {
  font-weight: 650;
}

.tab-facts,
.tab-close {
  color: #666;
}

/* The "×" is a target about 20 by 20 pixels and darkens when the pointer rests on it (§2.4). */
.opened-tab .tab-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  margin: -2px -6px -2px 2px;
  font-size: 14px;
  border-radius: 4px;
  cursor: pointer;
}

.opened-tab .tab-close:hover {
  color: #111;
  background: #ccc;
}

/* A scratch watch is striped: a pattern nothing else on the screens uses, even when it is the tab being looked at (§2.9). */
.opened-tab.is-scratch {
  background: repeating-linear-gradient(135deg, #e2e2e2 0 6px, #c4c4c4 6px 9px);
  border-color: #777;
}

.opened-tab.is-scratch.is-current {
  background: repeating-linear-gradient(135deg, #fafafa 0 6px, #d6d6d6 6px 9px);
  border-color: #555;
}

.opened-tab.is-scratch .scratch-word,
.opened-tab.is-scratch .mono {
  padding: 0 3px;
  background: rgba(255, 255, 255, 0.85);
  border-radius: 2px;
}

.scratch-word {
  font-weight: 650;
  color: #555;
}

.running-group {
  display: inline-flex;
  align-items: flex-end;
  gap: 6px;
  position: relative;
  margin-left: auto;
  flex: 0 0 auto;
  padding-bottom: 0;
  color: #777;
}

.running-count {
  padding-bottom: 7px;
  font-weight: 650;
  color: #111;
}

.nothing-running {
  padding-bottom: 7px;
  color: #777;
}

/* A running tier 1 tab has a dashed border (§2.12). */
.running-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px 7px;
  white-space: nowrap;
  color: #111;
  background: #fafafa;
  border: 1px dashed #555;
  border-bottom: none;
  border-radius: 6px 6px 0 0;
  cursor: pointer;
}

.more-wrap {
  position: relative;
  padding-bottom: 5px;
}

/* The list under "+N more ▾": one row per run not shown (§2.13). */
.runs-list {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 30;
  width: 520px;
  max-height: 420px;
  padding: 8px;
  overflow: auto;
  overscroll-behavior: contain;
  font-size: 12px;
  text-align: left;
  color: #111;
  background: #fff;
  border: 1.5px solid #111;
  border-radius: 8px;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.3);
}

.list-heading {
  margin: 6px 4px 4px;
  font-size: 10.5px;
  font-weight: 650;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #444;
}

.list-row {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  padding: 6px 8px;
  font: inherit;
  text-align: left;
  background: none;
  border: none;
  border-radius: 5px;
  cursor: pointer;
}

.list-row:hover {
  background: #ececec;
}

/* ---------- small shared marks (try_06_to_09_shared_parts + try_12 + try_13) ---------- */

.state-word {
  padding: 0 6px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: #fff;
  background: #111;
  border-radius: 3px;
}

.state-word.is-finished {
  color: #111;
  background: #cfcfcf;
}

.state-word.is-outlined {
  color: #111;
  background: #fff;
  border: 1.5px solid #111;
}

.small-button {
  padding: 2px 9px;
  font-size: 12px;
  font-weight: 600;
  background: #fff;
  border: 1px solid #555;
  border-radius: 4px;
  cursor: pointer;
}

.small-button.is-off {
  color: #aaa;
  border-color: #bbb;
  background: #eee;
  cursor: default;
}

.small-button.is-main {
  color: #fff;
  background: #111;
  border-color: #111;
}

.small-button:disabled,
.small-button.is-main:disabled {
  color: #999;
  background: #eee;
  border-color: #bbb;
  cursor: default;
}

/* ---------- the simulation controls, full profile only (screen §13; try_16 option 2a) ---------- */

.sim-strip {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 6px 12px;
  font-size: 12px;
  background: #fff;
  border-bottom: 2px solid #111;
}

.sim-label {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #555;
}

.sim-start {
  padding: 4px 14px;
  font-size: 12.5px;
  font-weight: 700;
  color: #fff;
  background: #111;
  border: 2px solid #111;
  border-radius: 5px;
  cursor: pointer;
}

.sim-start.is-running {
  color: #111;
  background: #fff;
}

.seg {
  padding: 2px 9px;
  font-size: 12px;
  background: #fff;
  border: 1px solid #888;
  cursor: pointer;
}

.seg + .seg {
  border-left: none;
}

.seg.is-on {
  font-weight: 700;
  color: #fff;
  background: #444;
  border-color: #444;
}

.sim-lock {
  margin-left: auto;
}

/* ---------- home: the line above the rows (screen §3.1–5; try_16 option 3a, placed as in try_13c) ---------- */

.day-line {
  position: relative;
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 18px 6px;
  font-size: 12px;
}

.row-choices {
  margin-right: auto;
  color: #777;
}

.row-choice {
  padding: 0;
  font: inherit;
  color: #777;
  background: none;
  border: none;
  cursor: pointer;
}

.row-choice:hover {
  color: #111;
  text-decoration: underline;
}

.row-choice.is-on {
  font-weight: 700;
  color: #111;
  cursor: default;
  text-decoration: none;
}

.row-choice-dot {
  margin: 0 4px;
}

.day-shown {
  font-size: 14px;
  font-weight: 700;
}

/* Not today: the date, still in the day's bold type (§3.2), underlined; clicking it goes back to
   today (piece 8 lock, in place of §3.4). */
.day-shown-to-today {
  padding: 0;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  color: #111;
  text-decoration: underline;
  text-underline-offset: 3px;
  background: none;
  border: none;
  cursor: pointer;
}

.day-step,
.calendar-button {
  padding: 2px 9px;
  font: inherit;
  font-weight: 600;
  background: #fff;
  border: 1px solid #555;
  border-radius: 4px;
  cursor: pointer;
}

.day-step.is-off {
  color: #aaa;
  border-color: #bbb;
  background: #eee;
  cursor: default;
}

.calendar-button.is-open {
  color: #fff;
  background: #111;
}

/* The calendar lies over the right-hand end of the rows, with its right edge at the screen's right (§3.6). */
.calendar-layer {
  position: absolute;
  top: calc(100% + 2px);
  right: 18px;
  z-index: 20;
}

.calendar {
  width: 440px;
  padding: 12px 14px;
  background: #fff;
  border: 1.5px solid #111;
  border-radius: 8px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
}

.calendar-month {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 700;
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
}

.weekday {
  font-size: 10.5px;
  font-weight: 650;
  text-align: center;
  color: #666;
}

.day {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 46px;
  padding: 0;
  font: inherit;
  font-size: 13px;
  color: #111;
  background: none;
  border: 1px solid transparent;
  border-radius: 5px;
}

button.day {
  cursor: pointer;
}

button.day:hover {
  border-color: #111;
}

.day small {
  font-size: 8.5px;
  line-height: 1.15;
  text-align: center;
  color: #444;
}

.day.has-runs {
  font-weight: 700;
  background: #ececec;
  border-color: #666;
}

.day.is-empty,
.day.is-other-month {
  color: #bbb;
}

/* A day of the month before or after that had runs: its box is dashed (§3.14). */
.day.is-other-month.has-runs {
  border-style: dashed;
}

.day.is-shown {
  color: #fff;
  background: #111;
  border-color: #111;
}

.day.is-shown small {
  color: #ddd;
}

.day.is-today {
  box-shadow: 0 0 0 2px #fff, 0 0 0 4px #111;
}

.calendar-key {
  margin-top: 8px;
  font-size: 11px;
  color: #555;
}

/* ---------- home: rows and tiles (screen §3.17–40; try_13_home_shared.css + try_13c) ---------- */

.new-attempts-line {
  flex: 0 0 auto;
  padding: 2px 18px 6px;
}

.quiet-link {
  padding: 3px 10px;
  font-size: 12px;
  font-weight: 650;
  background: #fff;
  border: 1px solid #777;
  border-radius: 12px;
  cursor: pointer;
}

.rows-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0 18px 30px;
}

.nothing-ran {
  margin-top: 10px;
  padding: 10px 12px;
  font-size: 13px;
  background: #fafafa;
  border: 1px solid #bbb;
  border-radius: 8px;
}

.thing-row {
  display: grid;
  grid-template-columns: 220px 250px minmax(0, 1fr);
  gap: 14px;
  align-items: start;
  margin-top: 10px;
  padding: 10px 12px;
  background: #fafafa;
  border: 1px solid #bbb;
  border-radius: 8px;
}

/* A later attempt on another day sits at the newer end, before the large tile (§3.31). */
.thing-row.has-later {
  grid-template-columns: 220px auto minmax(0, 1fr);
}

.newer-end {
  display: flex;
  align-items: stretch;
  gap: 6px;
}

.newer-end .latest-tile {
  flex: 0 0 250px;
}

.thing-kind {
  font-size: 10.5px;
  font-weight: 650;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #666;
}

/* A name too long for its column wraps; it is never cut off (screen §1.2 and §7.4, held for names everywhere). */
.thing-name {
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.thing-words {
  margin-top: 2px;
  font-size: 12px;
  color: #333;
}

.row-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}

.thing-count {
  font-size: 11.5px;
  color: #555;
}

/* "Run again" is quiet: a thin grey border and no fill; it fills dark when the pointer rests on it (§3.20). */
.run-again {
  flex: none;
  white-space: nowrap;
  padding: 2px 8px;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  color: #333;
  background: transparent;
  border: 1px solid #aaa;
  border-radius: 5px;
  cursor: pointer;
}

.run-again:hover {
  color: #fff;
  background: #111;
  border-color: #111;
}

.attempt-tile {
  position: relative;
  background: #fff;
  border: 1px solid #999;
  border-radius: 6px;
  cursor: pointer;
}

.attempt-tile:hover {
  border-color: #000 !important;
  box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.12);
}

/* A run that did not finish: the word plus a heavier border. A running one: a dashed border plus the word (§3.26–27). */
.attempt-tile.is-error,
.attempt-tile.is-stopped,
.attempt-tile.is-no-ending-record,
.attempt-tile.is-ending-not-known {
  border: 2.5px solid #111 !important;
}

.attempt-tile.is-running {
  border: 2px dashed #111 !important;
}

.latest-tile {
  padding: 6px 8px 7px;
}

.tile-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 3px;
  font-size: 12.5px;
  font-weight: 700;
}

.tile-head .note-mark {
  margin-left: auto;
}

.note-mark {
  font-size: 11px;
  font-weight: 650;
  color: #333;
}

.tile-facts {
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 11px;
}

.tile-how {
  font-size: 11px;
  color: #666;
}

.tile-alarm-run {
  font-size: 11px;
  color: #444;
}

.small-tile .tile-alarm-run {
  font-size: 10px;
}

.older-tiles {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  overflow: hidden;
  padding-top: 2px;
}

.small-tile {
  flex: 0 0 104px;
  padding: 4px 5px 5px;
}

.small-tile .tile-head {
  font-size: 11px;
  font-weight: 650;
}

.small-tile .tile-facts {
  font-size: 10.5px;
  color: #444;
}

.pointer-tile {
  flex: 0 0 112px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 4px 8px;
  font: inherit;
  font-size: 11px;
  text-align: left;
  color: #111;
  background: #ececec;
  border: 1.5px dashed #777;
  border-radius: 6px;
  cursor: pointer;
}

.pointer-tile strong {
  font-size: 12.5px;
}

.pointer-tile.is-older {
  background: #e6e6e6;
}

.pointer-tile.is-an-end {
  border-style: dotted;
  color: #666;
  cursor: default;
}

/* The tiny picture: the run's map made small, with its input and output dots (§3.25). */
.tiny-picture {
  display: block;
  width: 100%;
  height: 64px;
}

.latest-tile .tiny-picture {
  height: 70px;
}

.small-tile .tiny-picture {
  height: 34px;
}

.tiny-lines path,
.io-line {
  fill: none;
  stroke: #888;
  stroke-width: 1;
}

.tiny-boxes rect {
  fill: #fff;
  stroke: #222;
  stroke-width: 1;
}

.tiny-boxes rect.is-failed {
  fill: #111;
}

.dot-in {
  fill: #111;
}

.dot-out {
  fill: #fff;
  stroke: #111;
  stroke-width: 1.2;
}

/* ---------- the run page: the strip (screen §6.1–6, §10.3–4; try_06_to_09_shared_parts + try_10) ---------- */

.run-strip {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 7px 14px;
  font-size: 12px;
  background: #fafafa;
  border-bottom: 1px solid #bbb;
}

.attempt-steps,
.strip-right,
.walk {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.strip-right {
  margin-left: auto;
}

.walk {
  padding: 3px 8px;
  background: #e4e4e4;
  border: 1.5px solid #111;
  border-radius: 6px;
}

.step-counter {
  padding: 0 8px;
  font-size: 13px;
  font-weight: 700;
}

.step-says {
  font-weight: 650;
}

.last-record {
  color: #555;
}

.strip-error {
  font-size: 11.5px;
  font-weight: 650;
}

.attempt-steps .small-button:disabled {
  color: #aaa;
  border-color: #bbb;
  background: #eee;
  cursor: default;
}

/* Notes: one plain-text note per attempt (§12.10). */
.notes-panel {
  position: absolute;
  top: 46px;
  right: 14px;
  z-index: 8;
  width: 380px;
  padding: 10px 12px 12px;
  background: #fff;
  border: 2px solid #111;
  border-radius: 8px;
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.3);
}

.notes-text {
  display: block;
  width: 100%;
  min-height: 8em;
  margin: 4px 0 6px;
  padding: 6px 8px;
  font: inherit;
  font-size: 12.5px;
  border: 1.5px solid #555;
  border-radius: 4px;
  resize: vertical;
}

/* ---------- the run page: the map (screen §6.7–17, §7; try_10_map_round_2.css) ---------- */

.middle {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

.map-viewport {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background-color: #f2f2f2;
  /* A faint dot grid shows the map moving while it slides (§6.16). */
  background-image: radial-gradient(#d0d0d0 1px, transparent 1px);
  background-size: 22px 22px;
  overscroll-behavior: contain;
  touch-action: pan-y;
  cursor: grab;
}

.map-world,
.map-tools,
.minimap,
.follow-button {
  touch-action: none;
}

.map-viewport.is-dragging {
  cursor: grabbing;
}

.map-world {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
}

.map-world .area,
.map-world .call-box,
.map-world .arrows,
.map-world .crossing-label,
.map-world .ghost-box {
  position: absolute;
}

/* An area: one part of the code (§7.14–16). */
.area {
  border-radius: 8px;
}

.map-world .area {
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}

.area.is-workbench {
  background: #ebebeb;
  border: 1px dashed #999;
}

.area.is-tend {
  background: #dcdcdc;
  border: 1px solid #888;
}

.area-label {
  padding: 3px 8px;
  font-size: 11px;
  color: #555;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.area-label strong {
  margin-right: 5px;
  font-size: 13px;
  color: #111;
}

.area-kind {
  color: #666;
}

.map-world .arrows {
  left: 0;
  top: 0;
  overflow: visible;
  pointer-events: none;
}

/* The arrows keep their thickness on screen at every zoom (§7.12–13, §6.14). */
.arrow {
  fill: none;
  stroke: #777;
  stroke-width: 1.5px;
  vector-effect: non-scaling-stroke;
  transition: opacity 0.2s;
}

.arrow.is-crossing {
  stroke: #111;
  stroke-width: 3.5px;
}

.arrow.is-lit {
  stroke: #000;
  stroke-width: 4px;
}

.arrow.is-not-yet {
  opacity: 0.25;
}

.arrow.is-io {
  stroke: #111;
  stroke-width: 2.5px;
}

/* A crossing's words: in the gap the program widened for them, ending just before the arrowhead,
   resting on the line's last level stretch and wrapping upward (§7.13). The width comes from the
   program with the position. */
.crossing-label {
  margin: 0;
  padding: 1px 4px;
  font-size: 11px;
  font-weight: 650;
  line-height: 1.3;
  text-align: right;
  color: #111;
  /* A backing in the map's own colour: a line that passes behind the words stops at their edge. */
  background: rgba(242, 242, 242, 0.94);
  border-radius: 3px;
  transform: translateY(-100%);
}

/* A box: one call of one function (§7.1–6). */
.call-box {
  padding: 6px 8px 7px;
  background: #fff;
  border: 1.5px solid #222;
  border-radius: 6px;
  overflow: visible;
  cursor: pointer;
}

.call-box.is-crossing {
  border-width: 2.5px;
}

.call-box.is-selected {
  outline: 2.5px solid #000;
  outline-offset: 3px;
}

.map-box {
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
  transition: opacity 0.2s, box-shadow 0.15s;
}

/* While the pointer is on a box: a darker border, a soft ring, drawn in front (§11.2). */
.map-box:hover {
  z-index: 3;
  border-color: #000;
  box-shadow: 0 0 0 3px rgba(0, 0, 0, 0.15), 0 4px 12px rgba(0, 0, 0, 0.15);
}

/* A pile: two more edges behind the box, each shifted down and right (§9.9). */
.map-box.is-stacked {
  overflow: visible;
  box-shadow: 5px 5px 0 -1.5px #fff, 5px 5px 0 0 #222, 10px 10px 0 -1.5px #fff, 10px 10px 0 0 #222;
}

/* Walking (§10.8–11). */
.map-box.is-this-step {
  z-index: 2;
  border: 3px solid #000;
  box-shadow: 0 0 0 6px rgba(0, 0, 0, 0.18);
}

.map-box.is-waiting {
  border: 2px dashed #555;
}

.map-box.is-not-yet {
  opacity: 0.3;
}

.box-face {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.moments-clip {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

.box-more-hint {
  display: none;
  position: absolute;
  right: 0;
  bottom: 0;
  padding: 0 4px;
  font-size: 9.5px;
  line-height: 1.3;
  color: #333;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid #bbb;
  border-radius: 3px;
}

.map-box.is-overflowing .box-more-hint {
  display: block;
}

.call-title {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}

.call-number {
  flex: 0 0 auto;
  min-width: 20px;
  padding: 0 5px;
  font-size: 11px;
  font-weight: 700;
  text-align: center;
  color: #fff;
  background: #111;
  border-radius: 3px;
}

.class-name {
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 11px;
  color: #555;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* A name too long for the box wraps onto the next line; it is never cut off (§7.4). */
.function-name {
  margin: 1px 0 4px;
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1.25;
  ${options.whether_a_long_name_is_cut ? "white-space: nowrap; text-overflow: ellipsis; overflow: hidden;" : "overflow-wrap: anywhere;"}
}

.tag {
  flex: 0 0 auto;
  margin-left: auto;
  padding: 0 5px;
  font-size: 9.5px;
  font-weight: 700;
  color: #fff;
  background: #111;
  border-radius: 2px;
  white-space: nowrap;
}

.tag + .tag {
  margin-left: 4px;
}

.tag.is-error-tag {
  background: #fff;
  color: #111;
  border: 1.5px solid #111;
}

.tag.is-light {
  color: #111;
  background: #e4e4e4;
  border: 1px solid #999;
}

.moments {
  padding-top: 3px;
  border-top: 1px solid #ddd;
}

.moment {
  display: flex;
  gap: 6px;
  align-items: baseline;
  padding: 1px 0;
  line-height: 1.35;
}

.moment + .moment {
  border-top: 1px solid #eee;
}

.moment dt {
  flex: 0 0 84px;
  min-width: 56px;
  font-size: 10.5px;
  color: #666;
  white-space: nowrap;
}

.moment dd {
  flex: 1 1 auto;
  min-width: 0;
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* In a box, each moment takes one line; data too long is cut with "…" (§7.6). */
.moment dd.cut {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.moment.is-error dt,
.moment.is-refused dt {
  font-weight: 700;
  color: #111;
}

.moment.is-error dd {
  font-weight: 700;
  text-decoration: underline wavy #555;
}

.state-text {
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif !important;
  font-style: italic;
  color: #444;
}

/* Waiting: slanted and lighter (§8.6, §10.9). */
.state-text.is-lighter {
  color: #777;
}

.pile-says {
  padding-top: 3px;
  font-size: 12px;
  border-top: 1px solid #ddd;
}

/* Three zoom levels. The box never changes size; only what it shows inside changes (§6.13). */
.map-world[data-level="middle"] .moments,
.map-world[data-level="middle"] .pile-says,
.map-world[data-level="far"] .moments,
.map-world[data-level="far"] .pile-says,
.map-world[data-level="far"] .class-name,
.map-world[data-level="far"] .tag,
.map-world[data-level="far"] .crossing-label {
  display: none;
}

.map-world[data-level="middle"] .function-name {
  font-size: 16px;
  margin-top: 6px;
}

.map-world[data-level="middle"] .class-name {
  font-size: 13px;
}

/* Below 45% the name stays large enough to read once the person has zoomed in to 18% or
   closer. The whole-run fit of a long run can go below 18%; past that the name scales with
   the map so it stays inside the box and is never cut off. 14px / 0.18 = 77.78px on the map. */
.map-world[data-level="far"] .function-name {
  font-size: min(calc(14px * var(--inverse-scale)), 77.78px);
  line-height: 1.2;
}

.map-world[data-level="far"] .call-number {
  font-size: min(calc(12px * var(--inverse-scale)), 66.67px);
}

/* Zoomed out, the names of the parts grow so they stay readable, up to the same largest size as
   the function names, so a name fits the room the program leaves above its area. */
.map-world[data-level="far"] .area-label strong {
  font-size: min(calc(12px * var(--inverse-scale)), 26px);
}

.map-world[data-level="far"] .area-kind {
  display: none;
}

.map-world[data-level="far"] .area-label {
  overflow: visible;
  transform: translateY(-100%);
}

/* ---------- the input and the output (screen §7.27–31; try_11_input_and_output.css, ".io-node" and "11a") ---------- */

.io-node {
  position: absolute;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 200px;
  cursor: pointer;
  transition: opacity 0.2s;
}

.io-node-dot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  font-size: 12.5px;
  font-weight: 700;
  color: #fff;
  background: #111;
  border: 3px solid #111;
  border-radius: 50%;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
}

.io-node.is-output .io-node-dot {
  color: #111;
  background: #fff;
}

.io-node:hover .io-node-dot {
  box-shadow: 0 0 0 4px rgba(0, 0, 0, 0.18), 0 2px 6px rgba(0, 0, 0, 0.25);
}

.io-node-peek {
  max-width: 200px;
  padding: 2px 6px;
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  background: #fff;
  border: 1px solid #bbb;
  border-radius: 3px;
}

.io-node-peek:empty {
  display: none;
}

.io-node.is-not-yet {
  opacity: 0.3;
}

.map-world[data-level="far"] .io-node-peek {
  display: none;
}

.map-world[data-level="far"] .io-node-dot {
  transform: scale(min(var(--inverse-scale), 2.4));
}

/* The input's pinned card: a text box from the start (§12.1–7; try_11 "the input is a text box"). */
.io-block + .io-block {
  margin-top: 10px;
}

.io-heading {
  margin-bottom: 4px;
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #333;
}

.io-sub {
  margin-left: 4px;
  font-weight: 400;
  letter-spacing: 0;
  text-transform: none;
  color: #666;
}

.io-data {
  padding: 7px 9px;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  background: #fff;
  border: 2px solid #111;
  border-radius: 4px;
}

.edit-hint {
  margin-bottom: 4px;
  font-size: 11.5px;
  color: #444;
}

.io-edit {
  display: block;
  width: 100%;
  min-height: 9em;
  padding: 7px 9px;
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  border: 2px solid #111;
  border-radius: 4px;
  resize: vertical;
}

.io-edit.is-live {
  background: #fff;
  cursor: text;
}

.io-edit.is-live:hover {
  outline: 1.5px dashed #777;
  outline-offset: 2px;
}

.io-edit.is-live:focus {
  outline: none;
  box-shadow: 0 0 0 4px rgba(0, 0, 0, 0.18);
}

.io-actions {
  display: flex;
  gap: 6px;
  margin-top: 6px;
}

.io-shortcut {
  align-self: center;
  margin-left: auto;
  font-size: 11px;
  color: #777;
}

.io-message {
  margin-top: 6px;
  padding: 5px 8px;
  font-size: 11.5px;
  background: #eee;
  border-left: 3px solid #777;
}

.io-message.is-wrong {
  font-weight: 700;
  border-left: 5px solid #111;
}

.not-yet-says {
  padding: 8px 9px;
  font-size: 12px;
  border: 2px dashed #777;
  border-radius: 4px;
}

/* ---------- tools, follow button, the whole run small (screen §6.12, §6.15, §8.14; try_10) ---------- */

.map-tools {
  position: absolute;
  left: 10px;
  top: 10px;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  background: rgba(250, 250, 250, 0.96);
  border: 1px solid #999;
  border-radius: 6px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.12);
  cursor: default;
}

.zoom-readout {
  min-width: 3.2em;
  font-size: 12px;
  font-weight: 650;
  text-align: center;
}

.zoom-level {
  margin-left: 4px;
  font-size: 11px;
  color: #555;
}

.follow-button {
  position: absolute;
  left: 50%;
  bottom: 14px;
  z-index: 5;
  transform: translateX(-50%);
  padding: 5px 14px;
  font-size: 12px;
  font-weight: 650;
  color: #fff;
  background: #111;
  border: none;
  border-radius: 14px;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.3);
  cursor: pointer;
}

.minimap {
  position: absolute;
  left: 10px;
  bottom: 10px;
  z-index: 5;
  background: #fafafa;
  border: 1.5px solid #555;
  border-radius: 4px;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.2);
  cursor: crosshair;
}

.minimap-view {
  fill: rgba(0, 0, 0, 0.08);
  stroke: #000;
  stroke-width: 1.5;
}

/* ---------- the two cards (screen §11; try_10 + try_06_to_09_shared_parts) ---------- */

.hover-card,
.pinned-card,
.following-card {
  position: absolute;
  z-index: 6;
  padding: 10px 12px 14px;
  overflow: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  background: #fff;
  border: 1.5px solid #111;
  border-radius: 8px;
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.3);
  cursor: auto;
}

.hover-card {
  width: min(560px, 60%);
  max-height: 75%;
}

.pinned-card {
  top: 10px;
  right: 10px;
  bottom: 10px;
  width: 470px;
  border-width: 2px;
}

.following-card {
  top: 10px;
  right: 10px;
  bottom: 10px;
  width: 470px;
  border-width: 2px;
}

.map-viewport.has-pinned-card .following-card:not([hidden]) {
  right: 490px;
}

.pinned-card.is-minimized,
.following-card.is-minimized {
  bottom: auto;
  max-height: none;
  overflow: visible;
}

.pinned-card.is-minimized .card-body,
.following-card.is-minimized .card-body {
  display: none;
}

.card-top {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.card-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

.pinned-tag {
  padding: 0 6px;
  font-size: 10px;
  font-weight: 700;
  color: #fff;
  background: #111;
  border-radius: 2px;
}

.card-hint {
  margin-top: 8px;
  font-size: 11px;
  font-style: italic;
  color: #666;
}

.card-name {
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 13px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.card-where {
  margin: 2px 0 8px;
  font-size: 11px;
  color: #555;
}

.card-step-state {
  margin: 0 0 8px;
  padding: 6px 8px;
  font-size: 12px;
  border: 2px dashed #777;
  border-radius: 4px;
}

.mini-heading {
  margin: 8px 0 3px;
  font-size: 10.5px;
  font-weight: 650;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #444;
}

.card-blocks {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.card-block {
  flex: 1 1 150px;
  min-width: 0;
}

.card-block .mini-heading {
  margin-top: 0;
}

.card-block pre {
  padding: 6px 8px;
  font-size: 11.5px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  background: #f6f6f6;
  border: 1px solid #ccc;
  border-radius: 4px;
}

.card-block.is-error pre {
  font-weight: 700;
  border: 2px solid #111;
}

.card-code {
  padding: 6px 0;
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-size: 11.5px;
  line-height: 1.5;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior: auto;
  max-height: none;
  background: #fbfbfb;
  border: 1px solid #ccc;
  border-radius: 4px;
}

.code-line {
  display: block;
  padding-right: 10px;
  white-space: pre;
}

.code-line i {
  display: inline-block;
  width: 2.6em;
  margin-right: 0.9em;
  font-style: normal;
  text-align: right;
  color: #999;
}

.code-line.is-marked {
  font-weight: 700;
  background: #e2e2e2;
}

/* The bold words at the end of a marked line say what the line did (§11.11). */
.code-band-words {
  margin-left: 0.6em;
  font-weight: 700;
  color: #111;
}

.card-code .mini-heading {
  margin: 0 8px 3px;
}

/* A card with no code block says its words instead: the code was not kept, or only the present code can be shown (§11.12). */
.card-code-words {
  margin: 8px 0 0;
  font-size: 11.5px;
  color: #333;
}

/* ---------- a live run (screen §8; try_15_live_run_on_the_map.css, where part 8's words win) ---------- */

/* Nothing is drawn beforehand: while live, a call that has not gone in yet is not on the map (§1.1, §8.1). */
.map-world.is-live .map-box.is-not-yet,
.map-world.is-live .arrow.is-not-yet,
.map-world.is-live .area.is-not-yet {
  opacity: 0;
}

/* A box fades in over about a third of a second; an area and an arrow over about half a second (§8.1–3). */
.map-world .map-box {
  transition: opacity 0.33s ease, box-shadow 0.15s;
}

.map-world .area,
.map-world .arrow {
  transition: opacity 0.5s ease;
}

/* While live, an area grows to hold its next call over about a third of a second (§8.3). */
.map-world.is-live .area {
  transition: opacity 0.5s ease, width 0.33s ease, height 0.33s ease, top 0.33s ease, left 0.33s ease;
}

/* Working now: a solid, dark, thick ring a little outside the border, breathing (§8.5). */
.map-world.is-live .map-box.is-working {
  z-index: 2;
  outline: 3px solid #000;
  outline-offset: 3px;
  animation: breathes 0.9s ease-in-out infinite alternate;
}

@keyframes breathes {
  from {
    box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.08);
  }
  to {
    box-shadow: 0 0 0 10px rgba(0, 0, 0, 0.26);
  }
}

/* Waiting: the ring is dashed, thinner, lighter, and still (§8.6). */
.map-world.is-live .map-box.is-waiting-live {
  outline: 2px dashed #777;
  outline-offset: 3px;
}

/* ---------- compare, mode 3 "one map you flip" (screen §5; try_14_compare_three_ways.css) ---------- */

.compare-key {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 7px 14px;
  font-size: 12px;
  background: #fafafa;
  border-bottom: 1px solid #bbb;
}

.key-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.key-swatch {
  display: inline-block;
  width: 26px;
  height: 14px;
  border-radius: 2px;
}

.swatch-differs {
  background: #e2e2e2;
  border-left: 5px solid #111;
}

.swatch-only-here {
  border: 2.5px solid #111;
  background: repeating-linear-gradient(135deg, #fff 0 5px, #cfcfcf 5px 7px);
}

.swatch-ghost {
  border: 1.5px dotted #777;
}

.flip-says {
  margin-left: auto;
}

.flip-now {
  padding: 2px 10px;
  font-weight: 650;
  color: #fff;
  background: #111;
  border-radius: 12px;
}

.moment.differs {
  margin-left: -8px;
  padding-left: 3px;
  background: #e2e2e2;
  border-left: 5px solid #111;
}

.moment.differs dd {
  font-weight: 700;
}

/* A pile whose count differs from the first attempt's carries the same mark (§5.7). */
.pile-says.differs {
  margin-left: -8px;
  padding-left: 3px;
  background: #e2e2e2;
  border-left: 5px solid #111;
}

.map-box.is-only-here {
  border: 3px solid #111;
  background: repeating-linear-gradient(135deg, #fff 0 7px, #dcdcdc 7px 9px);
}

.ghost-box {
  padding: 10px 10px;
  font-size: 12px;
  color: #777;
  border: 1.5px dotted #777;
  border-radius: 6px;
}

.ghost-box .mono {
  overflow-wrap: anywhere;
}

.ghost-says {
  margin-top: 3px;
  font-style: italic;
}

.map-world[data-level="far"] .ghost-says {
  display: none;
}

.map-world[data-level="far"] .ghost-box .mono {
  font-size: min(calc(12px * var(--inverse-scale)), 26px);
}

.io-node.io-differs .io-node-peek {
  font-weight: 700;
  border: 2px solid #111;
  border-left-width: 5px;
}

.compare-card {
  position: absolute;
  top: 10px;
  right: 10px;
  bottom: 10px;
  z-index: 9;
  width: min(640px, 55%);
  padding: 10px 12px 14px;
  overflow: auto;
  overscroll-behavior: contain;
  background: #fff;
  border: 2px solid #111;
  border-radius: 8px;
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.3);
}

.card-two {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
}

.card-two pre {
  padding: 6px 8px;
  font-size: 11.5px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  background: #f6f6f6;
  border: 1px solid #ccc;
  border-radius: 4px;
}

.card-two .line-differs,
.card-two pre.line-differs {
  font-weight: 700;
  background: #dcdcdc;
  box-shadow: -4px 0 0 #111;
}

/* ---------- choosing attempts to compare (screen §4.3–8) ---------- */

.is-choosing-attempts {
  box-shadow: inset 0 0 0 4px #111;
}

.choosing-flag {
  position: absolute;
  top: 0;
  left: 50%;
  z-index: 25;
  transform: translateX(-50%);
  padding: 2px 12px 4px;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  background: #111;
  border-radius: 0 0 6px 6px;
}

.choosing-bar {
  position: absolute;
  bottom: 0;
  left: 50%;
  z-index: 25;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 14px;
  font-size: 12px;
  color: #fff;
  background: #111;
  border-radius: 8px 8px 0 0;
}

.choosing-bar .small-button {
  color: #111;
}

.choosing-bar .small-button.is-off {
  color: #888;
}

.choice-mark {
  position: absolute;
  top: 5px;
  right: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
  background: #fff;
  border: 1.5px solid #999;
  border-radius: 50%;
}

.attempt-tile.is-chosen {
  background: #e4e4e4;
  border: 2.5px solid #111 !important;
}

.attempt-tile.is-chosen .choice-mark {
  background: #111;
  border-color: #111;
}

.run-again.is-faint {
  color: #aaa;
  border-color: #ccc;
  pointer-events: none;
}

.choose-menu {
  position: fixed;
  z-index: 40;
  padding: 4px;
  background: #fff;
  border: 1.5px solid #111;
  border-radius: 6px;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.3);
}

.choose-menu button {
  display: block;
  padding: 5px 10px;
  font-size: 12px;
  text-align: left;
  background: none;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.choose-menu button:hover {
  background: #ececec;
}

/* "attempt 8" stays on one line; in a small tile an ending word that does not fit goes under it. */
.tile-head {
  flex-wrap: wrap;
  row-gap: 2px;
}

.tile-number {
  white-space: nowrap;
}
`;
  if (options.whether_the_bar_clips_the_more_list) {
    css = css.replace(/(\.tab-bar\s*\{[^}]*?)overflow:\s*visible;/, "$1overflow: hidden;");
  }
  if (options.whether_the_code_block_traps_vertical_scroll) {
    css = css.replace(
      /(\.card-code\s*\{[^}]*?)overflow-x:\s*auto;\n\s*overflow-y:\s*hidden;\n\s*overscroll-behavior:\s*auto;/,
      "$1overflow-x: auto;\n  overscroll-behavior: contain;",
    );
  }
  if (options.whether_the_tab_rail_shows_native_scrollbar) {
    css = css.replace(/(\.opened-tabs-group\s*\{[^}]*?)scrollbar-width:\s*none;/, "$1scrollbar-width: auto;");
  }
  return css;
}

/** The page's stylesheet as it ships: no options on. */
export const WHITEBOARD_LAYOUT_CSS = make_the_whiteboard_layout_css();
