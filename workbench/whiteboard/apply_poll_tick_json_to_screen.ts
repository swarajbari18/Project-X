import type {
  BarScreenSlice,
  CompareFlipScreenSlice,
  HomeScreenSlice,
  RunMapLayoutSlice,
  RunStripScreenSlice,
} from "../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import type { WhiteboardProfileFlagsForPage } from "../workbench_program/expose_active_workbench_profile_to_page";
import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";
import {
  remember_tab_to_bring_into_the_opened_group,
  render_top_bar_from_tick_payload,
  the_opened_group_has_finished_bringing_the_remembered_tab,
} from "./render_top_bar_from_tick_payload";
import { render_home_rows_from_tick_payload } from "./render_home_rows_from_tick_payload";
import { read_run_strip_action_fetch, render_run_strip_from_tick_payload } from "./render_run_strip_from_tick_payload";
import { paint_map_into_host, type MapPaintContents } from "./paint_run_map_from_layout_payload";
import { render_compare_flip_from_tick_payload } from "./render_compare_flip_from_tick_payload";
import { render_simulation_controls_from_profile_flags } from "./render_simulation_controls_from_profile_flags";
import {
  add_striped_tab_for_new_temporary_run_without_switching_screen,
  get_whiteboard_client_session,
  remember_scratch_discovery_numbers_of_the_applied_answer,
  remember_scratch_keys_whose_lines_are_gone,
  remember_stored_value_marks_the_page_does_not_hold,
  remember_that_the_answer_for_the_asks_held_no_whole_text,
  remember_the_inside_lines_the_page_received,
  remember_value_pieces_the_page_now_holds,
  replace_run_tab_with_new_attempt_on_whiteboard_session,
  set_the_call_whose_inside_is_open_in_tab,
  set_walk_step,
  set_walk_totals,
  stored_value_text_held_by_the_page,
  update_poll_cursor_after_draw,
} from "./hold_open_tabs_and_poll_cursor_state";
import { show_or_hide_whiteboard_screen_regions } from "./show_or_hide_whiteboard_screen_regions";
import { post_run_with_edited_input_to_workbench_program } from "./handle_notes_and_run_again_actions";
import { request_immediate_whiteboard_poll_tick } from "./request_immediate_whiteboard_poll_tick";

/**
 * Fan out the tick's slices to the painters; update N and the dedupe sets after a draw.
 * Does not work out layout from raw lines (WB20): the map's positions, steps and words come
 * from the program. The last tick is kept so a click can repaint at once, before the next poll.
 */

export type PollTickJsonForScreen = {
  reachability?: { reachability_message_for_page?: string };
  /** The log service's temporary memory is full (WR11): new lines are refused, and the page says so. */
  whether_temporary_memory_is_full?: boolean;
  /** How many lines of the run being looked at were never saved (DL39): the page composes the words. */
  how_many_lines_of_the_run_were_not_saved?: number;
  per_tab_new_watch_lines?: Record<
    string,
    {
      new_dev_log_lines?: Array<Record<string, unknown> & { program?: string; number?: number }>;
      highest_display_line_number_in_batch?: number;
    }
  >;
  value_pieces_for_page?: Array<{ program: string; value_number: number; piece: number; pieces: number; text: string }>;
  bar_screen_slice?: BarScreenSlice;
  home_screen_slice?: HomeScreenSlice;
  run_strip_screen_slice?: RunStripScreenSlice;
  run_map_layout_slice?: RunMapLayoutSlice;
  compare_flip_screen_slice?: CompareFlipScreenSlice;
  profile_flags_slice?: WhiteboardProfileFlagsForPage;
  new_ephemeral_watch_keys_to_open_tabs_for?: string[];
  poll_generation_for_scratch_discovery?: number;
  dev_log_service_start_id?: string;
};

let last_run_strip: RunStripScreenSlice | null = null;
let last_run_map: RunMapLayoutSlice | null = null;
let last_reachability = "";
/** DL39's words for the run being looked at, composed from the count; empty when none are missing. */
let last_missing_lines_words = "";
/** WR11's words when the log service's temporary memory is full; empty when it is not. */
let last_temporary_memory_is_full_words = "";
let last_close_did_not_finish_words = "";

