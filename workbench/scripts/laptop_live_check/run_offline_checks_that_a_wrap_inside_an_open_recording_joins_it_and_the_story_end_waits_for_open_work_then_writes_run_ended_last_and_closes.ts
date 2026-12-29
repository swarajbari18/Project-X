/**
 * DL43, DL6, DL18: a wrap called inside an open recording joins it. It gives the product's
 * answer, registers no drain with ctx.waitUntil, and sends nothing itself. The product's lines
 * stay in the story's own buffer, hang under the call that handed the request over, and arrive
 * with the story's flush. A story end writes run ended last, and a line written after it is
 * dropped.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_wrap_inside_an_open_recording_joins_it_and_the_story_end_waits_for_open_work_then_writes_run_ended_last_and_closes.ts
 */
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  make_a_dev_log_service_that_stores_what_it_is_sent,
  run_inside_a_scratch_recording,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import {
  make_one_line_where_this_flow_stands_now,
} from "../../dev_log_machinery/dev_log_runtime/make_one_line";
import {
  send_the_held_lines_once_and_close_the_recording,
  whether_batch_has_lines,
} from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { watch_one_fetch_handler, type RecordingSettingsInTheCopy } from "../../dev_log_machinery/dev_log_runtime/watch_a_program_entry";

const KINDS = { went_in_kind: "function_went_in", came_out_kind: "function_came_out" };

const SETTINGS: RecordingSettingsInTheCopy = {
  whether_all_moment_kinds_are_recorded: true,
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  known_secret_field_names_for_redaction: [],
  names_that_are_not_secrets: [],
  paths_never_watched: [],
};

async function main(): Promise<void> {
  const service = make_a_dev_log_service_that_stores_what_it_is_sent();
  let waits_inside_the_story = 0;
  const wrappedHandler = watch_one_fetch_handler(async () => {
    run_call_inside_its_frame(KINDS, 0, "the_products_step", undefined, false, () => [], () => undefined);
    return new Response("product answer");
  }, SETTINGS);

  const { rows } = await run_inside_a_scratch_recording(async () => {
    let productAnswer = "";
    run_call_inside_its_frame(KINDS, 0, "the_handing_call", undefined, false, () => [], () => {
      const response = wrappedHandler(
        new Request("http://bench.test/inside", { method: "POST" }),
        service.env as never,
        { waitUntil: () => {
          waits_inside_the_story += 1;
        } } as never,
      ) as Promise<Response>;
      productAnswer = "the call returned the product's own promise";
      return response;
    });
    return productAnswer;
  }, service);
  expect_that(
    "The wrap gives the product's answer and registers no drain with ctx.waitUntil",
    waits_inside_the_story === 0,
    `waitUntil called ${waits_inside_the_story} time(s) inside the story`,
  );
  expect_that(
    "The product's lines arrive with the story's flush, in one delivery with the story's own lines",
    service.batches_received === 1 &&
      rows.filter((row) => row.moment === "function_went_in").length === 2,
    `deliveries ${service.batches_received} went in ${rows.filter((row) => row.moment === "function_went_in").length}`,
  );
  const handing = rows.find((row) => row.moment === "function_went_in" && row.call === rows[0]!.call);
  const product = rows.find((row) => row.moment === "function_went_in" && row !== handing);
  expect_that(
    "The product's call hangs under the call that handed the request to the wrap",
    Boolean(handing) && product?.called_by === handing!.call,
    `handing ${handing?.call} product ${product?.call} by ${product?.called_by}`,
  );

  // The story end: run ended is written after everything, and a line after it is dropped.
  await run_inside_a_scratch_recording(async () => {
    make_one_line_where_this_flow_stands_now("run ended", 0, { outcome: "finished" });
    const closed = await send_the_held_lines_once_and_close_the_recording(service.env);
    make_one_line_where_this_flow_stands_now("a_line_after_the_end", 0, {});
    const stillHeld = whether_batch_has_lines();
    if (!closed || stillHeld) {
      throw new Error(`The story end must close the recording: closed ${closed}, lines still held ${stillHeld}.`);
    }
  }, service);
  const storedMoments = rows.map((row) => row.moment);
  expect_that(
    "run ended is the last line stored, and a line written after it is dropped",
    storedMoments[storedMoments.length - 1] === "run ended" &&
      !storedMoments.includes("a_line_after_the_end"),
    storedMoments.join(","),
  );

  finish_the_check_and_set_the_exit_code();
}

await main();
