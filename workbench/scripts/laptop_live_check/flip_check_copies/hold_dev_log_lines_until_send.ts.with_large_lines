import { AsyncLocalStorage } from "async_hooks";

import type {
  DevLogBatchEnvelope,
  DevLogLineRow,
  WatchedRecordingContextSnapshot,
} from "./types_for_dev_log_line_and_envelope";
import {
  clear_call_tree_state_for_run,
  read_call_tree_state_of_this_flow,
} from "./maintain_call_tree_state_for_run";
import { cut_one_dev_log_line_into_fragments_that_each_fit } from "./cut_one_dev_log_line_into_fragments_that_each_fit";
import {
  push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted,
  type DevLogServiceBindingEnv,
} from "./push_dev_log_batch_to_dev_log_service";

type HowAClosedRecordingSendsALateLine = {
  env: DevLogServiceBindingEnv;
  wait_until: ((promise: Promise<unknown>) => void) | undefined;
};

type BatchBuffer = {
  lines: DevLogLineRow[];
  snapshot: WatchedRecordingContextSnapshot | null;
  sequence: number;
  /** True once the drain found no open work and nothing left to send. */
  closed: boolean;
  /** Where a line written after the recording closed is sent, when the entry told the buffer. */
  how_a_late_line_is_sent: HowAClosedRecordingSendsALateLine | null;
  /** Sends are one after another, so two sends never carry the same lines. */
  sends_so_far: Promise<unknown>;
  /** How many lines were ever added while the recording was open; a drain sees a line arrive by this. */
  lines_added_while_open: number;
};

const bufferStorage = new AsyncLocalStorage<BatchBuffer>();

export function run_with_dev_log_batch_buffer<T>(work: () => T): T {
  return bufferStorage.run(
    {
      lines: [],
      snapshot: null,
      sequence: 0,
      closed: false,
      how_a_late_line_is_sent: null,
      sends_so_far: Promise.resolve(),
      lines_added_while_open: 0,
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
 */
export function append_dev_log_line_row(row: DevLogLineRow): void {
  const buffer = getBuffer();
  if (!buffer) {
    return;
  }
  // A line longer than one fragment holds is held as its fragments (a line that fits stays one row).
  const fragments = cut_one_dev_log_line_into_fragments_that_each_fit(row);
  if (!buffer.closed) {
    buffer.lines.push(...fragments);
    buffer.lines_added_while_open += fragments.length;
    return;
  }
  if (buffer.snapshot?.which_watched_recording_tier !== "tier_2") {
    return;
  }
  const how = buffer.how_a_late_line_is_sent;
  if (!how || typeof how.wait_until !== "function") {
    return;
  }
  buffer.lines.push(...fragments);
  try {
    how.wait_until(send_what_the_buffer_holds_and_never_throw(buffer, how.env));
  } catch {
    buffer.lines = buffer.lines.filter((held) => !fragments.includes(held));
  }
}

export function set_recording_context_snapshot_for_batch(
  snapshot: WatchedRecordingContextSnapshot,
): void {
  const buffer = getBuffer();
  if (!buffer) {
    return;
  }
  buffer.snapshot = snapshot;
}

export function whether_batch_has_lines(): boolean {
  return (getBuffer()?.lines.length ?? 0) > 0;
}

/** Whether a recording scope that holds lines is already open in this flow of execution. */
export function whether_a_batch_buffer_is_in_scope(): boolean {
  return getBuffer() !== undefined;
}

async function send_what_the_buffer_holds_now(
  buffer: BatchBuffer,
  env: DevLogServiceBindingEnv,
): Promise<boolean> {
  if (buffer.lines.length === 0 || !buffer.snapshot) {
    return true;
  }
  const envelope: DevLogBatchEnvelope = {
    recording_context_snapshot: buffer.snapshot,
    lines: [...buffer.lines],
    batch_sequence_in_request: buffer.sequence,
  };
  if (buffer.snapshot.which_watched_recording_tier === "tier_2") {
    envelope.ephemeral_watch_key =
      buffer.snapshot.ephemeral_watch_key_for_tier_2;
  }
  const pushed = await push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted(env, envelope);
  buffer.sequence += Math.max(1, pushed.deliveries_tried);
  // Only the lines of the deliveries that were accepted leave the buffer; a line that was not
  // accepted stays to be sent again, and a line written while the send waited stays.
  // The call tree is kept: later lines of the same recording continue its numbering.
  const accepted_lines = new Set(pushed.lines_that_were_accepted);
  buffer.lines = buffer.lines.filter((held) => !accepted_lines.has(held));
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
 * time: a delay of zero runs only after the promise queue is empty, and nothing here decides
 * anything by how much time has passed.
 */
function let_every_queued_callback_run(): Promise<void> {
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

/**
 * Waits until no call of this recording is open (the count the drain reads), and does not use a
 * clock. Before every look at the count it lets every callback that is already queued run (a
 * chain of `.then` callbacks included), so a call that a callback makes right after the product
 * returned is counted; it looks again when anything closed or opened meanwhile. A call that
 * never settles keeps it waiting, as it keeps the drain waiting: the platform's own limit ends
 * both. Called by the story's end before `run ended` is written. With no call tree in scope
 * there is nothing to wait for.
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
 * stored. The recording is closed even when the send throws; the error still reaches the caller.
 * Must be called inside the scope that holds the lines.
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
 * Must be called inside the same batch buffer scope that recorded the lines.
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
 * call has not come out, a generator is being resumed), waits for the next change (a call
 * closes or a line is added) and sends again. It ends when a send finds open work at zero and
 * nothing changed while it ran; then the recording is closed. No clock decides when it ends: the
 * platform's own limit on work after a response ends a drain that waits on work that never
 * settles. A send that is not accepted (after its one retry) leaves the lines held and never
 * throws. Must be called inside the scope that holds the lines.
 */
export async function send_until_no_work_is_open_and_close_the_recording(
  env: DevLogServiceBindingEnv,
): Promise<void> {
  return send_until_nothing_is_left_and_close_the_recording(env, true);
}

/**
 * The loop of both drains. With `wait_for_open_work` it ends when open work is zero and nothing
 * changed during the send (the drain handed to `waitUntil`). Without it, it ends when nothing was
 * added during the send, or after a second send (the case where the platform gave no `waitUntil`:
 * the isolate cannot be kept alive for work still open, so only what is already recorded, and
 * what is written during the first send, is sent; the response is never held for work that may
 * never settle, nor for a program that keeps writing).
 */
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
        // No waitUntil: lines written during the first send get one more send, then the
        // recording closes, so a program that keeps writing cannot hold the response.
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
 * (or when the platform refuses it) only what is already recorded is sent here and the recording
 * is closed: the response is not held for work that has not settled. When the buffer holds no
 * lines and no work is open there is nothing to send and no request is made.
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
      // waitUntil refused: the drain has already started and is not registered, so it keeps
      // running on its own. The response must not wait for it.
      return;
    }
  }
  await send_until_nothing_is_left_and_close_the_recording(env, false);
}

export function reset_dev_log_batch_buffer_for_tests(): void {
  const buffer = getBuffer();
  if (buffer) {
    buffer.lines = [];
    buffer.snapshot = null;
    buffer.sequence = 0;
    buffer.closed = false;
  }
  clear_call_tree_state_for_run();
}
