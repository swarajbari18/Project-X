import {
  hand_the_drain_to_wait_until_and_never_throw,
  remember_how_a_late_line_is_sent,
  run_with_dev_log_batch_buffer,
  send_until_no_work_is_open_and_close_the_recording,
} from "./hold_dev_log_lines_until_send";
import { with_call_tree_entered_through_recording_door } from "./maintain_call_tree_state_for_run";
import type { DevLogServiceBindingEnv } from "./push_dev_log_batch_to_dev_log_service";
import {
  run_inside_watched_recording_context,
  WatchedRecordingContext,
} from "./read_watched_recording_context";
import type { WatchedRecordingContextSnapshot } from "./types_for_dev_log_line_and_envelope";

/** The header the calling Worker sets on its internal request to the Durable Object. */
export const RECORDING_DOOR_HEADER_NAME = "x-workbench-recording-door";

/** What the header carries: the recording, and where the Durable Object's calls hang under the Worker's call. */
export type RecordingDoorWire = {
  watched_recording_context: WatchedRecordingContextSnapshot;
  calling_call_id: string;
  position_under_calling_call: number;
};

type WireThatHeldUp = {
  recording: WatchedRecordingContext;
  calling_call_id: string;
  position_under_calling_call: number;
};

/**
 * Reads the wire text. Returns nothing for no wire, text that is not JSON, a recording that does
 * not pass `WatchedRecordingContext.create`, a missing calling call, or a position that is not a
 * whole number from 0 up. Never throws.
 */
function read_wire_that_holds_up(wire_text: string | null | undefined): WireThatHeldUp | undefined {
  if (!wire_text) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(wire_text) as Partial<RecordingDoorWire> | null;
    if (!parsed || typeof parsed !== "object") {
      return undefined;
    }
    const calling_call_id = parsed.calling_call_id;
    const position = parsed.position_under_calling_call;
    if (typeof calling_call_id !== "string" || calling_call_id === "") {
      return undefined;
    }
    if (typeof position !== "number" || !Number.isInteger(position) || position < 0) {
      return undefined;
    }
    const recording = WatchedRecordingContext.create(
      parsed.watched_recording_context as WatchedRecordingContextSnapshot,
    );
    return { recording, calling_call_id, position_under_calling_call: position };
  } catch {
    return undefined;
  }
}

export type WhatTheDoorNeedsToSendLines = {
  env: DevLogServiceBindingEnv | undefined;
  wait_until: ((promise: Promise<unknown>) => void) | undefined;
};

/**
 * Runs `work` for the program that was entered through the recording door. With a wire that
 * holds up it opens a batch buffer, a call tree whose first calls hang under the calling call,
 * and the restored recording; then, in a `finally` inside those scopes, it sends this program's
 * own lines. For a tier 1 (story) recording the door answers only when the product has returned,
 * no call is open and the final send was accepted (or gave up after its one retry); for a tier 2
 * (scratch) recording one drain is handed to `waitUntil` and the door answers at once. With no wire, or a wire that does not hold up, it runs `work` with no
 * recording. A failed send never changes the answer and never throws.
 */
export async function run_durable_object_method_with_recording_context_from_wire<T>(
  wire_text: string | null | undefined,
  needs_to_send_lines: WhatTheDoorNeedsToSendLines,
  work: () => Promise<T> | T,
): Promise<T> {
  const wire = read_wire_that_holds_up(wire_text);
  if (!wire) {
    return work();
  }
  const run_and_send_own_lines = async (): Promise<T> => {
    try {
      return await work();
    } finally {
      const env = needs_to_send_lines.env;
      if (env) {
        if (wire.recording.which_watched_recording_tier === "tier_1") {
          remember_how_a_late_line_is_sent(env, needs_to_send_lines.wait_until);
          await send_until_no_work_is_open_and_close_the_recording(env);
        } else {
          await hand_the_drain_to_wait_until_and_never_throw(
            env,
            needs_to_send_lines.wait_until,
          );
        }
      }
    }
  };
  return run_with_dev_log_batch_buffer(() =>
    with_call_tree_entered_through_recording_door(
      {
        calling_call_id: wire.calling_call_id,
        position_under_calling_call: wire.position_under_calling_call,
      },
      () => run_inside_watched_recording_context(wire.recording, run_and_send_own_lines),
    ),
  );
}

const constructor_arguments_of_each_wrapped_object = new WeakMap<object, unknown[]>();

/**
 * Replaces a Durable Object class with a subclass whose `fetch` first reads the recording door
 * header, removes it, and runs the original `fetch` through
 * `run_durable_object_method_with_recording_context_from_wire`. The product class and its
 * methods are untouched. A request without the header runs the original `fetch` with no recording.
 */
export function wrap_durable_object_class_for_recording_door<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  C extends new (...args: any[]) => { fetch(request: Request): Promise<Response> | Response },
>(OriginalClass: C): C {
  class DurableObjectWithRecordingDoor extends OriginalClass {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(...constructor_arguments: any[]) {
      super(...constructor_arguments);
      constructor_arguments_of_each_wrapped_object.set(this, constructor_arguments);
    }

    async fetch(request: Request): Promise<Response> {
      const wire_text = request.headers.get(RECORDING_DOOR_HEADER_NAME);
      const headers_without_the_door = new Headers(request.headers);
      headers_without_the_door.delete(RECORDING_DOOR_HEADER_NAME);
      let request_without_the_door: Request;
      try {
        request_without_the_door = new Request(request, { headers: headers_without_the_door });
      } catch {
        // A request that cannot be copied (its body was already read) runs as it came, unwatched.
        return super.fetch(request);
      }
      const [state, env] = constructor_arguments_of_each_wrapped_object.get(this) ?? [];
      const wait_until = (state as { waitUntil?: (promise: Promise<unknown>) => void } | undefined)?.waitUntil;
      return run_durable_object_method_with_recording_context_from_wire(
        wire_text,
        {
          env: env as DevLogServiceBindingEnv | undefined,
          wait_until: typeof wait_until === "function" ? wait_until.bind(state) : undefined,
        },
        () => super.fetch(request_without_the_door),
      );
    }
  }
  return DurableObjectWithRecordingDoor;
}
