/**
 * Offline checks, run through the real injector and the real runtime on small sample sources:
 *
 *  - A generator's call is made when the generator function is called. The calls its body makes
 *    hang under that call, also when another call drives the generator and when nobody inside
 *    the recording drives it.
 *  - Sync and async generators behave as written: the same yielded values and return value,
 *    `instanceof` the generator function, `Symbol.iterator` returns the generator itself,
 *    `return(value)` and `throw(error)` behave the same, and the object is the generator object
 *    the product made (its own next, throw and return are what changed).
 *  - function_came_out is recorded when the generator finishes (end, return(), or a throw out of
 *    it). A generator that is started and abandoned, or never started, has a went_in and no
 *    came_out.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_generator_is_one_call_made_when_the_generator_function_is_called_and_finishes_when_the_generator_finishes.ts
 */
import {
  arrival_places_of,
  callers_of,
  expect_that,
  finish_the_check_and_set_the_exit_code,
  load_sample_unwatched_and_watched,
  print_the_call_tree,
  read_the_calls_that_went_in,
  run_inside_a_scratch_recording,
  whether_a_call_was_made_directly_by,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const SAMPLE = `
export function work_inside_the_generator(step: number): number {
  return step * 10;
}
export function* count_up_generator(limit: number): Generator<number, string, number | undefined> {
  for (let step = 1; step <= limit; step += 1) {
    yield work_inside_the_generator(step);
  }
  return "finished";
}
export async function* count_up_async_generator(limit: number): AsyncGenerator<number, string, number | undefined> {
  for (let step = 1; step <= limit; step += 1) {
    await Promise.resolve();
    yield work_inside_the_generator(step);
  }
  return "finished";
}
export function* generator_that_throws_on_its_second_step(): Generator<number, void, unknown> {
  yield work_inside_the_generator(1);
  throw new Error("generator threw on purpose");
}

export function driver_that_drives_a_generator_to_its_end(): { yielded: number[] } {
  const yielded: number[] = [];
  for (const value of count_up_generator(2)) {
    yielded.push(value);
  }
  return { yielded };
}
export function maker_that_returns_a_generator_to_its_caller(limit: number): Generator<number, string, number | undefined> {
  return count_up_generator(limit);
}
export function other_call_that_drives_a_generator_it_was_given(generator: Generator<number, string, number | undefined>): number[] {
  const yielded: number[] = [];
  for (const value of generator) {
    yielded.push(value);
  }
  return yielded;
}
export function maker_that_starts_a_generator_and_abandons_it(): Generator<number, string, number | undefined> {
  const generator = count_up_generator(5);
  generator.next();
  return generator;
}
export function maker_that_never_starts_its_generator(): Generator<number, string, number | undefined> {
  return count_up_generator(5);
}
export function maker_that_stops_a_generator_early_with_return(): { returned: IteratorResult<number, string>; after: IteratorResult<number, string> } {
  const generator = count_up_generator(5);
  generator.next();
  const returned = generator.return("stopped early");
  const after = generator.next();
  return { returned, after };
}
export function maker_that_drives_a_generator_that_throws(): string {
  try {
    for (const _value of generator_that_throws_on_its_second_step()) {
      // nothing
    }
    return "no throw";
  } catch (error) {
    return (error as Error).message;
  }
}
export function describe_what_a_generator_object_is(): Record<string, unknown> {
  const generator = count_up_generator(1);
  return {
    instance_of_the_generator_function: generator instanceof count_up_generator,
    prototype_is_the_function_prototype: Object.getPrototypeOf(generator) === count_up_generator.prototype,
    iterator_is_itself: generator[Symbol.iterator]() === generator,
    has_next_throw_return: [typeof generator.next, typeof generator.throw, typeof generator.return].join(","),
    tag: Object.prototype.toString.call(generator),
    first: generator.next(),
    second: generator.next(),
    third: generator.next(),
  };
}
export async function async_driver_that_drives_an_async_generator_to_its_end(): Promise<number[]> {
  const yielded: number[] = [];
  for await (const value of count_up_async_generator(2)) {
    yielded.push(value);
  }
  return yielded;
}
export async function async_maker_that_stops_an_async_generator_early_with_return(): Promise<{ returned: IteratorResult<number, string>; after: IteratorResult<number, string> }> {
  const generator = count_up_async_generator(5);
  await generator.next();
  const returned = await generator.return("stopped early");
  const after = await generator.next();
  return { returned, after };
}
export function maker_that_returns_an_async_generator(): AsyncGenerator<number, string, number | undefined> {
  return count_up_async_generator(2);
}
`;

async function main() {
  const sample = await load_sample_unwatched_and_watched("generators", SAMPLE);

  /* ---- driven by another call ---- */
  {
    const run = await run_inside_a_scratch_recording(() => sample.watched.driver_that_drives_a_generator_to_its_end());
    const calls = read_the_calls_that_went_in(run.rows);
    const unwatched_answer = sample.unwatched.driver_that_drives_a_generator_to_its_end();
    console.log("\nCall tree for a generator driven by the call that made it:");
    for (const line of print_the_call_tree(calls)) console.log(`  ${line}`);
    expect_that(
      "The yielded values are the same as unwatched",
      JSON.stringify(run.answer) === JSON.stringify(unwatched_answer),
      `watched ${JSON.stringify(run.answer)}; unwatched ${JSON.stringify(unwatched_answer)}`,
    );
    expect_that(
      "The generator's call hangs under the call that called the generator function",
      whether_a_call_was_made_directly_by(calls, "count_up_generator", "driver_that_drives_a_generator_to_its_end"),
      `callers: ${callers_of(calls, "count_up_generator").join(", ")}`,
    );
    expect_that(
      "The calls the generator body makes hang under the generator's call (both of them)",
      callers_of(calls, "work_inside_the_generator").length === 2 &&
        whether_a_call_was_made_directly_by(calls, "work_inside_the_generator", "count_up_generator"),
      `callers: ${callers_of(calls, "work_inside_the_generator").join(", ")}`,
    );
    const generator_places = arrival_places_of(run.rows, "count_up_generator");
    const work_places = arrival_places_of(run.rows, "work_inside_the_generator");
    expect_that(
      "The generator's function_came_out is recorded once, after its last work, when it finishes",
      generator_places.came_out.length === 1 && generator_places.came_out[0]! > Math.max(...work_places.came_out),
      `generator came_out at ${generator_places.came_out}; work came_out at ${work_places.came_out}`,
    );
  }

  /* ---- driven by a different call than the one that made it, and by nobody inside the recording ---- */
  {
    const run = await run_inside_a_scratch_recording(() => {
      const generator = sample.watched.maker_that_returns_a_generator_to_its_caller(2);
      return sample.watched.other_call_that_drives_a_generator_it_was_given(generator);
    });
    const calls = read_the_calls_that_went_in(run.rows);
    console.log("\nCall tree for a generator made by one call and driven by another:");
    for (const line of print_the_call_tree(calls)) console.log(`  ${line}`);
    expect_that(
      "A generator made by one call and driven by another: its call hangs under the maker",
      whether_a_call_was_made_directly_by(calls, "count_up_generator", "maker_that_returns_a_generator_to_its_caller"),
      `callers: ${callers_of(calls, "count_up_generator").join(", ")}`,
    );
    expect_that(
      "The calls the generator body makes hang under the generator's call, not under the call that drives it",
      whether_a_call_was_made_directly_by(calls, "work_inside_the_generator", "count_up_generator"),
      `callers: ${callers_of(calls, "work_inside_the_generator").join(", ")}`,
    );
  }
  {
    const run = await run_inside_a_scratch_recording(async () => {
      const generator = sample.watched.maker_that_returns_a_generator_to_its_caller(2);
      const yielded: number[] = [];
      for (const value of generator) {
        yielded.push(value);
      }
      return yielded;
    });
    const calls = read_the_calls_that_went_in(run.rows);
    expect_that(
      "A generator driven by plain code with no call open: the calls its body makes hang under the generator's call",
      whether_a_call_was_made_directly_by(calls, "work_inside_the_generator", "count_up_generator"),
      `callers: ${callers_of(calls, "work_inside_the_generator").join(", ")}`,
    );
  }

  /* ---- what the generator object is ---- */
  {
    const watched_description = await run_inside_a_scratch_recording(() => sample.watched.describe_what_a_generator_object_is());
    const unwatched_description = sample.unwatched.describe_what_a_generator_object_is();
    expect_that(
      "The generator object is a generator as written: instanceof the function, Symbol.iterator returns itself, has next/throw/return, same values",
      JSON.stringify(watched_description.answer) === JSON.stringify(unwatched_description),
      `watched ${JSON.stringify(watched_description.answer)}; unwatched ${JSON.stringify(unwatched_description)}`,
    );
  }

  /* ---- finishing ---- */
  {
    const run = await run_inside_a_scratch_recording(() => sample.watched.maker_that_stops_a_generator_early_with_return());
    const unwatched_answer = sample.unwatched.maker_that_stops_a_generator_early_with_return();
    const places = arrival_places_of(run.rows, "count_up_generator");
    expect_that(
      "return(value) gives the same results as unwatched",
      JSON.stringify(run.answer) === JSON.stringify(unwatched_answer),
      `watched ${JSON.stringify(run.answer)}; unwatched ${JSON.stringify(unwatched_answer)}`,
    );
    expect_that("return(value) records the generator's came_out once", places.came_out.length === 1, `came_out rows: ${places.came_out.length}`);
  }
  {
    const run = await run_inside_a_scratch_recording(() => sample.watched.maker_that_drives_a_generator_that_throws());
    const places = arrival_places_of(run.rows, "generator_that_throws_on_its_second_step");
    expect_that("A throw out of the generator reaches the driver as written", run.answer === "generator threw on purpose", `answer: ${String(run.answer)}`);
    const driver_places = arrival_places_of(run.rows, "maker_that_drives_a_generator_that_throws");
    const work_places = arrival_places_of(run.rows, "work_inside_the_generator");
    const threw_rows = places.threw.map((index) => run.rows[index]!);
    const came_out_rows = places.came_out.map((index) => run.rows[index]!);
    expect_that(
      "A throw out of the generator is one threw line stored before the call's function_came_out (which carries left_by_error), and a call that does not throw stores no threw line",
      threw_rows.length === 1 &&
        came_out_rows.length === 1 &&
        threw_rows[0]!.number < came_out_rows[0]!.number &&
        String((came_out_rows[0]!.data as { left_by_error?: unknown }).left_by_error) === "Error: generator threw on purpose" &&
        driver_places.threw.length === 0 &&
        work_places.threw.length === 0,
      `threw at #${threw_rows.map((row) => row.number)}; came_out at #${came_out_rows.map((row) => row.number)}; left_by_error: ${String((came_out_rows[0]?.data as { left_by_error?: unknown } | undefined)?.left_by_error)}; threw rows of the driver: ${driver_places.threw.length}; threw rows of the work: ${work_places.threw.length}`,
    );
  }
  {
    const run = await run_inside_a_scratch_recording(() => sample.watched.maker_that_starts_a_generator_and_abandons_it());
    const places = arrival_places_of(run.rows, "count_up_generator");
    expect_that(
      "An abandoned generator has a went_in and no came_out",
      places.went_in.length === 1 && places.came_out.length === 0,
      `went_in rows: ${places.went_in.length}; came_out rows: ${places.came_out.length}`,
    );
  }
  {
    const run = await run_inside_a_scratch_recording(() => sample.watched.maker_that_never_starts_its_generator());
    const places = arrival_places_of(run.rows, "count_up_generator");
    expect_that(
      "A generator that was made and never started has a went_in (the call is made when the function is called) and no came_out",
      places.went_in.length === 1 && places.came_out.length === 0,
      `went_in rows: ${places.went_in.length}; came_out rows: ${places.came_out.length}`,
    );
  }

  /* ---- async generators ---- */
  {
    const run = await run_inside_a_scratch_recording(() => sample.watched.async_driver_that_drives_an_async_generator_to_its_end());
    const unwatched_answer = await sample.unwatched.async_driver_that_drives_an_async_generator_to_its_end();
    const calls = read_the_calls_that_went_in(run.rows);
    const places = arrival_places_of(run.rows, "count_up_async_generator");
    const work_places = arrival_places_of(run.rows, "work_inside_the_generator");
    console.log("\nCall tree for an async generator driven with for await:");
    for (const line of print_the_call_tree(calls)) console.log(`  ${line}`);
    expect_that(
      "An async generator driven with for await yields the same values as unwatched",
      JSON.stringify(run.answer) === JSON.stringify(unwatched_answer),
      `watched ${JSON.stringify(run.answer)}; unwatched ${JSON.stringify(unwatched_answer)}`,
    );
    expect_that(
      "An async generator's call hangs under the call that called it and its body's calls hang under it",
      whether_a_call_was_made_directly_by(calls, "count_up_async_generator", "async_driver_that_drives_an_async_generator_to_its_end") &&
        whether_a_call_was_made_directly_by(calls, "work_inside_the_generator", "count_up_async_generator"),
      `callers of generator: ${callers_of(calls, "count_up_async_generator").join(", ")}; callers of work: ${callers_of(calls, "work_inside_the_generator").join(", ")}`,
    );
    expect_that(
      "An async generator's came_out is recorded once, after its last work",
      places.came_out.length === 1 && places.came_out[0]! > Math.max(...work_places.came_out),
      `came_out at ${places.came_out}; work came_out at ${work_places.came_out}`,
    );
  }
  {
    const run = await run_inside_a_scratch_recording(() => sample.watched.async_maker_that_stops_an_async_generator_early_with_return());
    const unwatched_answer = await sample.unwatched.async_maker_that_stops_an_async_generator_early_with_return();
    const places = arrival_places_of(run.rows, "count_up_async_generator");
    expect_that(
      "return(value) on an async generator gives the same results as unwatched and records came_out once",
      JSON.stringify(run.answer) === JSON.stringify(unwatched_answer) && places.came_out.length === 1,
      `watched ${JSON.stringify(run.answer)}; unwatched ${JSON.stringify(unwatched_answer)}; came_out rows ${places.came_out.length}`,
    );
  }
  {
    const run = await run_inside_a_scratch_recording(async () => {
      const generator = sample.watched.maker_that_returns_an_async_generator();
      await generator.next();
      return "started and abandoned";
    });
    const places = arrival_places_of(run.rows, "count_up_async_generator");
    expect_that(
      "An abandoned async generator has a went_in and no came_out",
      places.went_in.length === 1 && places.came_out.length === 0,
      `went_in rows: ${places.went_in.length}; came_out rows: ${places.came_out.length}`,
    );
  }
  finish_the_check_and_set_the_exit_code();
}

await main();
