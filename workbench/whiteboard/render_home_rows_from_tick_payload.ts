import type {
  HomeRowForPage,
  HomeScreenSlice,
  HomeTileForPage,
} from "../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import type { HomeTinyPicture } from "../workbench_program/build_call_tree_layout_from_dev_log_lines";
import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";
import { get_whiteboard_client_session } from "./hold_open_tabs_and_poll_cursor_state";
import { escape_html, patch_whiteboard_region_in_place_from_html } from "./patch_whiteboard_region_in_place_from_html";

/**
 * Paint the home screen from the program's slice (screen §3; try_16 option 3a for the day line and
 * calendar, with Lock A and the day-title lock; try_13c with try_13_home_shared for rows and tiles).
 * The program groups, counts, words and draws every tiny picture; the page lays them out.
 *
 * Staying current (§3.38–39): once painted, the rows hold their order and tiles. A later slice only
 * grows the tiles already shown (a running tile's picture and facts, §3.26) and counts attempts the
 * rows do not show, for "N new attempts, show them". Clicking that, or coming back to home, takes
 * the newest rows.
 */

/** The rows as they were taken (their order and tiles), and the newest slice seen. */
let rows_taken: HomeScreenSlice | null = null;
let newest_slice: HomeScreenSlice | null = null;
let choose_menu: { recording_key: string; x: number; y: number } | null = null;

export function open_compare_choose_menu(recording_key: string, x: number, y: number): void {
  choose_menu = { recording_key, x, y };
}

export function close_compare_choose_menu(): void {
  choose_menu = null;
}

export function read_compare_choose_menu(): { recording_key: string } | null {
  return choose_menu;
}

/** "N new attempts, show them", or coming back to home: take the newest rows (§3.39). */
export function take_newest_home_rows(): void {
  if (newest_slice) {
    rows_taken = newest_slice;
  }
}

/* ---------- small pieces ---------- */

/** Start times are shown on the viewer's clock, hours and minutes (§3.23 "14:27"). */
function clock_words(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) {
    return "";
  }
  return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
}

function outcome_class(tile: HomeTileForPage): string {
  if (tile.whether_running) {
    return "is-running";
  }
  const word = tile.outcome_word;
  if (word === "error") {
    return "is-error";
  }
  if (word === "stopped") {
    return "is-stopped";
  }
  if (word === "ending not known") {
    return "is-ending-not-known";
  }
  if (word === "no ending record" || word === "no_ending_record") {
    return "is-no-ending-record";
  }
  return "is-finished";
}

function outcome_word_html(tile: HomeTileForPage): string {
  if (tile.whether_running) {
    return `<span class="state-word">running</span>`;
  }
  const word = tile.outcome_word;
  if (!word) {
    return "";
  }
  return `<span class="state-word is-outlined">${escape_html(word === "no_ending_record" ? "no ending record" : word)}</span>`;
}

/** On an alarm's own kept run: which story attempt it is the alarm run of (screen §3). */
function alarm_run_marker_html(tile: HomeTileForPage): string {
  if (tile.alarm_run_of_attempt_number === null) {
    return "";
  }
  return `<p class="tile-alarm-run">alarm run of attempt ${tile.alarm_run_of_attempt_number}</p>`;
}

/** The tiny picture, drawn by the program (§3.25; try_13_home_shared tiny_picture_svg). */
function tiny_picture_html(picture: HomeTinyPicture | null): string {
  if (!picture) {
    return `<svg class="tiny-picture" viewBox="0 0 60 46" preserveAspectRatio="xMinYMin meet" aria-hidden="true"></svg>`;
  }
  const lines = picture.line_paths.map((d) => `<path d="${d}" />`).join("");
  const boxes = picture.boxes
    .map(
      (box) =>
        `<rect x="${box.x}" y="${box.y}" width="${picture.box_width}" height="${picture.box_height}" rx="1.5" class="${box.whether_failed ? "is-failed" : ""}" />`,
    )
    .join("");
  const input = picture.input_dot;
  const output = picture.output_dot;
  const dots =
    `<circle cx="${input.cx}" cy="${input.cy}" r="${input.r}" class="dot-in" /><path d="${input.line_d}" class="io-line" />` +
    (output
      ? `<circle cx="${output.cx}" cy="${output.cy}" r="${output.r}" class="dot-out" /><path d="${output.line_d}" class="io-line" />`
      : "");
  return `<svg class="tiny-picture" viewBox="0 0 ${picture.view_box_width} ${picture.view_box_height}" preserveAspectRatio="xMinYMin meet" aria-hidden="true"><g class="tiny-lines">${lines}</g>${dots}<g class="tiny-boxes">${boxes}</g></svg>`;
}

