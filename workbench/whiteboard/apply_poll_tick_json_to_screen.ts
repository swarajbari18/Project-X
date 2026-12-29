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
  set_profile_flags_on_whiteboard_session,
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
  code_of_the_card_shown?: unknown;
  code_of_the_following_card_shown?: unknown;
  compare_flip_screen_slice?: CompareFlipScreenSlice;
  profile_flags_slice?: WhiteboardProfileFlagsForPage;
  new_ephemeral_watch_keys_to_open_tabs_for?: string[];
  /** Trigger words of the newly listed temporary keys, shown on the first paint. */
  scratch_trigger_words_for_new_temporary_runs?: Record<string, string>;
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

let last_painted_reachability_words: string | null = null;

function reachability_words_now(): string {
  return [
    last_close_did_not_finish_words || last_reachability,
    last_temporary_memory_is_full_words,
    last_missing_lines_words,
  ]
    .filter((words) => words)
    .join(" ");
}

function paint_reachability_words_if_changed(doc: MinimalDocument): void {
  const words = reachability_words_now();
  if (words === last_painted_reachability_words) {
    return;
  }
  const reach = doc.getElementById("whiteboard-reachability");
  if (reach) {
    reach.textContent = words;
  }
  last_painted_reachability_words = words;
}

/** Repaint every region from what the page already holds (after a click, before the next poll). */
export function repaint_whiteboard_from_last_tick(doc: MinimalDocument): void {
  show_or_hide_whiteboard_screen_regions(doc);
  /* The memory-full and missing-lines words are remembered beside the reachability message,
     so a repaint keeps them; they are drawn after any reachability message, all read together. */
  last_painted_reachability_words = null;
  paint_reachability_words_if_changed(doc);
  render_top_bar_from_tick_payload(doc, null);
  const s = get_whiteboard_client_session();
  if (s.which_screen_is_visible === "home" || s.which_screen_is_visible === "compare_choosing") {
    render_home_rows_from_tick_payload(doc, null);
  }
  paint_run_page(doc);
  render_compare_flip_from_tick_payload(doc, null);
}

/** Repaint only the strip and map of the run page at its current step, never the bar or home. */
export function repaint_walk_step_from_last_tick(doc: MinimalDocument): void {
  paint_run_page(doc);
}

const last_repaint_signature_by_document = new WeakMap<object, string>();

function stable_value_signature(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stable_value_signature).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stable_value_signature(record[key])}`)
    .join(",")}}`;
}

function hash_text_into(hash: number, text: unknown): number {
  const value = String(text ?? "");
  let next = hash | 0;
  for (let index = 0; index < value.length; index += 1) {
    next = (Math.imul(next, 31) + value.charCodeAt(index)) | 0;
  }
  return next;
}

