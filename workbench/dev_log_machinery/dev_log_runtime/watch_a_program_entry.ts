import {
  hand_the_drain_to_wait_until_and_never_throw,
  remember_how_a_late_line_is_sent,
  run_with_dev_log_batch_buffer,
  whether_a_batch_buffer_is_in_scope,
  type UnsentLinesCapSettings,
} from "./hold_dev_log_lines_until_send";
import { run_with_secret_hiding_for_one_recording } from "./hide_secrets_while_copying";
import { with_call_tree_for_recording_scope } from "./maintain_call_tree_state_for_run";
import { mint_time_ordered_unique_string } from "./mint_time_ordered_unique_string";
import type { DevLogServiceBindingEnv } from "./push_dev_log_batch_to_dev_log_service";
import {
  run_inside_watched_recording_context,
  WatchedRecordingContext,
  whether_watched_recording_context_is_active,
} from "./read_watched_recording_context";
import { wrap_a_class_for_the_recording_door } from "./recording_door";

/**
 * In piece 10.2 the entry wrap wraps the default `fetch` export and every exported class of the
 * entry file. `alarm`, queue and scheduled entries are wrapped in piece 10.7.
 *
 * The settings are the recording settings of the active profile, written into the copy by the
 * build step as one literal object, plus the two lists of the program's `workbench.toml`:
 * `names_that_are_not_secrets` and `paths_never_watched`. No other setting enters the copy: the
 * view depth and the simulation controls are read by the workbench program, and the log
 * service's memory cap is read by the log service.
 */
export type RecordingSettingsInTheCopy = {
  whether_all_moment_kinds_are_recorded: boolean;
  maximum_moment_lines_per_watched_call: number;
  maximum_loop_iterations_logged_per_loop: number;
  maximum_unsent_bytes_held_by_one_program: number;
  known_secret_field_names_for_redaction: string[];
  names_that_are_not_secrets: string[];
  paths_never_watched: string[];
  /** Component-owned words for the trigger of an alarm-origin temporary run. */
  alarm_trigger_words?: string;
};

type EnvWithScratchSwitch = DevLogServiceBindingEnv & {
  whether_scratch_watches_are_allowed?: boolean;
};

type WorkerHandler = (
  request: Request,
  env: EnvWithScratchSwitch,
  ctx: ExecutionContext,
) => Promise<Response> | Response;

async function run_the_product_then_send_what_it_recorded(
  run_the_product: () => Promise<Response> | Response,
  env: EnvWithScratchSwitch,
  wait_until: ((promise: Promise<unknown>) => void) | undefined,
): Promise<Response> {
  try {
    return await run_the_product();
  } finally {
    await hand_the_drain_to_wait_until_and_never_throw(env, wait_until);
  }
}

/**
 * Wraps one fetch handler. A path in `paths_never_watched` runs with no recording: no key and no
 * line. A recording already open (a starter, the gate) is joined, never reopened. Otherwise the
 * handler opens a temporary run with a new ephemeral watch key (WR11), whose trigger words are
 * the method and path of this request, and hands its drain to `waitUntil`.
 * `whether_to_keep_the_trigger_words` is the fault a gate row switches on: the old empty trigger.
 */
