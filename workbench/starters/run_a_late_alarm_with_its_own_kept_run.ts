import {
  hand_the_drain_to_wait_until_and_never_throw,
  remember_how_a_late_line_is_sent,
  run_with_dev_log_batch_buffer,
} from "../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import {
  run_with_secret_hiding_for_one_recording,
  type SecretHidingSettingsForOneRecording,
} from "../dev_log_machinery/dev_log_runtime/hide_secrets_while_copying";
import {
  with_call_tree_entered_through_recording_door,
  with_call_tree_for_recording_scope,
} from "../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { mint_time_ordered_unique_string } from "../dev_log_machinery/dev_log_runtime/mint_time_ordered_unique_string";
import {
  read_watched_recording_context,
  run_inside_watched_recording_context,
  WatchedRecordingContext,
} from "../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import type { DevLogServiceBindingEnv } from "../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";
import {
  claim_late_alarm_kept_run_in_the_home_catalog,
  forget_late_alarm_join_in_the_home_catalog,
  record_late_alarm_join_in_the_home_catalog,
  type LateAlarmJoinTransportEnv,
  type LateAlarmKeptRunClaim,
} from "../workbench_program/call_home_catalog_for_home_and_running_bar";
import {
  create_watched_fetch_alarm_join_capture,
  run_with_watched_fetch_alarm_join_capture,
} from "../dev_log_machinery/dev_log_runtime/watched_fetch_alarm_join_capture";
import { build_tier_1_watched_recording_context_for_ceremony } from "./build_tier_1_watched_recording_context_for_ceremony";
import { end_tier_1_watched_recording_with_outcome } from "./end_tier_1_watched_recording_with_outcome";
import { mint_tier_1_recording_key } from "./mint_tier_1_recording_key";

/**
 * DL42 (:282) and the alarm paragraph (:422): a story sets a Durable Object alarm, the story
 * ends, and the alarm rings afterwards. The finished attempt never changes: the alarm's lines
 * are not appended to it. The alarm gets its own kept run, joined to the story by the story's
 * recording key and attempt number, and the join's fields travel on that run's `run ended`.
 *
 * The join itself is the workbench's record, kept in the home catalog, never in the business's
 * storage (RS2). It is written while the story's recording is open, when the product set the
 * alarm, and read again when the platform calls the alarm, which carries no recording door.
 * An alarm that no story set is ordinary temporary work (a tier 2 run where the profile
 * allows it).
 *
 * The two moments `set_at` and `rang_at` are read from the workbench's own clock (real time,
 * CL4): the moment the alarm was set and the moment it rang. The law's sentence for the
 * finished attempt is drawn from them, so it says how long the alarm really took.
 */

/** The part of the Durable Object state the alarm and the set-time note read. */
export type DurableObjectStateSeenByTheAlarm = {
  id: { toString(): string; name?: string };
  storage: { getAlarm?: () => Promise<number | null> };
  waitUntil?: (promise: Promise<unknown>) => void;
};

/** The bindings of the program whose entries are wrapped for the recording door. */
export type LateAlarmEnv = {
  WORKBENCH_HOME_CATALOG?: DurableObjectNamespace;
  DEV_LOG_SERVICE?: { fetch: typeof fetch };
  whether_scratch_watches_are_allowed?: boolean;
};

export type LateAlarmSettings = SecretHidingSettingsForOneRecording & {
  maximum_unsent_bytes_held_by_one_program?: number;
  /** Component-owned words for the trigger label of an alarm-origin temporary run. */
  alarm_trigger_words?: string;
};

/**
 * The trigger shown for an alarm that no story set: the component's own words and the
 * situation id from the Durable Object's name (the part after the first colon when the name
 * carries its shop prefix). Never blank: an alarm-origin temporary run never says "unknown trigger".
 */
export function trigger_words_of_an_alarm_without_a_story(
  alarm_trigger_words: string | undefined,
  state: { id?: { name?: string; toString?: () => string } } | undefined,
): string {
  const component_words = String(alarm_trigger_words ?? "").trim() || "alarm retry";
  const raw_name = String(state?.id?.name || state?.id?.toString?.() || "").trim();
  const situation_id = raw_name.includes(":")
    ? raw_name.slice(raw_name.indexOf(":") + 1).trim()
    : raw_name;
  return situation_id ? `${component_words} · ${situation_id}` : component_words;
}

