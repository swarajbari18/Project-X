/**
 * Offline checks on where a line is written when the program has no open call.
 *
 * A program entered through the recording door hangs under the call that made the crossing (call
 * 7, in these checks). A line it writes while none of its own calls is open (a `changed` or a
 * `refused` line written by the door program's own entry code) belongs to that calling call: its
 * `call` and its `called_by` are the calling call, and its position is 0. The program that opened
 * the recording has no call above it, so its lines with no open call keep call 0 and called by 0.
 * A line written inside an open call of the door program still belongs to that call.
 *
 * What is observed: the lines the made-up dev log service was handed, read field by field.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_line_with_no_open_call_in_a_door_program_belongs_to_the_calling_call.ts
 */
import { run_durable_object_method_with_recording_context_from_wire } from "../../dev_log_machinery/dev_log_runtime/restore_recording_context_at_durable_object_door";
import { record_semantic_dev_log_line } from "../../dev_log_machinery/dev_log_runtime/record_semantic_dev_log_line";
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  load_sample_unwatched_and_watched,
  make_a_dev_log_service_that_stores_what_it_is_sent,
  run_inside_a_scratch_recording,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const SAMPLE = `
export function a_call_inside_the_door_program(): number {
  return 1;
}
`;

const the_wire = (calling_call_id: string, position: number) =>
  JSON.stringify({
    watched_recording_context: {
      which_watched_recording_tier: "tier_1",
      recording_key_for_tier_1: "recording-key-for-the-no-open-call-check",
      ephemeral_watch_key_for_tier_2: "",
      thing_name_for_home_row: "no_open_call_check",
      attempt_number_for_thing: 1,
      how_this_run_was_started_when_known: "story",
    },
    calling_call_id,
    position_under_calling_call: position,
  });

async function main() {
  const sample = await load_sample_unwatched_and_watched("no_open_call", SAMPLE);

  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    await run_durable_object_method_with_recording_context_from_wire(
      the_wire("7", 2),
      { env: service.env, wait_until: undefined },
      () => {
        record_semantic_dev_log_line("changed", { name: "line_with_no_open_call", changed: { a: 1 } }, "5");
        sample.watched.a_call_inside_the_door_program();
        record_semantic_dev_log_line("changed", { name: "line_after_the_call", changed: { a: 2 } }, "6");
      },
    );
    const line_before = service.lines_in_arrival_order.find((row) => row.payload?.name === "line_with_no_open_call");
    const line_after = service.lines_in_arrival_order.find((row) => row.payload?.name === "line_after_the_call");
    expect_that(
      "A line written by a door program (entered under call 7) while none of its own calls is open belongs to call 7: call 7, called by 7, position 0",
      line_before?.call === "7" && line_before?.called_by === "7" && line_before?.position === "0",
      `call ${line_before?.call}; called by ${line_before?.called_by}; position ${line_before?.position}`,
    );
    expect_that(
      "The same program, after its own call came out: a line with no open call again belongs to call 7 (call 7, called by 7, position 0)",
      line_after?.call === "7" && line_after?.called_by === "7" && line_after?.position === "0",
      `call ${line_after?.call}; called by ${line_after?.called_by}; position ${line_after?.position}`,
    );
    const the_call = service.lines_in_arrival_order.find((row) => row.moment === "function_went_in" && row.payload?.name === "a_call_inside_the_door_program");
    expect_that(
      "The door program's own call is unchanged: call 7.2-1, called by 7, at position 2",
      the_call?.call === "7.2-1" && the_call?.called_by === "7" && the_call?.position === "2",
      `call ${the_call?.call}; called by ${the_call?.called_by}; position ${the_call?.position}`,
    );
  }
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    await run_durable_object_method_with_recording_context_from_wire(
      the_wire("3.1-4", 0),
      { env: service.env, wait_until: undefined },
      () => record_semantic_dev_log_line("changed", { name: "line_in_a_door_under_a_door_call", changed: { a: 3 } }, "5"),
    );
    const line = service.lines_in_arrival_order.find((row) => row.payload?.name === "line_in_a_door_under_a_door_call");
    expect_that(
      "A door program entered under a call of another door program (call 3.1-4): its line with no open call belongs to call 3.1-4, called by 3.1-4, position 0",
      line?.call === "3.1-4" && line?.called_by === "3.1-4" && line?.position === "0",
      `call ${line?.call}; called by ${line?.called_by}; position ${line?.position}`,
    );
  }
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    const { rows } = await run_inside_a_scratch_recording(() => {
      record_semantic_dev_log_line("changed", { name: "line_in_the_program_that_opened_the_recording", changed: { a: 4 } }, "5");
    }, service);
    const line = rows.find((row) => row.payload?.name === "line_in_the_program_that_opened_the_recording");
    expect_that(
      "The program that opened the recording keeps call 0 and called by 0 for a line with no open call (position 0)",
      line?.call === "0" && line?.called_by === "0" && line?.position === "0",
      `call ${line?.call}; called by ${line?.called_by}; position ${line?.position}`,
    );
  }

  console.log(`(node ${process.version})`);
  finish_the_check_and_set_the_exit_code();
}

await main();