const STORED_VALUE_MARK_IN_TEXT = /\{"\$stored_value":(\d+)\}/g;

type AskMark = { program: string; value_number: number };

/**
 * Walks one drawn value under its program and remembers every mark it finds. A value number
 * counts within one program, so the program travels with each mark (DL36). A mark inside a text
 * the page holds is asked for the same way, so a held text is walked too, once per value.
 */
function marks_inside_a_drawn_value(
  value: unknown,
  program: string,
  found: AskMark[],
  followed: Set<string>,
): void {
  const remember = (value_number: number) => {
    if (value_number > 0 && !found.some((mark) => mark.program === program && mark.value_number === value_number)) {
      found.push({ program, value_number });
    }
  };
  const look = (one: unknown): void => {
    if (typeof one === "string") {
      for (const match of one.matchAll(STORED_VALUE_MARK_IN_TEXT)) {
        const value_number = Number(match[1]);
        remember(value_number);
        const key = `${program}\u0000${value_number}`;
        if (!followed.has(key)) {
          followed.add(key);
          const held = stored_value_text_held_by_the_page(program, value_number);
          if (held !== undefined) {
            look(held);
          }
        }
      }
      return;
    }
    if (!one || typeof one !== "object") {
      return;
    }
    if (Array.isArray(one)) {
      for (const item of one) {
        look(item);
      }
      return;
    }
    const record = one as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length === 1 && keys[0] === "$stored_value" && typeof record.$stored_value === "number") {
      remember(record.$stored_value);
      return;
    }
    for (const item of Object.values(record)) {
      look(item);
    }
  };
  look(value);
}

/**
 * Every mark the page draws: in the map it paints and in the new lines. The map is built from
 * the whole record, so a mark whose line stands at or below the poll cursor N is asked for too
 * (RS4): the poll's N limits only the new lines, never what is drawn.
 */
export function stored_value_marks_the_page_draws(tick: PollTickJsonForScreen): AskMark[] {
  const found: AskMark[] = [];
  const followed = new Set<string>();
  const map = tick.run_map_layout_slice;
  if (map) {
    for (const box of map.layout.boxes) {
      for (const line of box.moments) {
        marks_inside_a_drawn_value(line.text, box.program, found, followed);
      }
      if (box.ending) {
        marks_inside_a_drawn_value(
          box.ending.kind === "never_came_out" ? "" : box.ending.text,
          box.ending.program,
          found,
          followed,
        );
      }
      for (const block of box.card_blocks) {
        marks_inside_a_drawn_value(block.text, box.program, found, followed);
      }
    }
    const io = map.layout.input_and_output;
    if (io) {
      marks_inside_a_drawn_value(io.input_whole_text, io.program, found, followed);
      marks_inside_a_drawn_value(io.output_whole_text, io.program, found, followed);
    }
    for (const line of map.lines_inside_the_call_whose_inside_is_open ?? []) {
      marks_inside_a_drawn_value(line.data ?? line.payload ?? {}, String(line.program ?? ""), found, followed);
    }
  }
  return found;
}

/** The marks under the new lines of this tick, each with its line's program. */
function stored_value_marks_found_in_lines(
  lines: ReadonlyArray<Record<string, unknown>>,
): AskMark[] {
  const found: AskMark[] = [];
  const followed = new Set<string>();
  for (const line of lines) {
    marks_inside_a_drawn_value(line.data ?? line.payload ?? {}, String(line.program ?? ""), found, followed);
  }
  return found;
}

export function remember_that_scratch_close_did_not_finish(): void {
  last_close_did_not_finish_words = "The close did not finish.";
}

export function clear_scratch_close_did_not_finish_words(): void {
  last_close_did_not_finish_words = "";
}

export function read_scratch_close_did_not_finish_words(): string {
  return last_close_did_not_finish_words;
}

export function read_last_run_slices(): { strip: RunStripScreenSlice | null; map: RunMapLayoutSlice | null } {
  return { strip: last_run_strip, map: last_run_map };
}

