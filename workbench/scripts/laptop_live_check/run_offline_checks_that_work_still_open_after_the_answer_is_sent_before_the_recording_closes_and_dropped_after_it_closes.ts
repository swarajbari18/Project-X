/**
 * Offline checks on lines that are written after the product has answered:
 *
 *  - A Worker answers while a watched call it started and did not return is still open. The
 *    wrap registers ONE drain with ctx.waitUntil. The drain stays open until that call has come
 *    out and every line is sent, then ends. The lines the late call wrote (its own and the
 *    calls it made) reach the dev log service.
 *  - After the recording is closed, a tier 2 line (a watched call made from a timer callback
 *    long after the answer) is sent by its own flush registered with ctx.waitUntil. When the
 *    platform refuses waitUntil the line is dropped and nothing throws into the product.
 *  - A tier 1 door (the Durable Object door of a story recording) does not answer while a call
 *    is open, answers only after the final flush was accepted by the service (so every line is
 *    stored by the time it answers), and a tier 1 line written after that is dropped without a
 *    throw, so the `run ended` line written after the door answers stays the last line stored.
 *
 * No clock is used by the machinery; the only timer here is the product sample's own timer
 * callback and the check's own wait for it.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_work_still_open_after_the_answer_is_sent_before_the_recording_closes_and_dropped_after_it_closes.ts
 */
import { run_durable_object_method_with_recording_context_from_wire } from "../../dev_log_machinery/dev_log_runtime/restore_recording_context_at_durable_object_door";
import { hand_the_drain_to_wait_until_and_never_throw, run_with_dev_log_batch_buffer } from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { build_tier_2_watched_recording_context_for_scratch } from "../../dev_log_machinery/dev_log_runtime/record_dev_log_moment";
import { run_inside_watched_recording_context } from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import { wrap_worker_handler_for_watched_run } from "../../dev_log_machinery/dev_log_runtime/wrap_worker_handler_for_watched_run";
import {
  a_promise_that_settles_when_told,
  arrival_places_of,
  expect_that,
  finish_the_check_and_set_the_exit_code,
  let_pending_work_run_to_its_next_wait,
  load_sample_unwatched_and_watched,
  make_a_dev_log_service_that_stores_what_it_is_sent,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const SAMPLE = `
export const what_happened = { timer_call_finished: false };

export function first_step_in_the_answer(): number {
  return 0;
}
export function late_step_after_the_wait(): number {
  return 1;
}
export async function background_call_that_outlives_the_answer(gate: Promise<void>): Promise<void> {
  await gate;
  late_step_after_the_wait();
}
export function answer_while_a_background_call_is_open(gate: Promise<void>): string {
  first_step_in_the_answer();
  void background_call_that_outlives_the_answer(gate);
  return "answered";
}
export function call_made_from_a_timer_after_the_answer(): number {
  return 2;
}
export function answer_and_leave_a_timer_callback(): string {
  first_step_in_the_answer();
  setTimeout(() => {
    call_made_from_a_timer_after_the_answer();
    what_happened.timer_call_finished = true;
  }, 0);
  return "answered";
}
`;

function a_context_that_collects_wait_until(options: { refuses?: boolean } = {}): { ctx: ExecutionContext; registered: Promise<unknown>[]; attempts: () => number } {
  const registered: Promise<unknown>[] = [];
  let attempts = 0;
  const ctx = {
    waitUntil: (promise: Promise<unknown>) => {
      attempts += 1;
      if (options.refuses) {
        throw new Error("The platform no longer accepts waitUntil (made up for this check).");
      }
      registered.push(promise);
    },
    passThroughOnException: () => undefined,
  } as unknown as ExecutionContext;
  return { ctx, registered, attempts: () => attempts };
}

async function wait_a_timer_turn(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 15));
}