function choice_mark_html(recording_key: string): string {
  const s = get_whiteboard_client_session();
  if (s.which_screen_is_visible !== "compare_choosing") {
    return "";
  }
  const order = s.compare_choosing_picked_keys.indexOf(recording_key);
  return `<span class="choice-mark">${order >= 0 ? order + 1 : ""}</span>`;
}

function tile_classes(tile: HomeTileForPage, size: "latest-tile" | "small-tile"): string {
  const s = get_whiteboard_client_session();
  const chosen =
    s.which_screen_is_visible === "compare_choosing" && s.compare_choosing_picked_keys.includes(tile.recording_key);
  return `attempt-tile ${size} ${outcome_class(tile)}${chosen ? " is-chosen" : ""}`;
}

function latest_tile_html(tile: HomeTileForPage): string {
  const key = escape_html(tile.recording_key);
  const facts = `${clock_words(tile.started_at)} · ${tile.facts_after_time_words}`;
  return `<div class="${tile_classes(tile, "latest-tile")}" data-key="tile-${key}" data-home-act="open-attempt" data-recording-key="${key}">${choice_mark_html(tile.recording_key)}${tiny_picture_html(tile.tiny_picture)}
    <p class="tile-head"><span class="tile-number">attempt ${tile.attempt_number_for_thing}</span> ${outcome_word_html(tile)}${tile.whether_note_exists ? `<span class="note-mark">✎ note</span>` : ""}</p>
    <p class="tile-facts">${escape_html(facts)}</p>${tile.how_started_words ? `<p class="tile-how">${escape_html(tile.how_started_words)}</p>` : ""}${alarm_run_marker_html(tile)}</div>`;
}

function small_tile_html(tile: HomeTileForPage): string {
  const key = escape_html(tile.recording_key);
  return `<div class="${tile_classes(tile, "small-tile")}" data-key="tile-${key}" data-home-act="open-attempt" data-recording-key="${key}">${choice_mark_html(tile.recording_key)}${tiny_picture_html(tile.tiny_picture)}
    <p class="tile-head"><span class="tile-number">attempt ${tile.attempt_number_for_thing}</span> ${outcome_word_html(tile)}</p>
    <p class="tile-facts">${escape_html(clock_words(tile.started_at))}</p>${alarm_run_marker_html(tile)}</div>`;
}

function row_html(row: HomeRowForPage, choosing: boolean): string {
  const name = escape_html(row.thing_name);
  const later = row.later_pointer
    ? `<button class="pointer-tile" type="button" data-home-act="go-day" data-day-key="${escape_html(row.later_pointer.calendar_day_key)}"><strong>◂ later attempt</strong>attempt ${row.later_pointer.attempt_number_for_thing}<span>${escape_html(row.later_pointer.day_words)}</span></button>`
    : "";
  let older = row.small_tiles.map(small_tile_html).join("");
  if (row.gathered_tile) {
    older += `<div class="pointer-tile is-older"><strong>${row.gathered_tile.count} older</strong><span class="mono">${escape_html(clock_words(row.gathered_tile.oldest_started_at))} to ${escape_html(clock_words(row.gathered_tile.newest_started_at))}</span></div>`;
  }
  if (row.whether_first_attempt_is_on_shown_day) {
    older += `<div class="pointer-tile is-an-end"><strong>nothing earlier</strong>attempt 1 was the first</div>`;
  } else if (row.earlier_pointer) {
    older += `<button class="pointer-tile" type="button" data-home-act="go-day" data-day-key="${escape_html(row.earlier_pointer.calendar_day_key)}"><strong>earlier ▸</strong>attempt ${row.earlier_pointer.attempt_number_for_thing}<span>${escape_html(row.earlier_pointer.day_words)}</span></button>`;
  }
  const kind = row.thing_kind === "story" ? "story" : row.thing_kind === "test" ? "test" : "file";
  const run_again = row.whether_run_again_shown
    ? `<button class="run-again${choosing ? " is-faint" : ""}" type="button" data-home-act="run-again" data-thing-name="${name}">Run again</button>`
    : "";
  return `<section class="thing-row${later ? " has-later" : ""}" data-key="row-${name}">
    <div class="thing-left"><p class="thing-kind">${kind}</p><p class="thing-name">${name}</p>${row.plain_words ? `<p class="thing-words">${escape_html(row.plain_words)}</p>` : ""}
      <p class="row-foot">${run_again}<span class="thing-count">${escape_html(row.count_words)}</span></p></div>
    <div class="newer-end">${later}${row.latest_tile ? latest_tile_html(row.latest_tile) : ""}</div>
    <div class="older-tiles">${older}</div></section>`;
}

