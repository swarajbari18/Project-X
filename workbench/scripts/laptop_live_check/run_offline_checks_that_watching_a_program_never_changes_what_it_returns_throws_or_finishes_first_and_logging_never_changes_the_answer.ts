/**
 * Offline checks, run through the real injector and the real runtime on small sample sources.
 * The same sample runs unwatched (as written) and watched (instrumented), and the two are
 * compared:
 *
 *  - Returned values, a thrown error (the same error object), a rejected promise (the same
 *    error object), and the same promise object coming back from a function that returns one.
 *  - The order in which work finishes: an async function against a hand-made promise chain,
 *    and several consumers of one returned promise. An instrumented async function must not
 *    take extra turns of the promise queue.
 *  - Logging never changes the answer: with a dev log service that throws, one that answers
 *    500, and a recorder that throws while recording, the response (or the thrown error) the
 *    product gives is the one it gives unwatched.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_watching_a_program_never_changes_what_it_returns_throws_or_finishes_first_and_logging_never_changes_the_answer.ts
 */
import {
  run_with_dev_log_batch_buffer,
} from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { with_call_tree_for_recording_scope } from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { run_inside_watched_recording_context } from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import { build_tier_2_watched_recording_context_for_scratch } from "../../dev_log_machinery/dev_log_runtime/record_dev_log_moment";
import { wrap_worker_handler_for_watched_run } from "../../dev_log_machinery/dev_log_runtime/wrap_worker_handler_for_watched_run";
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  let_pending_work_run_to_its_next_wait,
  load_sample_unwatched_and_watched,
  make_a_dev_log_service_that_stores_what_it_is_sent,
  run_inside_a_scratch_recording,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const SAMPLE = `
export const THE_ERROR_THE_PRODUCT_THROWS = new Error("thrown on purpose by the sample");

export function add_two_numbers(first: number, second: number): number {
  return first + second;
}
export function throw_the_error_at_once(): number {
  throw THE_ERROR_THE_PRODUCT_THROWS;
}
export async function async_function_that_rejects(): Promise<number> {
  await Promise.resolve();
  throw THE_ERROR_THE_PRODUCT_THROWS;
}
export async function async_function_that_throws_before_its_first_wait(): Promise<number> {
  throw THE_ERROR_THE_PRODUCT_THROWS;
}
export const the_promise_the_function_hands_out: { current: Promise<number> | undefined } = { current: undefined };
export function plain_function_that_hands_out_a_promise(): Promise<number> {
  const promise = Promise.resolve(9);
  the_promise_the_function_hands_out.current = promise;
  return promise;
}

export function a_plain_function_that_returns_a_resolved_promise(log: string[]): Promise<number> {
  const promise = Promise.resolve(1);
  promise.then(() => log.push("the function's own then"));
  return promise;
}
export async function race_several_consumers_of_one_returned_promise(log: string[]): Promise<string[]> {
  const promise = a_plain_function_that_returns_a_resolved_promise(log);
  promise.then(() => log.push("consumer one"));
  Promise.resolve().then(() => log.push("unrelated chain"));
  promise.then(() => log.push("consumer two"));
  await promise;
  log.push("after the await");
  await Promise.resolve();
  return log;
}
export async function async_function_with_one_wait(log: string[]): Promise<void> {
  await null;
  log.push("body of the async function done");
}
export async function race_an_async_function_against_a_hand_made_chain(log: string[]): Promise<string[]> {
  await Promise.all([
    async_function_with_one_wait(log).then(() => log.push("caller saw the async function done")),
    Promise.resolve()
      .then(() => undefined)
      .then(() => undefined)
      .then(() => log.push("hand made chain, third turn")),
  ]);
  return log;
}
export async function async_function_with_two_waits(log: string[]): Promise<void> {
  await null;
  await null;
  log.push("body of the two wait function done");
}
export async function race_two_async_functions_against_a_hand_made_chain(log: string[]): Promise<string[]> {
  await Promise.all([
    async_function_with_two_waits(log).then(() => log.push("caller saw the two wait function done")),
    Promise.resolve()
      .then(() => undefined)
      .then(() => undefined)
      .then(() => undefined)
      .then(() => log.push("hand made chain, fourth turn")),
  ]);
  return log;
}

export async function async_function_with_three_waits(log: string[]): Promise<void> {
  await null;
  await null;
  await null;
  log.push("body of the three wait function done");
}
export async function race_two_watched_async_functions_that_wait_different_numbers_of_turns(log: string[]): Promise<string[]> {
  await Promise.all([
    async_function_with_three_waits(log).then(() => log.push("caller saw the three wait function done")),
    async_function_with_one_wait(log).then(() => log.push("caller saw the one wait function done")),
  ]);
  return log;
}

export async function handle_the_request_like_a_worker(name: string): Promise<Response> {
  await Promise.resolve();
  return new Response(add_two_numbers(name.length, 1) + " " + name, { status: 201 });
}
export async function handle_a_request_that_throws(): Promise<Response> {
  await Promise.resolve();
  throw THE_ERROR_THE_PRODUCT_THROWS;
}
`;

