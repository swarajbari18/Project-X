/**
 * Offline checks, run through the real injector and the real runtime on small sample sources:
 *
 *  - function_came_out is recorded after the work has settled: for an async function that
 *    waits, for a plain function that returns a pending promise (and the work done in the
 *    callback of that promise comes first), and when the promise rejects (one function_came_out
 *    carrying left_by_error). Before the promise settles nothing has come out.
 *  - Only a native promise is watched: an object with a counting `then` and a Promise subclass
 *    come back as the same object, the machinery never calls their `then`, and the call
 *    finishes when the body returns. A native promise returned by a plain function is watched
 *    and the same promise object comes back.
 *  - A call whose went-in data cannot be made makes no frame: the body runs as written, the
 *    calls it makes hang under the caller, and no refused moment is recorded.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_call_finishes_when_its_work_has_settled_and_the_product_gets_back_the_same_promise.ts
 */
import { flush_dev_log_batch_to_service } from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import {
  a_promise_that_settles_when_told,
  arrival_places_of,
  callers_of,
  expect_that,
  finish_the_check_and_set_the_exit_code,
  let_pending_work_run_to_its_next_wait,
  load_sample_unwatched_and_watched,
  make_a_dev_log_service_that_stores_what_it_is_sent,
  print_the_call_tree,
  read_the_calls_that_went_in,
  run_inside_a_scratch_recording,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const SAMPLE = `
export const THE_ERROR_THE_PRODUCT_REJECTS_WITH = new Error("rejected on purpose by the sample");

export function work_done_after_the_wait(): string {
  return "work after the wait";
}
export function work_done_in_the_callback(): string {
  return "work in the callback";
}
export async function async_function_that_waits(): Promise<string> {
  await Promise.resolve();
  await Promise.resolve();
  return work_done_after_the_wait();
}
export function plain_function_that_returns_a_pending_promise(gate: Promise<void>): Promise<string> {
  return gate.then(() => work_done_in_the_callback());
}
export function plain_function_that_returns_a_promise_that_rejects(gate: Promise<void>): Promise<string> {
  return gate.then(() => {
    throw THE_ERROR_THE_PRODUCT_REJECTS_WITH;
  });
}
export async function async_function_that_throws_after_waiting(): Promise<string> {
  await Promise.resolve();
  throw THE_ERROR_THE_PRODUCT_REJECTS_WITH;
}

export const what_the_sample_made = { last_native_promise: undefined as unknown, last_thenable: undefined as unknown, last_subclass_promise: undefined as unknown, then_calls_on_thenable: 0, then_calls_on_subclass: 0 };

export function plain_function_that_returns_a_native_promise(promise: Promise<number>): Promise<number> {
  what_the_sample_made.last_native_promise = promise;
  return promise;
}
export function function_that_returns_a_thenable_that_counts_its_then_calls(): { then: (resolve: (value: number) => void) => void } {
  const thenable = {
    then(resolve: (value: number) => void): void {
      what_the_sample_made.then_calls_on_thenable += 1;
      resolve(1);
    },
  };
  what_the_sample_made.last_thenable = thenable;
  return thenable;
}
class PromiseThatCountsThenCalls<T> extends Promise<T> {
  then<A = T, B = never>(on_fulfilled?: ((value: T) => A | PromiseLike<A>) | null, on_rejected?: ((reason: unknown) => B | PromiseLike<B>) | null): Promise<A | B> {
    what_the_sample_made.then_calls_on_subclass += 1;
    return super.then(on_fulfilled, on_rejected);
  }
}
export function function_that_returns_a_promise_subclass(): Promise<number> {
  const promise = PromiseThatCountsThenCalls.resolve(2) as Promise<number>;
  what_the_sample_made.last_subclass_promise = promise;
  return promise;
}

export function inner_of_the_call_without_a_part(): number {
  return 41;
}
export function the_caller_that_makes_a_call_without_a_part(run_without_a_part: (body: () => number) => number): number {
  return run_without_a_part(() => inner_of_the_call_without_a_part()) + 1;
}
`;

async function main() {
  const sample = await load_sample_unwatched_and_watched("settling", SAMPLE);

  /* ---- an async function that waits ---- */
  {
    const run = await run_inside_a_scratch_recording(() => sample.watched.async_function_that_waits());
    const function_places = arrival_places_of(run.rows, "async_function_that_waits");
    const work_places = arrival_places_of(run.rows, "work_done_after_the_wait");
    expect_that(
      "An async function that waits: its function_came_out is recorded after the work it did once the wait was over",
      function_places.came_out.length === 1 && work_places.came_out.length === 1 && function_places.came_out[0]! > work_places.came_out[0]!,
      `async_function_that_waits came_out at ${function_places.came_out}; work_done_after_the_wait came_out at ${work_places.came_out}; tree: ${print_the_call_tree(read_the_calls_that_went_in(run.rows)).join(" / ")}`,
    );
  }

  /* ---- a plain function that returns a pending promise ---- */
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    const gate = a_promise_that_settles_when_told<void>();
    const seen: { came_out_before_it_settled: number; came_out_after_it_settled: number } = { came_out_before_it_settled: -1, came_out_after_it_settled: -1 };
    const run = await run_inside_a_scratch_recording(async () => {
      const pending = sample.watched.plain_function_that_returns_a_pending_promise(gate.promise);
      await let_pending_work_run_to_its_next_wait();
      await flush_dev_log_batch_to_service(service.env);
      seen.came_out_before_it_settled = arrival_places_of(service.lines_in_arrival_order, "plain_function_that_returns_a_pending_promise").came_out.length;
      gate.fulfil();
      await pending;
      await let_pending_work_run_to_its_next_wait();
      return "waited";
    }, service);
    const function_places = arrival_places_of(run.rows, "plain_function_that_returns_a_pending_promise");
    const work_places = arrival_places_of(run.rows, "work_done_in_the_callback");
    seen.came_out_after_it_settled = function_places.came_out.length;
    expect_that(
      "A plain function that returns a pending promise has not come out while the promise is pending",
      seen.came_out_before_it_settled === 0,
      `came_out rows seen while pending: ${seen.came_out_before_it_settled}`,
    );
    expect_that(
      "A plain function that returns a pending promise comes out after the work done in the callback of that promise",
      function_places.came_out.length === 1 && work_places.came_out.length === 1 && function_places.came_out[0]! > work_places.came_out[0]!,
      `function came_out at ${function_places.came_out}; callback work came_out at ${work_places.came_out}; tree: ${print_the_call_tree(read_the_calls_that_went_in(run.rows)).join(" / ")}`,
    );
  }

  /* ---- a promise that rejects ---- */
  for (const [how, call_it] of [
    ["a plain function that returns a promise that rejects", (gate: Promise<void>) => sample.watched.plain_function_that_returns_a_promise_that_rejects(gate)],
    ["an async function that throws after waiting", () => sample.watched.async_function_that_throws_after_waiting()],
  ] as const) {
    const gate = a_promise_that_settles_when_told<void>();
    const name = how.includes("plain") ? "plain_function_that_returns_a_promise_that_rejects" : "async_function_that_throws_after_waiting";
    const run = await run_inside_a_scratch_recording(async () => {
      const pending = call_it(gate.promise);
      gate.fulfil();
      return pending;
    });
    const places = arrival_places_of(run.rows, name);
    expect_that(
      `${how}: the caller gets the product's own error object back`,
      run.whether_it_threw && run.error === sample.watched.THE_ERROR_THE_PRODUCT_REJECTS_WITH,
      `threw: ${run.whether_it_threw}; error: ${String(run.error)}`,
    );
    const threw_rows = run.rows.filter((row) => row.moment === "threw");
    const came_out_rows = places.came_out.map((index) => run.rows[index]!);
    const came_out_of_the_call_that_threw = run.rows.filter((row) => row.moment === "function_came_out" && row.call === threw_rows[0]?.call);
    expect_that(
      `${how}: the threw line is stored before the function_came_out of the call that threw (which carries left_by_error), and the sample's own call stores a threw line only when it threw`,
      threw_rows.length === 1 &&
        came_out_of_the_call_that_threw.length === 1 &&
        threw_rows[0]!.number < came_out_of_the_call_that_threw[0]!.number &&
        String((came_out_of_the_call_that_threw[0]!.data as { left_by_error?: unknown }).left_by_error) === "Error: rejected on purpose by the sample" &&
        came_out_rows.length === 1 &&
        String((came_out_rows[0]!.data as { left_by_error?: unknown }).left_by_error) === "Error: rejected on purpose by the sample" &&
        places.threw.length === (came_out_rows[0]!.call === threw_rows[0]!.call ? 1 : 0),
      `threw at #${threw_rows.map((row) => row.number)}; came_out of that call at #${came_out_of_the_call_that_threw.map((row) => row.number)}; the sample's came_out at #${came_out_rows.map((row) => row.number)} (left_by_error: ${String((came_out_rows[0]?.data as { left_by_error?: unknown } | undefined)?.left_by_error)}); threw rows of the sample's own call: ${places.threw.length}`,
    );
  }

  /* ---- only a native promise is watched ---- */
  {
    sample.watched.what_the_sample_made.then_calls_on_thenable = 0;
    const run = await run_inside_a_scratch_recording(() => {
      const returned = sample.watched.function_that_returns_a_thenable_that_counts_its_then_calls();
      return { returned, then_calls_right_after_return: sample.watched.what_the_sample_made.then_calls_on_thenable };
    });
    const answer = run.answer as { returned: unknown; then_calls_right_after_return: number };
    const places = arrival_places_of(run.rows, "function_that_returns_a_thenable_that_counts_its_then_calls");
    expect_that(
      "A thenable that is not a native promise comes back as the same object",
      answer.returned === sample.watched.what_the_sample_made.last_thenable,
      "the returned value is not the object the function made",
    );
    expect_that(
      "The machinery never calls the then of a thenable that is not a native promise",
      sample.watched.what_the_sample_made.then_calls_on_thenable === 0,
      `then was called ${sample.watched.what_the_sample_made.then_calls_on_thenable} time(s)`,
    );
    expect_that(
      "A call that returns such a thenable finishes when its body returns",
      places.came_out.length === 1,
      `came_out rows: ${places.came_out.length}`,
    );
  }
  {
    sample.watched.what_the_sample_made.then_calls_on_subclass = 0;
    const run = await run_inside_a_scratch_recording(() => {
      const returned = sample.watched.function_that_returns_a_promise_subclass();
      return { returned };
    });
    const answer = run.answer as { returned: unknown };
    const places = arrival_places_of(run.rows, "function_that_returns_a_promise_subclass");
    expect_that(
      "A Promise subclass comes back as the same object and the machinery never calls its then",
      answer.returned === sample.watched.what_the_sample_made.last_subclass_promise && sample.watched.what_the_sample_made.then_calls_on_subclass === 0,
      `same object: ${answer.returned === sample.watched.what_the_sample_made.last_subclass_promise}; then calls: ${sample.watched.what_the_sample_made.then_calls_on_subclass}`,
    );
    expect_that("A call that returns a Promise subclass finishes when its body returns", places.came_out.length === 1, `came_out rows: ${places.came_out.length}`);
  }
  {
    const service = make_a_dev_log_service_that_stores_what_it_is_sent();
    const seen = { came_out_right_after_return: -1 };
    const gate = a_promise_that_settles_when_told<number>();
    const run = await run_inside_a_scratch_recording(async () => {
      const returned = sample.watched.plain_function_that_returns_a_native_promise(gate.promise);
      await flush_dev_log_batch_to_service(service.env);
      seen.came_out_right_after_return = arrival_places_of(service.lines_in_arrival_order, "plain_function_that_returns_a_native_promise").came_out.length;
      gate.fulfil(7);
      await let_pending_work_run_to_its_next_wait();
      return { returned };
    }, service);
    const answer = run.answer as { returned: unknown };
    const places = arrival_places_of(run.rows, "plain_function_that_returns_a_native_promise");
    expect_that(
      "A native promise returned by a plain function comes back as the same promise object",
      answer.returned === sample.watched.what_the_sample_made.last_native_promise,
      "the returned promise is not the promise the function made",
    );
    expect_that(
      "A native promise returned by a plain function is watched: the call comes out only once the promise has settled",
      seen.came_out_right_after_return === 0 && places.came_out.length === 1,
      `came_out rows right after the return: ${seen.came_out_right_after_return}; at the end: ${places.came_out.length}`,
    );
  }

  /* ---- a call whose went-in data cannot be made makes no frame ---- */
  {
    const caller_place =
      sample.places.find((place) => place.function_name === "the_caller_that_makes_a_call_without_a_part")?.place_number ?? 0;
    const run = await run_inside_a_scratch_recording(() =>
      run_call_inside_its_frame(
        { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
        caller_place,
        "the_caller_that_makes_a_call_without_a_part",
        undefined,
        false,
        () => [],
        () =>
          run_call_inside_its_frame(
            { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
            0,
            "call_whose_went_in_data_cannot_be_made",
            undefined,
            false,
            () => {
              throw new Error("the given data of this call cannot be made");
            },
            () => sample.watched.inner_of_the_call_without_a_part(),
          ),
      ),
    );
    const calls = read_the_calls_that_went_in(run.rows);
    const refused_rows = run.rows.filter((row) => row.moment === "refused");
    expect_that("A call whose went-in data cannot be made still runs its body as written (the answer is the same)", run.answer === 41, `answer: ${String(run.answer)}`);
    expect_that(
      "A call whose went-in data cannot be made is invisible: no call went in for it",
      !calls.some((call) => call.name === "call_whose_went_in_data_cannot_be_made"),
      `calls: ${calls.map((call) => call.name).join(", ")}`,
    );
    expect_that(
      "The calls its body makes hang under the caller",
      callers_of(calls, "inner_of_the_call_without_a_part").join(",") === "the_caller_that_makes_a_call_without_a_part",
      `callers: ${callers_of(calls, "inner_of_the_call_without_a_part").join(",")}`,
    );
    expect_that("No refused moment is recorded: refused is a mark on an answer line, not a kind of its own", refused_rows.length === 0, `refused lines: ${refused_rows.length}`);
  }
  finish_the_check_and_set_the_exit_code();
}

await main();
