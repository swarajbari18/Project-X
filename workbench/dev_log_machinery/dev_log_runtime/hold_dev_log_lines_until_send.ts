import { AsyncLocalStorage } from "async_hooks";

import {
  mark_these_values_sent,
  take_the_unsent_values_of_this_program,
} from "./copy_a_value_for_a_line";
import {
  part_of_this_program_from_the_build,
  place_row_of_number,
  read_build_id_of_this_program,
} from "./make_one_line";
import {
  clear_call_tree_state_for_run,
  program_prefix_of_this_isolate,
  read_call_tree_state_of_this_flow,
} from "./maintain_call_tree_state_for_run";
import {
  cut_a_value_text_into_pieces_that_fit,
  cut_one_line_until_it_fits_alone,
  push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted,
  type DevLogServiceBindingEnv,
} from "./push_dev_log_batch_to_dev_log_service";
import { decide_what_happens_to_a_line_made_now } from "./keep_within_the_limits";

export { cut_a_value_text_into_pieces_that_fit };
import type {
  DevLogBatchEnvelope,
  DevLogLineRow,
  DevLogPlaceRow,
  DevLogValuePiece,
  WatchedRecordingContextSnapshot,
} from "./types_for_dev_log_line_and_envelope";

type HowAClosedRecordingSendsALateLine = {
  env: DevLogServiceBindingEnv;
  wait_until: ((promise: Promise<unknown>) => void) | undefined;
};

type BatchBuffer = {
  lines: DevLogLineRow[];
  recording: WatchedRecordingContextSnapshot | null;
  /** Deliveries made in this program's run. */
  delivery_number: number;
  /** True once the drain found no open work and nothing left to send. */
  closed: boolean;
  how_a_late_line_is_sent: HowAClosedRecordingSendsALateLine | null;
  /** Sends are one after another, so two sends never carry the same lines. */
  sends_so_far: Promise<unknown>;
  /** How many lines were ever added while the recording was open; a drain sees a line arrive by this. */
  lines_added_while_open: number;
  /** Every line this program made, sent or still held. */
  lines_made: number;
  /** Lines the push gave up on (DL39): the next delivery says how many and why. */
  dropped_before: { how_many_lines: number; why: string } | undefined;
};

const bufferStorage = new AsyncLocalStorage<BatchBuffer>();



export function run_with_dev_log_batch_buffer<T>(work: () => T): T {
  return bufferStorage.run(
    {
      lines: [],
      recording: null,
      delivery_number: 0,
      closed: false,
      how_a_late_line_is_sent: null,
      sends_so_far: Promise.resolve(),
      lines_added_while_open: 0,
      lines_made: 0,
      dropped_before: undefined,
    },
    work,
  );
}

function getBuffer(): BatchBuffer | undefined {
  return bufferStorage.getStore();
}

/**
 * Tells this recording scope's buffer how a line written after the recording closed is sent:
 * the dev log service binding and the platform's `waitUntil`. Called by the entry that opened
 * the scope, inside the scope.
 */
export function remember_how_a_late_line_is_sent(
  env: DevLogServiceBindingEnv,
  wait_until: ((promise: Promise<unknown>) => void) | undefined,
): void {
  const buffer = getBuffer();
  if (buffer) {
    buffer.how_a_late_line_is_sent = { env, wait_until };
  }
}

/**
 * Holds one line. After the recording closed: a tier 1 line is dropped without a throw (the
 * story's last line must stay the last); a tier 2 line is held and sent by its own flush handed
 * to `waitUntil`, and is dropped when the platform no longer accepts that.
 *
 * Every line first meets the limits of its call (DL29): a line inside a round over the limit,
 * or a line of a call over its line limit, is not recorded.
 */
export function append_dev_log_line_row(row: DevLogLineRow): void {
  const buffer = getBuffer();
  if (!buffer) {
    return;
  }
  buffer.lines_made += 1;
  if (decide_what_happens_to_a_line_made_now(row) === "not_recorded") {
    return;
  }
  if (!buffer.closed) {
    buffer.lines.push(row);
    buffer.lines_added_while_open += 1;
    return;
  }
  if (buffer.recording?.which_watched_recording_tier !== "tier_2") {
    return;
  }
  const how = buffer.how_a_late_line_is_sent;
  if (!how || typeof how.wait_until !== "function") {
    return;
  }
  buffer.lines.push(row);
  try {
    how.wait_until(send_what_the_buffer_holds_and_never_throw(buffer, how.env));
  } catch {
    buffer.lines = buffer.lines.filter((held) => held !== row);
  }
}

export function set_recording_context_snapshot_for_batch(
  snapshot: WatchedRecordingContextSnapshot,
): void {
  const buffer = getBuffer();
  if (!buffer) {
    return;
  }
  buffer.recording = snapshot;
}

export function whether_batch_has_lines(): boolean {
  return (getBuffer()?.lines.length ?? 0) > 0;
}

/** Whether a recording scope that holds lines is already open in this flow of execution. */
export function whether_a_batch_buffer_is_in_scope(): boolean {
  return getBuffer() !== undefined;
}

