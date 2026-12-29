import {
  append_dev_log_line_row,
  set_recording_context_snapshot_for_batch,
} from "./hold_dev_log_lines_until_send";
import {
  place_of_a_line_made_now_in_this_flow,
  program_prefix_of_this_isolate,
  read_call_tree_state_of_this_flow,
} from "./maintain_call_tree_state_for_run";
import { read_watched_recording_context } from "./read_watched_recording_context";
import type { DevLogLineRow, DevLogPlaceRow } from "./types_for_dev_log_line_and_envelope";

/**
 * The only way to make a line: it checks that a recording is open, numbers the line in its
 * program (1, 2, 3, with no gaps among the numbers made), takes the next position inside the
 * call (DL11), stamps the time, and hands the line to the send buffer with the data its kind
 * made. A line with no recording open, or with nothing to say, is no line and never an error in
 * product code (DL4, DL7).
 */

let places_of_this_build: readonly DevLogPlaceRow[] = [];
let build_id_of_this_program = "";
let part_of_this_program = "";
const next_number_for_each_program = new Map<string, number>();

/** The build step hands the copy its place table, build id and part before watched code runs. */
export function remember_the_places_and_build_of_this_program(
  places: readonly DevLogPlaceRow[],
  build: string,
  part: string,
): void {
  places_of_this_build = places;
  build_id_of_this_program = build;
  part_of_this_program = part;
}

export function read_build_id_of_this_program(): string {
  return build_id_of_this_program;
}

/** The component this program is, written on every call's part and every delivery. */
export function part_of_this_program_from_the_build(): string {
  return part_of_this_program;
}

export function place_row_of_number(place_number: number): DevLogPlaceRow | undefined {
  return places_of_this_build.find((row) => row.place_number === place_number);
}

export type OneLineToMake = {
  moment: string;
  place: number;
  call: string;
  called_by: string;
  position: string;
  data: Record<string, unknown>;
};

/**
 * Makes one line and holds it for sending. Returns whether a line was made.
 */
export function make_one_line(fields: OneLineToMake): boolean {
  try {
    const context = read_watched_recording_context();
    if (!context) {
      return false;
    }
    if (typeof fields.moment !== "string" || !fields.moment.trim()) {
      return false;
    }
    set_recording_context_snapshot_for_batch(context.toSnapshot());
    const program = program_prefix_of_this_isolate();
    const number = (next_number_for_each_program.get(program) ?? 0) + 1;
    next_number_for_each_program.set(program, number);
    const row: DevLogLineRow = {
      program,
      number,
      moment: fields.moment,
      place: fields.place,
      call: fields.call,
      called_by: fields.called_by,
      position: fields.position,
      time: Date.now(),
      data: fields.data ?? {},
    };
    append_dev_log_line_row(row);
    read_call_tree_state_of_this_flow()?.signal_a_change();
    return true;
  } catch {
    return false;
  }
}

/**
 * Makes one line at the place the current flow stands now: the call it runs in (or no call),
 * with the next position of that call. The kinds that are not the opening of a call use this.
 */
export function make_one_line_where_this_flow_stands_now(
  moment: string,
  place: number,
  data: Record<string, unknown>,
): boolean {
  const place_now = place_of_a_line_made_now_in_this_flow("");
  return make_one_line({
    moment,
    place,
    call: place_now.call,
    called_by: place_now.called_by,
    position: place_now.position,
    data,
  });
}
