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
import type { LateAlarmJoinTransportBindings } from "./watched_fetch_alarm_join_capture";
import { read_the_watched_fetch_alarm_join_capture } from "./watched_fetch_alarm_join_capture";
import {
  run_a_late_alarm_with_its_own_kept_run,
  run_the_product_fetch_and_note_any_late_alarm,
  type DurableObjectStateSeenByTheAlarm,
  type LateAlarmEnv,
} from "../../starters/run_a_late_alarm_with_its_own_kept_run";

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
  /** The cap on unsent lines the entered program holds (DL40), from the copy that wrapped the class. */
  maximum_unsent_bytes_held_by_one_program?: number;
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
          await send_until_no_work_is_open_and_close_the_recording(env);
        } else {
          await hand_the_drain_to_wait_until_and_never_throw(env, needs_to_send_lines.wait_until);
        }
      }
    }
  };
  return run_with_dev_log_batch_buffer(
    () => {
      if (env) {
        // DL43: a wait inside the entered program sends its held lines soon, so the dev log
        // binding and the platform's waitUntil are remembered before the product runs.
        remember_how_a_late_line_is_sent(env, needs_to_send_lines.wait_until);
      }
      return with_call_tree_entered_through_recording_door(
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
      );
    },
    {
      maximum_unsent_bytes_held_by_one_program:
        needs_to_send_lines.maximum_unsent_bytes_held_by_one_program,
    },
  );
}

const constructor_arguments_of_each_wrapped_object = new WeakMap<object, unknown[]>();

/**
 * The moment on the real clock (CL4) the product last called `setAlarm` for one fire instant,
 * kept for each storage the wrapped object was built with. It lives in this program's memory
 * only: nothing is written into the business's storage (RS2, DL4).
 */
const set_alarm_moment_of_each_wrapped_storage = new WeakMap<object, Map<number, number>>();

/** Whether this constructor argument is a Durable Object state: it has an id and a storage with `setAlarm`. */
function whether_it_looks_like_a_durable_object_state(
  value: unknown,
): value is { id: object; storage: object } {
  if (!value || typeof value !== "object") {
    return false;
  }
  const maybe_state = value as { id?: unknown; storage?: unknown };
  return (
    !!maybe_state.id &&
    typeof maybe_state.id === "object" &&
    !!maybe_state.storage &&
    typeof maybe_state.storage === "object" &&
    typeof (maybe_state.storage as { setAlarm?: unknown }).setAlarm === "function"
  );
}

/**
 * The state a Durable Object is built with, with one addition: a proxy over its storage reads
 * the real clock the moment the product calls `setAlarm` (CL4), so the alarm's join can stamp
 * `set_at` with the true set instant, never with the moment the fetch returned. Every property
 * is read from the real objects and every method is called on them, so the product's storage
 * behaves exactly as before.
 */