function map_content_digest(map: RunMapLayoutSlice | undefined): string {
  if (!map) {
    return "";
  }
  let hash = 0;
  const add = (value: unknown) => {
    hash = hash_text_into(hash, value);
    hash = hash_text_into(hash, "\u0000");
  };
  add(map.recording_key);
  add(map.whether_run_is_live);
  add(map.whether_temporary_run === true);
  add(map.layout.world_width);
  add(map.layout.world_height);
  const io = map.layout.input_and_output;
  if (io) {
    add(io.node_left);
    add(io.input_top);
    add(io.output_top);
    add(io.input_arrow_d);
    add(io.output_arrow_d);
    add(io.input_peek_text);
    add(io.output_peek_text);
    add(io.input_whole_text);
    add(io.output_whole_text);
    add(io.program);
    add(io.first_call_ended_step_index);
    add(io.output_comes_at_words);
  }
  for (const area of map.layout.areas) {
    add(area.first_box_id);
    add(area.part_name);
    add(area.kind_words);
    add(area.whether_tend);
    add(area.left);
    add(area.top);
    add(area.width);
    add(area.height);
  }
  for (const edge of map.layout.edges) {
    add(edge.from_box_id);
    add(edge.to_box_id);
    add(edge.path_d);
    add(edge.whether_crossing);
    add(edge.crossing_words);
  }
  for (const box of map.layout.boxes) {
    add(box.box_id);
    add(box.call_number);
    add(box.number_label);
    add(box.class_name);
    add(box.function_name);
    add(box.part);
    add(box.program);
    add(box.x);
    add(box.y);
    add(box.width);
    add(box.height);
    add(box.whether_crossing);
    add(box.whether_pile);
    add(box.whether_threw);
    add(box.whether_refused);
    add(box.pile_words);
    add(box.live_state);
    add(box.went_in_step_index);
    add(box.ended_step_index);
    add(box.card_full_name);
    add(box.card_where_words);
    for (const moment of box.moments) {
      add(moment.label);
      add(moment.text);
      add(moment.whether_refused);
      add(moment.shown_from_step_index);
    }
    if (box.ending) {
      add(box.ending.kind);
      add("text" in box.ending ? box.ending.text : "");
    }
    for (const block of box.card_blocks) {
      add(block.heading);
      add(block.text);
      add(block.whether_error);
      add(block.shown_from_step_index);
      for (const line of block.line_steps ?? []) {
        add(line.text);
        add(line.shown_from_step_index);
      }
    }
    if (box.card_code) {
      add(box.card_code.build);
      add(box.card_code.file);
      add(box.card_code.words);
      for (const line of box.card_code.lines ?? []) {
        add(line.line_number);
        add(line.text);
      }
      for (const band of box.card_code.bands ?? []) {
        add(band.line_number);
        add(band.words);
      }
    }
  }
  for (const step of map.layout.steps) {
    add(step.call_id);
    add(step.call_number);
    add(step.kind);
    add(step.box_id);
    add(step.words);
  }
  return String(hash >>> 0);
}

function new_lines_count_in_tick(tick: PollTickJsonForScreen): number {
  let count = 0;
  for (const batch of Object.values(tick.per_tab_new_watch_lines ?? {})) {
    count += batch.new_dev_log_lines?.length ?? 0;
  }
  return count;
}

function repaint_signature_for_tick(tick: PollTickJsonForScreen): string {
  const s = get_whiteboard_client_session();
  const map = tick.run_map_layout_slice;
  return JSON.stringify({
    screen: s.which_screen_is_visible,
    current: s.current_tab_key,
    reachability: tick.reachability?.reachability_message_for_page ?? "",
    memory_full: tick.whether_temporary_memory_is_full === true,
    missing: Number(tick.how_many_lines_of_the_run_were_not_saved ?? 0),
    bar: tick.bar_screen_slice ?? null,
    home: tick.home_screen_slice ?? null,
    strip: tick.run_strip_screen_slice ?? null,
    map: map
      ? {
          recording_key: map.recording_key,
          whether_live: map.whether_run_is_live,
          whether_temporary: map.whether_temporary_run === true,
          digest: map_content_digest(map),
        }
      : null,
    compare: tick.compare_flip_screen_slice ?? null,
    code: tick.code_of_the_card_shown ?? null,
    following_code: tick.code_of_the_following_card_shown ?? null,
    profile: tick.profile_flags_slice ? stable_value_signature(tick.profile_flags_slice) : null,
    new_keys: tick.new_ephemeral_watch_keys_to_open_tabs_for ?? [],
    new_key_words: tick.scratch_trigger_words_for_new_temporary_runs ?? null,
    new_lines: new_lines_count_in_tick(tick),
    values: tick.value_pieces_for_page ?? [],
    pinned_id: s.call_id_whose_card_is_shown,
    following_id: s.call_id_whose_following_card_is_shown,
  });
}

