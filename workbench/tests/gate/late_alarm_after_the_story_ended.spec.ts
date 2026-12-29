/**
 * T23: a story sets an alarm for 30 seconds later, the story ends, then the alarm rings.
 *
 * Law, low_level_spec.md: DL42 (:282), the alarm paragraph (:422), T23 (:1420), the screen
 * words (:1684) and CL4 (:203); all of them are quoted in the helper
 * `late_alarm_after_the_story_ended.ts`.
 *
 * The driver is workbench-owned test code only, never the situation registrar's product files:
 * the starter opens the tier 1 recording (the story), the story makes one watched call and then
 * one watched call that makes two watched outside calls to a test-owned Durable Object, that
 * object sets the platform alarm 30 seconds after the named clock's instant and then sets it
 * again 15 seconds later (the platform keeps the later one), the story ends, the clock moves 30
 * seconds, and `runDurableObjectAlarm` rings the later alarm. Then the row reads the finished
 * attempt's stored rows before and after the alarm, the alarm line the finished attempt's strip
 * draws (which names the alarm's own kept run), that run's stored lines, the home catalog's join
 * rows for the object before and after it rang, the object's real-clock window around its last
 * `setAlarm` call, and the two screens through the real poll.
 */
import { env, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { beforeEach, describe, it } from "vitest";

import { advance_time_on_clock } from "../../clocks/advance_time_on_clock";
import {
  read_time_from_registry,
  reset_all_movable_clocks_for_isolated_test_run,
} from "../../clocks/movable_clock_registry_for_tests_and_simulation";
import { set_time_in_test } from "../../clocks/set_time_in_test";
import {
  run_an_outside_call_inside_its_frame,
  run_call_inside_its_frame,
} from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import {
  RECORDING_DOOR_HEADER_NAME,
  write_the_recording_door_value,
} from "../../dev_log_machinery/dev_log_runtime/recording_door";
import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import {
  call_home_catalog_for_home_and_running_bar,
  type LateAlarmJoinRow,
} from "../../workbench_program/call_home_catalog_for_home_and_running_bar";
import type { HomeScreenSlice } from "../../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import { read_lines_after, record_a_marked_attempt_row } from "./harness_for_run_store_rows";
import {
  alarm_run_of_attempt_number_of_tile,
  assert_the_alarm_kept_run_shares_no_call_ids_with_the_story,
  assert_the_late_alarm_kept_its_own_run,
  assert_the_rearmed_late_alarm_kept_its_own_run,
  FORTY_FIVE_SECONDS_IN_MILLISECONDS,
  html_of_one_home_tile,
  NINETY_SECONDS_IN_MILLISECONDS,
  SET_THE_ALARM_AGAIN_FUNCTION_NAME,
  SET_THE_ALARM_FUNCTION_NAME,
  SET_THE_ALARM_PATH,
  THE_ALARM_OBJECT_NAME,
  THE_DOOR_ENTERED_ALARM_OBJECT_NAME,
  THE_DOOR_ENTERED_STORY_THING,
  THE_INSTANT_THE_STORY_STARTS,
  THE_NAMED_CLOCK_FOR_THE_LATE_ALARM,
  THE_REARMED_ALARM_OBJECT_NAME,
  THE_REARMED_STORY_THING,
  THE_STORY_SETS_THE_ALARM_FUNCTION_NAME,
  THE_STORY_WORK_FUNCTION_NAME,
  THE_THING_THAT_SETS_THE_ALARM,
  THIRTY_SECONDS_IN_MILLISECONDS,
  whether_tile_carries_alarm_run_of_attempt_number_field,
  type HomeSnapshotForTheLateAlarm,
  type HomeTileSnapshotForTheLateAlarm,
  type LateAlarmStoryDurableObjectBeforeWrapping,
  type RunStripAlarmFieldsForTheRow,
  type TraceOfTheDoorEnteredLateAlarm,
  type TraceOfTheLateAlarm,
  type TraceOfTheRearmedLateAlarm,
} from "./late_alarm_after_the_story_ended";
import { one_open_tab, poll_the_workbench_program, type PollAnswerForGate } from "./poll_boxes_and_trigger";
import { draw_home_html, record_an_attempt_row } from "./story_on_home_rows";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * The gate pool's env as this row uses it. `LATE_ALARM_STORY` is the test-owned Durable Object
 * binding the gate's own Wrangler file declares; the ambient Env type does not list it, so the
 * row names it here.
 */
type GateEnvForTheLateAlarm = {
  RUN_STORE: DurableObjectNamespace;
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
  WORKBENCH_PROGRAM: { fetch: typeof fetch };
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  LATE_ALARM_STORY: DurableObjectNamespace;
};

const gate_env = env as unknown as GateEnvForTheLateAlarm;

/** The poll answer with the strip fields this row reads (:422, :1684) and the Home slice. */
type PollAnswerForTheLateAlarm = PollAnswerForGate & {
  run_strip_screen_slice?: RunStripAlarmFieldsForTheRow;
  home_screen_slice?: HomeScreenSlice;
};

/** One real poll of one run tab, through the workbench program's own handler. */
async function poll_the_run(recording_key: string): Promise<PollAnswerForTheLateAlarm> {
  const poll = await poll_the_workbench_program(gate_env, {
    open_watch_tabs: [one_open_tab(recording_key)],
  });
  if (poll.status !== 200 || !poll.answer) {
    throw new Error(`The poll of ${recording_key} failed with status ${poll.status}.`);
  }
  return poll.answer as PollAnswerForTheLateAlarm;
}

/**
 * One real Home poll with no open tab, then the poll's Home slice drawn through the real
 * renderer, with each checked attempt's tile read from the Home answer and its drawn HTML.
 */
async function poll_the_home_snapshot_for_the_late_alarm(args: {
  story_recording_key: string;
  alarm_recording_key: string;
  later_attempt_recording_key?: string;
}): Promise<HomeSnapshotForTheLateAlarm> {
  const poll = await poll_the_workbench_program(gate_env, {
    which_screen_is_visible: "home",
    open_watch_tabs: [],
  });
  if (poll.status !== 200 || !poll.answer) {
    throw new Error(`The Home poll failed with status ${poll.status}.`);
  }
  const slice = (poll.answer as PollAnswerForTheLateAlarm).home_screen_slice;
  if (!slice) {
    throw new Error("The Home poll answer has no home_screen_slice.");
  }
  const drawn_home_html = draw_home_html(
    slice,
    slice.shown_day_key,
    "what_ran_this_day",
  );
  const rows = slice.rows.filter(
    (row) => row.thing_name === THE_THING_THAT_SETS_THE_ALARM,
  );
  const row = rows[0];
  const latest_tile = row?.latest_tile ?? null;
  const tiles = row
    ? [...(row.latest_tile ? [row.latest_tile] : []), ...row.small_tiles]
    : [];
  const snapshot_of_tile = (
    recording_key: string,
  ): HomeTileSnapshotForTheLateAlarm | null => {
    const tile = tiles.find((candidate) => candidate.recording_key === recording_key);
    if (!tile) {
      return null;
    }
    return {
      recording_key,
      attempt_number_for_thing: tile.attempt_number_for_thing,
      whether_large_tile:
        latest_tile !== null && latest_tile.recording_key === recording_key,
      whether_field_is_present:
        whether_tile_carries_alarm_run_of_attempt_number_field(tile),
      alarm_run_of_attempt_number: alarm_run_of_attempt_number_of_tile(tile),
      drawn_tile_html: html_of_one_home_tile(drawn_home_html, recording_key),
    };
  };
  return {
    thing_row_count: rows.length,
    alarm_run_tile: snapshot_of_tile(args.alarm_recording_key),
    story_attempt_tile: snapshot_of_tile(args.story_recording_key),
    later_attempt_tile: args.later_attempt_recording_key
      ? snapshot_of_tile(args.later_attempt_recording_key)
      : null,
  };
}

/**
 * The program rows of one run store object, read through the pool's own access to it. They are
 * part of the finished attempt's stored rows: a delivery that reaches its run store writes its
 * program row before RS10 refuses its lines, so this is where "an alarm's lines were sent to the
 * finished attempt" is visible even though RS10 keeps the lines themselves out.
 */
async function the_program_rows_of_the_run_store(
  stub: DurableObjectStub,
): Promise<string[]> {
  return runInDurableObject(stub, (_instance, state) =>
    state.storage.sql
      .exec("SELECT program FROM programs ORDER BY program")
      .toArray()
      .map((row) => String(row.program)),
  );
}

/**
 * The alarm join rows the home catalog holds for one alarm object, read through the catalog's
 * own listing operation (DL42, :422). A row is pending until its alarm rings: the ringing alarm
 * writes its kept run's recording key on it.
 */
async function the_alarm_join_rows_of(
  alarm_object_id: string,
): Promise<LateAlarmJoinRow[]> {
  const catalog = await call_home_catalog_for_home_and_running_bar({
    WORKBENCH_HOME_CATALOG: gate_env.WORKBENCH_HOME_CATALOG,
  });
  return catalog.late_alarm_joins.filter(
    (join_row) => join_row.alarm_object_id === alarm_object_id,
  );
}

/**
 * The whole T23 story: attempt 3 of the thing sets an alarm on a test-owned Durable Object
 * inside a tier 1 recording (then sets it again for a later instant), the recording ends, the
 * named clock reaches the alarm's instant, the alarm rings, and everything is read.
 */
async function follow_the_late_alarm_through_the_product(): Promise<TraceOfTheLateAlarm> {
  // Two earlier attempts, so the story that sets the alarm is attempt 3: the law's screen words
  // are "set by attempt 3" (:422, T23).
  for (const earlier_attempt of ["earlier-attempt-1", "earlier-attempt-2"]) {
    await record_a_marked_attempt_row(
      gate_env,
      THE_THING_THAT_SETS_THE_ALARM,
      earlier_attempt,
    );
  }

  const namespace = gate_env.LATE_ALARM_STORY;
  const the_alarm_object = namespace.get(
    namespace.idFromName(THE_ALARM_OBJECT_NAME),
  );

  let story_recording_key = "";
  let story_attempt_number = 0;
  let the_first_fire_at_epoch_ms = 0;
  let the_later_fire_at_epoch_ms = 0;
  await begin_tier_1_watched_recording_for_thing(
    gate_env as never,
    { thing_name: THE_THING_THAT_SETS_THE_ALARM, how_started: "gate" },
    async (ceremony) => {
      story_recording_key = ceremony.recording_key;
      story_attempt_number = ceremony.attempt_number_for_thing;
      try {
        // The story's own watched work, so the finished attempt has content of its own.
        run_call_inside_its_frame(
          {
            went_in_kind: "function_went_in",
            came_out_kind: "function_came_out",
          },
          0,
          THE_STORY_WORK_FUNCTION_NAME,
          undefined,
          false,
          () => [],
          () => undefined,
        );

        // The alarm, 30 seconds after the named clock's instant, then set again for 45
        // seconds: the platform keeps the later one. Both outside calls are made inside one
        // watched call of the story. The request is the argument array's own request, so the
        // recording door value the frame writes is the one sent.
        const the_clock_epoch_ms = Date.parse(
          read_time_from_registry(THE_NAMED_CLOCK_FOR_THE_LATE_ALARM),
        );
        the_first_fire_at_epoch_ms =
          the_clock_epoch_ms + THIRTY_SECONDS_IN_MILLISECONDS;
        the_later_fire_at_epoch_ms =
          the_clock_epoch_ms + FORTY_FIVE_SECONDS_IN_MILLISECONDS;
        await run_call_inside_its_frame(
          {
            went_in_kind: "function_went_in",
            came_out_kind: "function_came_out",
          },
          0,
          THE_STORY_SETS_THE_ALARM_FUNCTION_NAME,
          undefined,
          false,
          () => [],
          async () => {
            for (const [fire_at_epoch_ms, function_name] of [
              [the_first_fire_at_epoch_ms, SET_THE_ALARM_FUNCTION_NAME],
              [the_later_fire_at_epoch_ms, SET_THE_ALARM_AGAIN_FUNCTION_NAME],
            ] as const) {
              const arguments_ = [
                new Request(`https://late-alarm-story${SET_THE_ALARM_PATH}`, {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ fire_at_epoch_ms }),
                }),
              ];
              await run_an_outside_call_inside_its_frame(
                0,
                function_name,
                the_alarm_object,
                arguments_,
                () => the_alarm_object.fetch(arguments_[0] as Request),
              );
            }
          },
        );
      } finally {
        await end_tier_1_watched_recording_with_outcome(gate_env as never, {
          outcome: "finished",
        });
      }
    },
  );

  // The object's own facts the row checks against: which object it is, and the real-clock
  // window it read around its last setAlarm call (CL4).
  const the_alarm_objects_facts = await runInDurableObject(
    the_alarm_object,
    (instance, state) => ({
      alarm_object_id: String(state.id.toString()),
      window_of_the_last_alarm_set: (
        instance as unknown as LateAlarmStoryDurableObjectBeforeWrapping
      ).window_of_the_last_alarm_set,
    }),
  );
  const the_join_rows_before_ringing = await the_alarm_join_rows_of(
    the_alarm_objects_facts.alarm_object_id,
  );

  const story_run_store = gate_env.RUN_STORE.get(
    gate_env.RUN_STORE.idFromName(story_recording_key),
  );
  const the_finished_attempts_rows_before = (
    await read_lines_after(story_run_store, 0)
  ).lines;
  const the_finished_attempts_program_rows_before =
    await the_program_rows_of_the_run_store(story_run_store);
  // The first poll applies the stored ending to the attempt row (DL18); the second reads the
  // finished screen the page settles on, so the two screens are compared like with like.
  await poll_the_run(story_recording_key);
  const the_finished_attempts_screen_before = await poll_the_run(
    story_recording_key,
  );

  advance_time_on_clock(THE_NAMED_CLOCK_FOR_THE_LATE_ALARM, {
    milliseconds: THIRTY_SECONDS_IN_MILLISECONDS,
  });
  await runDurableObjectAlarm(the_alarm_object);
  const the_join_rows_after_ringing = await the_alarm_join_rows_of(
    the_alarm_objects_facts.alarm_object_id,
  );

  const the_finished_attempts_rows_after = (
    await read_lines_after(story_run_store, 0)
  ).lines;
  const the_finished_attempts_program_rows_after =
    await the_program_rows_of_the_run_store(story_run_store);
  const the_finished_attempts_screen_after = await poll_the_run(
    story_recording_key,
  );
  // The strip's alarm line is the product's own route to the alarm's kept run: the key the
  // page opens when the line is clicked (:422, :1684), never a Durable Object id.
  const the_alarm_lines =
    the_finished_attempts_screen_after.run_strip_screen_slice?.late_alarm_lines ?? [];
  const the_alarms_recording_key =
    the_alarm_lines.length === 1 ? the_alarm_lines[0]!.alarm_recording_key : "";
  const the_alarms_screen = the_alarms_recording_key
    ? await poll_the_run(the_alarms_recording_key)
    : null;
  const the_alarms_stored_lines = the_alarms_recording_key
    ? (
        await read_lines_after(
          gate_env.RUN_STORE.get(
            gate_env.RUN_STORE.idFromName(the_alarms_recording_key),
          ),
          0,
        )
      ).lines
    : [];

  const the_home_after_ringing =
    await poll_the_home_snapshot_for_the_late_alarm({
      story_recording_key,
      alarm_recording_key: the_alarms_recording_key,
    });
  // One later attempt of the same thing on the same day makes the alarm kept run a small
  // older tile; the Home snapshot after it proves both the small tile and the new latest tile.
  const the_later_attempt_recording_key = "later-attempt-after-the-late-alarm";
  await record_an_attempt_row(gate_env, {
    thing_name: THE_THING_THAT_SETS_THE_ALARM,
    recording_key: the_later_attempt_recording_key,
    started_at: new Date().toISOString(),
  });
  const the_home_after_later_attempt =
    await poll_the_home_snapshot_for_the_late_alarm({
      story_recording_key,
      alarm_recording_key: the_alarms_recording_key,
      later_attempt_recording_key: the_later_attempt_recording_key,
    });

  return {
    story_recording_key,
    story_attempt_number,
    finished_lines_before: the_finished_attempts_rows_before,
    finished_lines_after: the_finished_attempts_rows_after,
    finished_program_rows_before: the_finished_attempts_program_rows_before,
    finished_program_rows_after: the_finished_attempts_program_rows_after,
    finished_screen_before: the_finished_attempts_screen_before,
    finished_screen_after: the_finished_attempts_screen_after,
    late_alarm_lines: the_alarm_lines,
    alarm_screen: the_alarms_screen,
    alarm_stored_lines: the_alarms_stored_lines,
    alarm_set_by_words:
      the_alarms_screen?.run_strip_screen_slice?.set_by_words ?? null,
    the_first_fire_at_epoch_ms,
    the_later_fire_at_epoch_ms,
    alarm_join_rows_before_ringing: the_join_rows_before_ringing,
    alarm_join_rows_after_ringing: the_join_rows_after_ringing,
    window_of_the_last_alarm_set:
      the_alarm_objects_facts.window_of_the_last_alarm_set,
    home_after_ringing: the_home_after_ringing,
    home_after_later_attempt: the_home_after_later_attempt,
  };
}

