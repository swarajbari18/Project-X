/**
 * Offline checks on two things.
 *
 * 1. A Worker wrap that is called while a recording and its held lines are already open (a
 *    story that calls the product inside its own recording) joins that recording. The product's
 *    calls hang under the call that made the request, its lines are held in the story's buffer
 *    (not sent by the wrap), and the wrap registers no drain with `ctx.waitUntil`.
 *    A wrap that finds a recording but no held lines (nothing opened a buffer) still opens its
 *    own buffer and registers its one drain, as before.
 *
 * 2. The story's end. It waits until no call is open (no clock), writes `run ended`, sends once,
 *    then closes the recording. So when a handler leaves a `.then` callback that makes a call
 *    after the handler has returned, every line of that call is stored before `run ended`,
 *    `run ended` is the last stored line and is itself stored, and a line written after the end
 *    is dropped (not held).
 *
 * What is observed (never a label the code reports about itself):
 *  - how many times the platform's `waitUntil` was called (the context handed to the wrap counts
 *    its own calls);
 *  - how many deliveries the made-up dev log service received before the check flushed, and the
 *    lines it was handed, in arrival order;
 *  - whether the story's buffer still holds a line (asked from inside the story's scope);
 *  - the place of the `run ended` line in the service's arrival order, and the places of the
 *    late call's lines.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_wrap_inside_an_open_recording_joins_it_and_the_story_end_waits_for_open_work_then_writes_run_ended_last_and_closes.ts
 */
