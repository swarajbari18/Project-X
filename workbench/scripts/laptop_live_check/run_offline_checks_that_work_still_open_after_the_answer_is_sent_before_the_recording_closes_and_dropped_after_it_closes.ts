/**
 * DL43, DL18: work still open after the answer is sent is stored before the recording closes,
 * and a line written after it closes is dropped (tier 1) or sent by its own flush (tier 2).
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_work_still_open_after_the_answer_is_sent_before_the_recording_closes_and_dropped_after_it_closes.ts
 */
import {
  a_promise_that_settles_when_told,
  expect_that,
  finish_the_check_and_set_the_exit_code,
  make_a_dev_log_service_that_stores_what_it_is_sent,
  run_inside_a_scratch_recording,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import {
  flush_dev_log_batch_to_service,
  remember_how_a_late_line_is_sent,
  run_with_dev_log_batch_buffer,
  send_the_held_lines_once_and_close_the_recording,
} from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { make_one_line_where_this_flow_stands_now } from "../../dev_log_machinery/dev_log_runtime/make_one_line";
import {
  run_inside_watched_recording_context,
  WatchedRecordingContext,
} from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import { with_call_tree_for_recording_scope } from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";

const KINDS = { went_in_kind: "function_went_in", came_out_kind: "function_came_out" };

function a_scratch_context(): WatchedRecordingContext {
  return WatchedRecordingContext.create({
    which_watched_recording_tier: "tier_2",
    recording_key_for_tier_1: "",
    ephemeral_watch_key_for_tier_2: "temporary-run-for-the-late-lines",
    thing_name_for_home_row: "",
    attempt_number_for_thing: 0,
    how_this_run_was_started_when_known: "scratch_http_fetch",
    trigger_words_for_temporary_run: "POST /offline_check",
  });
}

async function main(): Promise<void> {
  const service = make_a_dev_log_service_that_stores_what_it_is_sent();
  const whenToContinue = a_promise_that_settles_when_told<void>();

  const { rows } = await run_inside_a_scratch_recording(async () => {
    let backgroundWork: Promise<void> | undefined;
    run_call_inside_its_frame(KINDS, 0, "the_answering_call", undefined, false, () => [], () => {
      backgroundWork = whenToContinue.promise.then(() => {
        run_call_inside_its_frame(KINDS, 0, "the_background_call", undefined, false, () => [], () => undefined);
      });
      return "the answer";
    });
    // The answer is sent while the background call has not been made yet.
    await flush_dev_log_batch_to_service(service.env);
    whenToContinue.fulfil();
    await backgroundWork;
  }, service);

  expect_that(
    "After the background call settled, its late lines are stored",
    rows.some((row) => row.moment === "function_went_in" && row.call === rows.find((other) => other.moment === "function_went_in" && other !== rows[0])?.call) &&
      rows.filter((row) => row.moment === "function_went_in").length === 2,
    rows.map((row) => `${row.moment}:${row.call}`).join(" | "),
  );

  // A tier 2 line written after the recording closed is sent by its own flush through waitUntil.
  const lateService = make_a_dev_log_service_that_stores_what_it_is_sent();
  const waits: Array<Promise<unknown>> = [];
  await run_with_dev_log_batch_buffer(() =>
    with_call_tree_for_recording_scope(() =>
      run_inside_watched_recording_context(a_scratch_context(), async () => {
        remember_how_a_late_line_is_sent(lateService.env, (promise) => waits.push(promise));
        await send_the_held_lines_once_and_close_the_recording(lateService.env);
        make_one_line_where_this_flow_stands_now("a_late_line", 0, {});
      }),
    ),
  );
  await Promise.all(waits);
  expect_that(
    "A tier 2 line written after the recording closed is sent by its own flush, registered once with waitUntil",
    waits.length === 1 && lateService.lines_in_arrival_order.some((row) => row.moment === "a_late_line"),
    `waits ${waits.length} lines ${lateService.lines_in_arrival_order.map((row) => row.moment).join(",")}`,
  );

  // When the platform refuses waitUntil, the late line is dropped and nothing reaches the product.
  const refusingService = make_a_dev_log_service_that_stores_what_it_is_sent();
  let whetherTheProductSawAThrow = false;
  try {
    await run_with_dev_log_batch_buffer(() =>
      with_call_tree_for_recording_scope(() =>
        run_inside_watched_recording_context(a_scratch_context(), async () => {
          remember_how_a_late_line_is_sent(refusingService.env, () => {
            throw new Error("The platform no longer accepts waitUntil (made up for this check).");
          });
          await send_the_held_lines_once_and_close_the_recording(refusingService.env);
          make_one_line_where_this_flow_stands_now("a_late_line", 0, {});
        }),
      ),
    );
  } catch {
    whetherTheProductSawAThrow = true;
  }
  expect_that(
    "When the platform refuses waitUntil, the late line is dropped and nothing is thrown into the product",
    !whetherTheProductSawAThrow && refusingService.lines_in_arrival_order.length === 0,
    `threw ${whetherTheProductSawAThrow} lines ${refusingService.lines_in_arrival_order.length}`,
  );

  finish_the_check_and_set_the_exit_code();
}

await main();