/* ---------- the line above the rows, and the calendar (§3.1–16; try_16 option 3a) ---------- */

function day_line_html(slice: HomeScreenSlice): string {
  const s = get_whiteboard_client_session();
  const choices = slice.filter_choices
    .map(
      (choice) =>
        `<button class="row-choice${choice.whether_on ? " is-on" : ""}" type="button" data-home-act="filter" data-filter-key="${choice.filter_key}">${escape_html(choice.words)}</button>`,
    )
    .join(`<span class="row-choice-dot">·</span>`);
  // Not today: the plain date, underlined; clicking it goes back to today (piece 8 day-title lock).
  const day = slice.whether_shown_day_is_today
    ? `<span class="day-shown">${escape_html(slice.day_words)}</span>`
    : `<button class="day-shown-to-today" type="button" data-home-act="go-day" data-day-key="${escape_html(slice.today_day_key)}" title="Back to today">${escape_html(slice.day_words)}</button>`;
  const open = s.home_day_line.whether_calendar_panel_is_open;
  const next = slice.next_day_key
    ? `<button class="day-step" type="button" data-home-act="go-day" data-day-key="${escape_html(slice.next_day_key)}">›</button>`
    : `<span class="day-step is-off">›</span>`;
  return `<div class="day-line" data-key="day-line"><span class="row-choices">${choices}</span>
    <button class="day-step" type="button" data-home-act="go-day" data-day-key="${escape_html(slice.previous_day_key)}">‹</button>${day}${next}
    <button class="calendar-button${open ? " is-open" : ""}" type="button" data-home-act="calendar">calendar ▾</button>
    ${open ? `<div class="calendar-layer">${calendar_html(slice)}</div>` : ""}</div>`;
}

function calendar_html(slice: HomeScreenSlice): string {
  const cal = slice.calendar;
  let cells = cal.weekday_words.map((word) => `<span class="weekday">${word}</span>`).join("");
  for (const cell of cal.cells) {
    const classes = ["day"];
    // Lock A: the has-runs look only when the day had runs; past and today can be picked at 0 runs.
    if (cell.run_count > 0) {
      classes.push("has-runs");
    } else if (!cell.whether_other_month) {
      classes.push("is-empty");
    }
    if (cell.whether_other_month) {
      classes.push("is-other-month");
    }
    if (cell.whether_shown) {
      classes.push("is-shown");
    }
    if (cell.whether_today) {
      classes.push("is-today");
    }
    let small = cell.run_count > 0 ? `${cell.run_count} run${cell.run_count === 1 ? "" : "s"}` : "";
    if (cell.whether_today) {
      small += small ? " · today" : "today";
    }
    const inner = `${cell.day_number}<small>${small}</small>`;
    cells += cell.whether_pickable
      ? `<button class="${classes.join(" ")}" type="button" data-home-act="go-day" data-day-key="${cell.calendar_day_key}">${inner}</button>`
      : `<span class="${classes.join(" ")}">${inner}</span>`;
  }
  const previous = `<button class="day-step" type="button" data-home-act="month" data-month-key="${cal.previous_month_key}">‹</button>`;
  const next = cal.next_month_key
    ? `<button class="day-step" type="button" data-home-act="month" data-month-key="${cal.next_month_key}">›</button>`
    : `<span class="day-step is-off">›</span>`;
  return `<div class="calendar"><p class="calendar-month">${previous} ${escape_html(cal.month_words)} ${next}</p>
    <div class="calendar-grid">${cells}</div>
    <p class="calendar-key">${escape_html(cal.key_words)}</p></div>`;
}

/* ---------- the whole home screen ---------- */

/** How many attempts the newest slice holds that the rows as taken do not show (§3.39).
    Attempts on a day are never taken away, so each row's new attempts are its count now less its
    count when taken. Counting tiles by key would count an attempt that only slid from the small
    tiles into the gathered tile as new. */