import {
  flush_dev_log_batch_to_service,
  run_with_dev_log_batch_buffer,
  whether_batch_has_lines,
} from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { with_call_tree_for_recording_scope } from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { run_inside_watched_recording_context } from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import { wrap_worker_handler_for_watched_run } from "../../dev_log_machinery/dev_log_runtime/wrap_worker_handler_for_watched_run";
import { build_tier_1_watched_recording_context_for_ceremony } from "../../starters/build_tier_1_watched_recording_context_for_ceremony";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import {
  a_promise_that_settles_when_told,
  arrival_places_of,
  expect_that,
  finish_the_check_and_set_the_exit_code,
  let_pending_work_run_to_its_next_wait,
  load_sample_unwatched_and_watched,
  make_a_dev_log_service_that_stores_what_it_is_sent,
  type MadeUpDevLogService,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const SAMPLE = `
export function the_step_the_product_makes(): number {
  return 3;
}
export function the_call_that_hands_the_request_to_the_wrap(run_the_wrap: () => Promise<unknown>): Promise<unknown> {
  return run_the_wrap();
}
export function the_late_call_made_from_a_callback(): number {
  return 1;
}
export function the_inner_late_step(): number {
  return 2;
}
export async function the_late_async_call(gate: Promise<void>): Promise<void> {
  await gate;
  the_inner_late_step();
}
export function the_handler_that_leaves_a_callback(): string {
  Promise.resolve().then(() => the_late_call_made_from_a_callback());
  return "returned";
}
export function the_handler_that_leaves_a_callback_with_a_call_that_waits(gate: Promise<void>): string {
  Promise.resolve().then(() => the_late_async_call(gate));
  return "returned";
}
export function the_handler_that_leaves_a_chain_of_callbacks_that_write_nothing_before_the_call(): string {
  Promise.resolve()
    .then(() => 0)
    .then(() => 0)
    .then(() => 0)
    .then(() => the_late_call_made_from_a_callback());
  return "returned";
}
export function the_handler_that_leaves_nothing_behind(): string {
  the_step_the_product_makes();
  return "returned";
}
`;

function a_context_that_counts_wait_until(): { ctx: ExecutionContext; registered: Promise<unknown>[]; attempts: () => number } {
  const registered: Promise<unknown>[] = [];
  let attempts = 0;
  const ctx = {
    waitUntil: (promise: Promise<unknown>) => {
      attempts += 1;
      registered.push(promise);
    },
    passThroughOnException: () => undefined,
  } as unknown as ExecutionContext;
  return { ctx, registered, attempts: () => attempts };
}

let recordings_made = 0;
function a_tier_1_recording() {
  recordings_made += 1;
  return build_tier_1_watched_recording_context_for_ceremony({
    thing_name: "offline_check_story",
    attempt_number_for_thing: recordings_made,
    recording_key: `offline-check-recording-${recordings_made}`,
    how_started: "offline_check",
  });
}

const moments_and_names = (service: MadeUpDevLogService) =>
  service.lines_in_arrival_order.map((row) => `${row.moment}:${String((row.payload as { name?: string }).name ?? "")}`).join(" ");

async function main() {
  const sample = await load_sample_unwatched_and_watched("wrap_and_end", SAMPLE);

  /* ---- 1. a wrap inside a recording that already holds lines ---- */
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    const { ctx, attempts } = a_context_that_counts_wait_until();
    let held_a_line_after_the_wrap = false;
    let deliveries_after_the_wrap = -1;
    let drains_registered_by_the_wrap = -1;
    let response_text = "";
    await run_with_dev_log_batch_buffer(() =>
      with_call_tree_for_recording_scope(() =>
        run_inside_watched_recording_context(a_tier_1_recording(), async () => {
          const wrapped = wrap_worker_handler_for_watched_run(async () => new Response(String(sample.watched.the_step_the_product_makes())));
          const response = (await sample.watched.the_call_that_hands_the_request_to_the_wrap(() =>
            Promise.resolve(wrapped(new Request("https://registrar.example/anything"), service.env as never, ctx)),
          )) as Response;
          response_text = await response.text();
          await let_pending_work_run_to_its_next_wait();
          held_a_line_after_the_wrap = whether_batch_has_lines();
          deliveries_after_the_wrap = service.batches_received;
          drains_registered_by_the_wrap = attempts();
          await flush_dev_log_batch_to_service(service.env);
        }),
      ),
    );
    expect_that(
      "A wrap called inside an open recording gives the product's answer, registers no drain with ctx.waitUntil, and sends nothing itself (zero deliveries before the story's own flush)",
      response_text === "3" && drains_registered_by_the_wrap === 0 && deliveries_after_the_wrap === 0,
      `answer ${response_text}; waitUntil registrations ${drains_registered_by_the_wrap}; deliveries before the story's flush ${deliveries_after_the_wrap}`,
    );
    expect_that(
      "The same wrap: the product's lines are still held in the story's own buffer after the wrap returned, and arrive with the story's flush, in one delivery together with the story's own lines (four lines: the handing call and the product's step, each going in and coming out)",
      held_a_line_after_the_wrap && service.batches_received === 1 && service.lines_in_arrival_order.length === 4,
      `buffer held a line: ${held_a_line_after_the_wrap}; deliveries ${service.batches_received}; lines: ${moments_and_names(service)}`,
    );
    const outer = service.lines_in_arrival_order.find((row) => row.moment === "function_went_in" && row.payload?.name === "the_call_that_hands_the_request_to_the_wrap");
    const inner = service.lines_in_arrival_order.find((row) => row.moment === "function_went_in" && row.payload?.name === "the_step_the_product_makes");
    expect_that(
      "The same wrap: the product's call hangs under the call that handed the request to the wrap (its caller is that call), in the same call tree",
      outer !== undefined && inner !== undefined && inner.called_by === outer.call && inner.call !== outer.call,
      `outer call ${outer?.call}; product call ${inner?.call} called by ${inner?.called_by}`,
    );
  }
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    const { ctx, registered, attempts } = a_context_that_counts_wait_until();
    let response_text = "";
    await run_inside_watched_recording_context(a_tier_1_recording(), () =>
      with_call_tree_for_recording_scope(async () => {
        const wrapped = wrap_worker_handler_for_watched_run(async () => new Response(String(sample.watched.the_step_the_product_makes())));
        const response = await wrapped(new Request("https://registrar.example/anything"), service.env as never, ctx);
        response_text = await response.text();
      }),
    );
    await Promise.all(registered);
    expect_that(
      "A wrap that finds a recording but no held lines (no buffer in scope) opens its own buffer: it registers its one drain and the product's lines reach the service",
      response_text === "3" && attempts() === 1 && arrival_places_of(service.lines_in_arrival_order, "the_step_the_product_makes").came_out.length === 1,
      `answer ${response_text}; waitUntil registrations ${attempts()}; lines ${moments_and_names(service)}`,
    );
  }

  /* ---- 2. the story's end ---- */
  async function run_a_story_the_way_the_starters_do(
    service: MadeUpDevLogService,
    handler: () => unknown,
    ending: { outcome: "finished" | "error" | "stopped"; error_message?: string } = { outcome: "finished" },
  ) {
    const what_the_story_saw = { held_a_line_after_the_end: true, rows_when_the_end_returned: -1 };
    await run_with_dev_log_batch_buffer(() =>
      with_call_tree_for_recording_scope(() =>
        run_inside_watched_recording_context(a_tier_1_recording(), async () => {
          try {
            handler();
          } finally {
            await end_tier_1_watched_recording_with_outcome(service.env, ending);
          }
          what_the_story_saw.rows_when_the_end_returned = service.lines_in_arrival_order.length;
          sample.watched.the_late_call_made_from_a_callback();
          await let_pending_work_run_to_its_next_wait();
          what_the_story_saw.held_a_line_after_the_end = whether_batch_has_lines();
        }),
      ),
    );
    return what_the_story_saw;
  }
  const the_end_hung = (what: string) =>
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`${what}: the story's end did not return`)), 3000));
  const run_ended_places = (service: MadeUpDevLogService) =>
    service.lines_in_arrival_order.flatMap((row, index) => (row.moment === "run ended" ? [index] : []));

  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    const saw = await run_a_story_the_way_the_starters_do(service, () => sample.watched.the_handler_that_leaves_nothing_behind());
    const ended = run_ended_places(service);
    expect_that(
      "A story whose handler leaves nothing behind: one run ended line, stored, and it is the last line stored; a line written after the end is dropped (the buffer holds nothing)",
      ended.length === 1 && ended[0] === service.lines_in_arrival_order.length - 1 && saw.held_a_line_after_the_end === false && service.lines_in_arrival_order.length === saw.rows_when_the_end_returned,
      `run ended at ${ended}; rows ${service.lines_in_arrival_order.length}; rows when the end returned ${saw.rows_when_the_end_returned}; buffer held a line after the end: ${saw.held_a_line_after_the_end}`,
    );
  }
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    const saw = await Promise.race([
      run_a_story_the_way_the_starters_do(service, () => sample.watched.the_handler_that_leaves_a_callback()),
      the_end_hung("callback"),
    ]);
    const late = arrival_places_of(service.lines_in_arrival_order, "the_late_call_made_from_a_callback");
    const ended = run_ended_places(service);
    expect_that(
      "A handler that returns and leaves a .then callback that makes a call: both lines of that call are stored, both before run ended, and run ended is the last line stored",
      late.went_in.length >= 1 &&
        late.came_out.length >= 1 &&
        ended.length === 1 &&
        late.came_out.every((place) => place < ended[0]!) &&
        ended[0] === service.lines_in_arrival_order.length - 1,
      `lines in arrival order: ${moments_and_names(service)}`,
    );
    expect_that(
      "The same story: a line written after the end is dropped (the story's buffer holds nothing) and the service received nothing more",
      saw.held_a_line_after_the_end === false && service.lines_in_arrival_order.length === saw.rows_when_the_end_returned,
      `buffer held a line after the end: ${saw.held_a_line_after_the_end}; rows when the end returned ${saw.rows_when_the_end_returned}, rows at the end of the check ${service.lines_in_arrival_order.length}`,
    );
  }
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    await Promise.race([
      run_a_story_the_way_the_starters_do(service, () => sample.watched.the_handler_that_leaves_a_chain_of_callbacks_that_write_nothing_before_the_call()),
      the_end_hung("chain of callbacks"),
    ]);
    const late = arrival_places_of(service.lines_in_arrival_order, "the_late_call_made_from_a_callback");
    const ended = run_ended_places(service);
    expect_that(
      "A handler that returns and leaves a chain of four .then callbacks, the first three of which write nothing and open no call, and the fourth makes a call: both lines of that call are stored before run ended, and run ended is the last line stored",
      late.went_in.length === 1 &&
        late.came_out.length === 1 &&
        ended.length === 1 &&
        late.came_out[0]! < ended[0]! &&
        ended[0] === service.lines_in_arrival_order.length - 1,
      `lines in arrival order: ${moments_and_names(service)}`,
    );
  }
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    const gate = a_promise_that_settles_when_told<void>();
    const open_the_gate_later = setTimeout(() => gate.fulfil(), 10);
    await Promise.race([
      run_a_story_the_way_the_starters_do(service, () => sample.watched.the_handler_that_leaves_a_callback_with_a_call_that_waits(gate.promise)),
      the_end_hung("callback with a call that waits"),
    ]);
    clearTimeout(open_the_gate_later);
    const late = arrival_places_of(service.lines_in_arrival_order, "the_late_async_call");
    const inner = arrival_places_of(service.lines_in_arrival_order, "the_inner_late_step");
    const ended = run_ended_places(service);
    expect_that(
      "A handler that returns and leaves a .then callback whose call is still waiting when the story ends: the end waits for it; the call, and the call it made after waiting, are stored with both of their lines before run ended, and run ended is the last line stored",
      late.went_in.length === 1 &&
        late.came_out.length === 1 &&
        inner.went_in.length === 1 &&
        inner.came_out.length === 1 &&
        ended.length === 1 &&
        late.came_out[0]! < ended[0]! &&
        inner.came_out[0]! < ended[0]! &&
        ended[0] === service.lines_in_arrival_order.length - 1,
      `lines in arrival order: ${moments_and_names(service)}`,
    );
  }
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    await run_a_story_the_way_the_starters_do(service, () => sample.watched.the_handler_that_leaves_nothing_behind(), {
      outcome: "error",
      error_message: "the made-up error",
    });
    const ended_row = service.lines_in_arrival_order.find((row) => row.moment === "run ended");
    expect_that(
      "A story that ends in error: its run ended line carries the outcome and the error message, and is the last line stored",
      ended_row?.payload?.outcome === "error" &&
        ended_row?.payload?.error_message === "the made-up error" &&
        service.lines_in_arrival_order[service.lines_in_arrival_order.length - 1] === ended_row,
      `lines in arrival order: ${moments_and_names(service)}`,
    );
  }

  console.log(`(node ${process.version})`);
  finish_the_check_and_set_the_exit_code();
}

await main();
