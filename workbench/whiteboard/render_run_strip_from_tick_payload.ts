import type { RunStripScreenSlice } from "../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";
import { get_whiteboard_client_session } from "./hold_open_tabs_and_poll_cursor_state";
import { escape_html, patch_whiteboard_region_in_place_from_html } from "./patch_whiteboard_region_in_place_from_html";

/**
 * Paint the strip under the bar on a run tab (screen §6.1–6, §10.3–4; try_06 strip + try_10 walk).
 * Left to right: the state word, the thing and its name, ◂ attempt N ▸, the walk controls inside
 * one outline (finished runs), or "last record … ago" (running), then Notes and Compare with….
 * The words come from the program; this file only lays them out and names each button's action.
 */

export type ActionFetchForStrip = (input: string, init?: RequestInit) => Promise<Response>;

let strip_fetch: ActionFetchForStrip | null = null;

/** Boot hands the page's fetch to the strip (notes load and save go through the workbench program, ST5). */
export function set_run_strip_action_fetch_for_whiteboard(fetch_impl: ActionFetchForStrip): void {
  strip_fetch = fetch_impl;
}

export function read_run_strip_action_fetch(): ActionFetchForStrip | null {
  return strip_fetch;
}

function state_word_html(word: string): string {
  if (word === "running") {
    return `<span class="state-word">running</span>`;
  }
  if (word === "finished") {
    return `<span class="state-word is-finished">finished</span>`;
  }
  return `<span class="state-word is-outlined">${escape_html(word)}</span>`;
}

export function run_strip_html(slice: RunStripScreenSlice, step_words: string): string {
  const s = get_whiteboard_client_session();
  const live = slice.state_word === "running";
  const total = slice.total_walk_step_count;
  const step = Math.min(s.walk_step_index, Math.max(0, total - 1));
  const first = step <= 0;
  const last = step >= total - 1;
  const prev_attempt = slice.previous_attempt_recording_key;
  const next_attempt = slice.next_attempt_recording_key;
  let html = state_word_html(slice.state_word);
  if (slice.error_message) {
    html += `<span class="strip-error mono">${escape_html(slice.error_message)}</span>`;
  }
  html += `<span class="strip-thing"><strong>${escape_html(slice.thing_kind_words)}</strong> <span class="mono">${escape_html(slice.thing_name)}</span>${
    slice.plain_words ? ` — ${escape_html(slice.plain_words)}` : ""
  }</span>`;
  html += `<span class="attempt-steps"><button class="small-button${prev_attempt ? "" : " is-off"}" type="button" data-strip-act="previous-attempt"${prev_attempt ? "" : " disabled"}>◂</button> attempt ${slice.attempt_number_for_thing} <button class="small-button${next_attempt ? "" : " is-off"}" type="button" data-strip-act="next-attempt"${next_attempt ? "" : " disabled"}>▸</button></span>`;
  if (!live && total > 0) {
    html += `<span class="walk"><button class="small-button${first ? " is-off" : ""}" type="button" data-strip-act="walk-previous">◂ previous</button><span class="step-counter" id="whiteboard-walk-step">step ${step + 1} of ${total}</span><button class="small-button${last ? " is-off" : ""}" type="button" data-strip-act="walk-next">next ▸</button><button class="small-button${last ? " is-off" : ""}" type="button" data-strip-act="walk-to-end">to the end ▸▸</button></span><span class="step-says">${escape_html(step_words)}</span>`;
  }
  if (live && slice.last_record_words) {
    html += `<span class="last-record">${escape_html(slice.last_record_words)}</span>`;
  }
  html += `<span class="strip-right"><button class="small-button" type="button" data-strip-act="notes">Notes</button><button class="small-button" type="button" data-strip-act="compare-with">Compare with…</button></span>`;
  return html;
}

export function render_run_strip_from_tick_payload(
  doc: MinimalDocument,
  slice: RunStripScreenSlice | null,
  step_words = "",
): void {
  const mount = doc.getElementById("whiteboard-run-strip");
  if (!mount) {
    return;
  }
  if (!slice) {
    mount.innerHTML = "";
    return;
  }
  patch_whiteboard_region_in_place_from_html(mount, run_strip_html(slice, step_words));
}