function count_new_attempts(): number {
  if (!rows_taken || !newest_slice) {
    return 0;
  }
  const attempts_in_row = (row: HomeRowForPage | undefined) =>
    row ? (row.latest_tile ? 1 : 0) + row.small_tiles.length + (row.gathered_tile?.count ?? 0) : 0;
  let count = 0;
  for (const row of newest_slice.rows) {
    const taken = rows_taken.rows.find((r) => r.thing_name === row.thing_name);
    count += Math.max(0, attempts_in_row(row) - attempts_in_row(taken));
  }
  return count;
}

/** The rows as taken, with every tile already shown brought up to date from the newest slice (§3.26). */
function rows_with_grown_tiles(): HomeRowForPage[] {
  if (!rows_taken) {
    return [];
  }
  const newest = new Map<string, HomeTileForPage>();
  for (const row of newest_slice?.rows ?? []) {
    for (const tile of [row.latest_tile, ...row.small_tiles]) {
      if (tile) {
        newest.set(tile.recording_key, tile);
      }
    }
  }
  const grow = (tile: HomeTileForPage | null) => (tile ? newest.get(tile.recording_key) ?? tile : null);
  return rows_taken.rows.map((row) => ({
    ...row,
    latest_tile: grow(row.latest_tile),
    small_tiles: row.small_tiles.map((tile) => grow(tile) ?? tile),
  }));
}

export function home_screen_html(): string {
  const s = get_whiteboard_client_session();
  const slice = newest_slice;
  if (!slice || !rows_taken) {
    return "";
  }
  const choosing = s.which_screen_is_visible === "compare_choosing";
  const fresh = count_new_attempts();
  let html = day_line_html(slice);
  html += `<div class="new-attempts-line" data-key="new-attempts"${fresh > 0 ? "" : " hidden"}><button type="button" class="quiet-link" data-home-act="show-new">${fresh} new attempt${fresh === 1 ? "" : "s"}, show them</button></div>`;
  let rows = "";
  if (rows_taken.nothing_ran_words) {
    rows += `<p class="nothing-ran">${escape_html(rows_taken.nothing_ran_words)}</p>`;
  }
  rows += rows_with_grown_tiles()
    .map((row) => row_html(row, choosing))
    .join("");
  html += `<div class="rows-scroll" data-key="rows">${rows}</div>`;
  if (choosing) {
    const count = s.compare_choosing_picked_keys.length;
    html += `<p class="choosing-flag" data-key="choosing-flag">Choosing attempts to compare</p>
      <div class="choosing-bar" data-key="choosing-bar"><strong>${count} attempt${count === 1 ? "" : "s"} selected</strong>
        <button class="small-button${count >= 2 ? "" : " is-off"}" type="button" data-home-act="compare"${count >= 2 ? "" : " disabled"}>Compare</button>
        <button class="small-button" type="button" data-home-act="cancel-choosing">Cancel</button>
        <span>Click an attempt to select it. Esc also cancels.</span></div>`;
  }
  if (choose_menu) {
    html += `<div class="choose-menu" data-key="choose-menu" style="left:${choose_menu.x}px;top:${choose_menu.y}px"><button type="button" data-home-act="start-choosing" data-recording-key="${escape_html(choose_menu.recording_key)}">Compare with others…</button></div>`;
  }
  return html;
}

export function render_home_rows_from_tick_payload(doc: MinimalDocument, slice: HomeScreenSlice | null): void {
  const s = get_whiteboard_client_session();
  if (slice) {
    // A slice made for another day or filter (an answer still in flight after a click) is ignored.
    const line = s.home_day_line;
    const matches =
      slice.shown_day_key === line.calendar_day_key_being_shown &&
      slice.filter_choices.some((c) => c.whether_on && c.filter_key === line.which_home_row_filter_is_on);
    if (matches) {
      newest_slice = slice;
      if (!s.whether_home_rows_are_frozen || !rows_taken) {
        rows_taken = slice;
        s.whether_home_rows_are_frozen = true;
      }
    }
  }
  const mount = doc.getElementById("whiteboard-home");
  if (!mount) {
    return;
  }
  const choosing = s.which_screen_is_visible === "compare_choosing";
  mount.className = `screen-region${choosing ? " is-choosing-attempts" : ""}`;
  patch_whiteboard_region_in_place_from_html(mount, home_screen_html());
}