async function main() {
  const problems_nobody_caught: string[] = [];
  process.on("unhandledRejection", (reason) => problems_nobody_caught.push(`unhandled rejection: ${String(reason)}`));
  process.on("uncaughtException", (error) => problems_nobody_caught.push(`uncaught exception: ${String(error)}`));

  const sample = await load_sample_unwatched_and_watched("late_work", SAMPLE);

  /* ---- a Worker answers while a call is still open ---- */
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    const gate = a_promise_that_settles_when_told<void>();
    const { ctx, registered, attempts } = a_context_that_collects_wait_until();
    const wrapped = wrap_worker_handler_for_watched_run(async () => new Response(sample.watched.answer_while_a_background_call_is_open(gate.promise)));
    const response = await wrapped(new Request("https://registrar.example/anything"), service.env as never, ctx);
    const body = await response.text();
    expect_that("The response is the one the product gave", response.status === 200 && body === "answered", `status ${response.status}, body ${body}`);
    await let_pending_work_run_to_its_next_wait();
    const drains_registered_so_far = attempts();
    let drain_has_ended = false;
    void Promise.all(registered).then(() => {
      drain_has_ended = true;
    });
    await let_pending_work_run_to_its_next_wait();
    expect_that(
      "The wrap registered ONE drain with ctx.waitUntil, and it is still open while the background call is open",
      drains_registered_so_far === 1 && !drain_has_ended,
      `waitUntil registrations: ${drains_registered_so_far}; drain ended: ${drain_has_ended}`,
    );
    gate.fulfil();
    await Promise.all(registered);
    await let_pending_work_run_to_its_next_wait();
    const background_places = arrival_places_of(service.lines_in_arrival_order, "background_call_that_outlives_the_answer");
    const late_step_places = arrival_places_of(service.lines_in_arrival_order, "late_step_after_the_wait");
    expect_that(
      "After the background call settled, its late lines are stored: the call came out, and the call it made went in and came out first",
      background_places.came_out.length === 1 &&
        late_step_places.went_in.length === 1 &&
        late_step_places.came_out.length === 1 &&
        late_step_places.came_out[0]! < background_places.came_out[0]!,
      `background came_out at ${background_places.came_out}; late step went_in ${late_step_places.went_in}, came_out ${late_step_places.came_out}`,
    );
    expect_that("The drain has ended once the open work is zero, and no second drain was needed", attempts() === 1, `waitUntil registrations: ${attempts()}`);
  }

  /* ---- a platform that gives no waitUntil, or refuses it, never holds the response ---- */
  for (const [what, make_ctx] of [
    ["no waitUntil at all", () => ({}) as unknown as ExecutionContext],
    ["a waitUntil that refuses", () => a_context_that_collects_wait_until({ refuses: true }).ctx],
  ] as const) {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    const never_settles = a_promise_that_settles_when_told<void>();
    const wrapped = wrap_worker_handler_for_watched_run(async () => new Response(sample.watched.answer_while_a_background_call_is_open(never_settles.promise)));
    const outcome = await Promise.race([
      Promise.resolve(wrapped(new Request("https://registrar.example/anything"), service.env as never, make_ctx())).then(async (response) => `answered ${await response.text()}`),
      new Promise<string>((resolve) => setTimeout(() => resolve("held the response"), 300)),
    ]);
    await let_pending_work_run_to_its_next_wait();
    const first_step_places = arrival_places_of(service.lines_in_arrival_order, "first_step_in_the_answer");
    expect_that(
      `With ${what} and a call that never settles, the response is not held, and the lines recorded so far were sent`,
      outcome === "answered answered" && first_step_places.came_out.length === 1,
      `${outcome}; first step came_out rows ${first_step_places.came_out.length}`,
    );
  }

  /* ---- a drain in a scope with no call tree still sends a line written while it sends ---- */
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    let written_during_the_send = false;
    const env = {
      DEV_LOG_SERVICE: {
        fetch: ((input: RequestInfo | URL, init?: RequestInit) => {
          if (!written_during_the_send) {
            written_during_the_send = true;
            sample.watched.late_step_after_the_wait();
          }
          return (service.env.DEV_LOG_SERVICE.fetch as typeof fetch)(input, init);
        }) as typeof fetch,
      },
    };
    await run_with_dev_log_batch_buffer(() =>
      run_inside_watched_recording_context(build_tier_2_watched_recording_context_for_scratch("drain_without_a_call_tree"), async () => {
        sample.watched.first_step_in_the_answer();
        await hand_the_drain_to_wait_until_and_never_throw(env as never, (promise) => void promise);
        await let_pending_work_run_to_its_next_wait();
        await let_pending_work_run_to_its_next_wait();
      }),
    );
    const sent_moments = service.lines_in_arrival_order.map((row) => `${row.moment}:${String((row.payload as { name?: string }).name ?? "")}`);
    expect_that(
      "A line written while the drain was sending is sent too, even when the scope has no call tree",
      sent_moments.filter((moment) => moment === "function_went_in:late_step_after_the_wait").length === 1 &&
        sent_moments.filter((moment) => moment === "function_came_out:late_step_after_the_wait").length === 1,
      `sent: ${service.lines_in_arrival_order.map((row) => `${row.moment}:${row.call}:${String((row.payload as { name?: string }).name ?? "")}`).join(" ")}`,
    );
  }

  /* ---- with no waitUntil, a program that writes a line during every send does not hold the response ---- */
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    let sends = 0;
    const env = {
      DEV_LOG_SERVICE: {
        fetch: ((input: RequestInfo | URL, init?: RequestInit) => {
          sends += 1;
          sample.watched.late_step_after_the_wait();
          return (service.env.DEV_LOG_SERVICE.fetch as typeof fetch)(input, init);
        }) as typeof fetch,
      },
    };
    await run_with_dev_log_batch_buffer(() =>
      run_inside_watched_recording_context(build_tier_2_watched_recording_context_for_scratch("steady_producer"), async () => {
        sample.watched.first_step_in_the_answer();
        await hand_the_drain_to_wait_until_and_never_throw(env as never, undefined);
      }),
    );
    expect_that(
      "With no waitUntil, a program that writes a line during every send gets one more send and then the recording closes",
      sends === 2,
      `sends made: ${sends}`,
    );
  }

  /* ---- a tier 2 line after the recording is closed ---- */
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    sample.watched.what_happened.timer_call_finished = false;
    const { ctx, registered, attempts } = a_context_that_collects_wait_until();
    const wrapped = wrap_worker_handler_for_watched_run(async () => new Response(sample.watched.answer_and_leave_a_timer_callback()));
    await wrapped(new Request("https://registrar.example/anything"), service.env as never, ctx);
    await Promise.all(registered);
    const drains_before_the_timer = attempts();
    await wait_a_timer_turn();
    await Promise.all(registered);
    await let_pending_work_run_to_its_next_wait();
    const timer_places = arrival_places_of(service.lines_in_arrival_order, "call_made_from_a_timer_after_the_answer");
    expect_that(
      "A tier 2 line written after the recording closed is sent by its own flush, registered with ctx.waitUntil",
      sample.watched.what_happened.timer_call_finished &&
        timer_places.went_in.length === 1 &&
        timer_places.came_out.length === 1 &&
        attempts() > drains_before_the_timer,
      `timer call finished: ${sample.watched.what_happened.timer_call_finished}; went_in ${timer_places.went_in.length}; came_out ${timer_places.came_out.length}; waitUntil registrations before/after: ${drains_before_the_timer}/${attempts()}`,
    );
  }
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    sample.watched.what_happened.timer_call_finished = false;
    let platform_still_accepts = true;
    const registered: Promise<unknown>[] = [];
    const ctx = {
      waitUntil: (promise: Promise<unknown>) => {
        if (!platform_still_accepts) {
          throw new Error("The platform no longer accepts waitUntil (made up for this check).");
        }
        registered.push(promise);
      },
      passThroughOnException: () => undefined,
    } as unknown as ExecutionContext;
    const wrapped = wrap_worker_handler_for_watched_run(async () => new Response(sample.watched.answer_and_leave_a_timer_callback()));
    await wrapped(new Request("https://registrar.example/anything"), service.env as never, ctx);
    await Promise.all(registered);
    platform_still_accepts = false;
    const problems_before = problems_nobody_caught.length;
    await wait_a_timer_turn();
    await let_pending_work_run_to_its_next_wait();
    const timer_places = arrival_places_of(service.lines_in_arrival_order, "call_made_from_a_timer_after_the_answer");
    expect_that(
      "When the platform refuses waitUntil, the late line is dropped, the product's call still finished, and nothing was thrown into the product",
      sample.watched.what_happened.timer_call_finished && timer_places.went_in.length === 0 && problems_nobody_caught.length === problems_before,
      `timer call finished: ${sample.watched.what_happened.timer_call_finished}; stored went_in rows: ${timer_places.went_in.length}; new problems: ${problems_nobody_caught.slice(problems_before).join("; ")}`,
    );
  }

  /* ---- the tier 1 door ---- */
  const tier_1_wire = JSON.stringify({
    watched_recording_context: {
      which_watched_recording_tier: "tier_1",
      recording_key_for_tier_1: "recording-key-for-the-door-check",
      ephemeral_watch_key_for_tier_2: "",
      thing_name_for_home_row: "door_check",
      attempt_number_for_thing: 1,
      how_this_run_was_started_when_known: "story",
    },
    calling_call_id: "1",
    position_under_calling_call: 1,
  });
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    const gate = a_promise_that_settles_when_told<void>();
    const { ctx } = a_context_that_collects_wait_until();
    let door_answered = false;
    const door = run_durable_object_method_with_recording_context_from_wire(
      tier_1_wire,
      { env: service.env, wait_until: (promise) => ctx.waitUntil(promise) },
      () => sample.watched.answer_while_a_background_call_is_open(gate.promise),
    ).then((answer) => {
      door_answered = true;
      return answer;
    });
    await let_pending_work_run_to_its_next_wait();
    expect_that("A tier 1 door does not answer while a call it recorded is still open", !door_answered, "the door answered while the background call was open");
    gate.fulfil();
    const answer = await door;
    const background_places = arrival_places_of(service.lines_in_arrival_order, "background_call_that_outlives_the_answer");
    const late_step_places = arrival_places_of(service.lines_in_arrival_order, "late_step_after_the_wait");
    expect_that(
      "When the tier 1 door answers, the answer is the product's and every line, the late ones included, is already stored",
      answer === "answered" && background_places.came_out.length === 1 && late_step_places.came_out.length === 1,
      `answer ${String(answer)}; background came_out rows ${background_places.came_out.length}; late step came_out rows ${late_step_places.came_out.length}`,
    );
  }
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    sample.watched.what_happened.timer_call_finished = false;
    const { ctx } = a_context_that_collects_wait_until();
    const answer = await run_durable_object_method_with_recording_context_from_wire(
      tier_1_wire,
      { env: service.env, wait_until: (promise) => ctx.waitUntil(promise) },
      () => sample.watched.answer_and_leave_a_timer_callback(),
    );
    const run_ended_marker = { moment: "run ended" } as never;
    service.lines_in_arrival_order.push(run_ended_marker);
    const rows_when_run_ended_was_written = service.lines_in_arrival_order.length;
    const problems_before = problems_nobody_caught.length;
    await wait_a_timer_turn();
    await let_pending_work_run_to_its_next_wait();
    expect_that(
      "A tier 1 line written after the door answered (a timer callback) is dropped without a throw, so run ended stays the last line stored",
      answer === "answered" &&
        sample.watched.what_happened.timer_call_finished &&
        service.lines_in_arrival_order.length === rows_when_run_ended_was_written &&
        service.lines_in_arrival_order[service.lines_in_arrival_order.length - 1] === run_ended_marker &&
        problems_nobody_caught.length === problems_before,
      `answer ${String(answer)}; timer call finished ${sample.watched.what_happened.timer_call_finished}; rows then/now ${rows_when_run_ended_was_written}/${service.lines_in_arrival_order.length}; new problems: ${problems_nobody_caught.slice(problems_before).join("; ")}`,
    );
  }
  finish_the_check_and_set_the_exit_code();
}

await main();