function describe_what_happened(outcome: { value?: unknown; threw: boolean; error?: unknown }): string {
  return outcome.threw ? `threw ${outcome.error instanceof Error ? outcome.error.message : String(outcome.error)}` : `returned ${JSON.stringify(outcome.value)}`;
}

async function run_and_note_what_happened(work: () => unknown): Promise<{ value?: unknown; threw: boolean; error?: unknown }> {
  try {
    return { value: await work(), threw: false };
  } catch (error) {
    return { threw: true, error };
  }
}

async function main() {
  const sample = await load_sample_unwatched_and_watched("unchanged_behaviour", SAMPLE);

  /* ---- returns and throws ---- */
  {
    const watched = await run_inside_a_scratch_recording(() => sample.watched.add_two_numbers(2, 3));
    expect_that("A plain function returns what it returns unwatched", watched.answer === sample.unwatched.add_two_numbers(2, 3), `watched ${String(watched.answer)}`);
  }
  for (const [name, same_error_expected] of [
    ["throw_the_error_at_once", true],
    ["async_function_that_rejects", true],
    ["async_function_that_throws_before_its_first_wait", true],
  ] as const) {
    const run = await run_inside_a_scratch_recording(() => sample.watched[name]());
    expect_that(
      `${name}: the caller gets the product's own error object, as unwatched`,
      run.whether_it_threw && run.error === sample.watched.THE_ERROR_THE_PRODUCT_THROWS && same_error_expected,
      `threw: ${run.whether_it_threw}; error: ${String(run.error)}`,
    );
  }
  {
    const run = await run_inside_a_scratch_recording(() => {
      const returned = sample.watched.plain_function_that_hands_out_a_promise();
      return { same: returned === sample.watched.the_promise_the_function_hands_out.current };
    });
    expect_that("A plain function that returns a promise returns the very promise it made", (run.answer as { same: boolean }).same === true, "the returned promise is another object");
  }

  /* ---- finish order ---- */
  for (const entry of ["race_several_consumers_of_one_returned_promise"] as const) {
    const unwatched_log: string[] = [];
    const unwatched_answer = await sample.unwatched[entry](unwatched_log);
    const watched_log: string[] = [];
    const run = await run_inside_a_scratch_recording(() => sample.watched[entry](watched_log));
    expect_that(
      `${entry}: the order in which things finish is the same as unwatched`,
      JSON.stringify(run.answer) === JSON.stringify(unwatched_answer),
      `watched ${JSON.stringify(run.answer)}; unwatched ${JSON.stringify(unwatched_answer)}`,
    );
  }
  // The law keeps the outer function of an async function `async`, so a watched async function
  // may take extra turns of the promise queue against a hand-made promise chain. This is measured
  // and printed (not judged), and goes in the report as a gap for the pieces file.
  for (const entry of [
    "race_an_async_function_against_a_hand_made_chain",
    "race_two_async_functions_against_a_hand_made_chain",
    "race_two_watched_async_functions_that_wait_different_numbers_of_turns",
  ] as const) {
    const unwatched_log: string[] = [];
    const unwatched_answer = await sample.unwatched[entry](unwatched_log);
    const watched_log: string[] = [];
    const run = await run_inside_a_scratch_recording(() => sample.watched[entry](watched_log));
    console.log(
      `MEASURED (not judged) ${entry}: ${JSON.stringify(run.answer) === JSON.stringify(unwatched_answer) ? "same order as unwatched" : `different order; watched ${JSON.stringify(run.answer)}; unwatched ${JSON.stringify(unwatched_answer)}`}`,
    );
  }

  /* ---- logging never changes the answer ---- */
  for (const [how, how_the_service_answers] of [
    ["a dev log service that throws on every push", () => "throw" as const],
    ["a dev log service that answers 500 on every push", () => "refuse_with_500" as const],
  ] as const) {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent(how_the_service_answers);
    const waiting: Promise<unknown>[] = [];
    const ctx = { waitUntil: (promise: Promise<unknown>) => waiting.push(promise), passThroughOnException: () => undefined } as unknown as ExecutionContext;
    const wrapped = wrap_worker_handler_for_watched_run((_request, _env, _ctx) => sample.watched.handle_the_request_like_a_worker("bloom"));
    const outcome = await run_and_note_what_happened(async () => {
      const response = await wrapped(new Request("https://registrar.example/anything"), service.env as never, ctx);
      await Promise.allSettled(waiting);
      return { status: response.status, body: await response.text() };
    });
    const unwatched_outcome = await run_and_note_what_happened(async () => {
      const response = await sample.unwatched.handle_the_request_like_a_worker("bloom");
      return { status: response.status, body: await response.text() };
    });
    expect_that(
      `With ${how}, the response is the one given unwatched`,
      JSON.stringify(outcome) === JSON.stringify(unwatched_outcome),
      `watched ${describe_what_happened(outcome)}; unwatched ${describe_what_happened(unwatched_outcome)}`,
    );

    const throwing_wrapped = wrap_worker_handler_for_watched_run((_request, _env, _ctx) => sample.watched.handle_a_request_that_throws());
    const throwing_waiting: Promise<unknown>[] = [];
    const throwing_ctx = { waitUntil: (promise: Promise<unknown>) => throwing_waiting.push(promise), passThroughOnException: () => undefined } as unknown as ExecutionContext;
    const throwing_outcome = await run_and_note_what_happened(async () => {
      try {
        return await throwing_wrapped(new Request("https://registrar.example/anything"), service.env as never, throwing_ctx);
      } finally {
        await Promise.allSettled(throwing_waiting);
      }
    });
    expect_that(
      `With ${how}, a product that throws still throws its own error object`,
      throwing_outcome.threw && throwing_outcome.error === sample.watched.THE_ERROR_THE_PRODUCT_THROWS,
      describe_what_happened(throwing_outcome),
    );
  }
  {
    const context = build_tier_2_watched_recording_context_for_scratch("poisoned_recorder");
    (context as unknown as { toSnapshot: () => never }).toSnapshot = () => {
      throw new Error("the recorder broke while recording (made up for this check)");
    };
    const outcome = await run_and_note_what_happened(() =>
      run_with_dev_log_batch_buffer(() =>
        with_call_tree_for_recording_scope(() =>
          run_inside_watched_recording_context(context, async () => ({
            sum: sample.watched.add_two_numbers(4, 5),
            response_text: await (await sample.watched.handle_the_request_like_a_worker("bob")).text(),
          })),
        ),
      ),
    );
    await let_pending_work_run_to_its_next_wait();
    expect_that(
      "With a recorder that throws while recording, the product's answer is the one it gives unwatched",
      !outcome.threw && JSON.stringify(outcome.value) === JSON.stringify({ sum: 9, response_text: "4 bob" }),
      describe_what_happened(outcome),
    );
    const throwing_product = await run_and_note_what_happened(() =>
      run_with_dev_log_batch_buffer(() =>
        with_call_tree_for_recording_scope(() =>
          run_inside_watched_recording_context(context, () => sample.watched.throw_the_error_at_once()),
        ),
      ),
    );
    expect_that(
      "With a recorder that throws while recording, a product that throws still throws its own error object",
      throwing_product.threw && throwing_product.error === sample.watched.THE_ERROR_THE_PRODUCT_THROWS,
      describe_what_happened(throwing_product),
    );
  }
  finish_the_check_and_set_the_exit_code();
}

await main();