/**
 * The re-armed alarm's scenario: attempt 3 of a fresh thing sets the alarm for one future
 * instant inside a tier 1 recording; the recording ends; outside the story the object's alarm
 * is re-armed to a new future instant with no recording door, so the catalog's pending join
 * still holds the story's first set; then the wrapped alarm entry rings with the platform's
 * alarm info for the re-armed instant. The catalog's join, the kept run and the screens are read.
 */
async function follow_the_rearmed_late_alarm_through_the_product(): Promise<TraceOfTheRearmedLateAlarm> {
  for (const earlier_attempt of [
    "earlier-rearmed-attempt-1",
    "earlier-rearmed-attempt-2",
  ]) {
    await record_a_marked_attempt_row(
      gate_env,
      THE_REARMED_STORY_THING,
      earlier_attempt,
    );
  }

  const namespace = gate_env.LATE_ALARM_STORY;
  const the_alarm_object = namespace.get(
    namespace.idFromName(THE_REARMED_ALARM_OBJECT_NAME),
  );

  let story_recording_key = "";
  let story_attempt_number = 0;
  let the_first_fire_at_epoch_ms = 0;
  let the_rearmed_fire_at_epoch_ms = 0;
  await begin_tier_1_watched_recording_for_thing(
    gate_env as never,
    { thing_name: THE_REARMED_STORY_THING, how_started: "gate" },
    async (ceremony) => {
      story_recording_key = ceremony.recording_key;
      story_attempt_number = ceremony.attempt_number_for_thing;
      try {
        const the_clock_epoch_ms = Date.parse(
          read_time_from_registry(THE_NAMED_CLOCK_FOR_THE_LATE_ALARM),
        );
        the_first_fire_at_epoch_ms =
          the_clock_epoch_ms + THIRTY_SECONDS_IN_MILLISECONDS;
        the_rearmed_fire_at_epoch_ms =
          the_clock_epoch_ms + NINETY_SECONDS_IN_MILLISECONDS;
        await run_call_inside_its_frame(
          {
            went_in_kind: "function_went_in",
            came_out_kind: "function_came_out",
          },
          0,
          THE_STORY_SETS_THE_ALARM_FUNCTION_NAME,
          undefined,
          false,
          () => [],
          async () => {
            const arguments_ = [
              new Request(`https://late-alarm-story${SET_THE_ALARM_PATH}`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  fire_at_epoch_ms: the_first_fire_at_epoch_ms,
                }),
              }),
            ];
            await run_an_outside_call_inside_its_frame(
              0,
              SET_THE_ALARM_FUNCTION_NAME,
              the_alarm_object,
              arguments_,
              () => the_alarm_object.fetch(arguments_[0] as Request),
            );
          },
        );
      } finally {
        await end_tier_1_watched_recording_with_outcome(gate_env as never, {
          outcome: "finished",
        });
      }
    },
  );

  // The object's own facts: its id and the real-clock window around the story's setAlarm (CL4).
  const the_alarm_objects_facts = await runInDurableObject(
    the_alarm_object,
    (instance, state) => ({
      alarm_object_id: String(state.id.toString()),
      window_of_the_last_alarm_set: (
        instance as unknown as LateAlarmStoryDurableObjectBeforeWrapping
      ).window_of_the_last_alarm_set,
    }),
  );

  // Re-arm the platform alarm to the new instant after the story ended, with no recording
  // door: the catalog's pending join is not rewritten and still names the story's first set.
  await runInDurableObject(the_alarm_object, async (_instance, state) => {
    await state.storage.setAlarm(the_rearmed_fire_at_epoch_ms);
  });
  const the_join_rows_before_ringing = await the_alarm_join_rows_of(
    the_alarm_objects_facts.alarm_object_id,
  );

  const story_run_store = gate_env.RUN_STORE.get(
    gate_env.RUN_STORE.idFromName(story_recording_key),
  );
  const the_finished_attempts_rows_before = (
    await read_lines_after(story_run_store, 0)
  ).lines;
  const the_finished_attempts_program_rows_before =
    await the_program_rows_of_the_run_store(story_run_store);
  await poll_the_run(story_recording_key);
  const the_finished_attempts_screen_before = await poll_the_run(
    story_recording_key,
  );

  // Ring the real wrapped alarm entry at the re-armed instant, with the platform's alarm
  // info: the wrapper reads `scheduledTime` from this argument.
  await runInDurableObject(the_alarm_object, async (instance, state) => {
    const stored_alarm_epoch_ms = await state.storage.getAlarm();
    if (stored_alarm_epoch_ms !== the_rearmed_fire_at_epoch_ms) {
      throw new Error(
        `Rearming the alarm did not store the new instant ${the_rearmed_fire_at_epoch_ms}; getAlarm returned ${String(stored_alarm_epoch_ms)}.`,
      );
    }
    await state.storage.deleteAlarm();
    await (
      instance as unknown as {
        alarm: (info: {
          scheduledTime: number;
          retryCount: number;
          isRetry: boolean;
        }) => Promise<void>;
      }
    ).alarm({
      scheduledTime: the_rearmed_fire_at_epoch_ms,
      retryCount: 0,
      isRetry: false,
    });
  });
  const the_join_rows_after_ringing = await the_alarm_join_rows_of(
    the_alarm_objects_facts.alarm_object_id,
  );

  const the_finished_attempts_rows_after = (
    await read_lines_after(story_run_store, 0)
  ).lines;
  const the_finished_attempts_program_rows_after =
    await the_program_rows_of_the_run_store(story_run_store);
  const the_finished_attempts_screen_after = await poll_the_run(
    story_recording_key,
  );
  const the_alarm_lines =
    the_finished_attempts_screen_after.run_strip_screen_slice?.late_alarm_lines ??
    [];
  const the_alarms_recording_key =
    the_alarm_lines.length === 1 ? the_alarm_lines[0]!.alarm_recording_key : "";
  const the_alarms_screen = the_alarms_recording_key
    ? await poll_the_run(the_alarms_recording_key)
    : null;
  const the_alarms_stored_lines = the_alarms_recording_key
    ? (
        await read_lines_after(
          gate_env.RUN_STORE.get(
            gate_env.RUN_STORE.idFromName(the_alarms_recording_key),
          ),
          0,
        )
      ).lines
    : [];

  return {
    story_recording_key,
    story_attempt_number,
    finished_lines_before: the_finished_attempts_rows_before,
    finished_lines_after: the_finished_attempts_rows_after,
    finished_program_rows_before: the_finished_attempts_program_rows_before,
    finished_program_rows_after: the_finished_attempts_program_rows_after,
    finished_screen_before: the_finished_attempts_screen_before,
    finished_screen_after: the_finished_attempts_screen_after,
    late_alarm_lines: the_alarm_lines,
    alarm_screen: the_alarms_screen,
    alarm_stored_lines: the_alarms_stored_lines,
    alarm_set_by_words:
      the_alarms_screen?.run_strip_screen_slice?.set_by_words ?? null,
    the_first_fire_at_epoch_ms,
    the_rearmed_fire_at_epoch_ms,
    alarm_join_rows_before_ringing: the_join_rows_before_ringing,
    alarm_join_rows_after_ringing: the_join_rows_after_ringing,
    window_of_the_last_alarm_set:
      the_alarm_objects_facts.window_of_the_last_alarm_set,
  };
}

