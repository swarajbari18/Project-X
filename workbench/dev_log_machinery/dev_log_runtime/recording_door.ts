import {
  hand_the_drain_to_wait_until_and_never_throw,
  remember_how_a_late_line_is_sent,
  run_with_dev_log_batch_buffer,
  send_until_no_work_is_open_and_close_the_recording,
} from "./hold_dev_log_lines_until_send";
import { run_with_secret_hiding_for_one_recording } from "./hide_secrets_while_copying";
import { with_call_tree_entered_through_recording_door } from "./maintain_call_tree_state_for_run";
import type { DevLogServiceBindingEnv } from "./push_dev_log_batch_to_dev_log_service";
import {
  read_watched_recording_context,
  run_inside_watched_recording_context,
  WatchedRecordingContext,
} from "./read_watched_recording_context";
import { reserve_position_for_call_into_another_program } from "./maintain_call_tree_state_for_run";
import type { WatchedRecordingContextSnapshot } from "./types_for_dev_log_line_and_envelope";

/**
 * WR7: the recording door. A call into another watched program carries the recording by itself:
 * the mark on the outside call writes this value on the request, and the entered program reads
 * it here, restores the recording and the calling call, runs the product, and sends its own
 * lines. A door value that came from outside is always removed before the real one is written.
 */

export const RECORDING_DOOR_HEADER_NAME = "x-workbench-recording-door";

/** What the header carries: the recording, and where the entered program's calls hang under the caller's call. */
export type RecordingDoorWire = {
  watched_recording_context: WatchedRecordingContextSnapshot;
  calling_call_id: string;
  position_under_calling_call: number;
};

/**
 * The door value of the recording active in this flow, or nothing when no recording is open.
 * Each crossing reserves its own position under the calling call.
 */
export function write_the_recording_door_value(): string | undefined {
  const recording = read_watched_recording_context();
  if (!recording) {
    return undefined;
  }
  const crossing = reserve_position_for_call_into_another_program();
  const wire: RecordingDoorWire = {
    watched_recording_context: recording.toSnapshot(),
    calling_call_id: crossing.calling_call_id,
    position_under_calling_call: crossing.position_under_calling_call,
  };
  // A header value holds only single-byte characters. Every other character is written as its
  // \uXXXX escape, which is still the same JSON and reads back as the same text.
  return JSON.stringify(wire).replace(
    /[\u0080-\uffff]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

type DoorValueThatHeldUp = {
  recording: WatchedRecordingContext;
  calling_call_id: string;
  position_under_calling_call: number;
};

/**
 * Reads the door value. Returns nothing for no value, text that is not JSON, a recording that
 * does not pass `WatchedRecordingContext.create`, a missing calling call, or a position that is
 * not a whole number from 0 up. Never throws.
 */
export function read_the_recording_door_value(
  wire_text: string | null | undefined,
): DoorValueThatHeldUp | undefined {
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

export type WhatTheEnteredProgramNeedsToSendLines = {
  env: DevLogServiceBindingEnv | undefined;
  wait_until: ((promise: Promise<unknown>) => void) | undefined;
  known_secret_field_names_for_redaction: string[];
  names_that_are_not_secrets: string[];
};

/**
 * Runs `work` for the program entered through the door. With a door value that holds up it opens
 * a batch buffer, a call tree whose first calls hang under the calling call, the restored
 * recording and the secret scope; then, in a `finally` inside those scopes, it sends this
 * program's own lines. For a tier 1 recording the door answers only when the product has
 * returned, no call is open and the final send was accepted; for a tier 2 recording one drain is
 * handed to `waitUntil` and the door answers at once. With no value, or one that does not hold
 * up, it runs `work` with no recording. A failed send never changes the answer.
 */
export async function run_entered_program_with_the_recording_from_the_door<T>(
  wire_text: string | null | undefined,
  needs_to_send_lines: WhatTheEnteredProgramNeedsToSendLines,
  work: () => Promise<T> | T,
): Promise<T> {
  const door = read_the_recording_door_value(wire_text);
  if (!door) {
    return work();
  }
  const env = needs_to_send_lines.env;
  const run_and_send_own_lines = async (): Promise<T> => {
    try {
      return await work();
    } finally {
      if (env) {
        if (door.recording.which_watched_recording_tier === "tier_1") {
          remember_how_a_late_line_is_sent(env, needs_to_send_lines.wait_until);
          await send_until_no_work_is_open_and_close_the_recording(env);
        } else {
          await hand_the_drain_to_wait_until_and_never_throw(env, needs_to_send_lines.wait_until);
        }
      }
    }
  };
  return run_with_dev_log_batch_buffer(() =>
    with_call_tree_entered_through_recording_door(
      {
        calling_call_id: door.calling_call_id,
        position_under_calling_call: door.position_under_calling_call,
      },
      () =>
        run_inside_watched_recording_context(door.recording, () =>
          run_with_secret_hiding_for_one_recording(
            needs_to_send_lines.env,
            {
              known_secret_field_names_for_redaction:
                needs_to_send_lines.known_secret_field_names_for_redaction,
              names_that_are_not_secrets: needs_to_send_lines.names_that_are_not_secrets,
            },
            run_and_send_own_lines,
          ),
        ),
    ),
  );
}

const constructor_arguments_of_each_wrapped_object = new WeakMap<object, unknown[]>();

/**
 * Replaces a Durable Object class with a subclass whose `fetch` first reads the recording door
 * value, removes it, and runs the original `fetch` through
 * `run_entered_program_with_the_recording_from_the_door`. The product class and its methods are
 * untouched. A request without the header runs the original `fetch` with no recording.
 */
export function wrap_a_class_for_the_recording_door<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  C extends new (...args: any[]) => { fetch(request: Request): Promise<Response> | Response },
>(
  OriginalClass: C,
  settings: { known_secret_field_names_for_redaction: string[]; names_that_are_not_secrets: string[] },
): C {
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
      return run_entered_program_with_the_recording_from_the_door(
        wire_text,
        {
          env: env as DevLogServiceBindingEnv | undefined,
          wait_until: typeof wait_until === "function" ? wait_until.bind(state) : undefined,
          known_secret_field_names_for_redaction: settings.known_secret_field_names_for_redaction,
          names_that_are_not_secrets: settings.names_that_are_not_secrets,
        },
        () => super.fetch(request_without_the_door),
      );
    }
  }
  return DurableObjectWithRecordingDoor;
}