/** What the map painter is given for the run page: the program's map and strip, and where the walk is. */
export function build_map_paint_contents_for_the_run_page(strip: RunStripScreenSlice, map: RunMapLayoutSlice): MapPaintContents {
  const s = get_whiteboard_client_session();
  return {
    identity: map.recording_key,
    layout: map.layout,
    whether_live: map.whether_run_is_live,
    step_index: s.walk_step_index,
    whether_at_rest: s.whether_walk_is_at_rest,
    compare_boxes: null,
    compare_io: null,
    attempt_number: strip.attempt_number_for_thing,
    thing_name: strip.thing_name,
    next_attempt_number: strip.next_attempt_number_for_thing,
    whether_temporary_run: map.whether_temporary_run === true,
  };
}

function paint_run_page(doc: MinimalDocument): void {
  const s = get_whiteboard_client_session();
  const strip = last_run_strip;
  const map = last_run_map;
  const on_this_tab = strip && strip.recording_key === s.current_tab_key;
  if (s.which_screen_is_visible !== "run_tab" || !on_this_tab || !map) {
    return;
  }
  const steps = map.layout.steps;
  set_walk_totals(steps.length);
  const step_words = steps[s.walk_step_index]?.words ?? "";
  render_run_strip_from_tick_payload(doc, strip, step_words);
  const contents = build_map_paint_contents_for_the_run_page(strip, map);
  paint_map_into_host("run", doc.getElementById("whiteboard-map"), contents, {
    go_to_step(index) {
      set_walk_step(index);
      paint_run_page(doc);
    },
    open_or_close_the_inside_of_a_call(box_id) {
      set_the_call_whose_inside_is_open_in_tab(s.current_tab_key, box_id);
    },
    run_with_edited_input(edited_input) {
      const fetch_impl = read_run_strip_action_fetch();
      if (!fetch_impl) {
        return;
      }
      void post_run_with_edited_input_to_workbench_program(strip.thing_name, edited_input, fetch_impl).then(async (response) => {
        if (!response.ok) {
          return;
        }
        const started = (await response.json()) as { recording_key?: string };
        if (started.recording_key) {
          replace_run_tab_with_new_attempt_on_whiteboard_session(strip.recording_key, started.recording_key);
          request_immediate_whiteboard_poll_tick(doc, fetch_impl);
        }
      });
    },
  });
}

/** Repaint every region from what the page already holds (after a click, before the next poll). */
export function repaint_whiteboard_from_last_tick(doc: MinimalDocument): void {
  show_or_hide_whiteboard_screen_regions(doc);
  const reach = doc.getElementById("whiteboard-reachability");
  if (reach) {
    /* The memory-full and missing-lines words are remembered beside the reachability message,
       so a repaint keeps them; they are drawn after any reachability message, all read together. */
    reach.textContent = [
      last_close_did_not_finish_words || last_reachability,
      last_temporary_memory_is_full_words,
      last_missing_lines_words,
    ]
      .filter((words) => words)
      .join(" ");
  }
  render_top_bar_from_tick_payload(doc, null);
  const s = get_whiteboard_client_session();
  if (s.which_screen_is_visible === "home" || s.which_screen_is_visible === "compare_choosing") {
    render_home_rows_from_tick_payload(doc, null);
  }
  paint_run_page(doc);
  render_compare_flip_from_tick_payload(doc, null);
}

