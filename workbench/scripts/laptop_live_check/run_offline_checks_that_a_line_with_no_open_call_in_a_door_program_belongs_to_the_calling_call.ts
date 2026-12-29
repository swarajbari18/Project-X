/**
 * DL11, WR7: a line written by a door program while none of its own calls is open belongs to
 * the call that entered it, not to no call. After its own call came out, the same holds. The
 * program that opened the recording keeps call 0 for a line with no open call.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_line_with_no_open_call_in_a_door_program_belongs_to_the_calling_call.ts
 */
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  make_a_dev_log_service_that_stores_what_it_is_sent,
  run_inside_a_scratch_recording,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { make_one_line_where_this_flow_stands_now } from "../../dev_log_machinery/dev_log_runtime/make_one_line";
import {
  run_entered_program_with_the_recording_from_the_door,
  write_the_recording_door_value,
} from "../../dev_log_machinery/dev_log_runtime/recording_door";

const KINDS = { went_in_kind: "function_went_in", came_out_kind: "function_came_out" };

async function main(): Promise<void> {
  const service = make_a_dev_log_service_that_stores_what_it_is_sent();
  const { rows } = await run_inside_a_scratch_recording(async () => {
    make_one_line_where_this_flow_stands_now("a_moment_with_no_open_call", 0, { where: "the program that opened the recording" });
    run_call_inside_its_frame(KINDS, 0, "the_calling_call", undefined, false, () => [], () => {
      const wire = write_the_recording_door_value();
      return run_entered_program_with_the_recording_from_the_door(
        wire,
        {
          env: service.env,
          wait_until: undefined,
          known_secret_field_names_for_redaction: [],
          names_that_are_not_secrets: [],
        },
        () => {
          make_one_line_where_this_flow_stands_now("a_moment_with_no_open_call", 0, { where: "before its own call" });
          run_call_inside_its_frame(KINDS, 0, "the_door_programs_own_call", undefined, false, () => [], () => undefined);
          make_one_line_where_this_flow_stands_now("a_moment_with_no_open_call", 0, { where: "after its own call" });
        },
      );
    });
  }, service);

  const callingCall = rows.find((row) => row.moment === "function_went_in" && row.called_by === "0");
  const atTheRoot = rows.find((row) => row.data.where === "the program that opened the recording");
  expect_that(
    "The program that opened the recording keeps call 0 and called by 0 for a line with no open call",
    atTheRoot?.call === "0" && atTheRoot?.called_by === "0" && atTheRoot?.position === "0",
    `call ${atTheRoot?.call} by ${atTheRoot?.called_by} position ${atTheRoot?.position}`,
  );
  const beforeItsCall = rows.find((row) => row.data.where === "before its own call");
  const afterItsCall = rows.find((row) => row.data.where === "after its own call");
  for (const [words, row] of [
    ["before its own call", beforeItsCall],
    ["after its own call", afterItsCall],
  ] as const) {
    expect_that(
      `A line written by a door program ${words} belongs to the call that entered it`,
      row?.call === callingCall?.call && row?.called_by === callingCall?.call && row?.position === "0",
      `call ${row?.call} by ${row?.called_by} position ${row?.position}; the calling call is ${callingCall?.call}`,
    );
  }
  const ownCall = rows.find((row) => row.moment === "function_went_in" && row !== callingCall);
  expect_that(
    "The door program's own call hangs under the calling call",
    ownCall?.called_by === callingCall?.call,
    `own ${ownCall?.call} by ${ownCall?.called_by}`,
  );

  finish_the_check_and_set_the_exit_code();
}

await main();