async function read_the_alarm_safely(
  state: DurableObjectStateSeenByTheAlarm | undefined,
): Promise<number | null> {
  try {
    return (await state?.storage?.getAlarm?.()) ?? null;
  } catch {
    return null;
  }
}

/**
 * Runs one product `fetch` and notes the alarm it set. The platform's alarm is read before and
 * after the product; when it changed, the join is written into the home catalog from the
 * recording open in this flow. A cleared alarm forgets its pending join. Reading is all that is
 * done to the business object, and every fault here is swallowed: watching never changes a
 * product answer (DL4).
 *
 * `read_the_set_alarm_moment_epoch_ms` gives the moment the product really called `setAlarm`
 * for one fire instant, read on the real clock a Durable Object alarm uses (CL4); the join
 * stamps `set_at` with it, never with the moment this fetch returned.
 */
export async function run_the_product_fetch_and_note_any_late_alarm(
  state: DurableObjectStateSeenByTheAlarm | undefined,
  env: LateAlarmEnv | undefined,
  the_fetch: () => Promise<Response> | Response,
  read_the_set_alarm_moment_epoch_ms?: (
    alarm_fire_at_epoch_ms: number,
  ) => number | undefined,
): Promise<Response> {
  const recording = read_watched_recording_context();
  const whether_a_join_store_is_bound = Boolean(
    env?.WORKBENCH_HOME_CATALOG || env?.DEV_LOG_SERVICE,
  );
  if (
    !state ||
    !env ||
    !whether_a_join_store_is_bound ||
    !recording ||
    recording.which_watched_recording_tier !== "tier_1"
  ) {
    // Not a story: an unwatched or temporary call touches no alarm bookkeeping (DL4).
    return the_fetch();
  }
  const alarm_before = await read_the_alarm_safely(state);
  const capture = create_watched_fetch_alarm_join_capture((proxy_env, fields) =>
    record_late_alarm_join_in_the_home_catalog(
      (proxy_env ?? env) as LateAlarmJoinTransportEnv,
      fields,
    ),
  );
  try {
    return await run_with_watched_fetch_alarm_join_capture(capture, () =>
      the_fetch(),
    );
  } finally {
    try {
      /* Await the pre-record and real setAlarm promises the proxy started inside the fetch
         before reading the alarm back, so the set_at moment map and the alarm compare see the
         settled fetches. */
      await capture.wait_for_tracked_promises();
      const alarm_after = await read_the_alarm_safely(state);
      const last_pre_recorded = capture.last_pre_recorded_fire_at_epoch_ms();
      if (
        last_pre_recorded !== null &&
        alarm_after === last_pre_recorded
      ) {
        // The pending join was already recorded before the product set the alarm.
      } else if (last_pre_recorded !== null && alarm_after === null) {
        // The product cleared the alarm during the fetch after a pre-record: forget that join.
        await forget_late_alarm_join_in_the_home_catalog(env, {
          alarm_object_id: String(state.id.toString()),
          alarm_fire_at_epoch_ms: last_pre_recorded,
        });
      } else if (alarm_after !== alarm_before) {
        await note_the_alarm_change(
          state,
          env,
          alarm_before,
          alarm_after,
          read_the_set_alarm_moment_epoch_ms,
        );
      }
    } catch {
      // The join is workbench bookkeeping; its failure never reaches the product (DL4).
    }
  }
}

async function note_the_alarm_change(
  state: DurableObjectStateSeenByTheAlarm | undefined,
  env: LateAlarmEnv | undefined,
  alarm_before: number | null,
  alarm_after: number | null,
  read_the_set_alarm_moment_epoch_ms?: (
    alarm_fire_at_epoch_ms: number,
  ) => number | undefined,
): Promise<void> {
  try {
    if (
      !state ||
      !env ||
      (!env.WORKBENCH_HOME_CATALOG && !env.DEV_LOG_SERVICE)
    ) {
      return;
    }
    const recording = read_watched_recording_context();
    if (
      !recording ||
      recording.which_watched_recording_tier !== "tier_1" ||
      !recording.recording_key_for_tier_1 ||
      recording.attempt_number_for_thing < 1 ||
      !recording.thing_name_for_home_row
    ) {
      return;
    }
    const alarm_object_id = String(state.id.toString());
    if (alarm_after === null) {
      if (alarm_before !== null) {
        await forget_late_alarm_join_in_the_home_catalog(env, {
          alarm_object_id,
          alarm_fire_at_epoch_ms: alarm_before,
        });
      }
      return;
    }
    await record_late_alarm_join_in_the_home_catalog(env, {
      alarm_object_id,
      alarm_object_name: String(state.id.name ?? ""),
      alarm_fire_at_epoch_ms: alarm_after,
      joined_to_recording_key: recording.recording_key_for_tier_1,
      joined_to_attempt_number: recording.attempt_number_for_thing,
      /* CL4: the moment the product called `setAlarm`, read on the real clock, so the
         drawn line counts from the true set instant, not from this fetch's return. */
      set_at: new Date(
        read_the_set_alarm_moment_epoch_ms?.(alarm_after) ?? Date.now(),
      ).toISOString(),
      thing_name: recording.thing_name_for_home_row,
    });
  } catch {
    // The join is workbench bookkeeping; its failure never reaches the product (DL4).
  }
}