export function watch_one_fetch_handler(
  original_fetch: WorkerHandler,
  settings: RecordingSettingsInTheCopy,
  options: { whether_to_keep_the_trigger_words?: boolean } = {},
): WorkerHandler {
  const paths_never_watched = new Set(settings.paths_never_watched ?? []);
  return async (request, env, ctx) => {
    const url = new URL(request.url);
    if (paths_never_watched.has(url.pathname) || !settings.whether_all_moment_kinds_are_recorded) {
      return original_fetch(request, env, ctx);
    }
    const run_the_product = () => original_fetch(request, env, ctx);
    const wait_until =
      typeof ctx?.waitUntil === "function" ? ctx.waitUntil.bind(ctx) : undefined;
    const the_cap_of_this_copy: UnsentLinesCapSettings = {
      maximum_unsent_bytes_held_by_one_program:
        settings.maximum_unsent_bytes_held_by_one_program,
    };
    // DL43: a wait in the product sends the held lines soon, so the dev log binding and
    // `waitUntil` are remembered before the product runs, not only when the recording ends.
    const remember_how_this_requests_lines_are_sent = (): void => {
      remember_how_a_late_line_is_sent(env, wait_until);
    };
    if (whether_watched_recording_context_is_active()) {
      if (whether_a_batch_buffer_is_in_scope()) {
        remember_how_this_requests_lines_are_sent();
        return run_the_product();
      }
      return run_with_dev_log_batch_buffer(
        () => {
          remember_how_this_requests_lines_are_sent();
          return run_the_product_then_send_what_it_recorded(run_the_product, env, wait_until);
        },
        the_cap_of_this_copy,
      );
    }
    if (env.whether_scratch_watches_are_allowed === false) {
      return run_the_product();
    }
    const snapshot = WatchedRecordingContext.create({
      which_watched_recording_tier: "tier_2",
      recording_key_for_tier_1: "",
      ephemeral_watch_key_for_tier_2: mint_time_ordered_unique_string(),
      thing_name_for_home_row: "",
      attempt_number_for_thing: 0,
      how_this_run_was_started_when_known: "scratch_http_fetch",
      trigger_words_for_temporary_run:
        options.whether_to_keep_the_trigger_words === false
          ? ""
          : `${request.method} ${url.pathname}`,
    });
    return run_with_dev_log_batch_buffer(
      () => {
        remember_how_this_requests_lines_are_sent();
        return with_call_tree_for_recording_scope(() =>
          run_inside_watched_recording_context(snapshot, () =>
            run_with_secret_hiding_for_one_recording(env, settings, () =>
              run_the_product_then_send_what_it_recorded(run_the_product, env, wait_until),
            ),
          ),
        );
      },
      the_cap_of_this_copy,
    );
  };
}

/** Wraps one exported class so each request through it restores the recording from the door. */
export function watch_one_exported_class(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  the_class: new (...args: any[]) => { fetch(request: Request): Promise<Response> | Response },
  settings: RecordingSettingsInTheCopy,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): new (...args: any[]) => { fetch(request: Request): Promise<Response> | Response } {
  return wrap_a_class_for_the_recording_door(the_class, {
    known_secret_field_names_for_redaction: settings.known_secret_field_names_for_redaction,
    names_that_are_not_secrets: settings.names_that_are_not_secrets,
    maximum_unsent_bytes_held_by_one_program:
      settings.maximum_unsent_bytes_held_by_one_program,
    alarm_trigger_words: settings.alarm_trigger_words,
  });
}

/** A named export: a class is wrapped for the recording door; anything else is unchanged. */
export function watch_an_exported_value(
  value: unknown,
  settings: RecordingSettingsInTheCopy,
): unknown {
  return whether_it_is_a_class(value) ? watch_one_exported_class(value as never, settings) : value;
}

/**
 * The general entry: an export that is a fetch handler or an object holding one is wrapped for
 * recording; an export that is a class is wrapped for the door.
 */
export function watch_a_program_entry(
  entry: unknown,
  settings: RecordingSettingsInTheCopy,
): unknown {
  if (typeof entry === "function") {
    return watch_one_fetch_handler(entry as WorkerHandler, settings);
  }
  if (entry && typeof entry === "object") {
    const fetch = (entry as { fetch?: unknown }).fetch;
    if (typeof fetch === "function") {
      return {
        ...(entry as object),
        fetch: watch_one_fetch_handler(fetch as WorkerHandler, settings),
      };
    }
    if (whether_it_is_a_class(entry)) {
      return watch_one_exported_class(entry as never, settings);
    }

  }
  return entry;
}

function whether_it_is_a_class(value: unknown): boolean {
  if (typeof value !== "function") {
    return false;
  }
  const text = Function.prototype.toString.call(value);
  return /^class[\s{]/.test(text);
}