/* ---------- values ---------- */

function the_values_of_this_program_as_pieces(): {
  pieces: DevLogValuePiece[];
  value_numbers_sent: number[];
} {
  const program = program_prefix_of_this_isolate();
  const pieces: DevLogValuePiece[] = [];
  const value_numbers_sent: number[] = [];
  for (const value of take_the_unsent_values_of_this_program()) {
    const text_pieces = cut_a_value_text_into_pieces_that_fit(value.text);
    text_pieces.forEach((text, index) => {
      pieces.push({
        program,
        value_number: value.value_number,
        piece: index,
        pieces: text_pieces.length,
        text,
      });
    });
    value_numbers_sent.push(value.value_number);
  }
  return { pieces, value_numbers_sent };
}

/* ---------- the delivery ---------- */

function the_places_these_lines_use(lines: readonly DevLogLineRow[]): DevLogPlaceRow[] {
  const seen = new Set<number>();
  const places: DevLogPlaceRow[] = [];
  for (const line of lines) {
    if (line.place === 0 || seen.has(line.place)) {
      continue;
    }
    seen.add(line.place);
    const row = place_row_of_number(line.place);
    if (row) {
      places.push(row);
    }
  }
  return places;
}

function the_hangs_under_of_this_program(): { call: string; position: number } {
  const state = read_call_tree_state_of_this_flow();
  return state ? state.hangs_under_of_this_program() : { call: "0", position: 0 };
}

function whether_the_lines_hold_the_end_of_the_run(lines: readonly DevLogLineRow[]): boolean {
  return lines.some((line) => line.moment === "run ended");
}

async function send_what_the_buffer_holds_now(
  buffer: BatchBuffer,
  env: DevLogServiceBindingEnv,
): Promise<boolean> {
  if (buffer.lines.length === 0 || !buffer.recording) {
    return true;
  }
  const lines = buffer.lines.map(
    (line) => cut_one_line_until_it_fits_alone(line, program_prefix_of_this_isolate()).line,
  );
  const values = the_values_of_this_program_as_pieces();
  const envelope: DevLogBatchEnvelope = {
    wire_version: 2,
    recording: buffer.recording,
    build: read_build_id_of_this_program(),
    part: part_of_this_program_from_the_build(),
    program: program_prefix_of_this_isolate(),
    places: the_places_these_lines_use(lines),
    hangs_under: the_hangs_under_of_this_program(),
    delivery_number: buffer.delivery_number,
    lines,
    values: values.pieces,
    ...(buffer.dropped_before ? { dropped_before: buffer.dropped_before } : {}),
    ...(whether_the_lines_hold_the_end_of_the_run(lines)
      ? { last: { lines_made: buffer.lines_made } }
      : {}),
  };
  buffer.dropped_before = undefined;
  const pushed = await push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted(env, envelope);
  buffer.delivery_number += Math.max(1, pushed.deliveries_tried);
  // The lines of accepted deliveries leave the buffer, and so do the lines of a given-up
  // delivery: they were tried once more and are dropped (DL39). A line added while the push ran
  // is not in the envelope, and stays for the next push.
  const key_of_one_line = (line: DevLogLineRow) => `${line.program}\u0000${line.number}`;
  const settled_lines = new Set(
    [...pushed.lines_that_were_accepted, ...pushed.lines_that_were_given_up].map(key_of_one_line),
  );
  buffer.lines = buffer.lines.filter((held) => !settled_lines.has(key_of_one_line(held)));
  // A value counts as sent only when its delivery was accepted (module table): a text of a
  // given-up delivery stays unsent, and a later push sends it again (T10).
  mark_these_values_sent(
    values.value_numbers_sent.filter((value_number) =>
      pushed.value_numbers_whose_text_was_accepted.includes(value_number),
    ),
  );
  if (pushed.lines_that_were_given_up.length > 0) {
    // The next delivery says how many lines were dropped, and it is still sent.
    buffer.dropped_before = {
      how_many_lines: pushed.lines_that_were_given_up.length,
      why: "The dev log service did not accept this delivery after its one retry, so these lines were dropped (DL39).",
    };
  }
  return pushed.accepted_every_delivery;
}

function send_what_the_buffer_holds(
  buffer: BatchBuffer,
  env: DevLogServiceBindingEnv,
): Promise<boolean> {
  const this_send = buffer.sends_so_far.then(() =>
    send_what_the_buffer_holds_now(buffer, env),
  );
  buffer.sends_so_far = this_send.catch(() => undefined);
  return this_send;
}

async function send_what_the_buffer_holds_and_never_throw(
  buffer: BatchBuffer,
  env: DevLogServiceBindingEnv,
): Promise<void> {
  try {
    await send_what_the_buffer_holds(buffer, env);
  } catch {
    // A failed send never reaches the product.
  }
}

export async function flush_dev_log_batch_to_service(
  env: DevLogServiceBindingEnv,
): Promise<boolean> {
  const buffer = getBuffer();
  if (!buffer) {
    return true;
  }
  return send_what_the_buffer_holds(buffer, env);
}

