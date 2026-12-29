import type { RunStripScreenSlice } from "../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";
import { get_whiteboard_client_session } from "./hold_open_tabs_and_poll_cursor_state";
import { escape_html, patch_whiteboard_region_in_place_from_html } from "./patch_whiteboard_region_in_place_from_html";

/**
 * Paint the strip under the bar on a run tab (screen §6.1–6, §10.3–4; try_06 strip + try_10 walk).
 * Left to right: the state word, the thing and its name, ◂ attempt N ▸, the walk controls inside
 * one outline (finished runs), or "last record … ago" (running), then, on a running run, Stop
 * (which reads "Stopping…" until its answer), then Notes and Compare with….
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

/**
 * The recording keys whose Stop answer the page is still waiting for. While one is waited for,
 * its strip's Stop button reads "Stopping…" and cannot be pressed (WR12, screen §6.1 item 7).
 */
const recording_keys_with_a_stop_answer_still_awaited = new Set<string>();

export function whether_the_stop_answer_is_still_awaited(recording_key: string): boolean {
  return recording_keys_with_a_stop_answer_still_awaited.has(recording_key);
}

/** The route both the page and the terminal use to stop a story (WR12). */
export const WORKBENCH_STOP_STORY_RUN_PATH = "/workbench/stop_story_run";

/**
 * The page's press of the strip's Stop button (WR12, :402-408, :413): the button reads
 * "Stopping…" and cannot be pressed until the answer, and works again after it, whether the
 * stop was accepted or not. It asks the workbench program only (ST5), never the run store.
 */
export async function press_stop_for_run_on_the_strip(
  recording_key: string,
  fetch_impl: ActionFetchForStrip | undefined = strip_fetch ?? undefined,
): Promise<Response> {
  recording_keys_with_a_stop_answer_still_awaited.add(recording_key);
  try {
    if (!fetch_impl) {
      return new Response(
        "The page cannot reach the workbench program, so the run was not stopped.",
        { status: 503 },
      );
    }
    return await fetch_impl(WORKBENCH_STOP_STORY_RUN_PATH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ recording_key }),
    });
  } finally {
    recording_keys_with_a_stop_answer_still_awaited.delete(recording_key);
  }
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

/**
 * RS10, the stop table (:419): after the state word, the note of the lines that arrived after
 * the ending and were not kept, in the law's words: "stopped · 12 later lines were not kept".
 * Drawn only when the run store counted some, and one line reads "1 later line was not kept".
 */
function later_lines_note_html(count: number): string {
  if (count <= 0) {
    return "";
  }
  return `<span class="later-lines-note">· ${count} later ${count === 1 ? "line was" : "lines were"} not kept</span>`;
}

/** The walking controls of a finished run, or of a temporary run with no call open. */
function walk_controls_html(total: number, step: number, step_words: string): string {
  const first = step <= 0;
  const last = step >= total - 1;
  return `<span class="walk"><button class="small-button${first ? " is-off" : ""}" type="button" data-strip-act="walk-previous">◂ previous</button><span class="step-counter" id="whiteboard-walk-step">step ${step + 1} of ${total}</span><button class="small-button${last ? " is-off" : ""}" type="button" data-strip-act="walk-next">next ▸</button><button class="small-button${last ? " is-off" : ""}" type="button" data-strip-act="walk-to-end">to the end ▸▸</button></span><span class="step-says">${escape_html(step_words)}</span>`;
}

/**
 * The strip of a temporary run, left to right: the state word (running or finished), then "scratch",
 * then what started it in fixed-width type ("unknown trigger" when nothing says), then the walking
 * controls when no call is open, or "last record N s ago" while a call is open. A temporary run has
 * no thing, attempt, notes or compare. When the lines are gone, the strip says only that.
 */