export function apply_poll_tick_json_to_screen(doc: MinimalDocument, tick: PollTickJsonForScreen): void {
  /* A poll that reached the workbench program replaces a close-fail notice, so a later
     reachability line (log service down, or runs kept out of reach) can be read. */
  last_close_did_not_finish_words = "";
  last_reachability = tick.reachability?.reachability_message_for_page ?? "";
  /* WR11 (screen §3.41 item 41): when temporary memory is full, new lines are refused and the
     page says memory is full. The service's own answer decides it; the page only words it. */
  last_temporary_memory_is_full_words =
    tick.whether_temporary_memory_is_full === true
      ? "Temporary memory is full, so new lines are refused."
      : "";
  /* DL39: the count is the run store's, over the whole run; the page composes its one sentence
     and never draws it for 0 or a missing count. */
  const how_many_lines_were_not_saved = Number(
    tick.how_many_lines_of_the_run_were_not_saved ?? 0,
  );
  last_missing_lines_words =
    Number.isFinite(how_many_lines_were_not_saved) && how_many_lines_were_not_saved > 0
      ? `${how_many_lines_were_not_saved} lines of this run were not saved`
      : "";
  /* Temporary runs the program found: each gets a striped tab in the bar, and the screen stays
     where it is. This runs before the bar is painted, so the new tab is in this very paint. */
  let newest_added_scratch_key: string | undefined;
  for (const key of tick.new_ephemeral_watch_keys_to_open_tabs_for ?? []) {
    if (add_striped_tab_for_new_temporary_run_without_switching_screen(key)) {
      newest_added_scratch_key = key;
    }
  }
  if (newest_added_scratch_key) {
    remember_tab_to_bring_into_the_opened_group(newest_added_scratch_key);
  }
  if (tick.profile_flags_slice) {
    render_simulation_controls_from_profile_flags(doc, tick.profile_flags_slice);
  }
  if (tick.bar_screen_slice) {
    render_top_bar_from_tick_payload(doc, tick.bar_screen_slice);
  }
  if (tick.home_screen_slice) {
    render_home_rows_from_tick_payload(doc, tick.home_screen_slice);
  }
  if (tick.run_strip_screen_slice && tick.run_map_layout_slice) {
    last_run_strip = tick.run_strip_screen_slice;
    last_run_map = tick.run_map_layout_slice;
    if (tick.run_map_layout_slice.lines_inside_the_call_whose_inside_is_open) {
      remember_the_inside_lines_the_page_received(
        tick.run_map_layout_slice.recording_key,
        tick.run_map_layout_slice.lines_inside_the_call_whose_inside_is_open.map((line) =>
          Number(line.display_line_number ?? 0),
        ),
      );
    }
    const gone = new Set(get_whiteboard_client_session().ephemeral_watch_keys_whose_lines_are_gone);
    if (tick.run_strip_screen_slice.whether_temporary_run_lines_are_gone) {
      gone.add(tick.run_strip_screen_slice.recording_key);
    } else {
      gone.delete(tick.run_strip_screen_slice.recording_key);
    }
    remember_scratch_keys_whose_lines_are_gone([...gone]);
  }
  if (tick.compare_flip_screen_slice) {
    render_compare_flip_from_tick_payload(doc, tick.compare_flip_screen_slice);
  }
  /* The text pieces come before the paint: the box and the card show the text on the very tick
     that carries it. */
  if (Array.isArray(tick.value_pieces_for_page) && tick.value_pieces_for_page.length > 0) {
    remember_value_pieces_the_page_now_holds(tick.value_pieces_for_page);
  }
  /* Every ask this answer left without a whole text was answered with none: the box and the
     card say the text was not saved (Stored values). */
  remember_that_the_answer_for_the_asks_held_no_whole_text();
  repaint_whiteboard_from_last_tick(doc);

  for (const [watch_key, batch] of Object.entries(tick.per_tab_new_watch_lines ?? {})) {
    const identities = (batch.new_dev_log_lines ?? []).map((row) => ({
      program: String(row.program ?? ""),
      number: Number(row.number ?? 0),
    }));
    if (batch.highest_display_line_number_in_batch != null) {
      update_poll_cursor_after_draw(watch_key, batch.highest_display_line_number_in_batch, identities);
    }
    remember_stored_value_marks_the_page_does_not_hold(
      stored_value_marks_found_in_lines(batch.new_dev_log_lines ?? []),
    );
  }
  /* Every mark the page draws is asked for next poll, wherever its line stands. */
  remember_stored_value_marks_the_page_does_not_hold(stored_value_marks_the_page_draws(tick));
  /* The numbers move forward only now that this answer has been applied. */
  if (typeof tick.poll_generation_for_scratch_discovery === "number" && typeof tick.dev_log_service_start_id === "string") {
    remember_scratch_discovery_numbers_of_the_applied_answer(tick.poll_generation_for_scratch_discovery, tick.dev_log_service_start_id);
  }
  /* Both paints of this poll are done. The new scratch tab can leave the group's hold. */
  the_opened_group_has_finished_bringing_the_remembered_tab();
}