function wrap_state_to_record_the_set_alarm_moment(
  state: {
    id: object;
    storage: object;
  },
  env: unknown,
): object {
  const wrapped_storage = new Proxy(state.storage, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property === "setAlarm" && typeof value === "function") {
        return (...args: unknown[]) => {
          const fire_at_epoch_ms = Number(args[0]);
          const called_at_epoch_ms = Date.now();
          if (Number.isFinite(fire_at_epoch_ms)) {
            let moments = set_alarm_moment_of_each_wrapped_storage.get(wrapped_storage);
            if (!moments) {
              moments = new Map();
              set_alarm_moment_of_each_wrapped_storage.set(wrapped_storage, moments);
            }
            /* CL4: read the real-clock moment the product called setAlarm before any await,
               so set_at stays inside the object's own setAlarm window. */
            moments.set(fire_at_epoch_ms, called_at_epoch_ms);
          }
          const capture = read_the_watched_fetch_alarm_join_capture();
          const recording = read_watched_recording_context();
          if (
            capture &&
            Number.isFinite(fire_at_epoch_ms) &&
            fire_at_epoch_ms > 0 &&
            recording &&
            recording.which_watched_recording_tier === "tier_1" &&
            recording.recording_key_for_tier_1 &&
            recording.attempt_number_for_thing >= 1 &&
            recording.thing_name_for_home_row
          ) {
            const alarm_object_id = String(
              (state.id as { toString(): string }).toString(),
            );
            const alarm_object_name = String(
              (state.id as { name?: unknown }).name ?? "",
            );
            /* DL42, :422: record the pending join BEFORE the real alarm is set, so an alarm
               armed for "now" cannot ring before its join exists. The pre-record failure is
               swallowed; the real setAlarm always runs (DL4). */
            const pre_record_and_set_alarm = (async () => {
              try {
                await capture.record_pending_join_before_set_alarm(
                  env as LateAlarmJoinTransportBindings | undefined,
                  {
                    alarm_object_id,
                    alarm_object_name,
                    alarm_fire_at_epoch_ms: fire_at_epoch_ms,
                    joined_to_recording_key: recording.recording_key_for_tier_1,
                    joined_to_attempt_number: recording.attempt_number_for_thing,
                    set_at: new Date(called_at_epoch_ms).toISOString(),
                    thing_name: recording.thing_name_for_home_row,
                  },
                );
              } catch {
                // A pre-record failure never changes the product's setAlarm (DL4).
              }
              return value.apply(target, args);
            })();
            capture.track(pre_record_and_set_alarm);
            return pre_record_and_set_alarm;
          }
          return value.apply(target, args);
        };
      }
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return new Proxy(state, {
    get(target, property) {
      if (property === "storage") {
        return wrapped_storage;
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/** The real-clock moment the product set this instant's alarm on this wrapped state (CL4). */
function read_the_set_alarm_moment_epoch_ms(
  state: object | undefined,
  alarm_fire_at_epoch_ms: number,
): number | undefined {
  if (!state) {
    return undefined;
  }
  const storage = (state as { storage?: unknown }).storage;
  return typeof storage === "object" && storage !== null
    ? set_alarm_moment_of_each_wrapped_storage.get(storage)?.get(alarm_fire_at_epoch_ms)
    : undefined;
}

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
  settings: {
    known_secret_field_names_for_redaction: string[];
    names_that_are_not_secrets: string[];
    maximum_unsent_bytes_held_by_one_program?: number;
    alarm_trigger_words?: string;
  },
): C {
  class DurableObjectWithRecordingDoor extends OriginalClass {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(...constructor_arguments: any[]) {
      /* CL4: the state is handed on with its storage wrapped, so the alarm's set instant is
         read from the real clock when the product sets it. Nothing else about it changes. */
      const [first_argument, ...later_arguments] = constructor_arguments;
      const arguments_for_the_product =
        whether_it_looks_like_a_durable_object_state(first_argument)
          ? [
              wrap_state_to_record_the_set_alarm_moment(
                first_argument,
                later_arguments[0],
              ),
              ...later_arguments,
            ]
          : constructor_arguments;
      super(...arguments_for_the_product);
      constructor_arguments_of_each_wrapped_object.set(this, arguments_for_the_product);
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
          maximum_unsent_bytes_held_by_one_program:
            settings.maximum_unsent_bytes_held_by_one_program,
        },
        () =>
          run_the_product_fetch_and_note_any_late_alarm(
            state as DurableObjectStateSeenByTheAlarm | undefined,
            env as LateAlarmEnv | undefined,
            () => super.fetch(request_without_the_door),
            (alarm_fire_at_epoch_ms) =>
              read_the_set_alarm_moment_epoch_ms(
                state as object | undefined,
                alarm_fire_at_epoch_ms,
              ),
          ),
      );
    }
  }
  /* DL42: `alarm` is an entry the platform can call, so it is watched too. Only a class that
     really has an alarm handler gets one here: adding the method would change what the
     platform can call. The alarm rings with no recording door of its own; the join kept in
     the home catalog gives it its own kept run, joined to the story that set it. */
  const original_alarm = (OriginalClass.prototype as { alarm?: (...args: unknown[]) => unknown })
    .alarm;
  if (typeof original_alarm === "function") {
    Object.defineProperty(DurableObjectWithRecordingDoor.prototype, "alarm", {
      configurable: true,
      writable: true,
      enumerable: false,
      value: async function alarm(this: object, ...args: unknown[]): Promise<void> {
        const [state, env] =
          constructor_arguments_of_each_wrapped_object.get(this) ?? [];
        const scheduled_time = (args[0] as { scheduledTime?: unknown } | undefined)
          ?.scheduledTime;
        return run_a_late_alarm_with_its_own_kept_run({
          state: state as DurableObjectStateSeenByTheAlarm,
          env: env as LateAlarmEnv,
          settings: {
            ...settings,
            alarm_trigger_words: settings.alarm_trigger_words,
          },
          scheduled_time_epoch_ms:
            typeof scheduled_time === "number" && Number.isFinite(scheduled_time)
              ? scheduled_time
              : undefined,
          run_the_product_alarm: () => original_alarm.apply(this, args),
        });
      },
    });
  }
  return DurableObjectWithRecordingDoor;
}