/**
 * The door-entered alarm's scenario: the story has no open call frame of its own; it enters a
 * fresh alarm object straight through the recording door, so the object's program starts at
 * call 0 position 1 and its watched work lines are stored in the story recording under
 * `0.1-...` call ids. The story ends, the wrapped alarm rings and gets its own kept run, and
 * both runs' stored lines are read to compare their call ids.
 */
async function follow_the_door_entered_late_alarm_through_the_product(): Promise<TraceOfTheDoorEnteredLateAlarm> {
  const namespace = gate_env.LATE_ALARM_STORY;
  const the_alarm_object = namespace.get(
    namespace.idFromName(THE_DOOR_ENTERED_ALARM_OBJECT_NAME),
  );

  let story_recording_key = "";
  await begin_tier_1_watched_recording_for_thing(
    gate_env as never,
    { thing_name: THE_DOOR_ENTERED_STORY_THING, how_started: "gate" },
    async (ceremony) => {
      story_recording_key = ceremony.recording_key;
      try {
        const the_clock_epoch_ms = Date.parse(
          read_time_from_registry(THE_NAMED_CLOCK_FOR_THE_LATE_ALARM),
        );
        const the_fire_at_epoch_ms =
          the_clock_epoch_ms + THIRTY_SECONDS_IN_MILLISECONDS;
        const door_wire = write_the_recording_door_value();
        if (!door_wire) {
          throw new Error(
            "The story recording was open, so the recording door wire must exist.",
          );
        }
        const response = await the_alarm_object.fetch(
          new Request(`https://late-alarm-story${SET_THE_ALARM_PATH}`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              [RECORDING_DOOR_HEADER_NAME]: door_wire,
            },
            body: JSON.stringify({ fire_at_epoch_ms: the_fire_at_epoch_ms }),
          }),
        );
        if (!response.ok) {
          throw new Error(
            `The door-entered alarm object refused the set: ${response.status} ${await response.text()}`,
          );
        }
      } finally {
        await end_tier_1_watched_recording_with_outcome(gate_env as never, {
          outcome: "finished",
        });
      }
    },
  );

  await runDurableObjectAlarm(the_alarm_object);
  const story_screen = await poll_the_run(story_recording_key);
  const alarm_lines =
    story_screen.run_strip_screen_slice?.late_alarm_lines ?? [];
  const alarm_recording_key =
    alarm_lines.length === 1 ? alarm_lines[0]!.alarm_recording_key : "";
  const story_stored_lines = (
    await read_lines_after(
      gate_env.RUN_STORE.get(
        gate_env.RUN_STORE.idFromName(story_recording_key),
      ),
      0,
    )
  ).lines;
  const alarm_stored_lines = alarm_recording_key
    ? (
        await read_lines_after(
          gate_env.RUN_STORE.get(
            gate_env.RUN_STORE.idFromName(alarm_recording_key),
          ),
          0,
        )
      ).lines
    : [];
  return { story_recording_key, story_stored_lines, alarm_stored_lines };
}