export function apply_poll_tick_json_to_screen(doc: MinimalDocument, tick: PollTickJsonForScreen): void {
  /* A poll that reached the workbench program replaces a close-fail notice, so a later
     reachability line (log service down, or runs kept out of reach) can be read. */
  const had_close_fail_words_before_the_poll = last_close_did_not_finish_words !== "";
  last_close_did_not_finish_words = "";
  last_reachability = tick.reachability?.reachability_message_for_page ?? "";
  last_temporary_memory_is_full_words =
    tick.whether_temporary_memory_is_full === true
      ? "Temporary memory is full, so new lines are refused."
      : "";
  const how_many_lines_were_not_saved = Number(
    tick.how_many_lines_of_the_run_were_not_saved ?? 0,
  );
  last_missing_lines_words =
    Number.isFinite(how_many_lines_were_not_saved) && how_many_lines_were_not_saved > 0
      ? `${how_many_lines_were_not_saved} lines of this run were not saved`
      : "";

  /* Temporary runs the program found: each gets a striped tab in the bar with its first
     trigger label, and the screen stays where it is. */
  let newest_added_scratch_key: string | undefined;
  const learned_trigger_words = tick.scratch_trigger_words_for_new_temporary_runs ?? {};
  for (const key of tick.new_ephemeral_watch_keys_to_open_tabs_for ?? []) {
    if (add_striped_tab_for_new_temporary_run_without_switching_screen(key)) {
      newest_added_scratch_key = key;
    }
    if (typeof learned_trigger_words[key] === "string" && learned_trigger_words[key] !== "") {
      get_whiteboard_client_session().scratch_trigger_words_learned_from_discovery[key] =
        learned_trigger_words[key]!;
    }
  }
  if (newest_added_scratch_key) {
    remember_tab_to_bring_into_the_opened_group(newest_added_scratch_key);
  }
  let profile_changed = false;
  if (tick.profile_flags_slice) {
    const current_flags = get_whiteboard_client_session().profile_flags;
    if (
      !current_flags ||
      stable_value_signature(current_flags) !== stable_value_signature(tick.profile_flags_slice)
    ) {
      set_profile_flags_on_whiteboard_session(tick.profile_flags_slice);
      render_simulation_controls_from_profile_flags(doc, tick.profile_flags_slice);
      profile_changed = true;
    }
  }
  const session_before = get_whiteboard_client_session();
  const pending_unanswered_asks = session_before.value_numbers_the_page_does_not_hold.some(
    (mark) =>
      !session_before.value_numbers_the_page_asked_and_the_answer_held_no_whole_text.some(
        (asked) => asked.program === mark.program && asked.value_number === mark.value_number,
      ),
  );
  const repaint_needed =
    profile_changed || pending_unanswered_asks || Boolean(newest_added_scratch_key);
  const signature = repaint_signature_for_tick(tick);
  const previous_signature = last_repaint_signature_by_document.get(doc as object);
  const unchanged = previous_signature === signature && !repaint_needed;
  if (unchanged) {
    /* Nothing the screen shows changed: keep the last slices and element references, update only
       a changed reachability/close-fail line, and move the poll cursors and discovery marks. */
    if (had_close_fail_words_before_the_poll) {
      const reach = doc.getElementById("whiteboard-reachability");
      const words = reachability_words_now();
      if (reach) {
        reach.textContent = words;
      }
      last_painted_reachability_words = words;
    } else {
      paint_reachability_words_if_changed(doc);
    }
    for (const [watch_key, batch] of Object.entries(tick.per_tab_new_watch_lines ?? {})) {
      const identities = (batch.new_dev_log_lines ?? []).map((row) => ({
        program: String(row.program ?? ""),
        number: Number(row.number ?? 0),
      }));
      if (batch.highest_display_line_number_in_batch != null) {
        update_poll_cursor_after_draw(watch_key, batch.highest_display_line_number_in_batch, identities);
      }
    }
    if (typeof tick.poll_generation_for_scratch_discovery === "number" && typeof tick.dev_log_service_start_id === "string") {
      remember_scratch_discovery_numbers_of_the_applied_answer(
        tick.poll_generation_for_scratch_discovery,
        tick.dev_log_service_start_id,
      );
    }
    the_opened_group_has_finished_bringing_the_remembered_tab();
    return;
  }
  last_repaint_signature_by_document.set(doc as object, signature);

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
  remember_stored_value_marks_the_page_does_not_hold(stored_value_marks_the_page_draws(tick));
  if (typeof tick.poll_generation_for_scratch_discovery === "number" && typeof tick.dev_log_service_start_id === "string") {
    remember_scratch_discovery_numbers_of_the_applied_answer(
      tick.poll_generation_for_scratch_discovery,
      tick.dev_log_service_start_id,
    );
  }
  the_opened_group_has_finished_bringing_the_remembered_tab();
}