/**
 * Resolves after the promise queue has run empty: every `.then` callback that is already queued,
 * and every callback those queue in turn, has run. It waits for the queue, not for a length of
 * time: a delay of zero runs only after the promise queue is empty.
 */
function let_every_queued_callback_run(): Promise<void> {
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

/**
 * Waits until no call of this recording is open (the count the drain reads), and does not use a
 * clock. Before every look at the count it lets every callback that is already queued run, so a
 * call that a callback makes right after the product returned is counted; it looks again when
 * anything closed or opened meanwhile. Called by the story's end before `run ended` is written.
 */
export async function wait_until_no_call_of_this_recording_is_open(): Promise<void> {
  const state = read_call_tree_state_of_this_flow();
  if (!state) {
    return;
  }
  for (;;) {
    const generation_before_the_turn = state.generation_of_changes();
    await let_every_queued_callback_run();
    if (state.count_of_open_work() > 0) {
      await state.wait_for_a_change_after(state.generation_of_changes());
      continue;
    }
    if (state.generation_of_changes() === generation_before_the_turn) {
      return;
    }
  }
}

/**
 * Sends what this recording scope holds once, then closes the recording, so a tier 1 line written
 * after it is dropped without a throw and the last line sent (`run ended`) stays the last line
 * stored. Must be called inside the scope that holds the lines.
 */
export async function send_the_held_lines_once_and_close_the_recording(
  env: DevLogServiceBindingEnv,
): Promise<boolean> {
  const buffer = getBuffer();
  if (!buffer) {
    return true;
  }
  try {
    return await send_what_the_buffer_holds(buffer, env);
  } finally {
    buffer.closed = true;
  }
}

/**
 * Sends what this recording scope has held, and never lets a sending problem reach the caller:
 * the business answer must not change because the dev log service was slow or down.
 */
export async function flush_dev_log_batch_and_never_throw(
  env: DevLogServiceBindingEnv,
): Promise<void> {
  try {
    await flush_dev_log_batch_to_service(env);
  } catch {
    // A failed send is isolated from the response and from a thrown product error.
  }
}

/**
 * The drain of one recording scope. It sends the held lines and, while work is still open (a
 * call has not come out, a generator is being resumed), waits for the next change and sends
 * again. It ends when a send finds open work at zero and nothing changed while it ran; then the
 * recording is closed. No clock decides when it ends.
 */
export async function send_until_no_work_is_open_and_close_the_recording(
  env: DevLogServiceBindingEnv,
): Promise<void> {
  return send_until_nothing_is_left_and_close_the_recording(env, true);
}

async function send_until_nothing_is_left_and_close_the_recording(
  env: DevLogServiceBindingEnv,
  wait_for_open_work: boolean,
): Promise<void> {
  const buffer = getBuffer();
  if (!buffer) {
    return;
  }
  const state = read_call_tree_state_of_this_flow();
  let sends_made = 0;
  try {
    for (;;) {
      const generation_before_the_send = state?.generation_of_changes() ?? 0;
      const lines_added_before_the_send = buffer.lines_added_while_open;
      await send_what_the_buffer_holds_and_never_throw(buffer, env);
      sends_made += 1;
      const nothing_changed_meanwhile =
        (state?.generation_of_changes() ?? 0) === generation_before_the_send &&
        buffer.lines_added_while_open === lines_added_before_the_send;
      if (nothing_changed_meanwhile && (!wait_for_open_work || !state || state.count_of_open_work() === 0)) {
        break;
      }
      if (!wait_for_open_work) {
        if (sends_made >= 2) {
          break;
        }
        continue;
      }
      if (nothing_changed_meanwhile && state) {
        await state.wait_for_a_change_after(generation_before_the_send);
      }
    }
  } finally {
    buffer.closed = true;
  }
}

/**
 * Starts the drain inside the recording scope that holds the lines and hands the pending drain to
 * `waitUntil` as ONE registration, so the response does not wait for it. With no `waitUntil`
 * only what is already recorded is sent here and the recording is closed.
 */
export async function hand_the_drain_to_wait_until_and_never_throw(
  env: DevLogServiceBindingEnv,
  wait_until: ((promise: Promise<unknown>) => void) | undefined,
): Promise<void> {
  remember_how_a_late_line_is_sent(env, wait_until);
  if (typeof wait_until === "function") {
    const pending_drain = send_until_no_work_is_open_and_close_the_recording(env);
    try {
      wait_until(pending_drain);
      return;
    } catch {
      return;
    }
  }
  await send_until_nothing_is_left_and_close_the_recording(env, false);
}

export function reset_dev_log_batch_buffer_for_tests(): void {
  const buffer = getBuffer();
  if (buffer) {
    buffer.lines = [];
    buffer.recording = null;
    buffer.delivery_number = 0;
    buffer.closed = false;
    buffer.lines_made = 0;
    buffer.dropped_before = undefined;
  }
  clear_call_tree_state_for_run();
}