/**
 * The alarm entry, wrapped (DL42): a ringing alarm that a story set runs in its own kept run,
 * the run the join names, with the join's fields on its `run ended` (:422). Any other alarm is
 * temporary work. The product's alarm always runs exactly once here, and its answer or error is
 * the one it would have had.
 */
export async function run_a_late_alarm_with_its_own_kept_run(options: {
  state: DurableObjectStateSeenByTheAlarm;
  env: LateAlarmEnv;
  settings: LateAlarmSettings;
  /** The platform's instant for this alarm, when it says it; 0 or undefined when it does not. */
  scheduled_time_epoch_ms?: number;
  run_the_product_alarm: () => Promise<unknown> | unknown;
}): Promise<void> {
  const claim = await claim_the_kept_run_of_this_alarm_if_joined(options);
  if (!claim) {
    return run_the_alarm_as_temporary_work(options);
  }
  let whether_the_product_alarm_ran = false;
  try {
    await run_the_alarm_in_its_kept_run(
      {
        ...options,
        run_the_product_alarm: () => {
          whether_the_product_alarm_ran = true;
          return options.run_the_product_alarm();
        },
      },
      claim,
    );
  } catch (error) {
    if (!whether_the_product_alarm_ran) {
      // The kept run's own ceremony could not start; the product's alarm still runs (DL4).
      return run_the_alarm_as_temporary_work(options);
    }
    throw error;
  }
}

async function claim_the_kept_run_of_this_alarm_if_joined(options: {
  state: DurableObjectStateSeenByTheAlarm;
  env: LateAlarmEnv;
  scheduled_time_epoch_ms?: number;
}): Promise<LateAlarmKeptRunClaim | undefined> {
  const dev_log_service = options.env.DEV_LOG_SERVICE;
  if (!dev_log_service) {
    return undefined;
  }
  try {
    return await claim_late_alarm_kept_run_in_the_home_catalog(
      {
        ...(options.env.WORKBENCH_HOME_CATALOG
          ? { WORKBENCH_HOME_CATALOG: options.env.WORKBENCH_HOME_CATALOG }
          : {}),
        DEV_LOG_SERVICE: dev_log_service,
      },
      {
        alarm_object_id: String(options.state.id.toString()),
        alarm_fire_at_epoch_ms: options.scheduled_time_epoch_ms ?? 0,
        alarm_recording_key: mint_tier_1_recording_key(),
        rang_at: new Date().toISOString(),
      },
    );
  } catch {
    // No kept run could be claimed; the alarm still runs, as temporary work.
    return undefined;
  }
}