function temporary_run_strip_html(slice: RunStripScreenSlice, step_words: string): string {
  if (slice.whether_temporary_run_lines_are_gone) {
    return `<span class="strip-thing">This temporary run's lines are gone. Close the tab.</span>`;
  }
  const s = get_whiteboard_client_session();
  const live = slice.state_word === "running";
  const total = slice.total_walk_step_count;
  const step = Math.min(s.walk_step_index, Math.max(0, total - 1));
  let html = state_word_html(live ? "running" : "finished");
  const trigger =
    slice.scratch_trigger_words ||
    get_whiteboard_client_session().scratch_trigger_words_learned_from_discovery[slice.recording_key] ||
    "unknown trigger";
  html += `<span class="strip-thing"><span class="scratch-word">scratch</span> <span class="mono">${escape_html(trigger)}</span></span>`;
  if (!live && total > 0) {
    html += walk_controls_html(total, step, step_words);
  }
  if (live && slice.last_record_words) {
    html += `<span class="last-record">${escape_html(slice.last_record_words)}</span>`;
  }
  return html;
}

export function run_strip_html(slice: RunStripScreenSlice, step_words: string): string {
  if (slice.whether_temporary_run) {
    return temporary_run_strip_html(slice, step_words);
  }
  const s = get_whiteboard_client_session();
  const live = slice.state_word === "running";
  const total = slice.total_walk_step_count;
  const step = Math.min(s.walk_step_index, Math.max(0, total - 1));
  const prev_attempt = slice.previous_attempt_recording_key;
  const next_attempt = slice.next_attempt_recording_key;
  let html = state_word_html(slice.state_word);
  html += later_lines_note_html(slice.how_many_later_lines_were_not_kept ?? 0);
  if (slice.error_message) {
    html += `<span class="strip-error mono">${escape_html(slice.error_message)}</span>`;
  }
  html += `<span class="strip-thing"><strong>${escape_html(slice.thing_kind_words)}</strong> <span class="mono">${escape_html(slice.thing_name)}</span>${
    slice.plain_words ? ` — ${escape_html(slice.plain_words)}` : ""
  }</span>`;
  /* The alarm's join (:422): on the attempt that set an alarm which rang afterwards, one line
     that opens the alarm's own kept run; on the alarm's run, which attempt set it. */
  if (slice.set_by_words) {
    html += `<span class="set-by-words">${escape_html(slice.set_by_words)}</span>`;
  }
  html += `<span class="attempt-steps"><button class="small-button${prev_attempt ? "" : " is-off"}" type="button" data-strip-act="previous-attempt"${prev_attempt ? "" : " disabled"}>◂</button> attempt ${slice.attempt_number_for_thing} <button class="small-button${next_attempt ? "" : " is-off"}" type="button" data-strip-act="next-attempt"${next_attempt ? "" : " disabled"}>▸</button></span>`;
  for (const alarm_line of slice.late_alarm_lines ?? []) {
    html += `<button class="late-alarm-line" type="button" data-strip-act="open-late-alarm" data-recording-key="${escape_html(alarm_line.alarm_recording_key)}">${escape_html(alarm_line.words)}</button>`;
  }
  if (!live && total > 0) {
    html += walk_controls_html(total, step, step_words);
  }
  if (live && slice.last_record_words) {
    html += `<span class="last-record">${escape_html(slice.last_record_words)}</span>`;
  }
  /* A running story's Stop is left of Notes (WR12, screen §6.1 item 7). A temporary run never
     has one (WR12, :420), and a run that ended has nothing to stop. */
  const whether_stopping = recording_keys_with_a_stop_answer_still_awaited.has(
    slice.recording_key,
  );
  const stop_button = live
    ? `<button class="small-button" type="button" data-strip-act="stop"${whether_stopping ? " disabled" : ""}>${whether_stopping ? "Stopping…" : "Stop"}</button>`
    : "";
  html += `<span class="strip-right">${stop_button}<button class="small-button" type="button" data-strip-act="notes">Notes</button><button class="small-button" type="button" data-strip-act="compare-with">Compare with…</button></span>`;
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