describe("T23: a late alarm's own kept run", () => {
  beforeEach(() => {
    reset_all_movable_clocks_for_isolated_test_run();
    set_time_in_test(THE_NAMED_CLOCK_FOR_THE_LATE_ALARM, THE_INSTANT_THE_STORY_STARTS);
  });

  it("the finished attempt never changes, the alarm gets its own kept run joined to the story, and the two screens say so", async () => {
    const bindings = env as unknown as Record<string, string | undefined>;
    const raw_broken_version =
      bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
    const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
      ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
      : undefined;
    let trace: TraceOfTheLateAlarm | undefined;
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        trace = await follow_the_late_alarm_through_the_product();
      },
      expect_the_row: () => {
        if (!trace) {
          throw new Error("The trace was never made.");
        }
        assert_the_late_alarm_kept_its_own_run(trace);
      },
    });
  });

  it("a re-armed alarm after the story ended claims its pending join and gets its own kept run", async () => {
    const bindings = env as unknown as Record<string, string | undefined>;
    const raw_broken_version =
      bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
    const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
      ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
      : undefined;
    let trace: TraceOfTheRearmedLateAlarm | undefined;
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        trace = await follow_the_rearmed_late_alarm_through_the_product();
      },
      expect_the_row: () => {
        if (!trace) {
          throw new Error("The trace was never made.");
        }
        assert_the_rearmed_late_alarm_kept_its_own_run(trace);
      },
    });
  });

  it("the alarm's kept run never shares call ids with the story recording's own door-entered calls", async () => {
    const bindings = env as unknown as Record<string, string | undefined>;
    const raw_broken_version =
      bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
    const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
      ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
      : undefined;
    let trace: TraceOfTheDoorEnteredLateAlarm | undefined;
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        trace = await follow_the_door_entered_late_alarm_through_the_product();
      },
      expect_the_row: () => {
        if (!trace) {
          throw new Error("The trace was never made.");
        }
        assert_the_alarm_kept_run_shares_no_call_ids_with_the_story(trace);
      },
    });
  });
});