async function run_the_alarm_in_its_kept_run(
  options: {
    state: DurableObjectStateSeenByTheAlarm;
    env: LateAlarmEnv;
    settings: LateAlarmSettings;
    run_the_product_alarm: () => Promise<unknown> | unknown;
  },
  claim: LateAlarmKeptRunClaim,
): Promise<void> {
  const dev_log_service = options.env.DEV_LOG_SERVICE;
  if (!dev_log_service) {
    return run_the_alarm_as_temporary_work(options);
  }
  const context = build_tier_1_watched_recording_context_for_ceremony({
    thing_name: claim.thing_name,
    attempt_number_for_thing: claim.attempt_number_for_thing,
    recording_key: claim.join.alarm_recording_key,
    how_started: "from_the_workbench",
  });
  /* The join's fields, exactly as the catalog keeps them: the story this alarm belongs to and
     the two moments of its life (:422, table at :362). */
  const join_fields = {
    joined_to_recording_key: claim.join.joined_to_recording_key,
    joined_to_attempt_number: claim.join.joined_to_attempt_number,
    set_at: claim.join.set_at,
    rang_at: claim.join.rang_at,
  };
  const wait_until =
    typeof options.state.waitUntil === "function"
      ? options.state.waitUntil.bind(options.state)
      : undefined;
  return run_with_dev_log_batch_buffer(
    () => {
      remember_how_a_late_line_is_sent(
        { DEV_LOG_SERVICE: dev_log_service },
        wait_until,
      );
      /* The alarm has no caller, and the story recording's door-entered program already
         starts under call 0 at position 1, so the alarm enters under call 0 at position 2.
         Its call ids 0.2-<start id>-... then never share the story recording's 0.1-... ids,
         while root calls still have called_by "0" (DL42 :282/:422, DL11 :262). */
      return with_call_tree_entered_through_recording_door(
        { calling_call_id: "0", position_under_calling_call: 2 },
        () =>
          run_inside_watched_recording_context(context, () =>
            run_with_secret_hiding_for_one_recording(
              options.env,
              options.settings,
              async () => {
                let whether_the_alarm_threw = false;
                let what_it_threw: unknown;
                let ended_with: {
                  outcome: "finished" | "error";
                  error_message?: string;
                } = { outcome: "finished" };
                try {
                  await options.run_the_product_alarm();
                } catch (error) {
                  whether_the_alarm_threw = true;
                  what_it_threw = error;
                  ended_with = {
                    outcome: "error",
                    error_message:
                      error instanceof Error ? error.message : String(error),
                  };
                }
                try {
                  await end_tier_1_watched_recording_with_outcome(
                    { DEV_LOG_SERVICE: dev_log_service },
                    ended_with,
                    join_fields,
                  );
                } catch {
                  // A failed ending never changes what the product did.
                }
                if (whether_the_alarm_threw) {
                  throw what_it_threw;
                }
              },
            ),
          ),
      );
    },
    {
      maximum_unsent_bytes_held_by_one_program:
        options.settings.maximum_unsent_bytes_held_by_one_program,
    },
  );
}

/** An alarm no story set: a tier 2 run where the profile allows it, or no recording at all. */
async function run_the_alarm_as_temporary_work(options: {
  state: DurableObjectStateSeenByTheAlarm;
  env: LateAlarmEnv;
  settings: LateAlarmSettings;
  run_the_product_alarm: () => Promise<unknown> | unknown;
}): Promise<void> {
  const dev_log_service = options.env.DEV_LOG_SERVICE;
  const wait_until =
    typeof options.state.waitUntil === "function"
      ? options.state.waitUntil.bind(options.state)
      : undefined;
  if (
    !dev_log_service ||
    !wait_until ||
    options.env.whether_scratch_watches_are_allowed === false
  ) {
    await options.run_the_product_alarm();
    return;
  }
  const snapshot = WatchedRecordingContext.create({
    which_watched_recording_tier: "tier_2",
    recording_key_for_tier_1: "",
    ephemeral_watch_key_for_tier_2: mint_time_ordered_unique_string(),
    thing_name_for_home_row: "",
    attempt_number_for_thing: 0,
    how_this_run_was_started_when_known: "alarm_retry",
    trigger_words_for_temporary_run: trigger_words_of_an_alarm_without_a_story(
      options.settings.alarm_trigger_words,
      options.state,
    ),
  });
  const binding: DevLogServiceBindingEnv = { DEV_LOG_SERVICE: dev_log_service };
  return run_with_dev_log_batch_buffer(
    () => {
      remember_how_a_late_line_is_sent(binding, wait_until);
      return with_call_tree_for_recording_scope(() =>
        run_inside_watched_recording_context(snapshot, () =>
          run_with_secret_hiding_for_one_recording(
            options.env,
            options.settings,
            async () => {
              try {
                await options.run_the_product_alarm();
              } finally {
                await hand_the_drain_to_wait_until_and_never_throw(
                  binding,
                  wait_until,
                );
              }
            },
          ),
        ),
      );
    },
    {
      maximum_unsent_bytes_held_by_one_program:
        options.settings.maximum_unsent_bytes_held_by_one_program,
    },
  );
}
