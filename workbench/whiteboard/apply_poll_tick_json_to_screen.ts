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
  replace_run_tab_with_new_attempt_on_whiteboard_session,
  set_walk_step,
  set_walk_totals,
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
  per_tab_new_watch_lines?: Record<
    string,
    {
      new_dev_log_lines?: Array<{ logical_line_id: string; fragment_index: number }>;
      highest_display_line_number_in_batch?: number;
    }
  >;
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
let last_close_did_not_finish_words = "";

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
    reach.textContent = last_close_did_not_finish_words || last_reachability;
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
  repaint_whiteboard_from_last_tick(doc);

  for (const [watch_key, batch] of Object.entries(tick.per_tab_new_watch_lines ?? {})) {
    const pairs = (batch.new_dev_log_lines ?? []).map((row) => ({
      logical_line_id: row.logical_line_id,
      fragment_index: row.fragment_index,
    }));
    if (batch.highest_display_line_number_in_batch != null) {
      update_poll_cursor_after_draw(watch_key, batch.highest_display_line_number_in_batch, pairs);
    }
  }
  /* The numbers move forward only now that this answer has been applied. */
  if (typeof tick.poll_generation_for_scratch_discovery === "number" && typeof tick.dev_log_service_start_id === "string") {
    remember_scratch_discovery_numbers_of_the_applied_answer(tick.poll_generation_for_scratch_discovery, tick.dev_log_service_start_id);
  }
  /* Both paints of this poll are done. The new scratch tab can leave the group's hold. */
  the_opened_group_has_finished_bringing_the_remembered_tab();
}
