/**
 * WR7: a call into another watched program carries the recording by itself, through the
 * recording door. The entered program restores the recording and the calling call, and its lines
 * hang under that call. A door value that came from outside is always removed.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_the_saving_program_logs_under_the_calling_call_through_the_recording_door.ts
 */
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  make_a_dev_log_service_that_stores_what_it_is_sent,
  run_inside_a_scratch_recording,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import {
  read_the_recording_door_value,
  run_entered_program_with_the_recording_from_the_door,
  wrap_a_class_for_the_recording_door,
  write_the_recording_door_value,
} from "../../dev_log_machinery/dev_log_runtime/recording_door";
import {
  run_inside_watched_recording_context,
  WatchedRecordingContext,
} from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";

const KINDS = { went_in_kind: "function_went_in", came_out_kind: "function_came_out" };

/** A saving program: one class with a fetch, entered through the recording door. */
class SavingProgram {
  async fetch(_request: Request): Promise<Response> {
    run_call_inside_its_frame(KINDS, 0, "save_one_thing", undefined, false, () => [], () => undefined);
    return new Response("saved");
  }
}

async function main(): Promise<void> {
  const name_with_characters_a_header_cannot_hold = "story · é🌹 with\na newline";
  const custom_context = WatchedRecordingContext.create({
    which_watched_recording_tier: "tier_2",
    recording_key_for_tier_1: "",
    ephemeral_watch_key_for_tier_2: "temporary-run-for-the-door-check",
    thing_name_for_home_row: name_with_characters_a_header_cannot_hold,
    attempt_number_for_thing: 0,
    how_this_run_was_started_when_known: "scratch_http_fetch",
    trigger_words_for_temporary_run: "POST /situation/accept_write",
  });
  const roundTrip = run_inside_watched_recording_context(custom_context, () => {
    const wire = write_the_recording_door_value();
    return wire === undefined ? undefined : read_the_recording_door_value(wire);
  });
  expect_that(
    "A recording whose thing name has characters a header cannot hold reaches the door with the same name",
    roundTrip?.recording.thing_name_for_home_row === name_with_characters_a_header_cannot_hold,
    `read back ${JSON.stringify(roundTrip?.recording.thing_name_for_home_row)}`,
  );

  const WrappedSavingProgram = wrap_a_class_for_the_recording_door(SavingProgram, {
    known_secret_field_names_for_redaction: [],
    names_that_are_not_secrets: [],
  });
  const service = make_a_dev_log_service_that_stores_what_it_is_sent();
  const saving_program = new (WrappedSavingProgram as unknown as new (
    ...args: unknown[]
  ) => SavingProgram)({}, service.env);

  const { rows } = await run_inside_a_scratch_recording(async () => {
    run_call_inside_its_frame(KINDS, 0, "the_calling_call", undefined, false, () => [], () => {
      const wire = write_the_recording_door_value();
      if (wire === undefined) {
        throw new Error("No door value was written inside an open recording.");
      }
      return saving_program.fetch(
        new Request("http://saving.test/", { headers: { "x-workbench-recording-door": wire } }),
      );
    });
  }, service);

  const wentInCalls = rows.filter((row) => row.moment === "function_went_in");
  const callingCall = wentInCalls.find((row) => row.called_by === "0" || row.called_by === "");
  const savedCall = wentInCalls.find((row) => row !== callingCall);
  expect_that(
    "The saving program's line hangs under the calling call: its caller is that call",
    wentInCalls.length === 2 && Boolean(callingCall) && savedCall?.called_by === callingCall!.call,
    `calls ${wentInCalls.map((row) => `${row.call} by ${row.called_by}`).join(", ")}`,
  );
  expect_that(
    "The saving program's call is not the calling call itself",
    Boolean(savedCall) && savedCall!.call !== callingCall!.call,
    `calling ${callingCall?.call} saved ${savedCall?.call}`,
  );

  // The wrapped class is the product class plus the door, never the same class.
  expect_that(
    "The wrapped class is a real subclass of the product class, not the same class",
    WrappedSavingProgram !== (SavingProgram as unknown) &&
      new WrappedSavingProgram() instanceof SavingProgram,
    "the wrapped class must extend the product class",
  );

  // No recording: no wire is written, and the entered program runs as written.
  const noRecordingWire = write_the_recording_door_value();
  expect_that(
    "With no active recording there is no wire",
    noRecordingWire === undefined,
    `wire ${String(noRecordingWire)}`,
  );
  let whetherTheEnteredProgramRan = false;
  await run_entered_program_with_the_recording_from_the_door(
    noRecordingWire,
    {
      env: undefined,
      wait_until: undefined,
      known_secret_field_names_for_redaction: [],
      names_that_are_not_secrets: [],
    },
    () => {
      whetherTheEnteredProgramRan = true;
    },
  );
  expect_that(
    "With no wire the entered program still runs as written",
    whetherTheEnteredProgramRan,
    "the work did not run",
  );

  finish_the_check_and_set_the_exit_code();
}

await main();
