/**
 * DL4: watching never changes a product answer, error or saved row.
 *
 * The same small source runs twice: as written (unwatched) and as the real mark step wrote it
 * (watched). Every pair of answers must be the same, including the very promise and the very
 * error object. Then the watched copy runs with a dev log service that throws while recording:
 * the product's answer and its own error must still be the same.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_watching_a_program_never_changes_what_it_returns_throws_or_finishes_first_and_logging_never_changes_the_answer.ts
 */
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  load_sample_unwatched_and_watched,
  make_a_dev_log_service_that_stores_what_it_is_sent,
  run_inside_a_scratch_recording,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const SOURCE = `
export function add(a: number, b: number): number {
  return a + b;
}
export async function waitFor(x: Promise<number>): Promise<number> {
  return (await x) + 1;
}
export function throwsItsOwnError(): never {
  throw new RangeError("the product's own error");
}
export function returnsTheSamePromise(x: Promise<number>): Promise<number> {
  return x;
}
export function returnsAPendingPromise(): Promise<number> {
  return new Promise(() => {});
}
export function takesAThenable(t: { then: (onValue: (value: number) => void) => void }): string {
  return "done";
}
`;

function sleep_for_a_moment(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function main(): Promise<void> {
  const sample = await load_sample_unwatched_and_watched<Record<string, any>>("dl4_invariance_sample", SOURCE);
  const unwatched = sample.unwatched;
  const watched = sample.watched;

  expect_that(
    "A plain function returns what it returns unwatched",
    watched.add(2, 3) === unwatched.add(2, 3) && watched.add(2, 3) === 5,
    `watched ${watched.add(2, 3)} unwatched ${unwatched.add(2, 3)}`,
  );

  const onePromise = Promise.resolve(41);
  const watchedPromise = watched.returnsTheSamePromise(onePromise);
  const unwatchedPromise = unwatched.returnsTheSamePromise(onePromise);
  expect_that(
    "A plain function that returns a promise returns the very promise it made",
    watchedPromise === onePromise && unwatchedPromise === onePromise,
    `watched same ${watchedPromise === onePromise} unwatched same ${unwatchedPromise === onePromise}`,
  );

  const watchedWait = await watched.waitFor(Promise.resolve(41));
  const unwatchedWait = await unwatched.waitFor(Promise.resolve(41));
  expect_that(
    "An async function answers the same watched and unwatched",
    watchedWait === unwatchedWait && watchedWait === 42,
    `watched ${watchedWait} unwatched ${unwatchedWait}`,
  );

  const watchedThrown = (() => {
    try {
      watched.throwsItsOwnError();
      return undefined;
    } catch (error) {
      return error;
    }
  })();
  const unwatchedThrown = (() => {
    try {
      unwatched.throwsItsOwnError();
      return undefined;
    } catch (error) {
      return error;
    }
  })();
  expect_that(
    "The unwatched product throws its own error object too",
    unwatchedThrown instanceof RangeError && unwatchedThrown.message === "the product's own error",
    `unwatched ${String(unwatchedThrown)}`,
  );
  expect_that(
    "A product that throws still throws its own error object",
    watchedThrown instanceof RangeError && watchedThrown.message === "the product's own error",
    `watched ${String(watchedThrown)}`,
  );

  const watchedPending = watched.returnsAPendingPromise();
  const firstToArrive = await Promise.race([
    watchedPending.then(() => "settled"),
    sleep_for_a_moment(20).then(() => "still pending"),
  ]);
  expect_that(
    "A call that returns a pending promise finishes first: the promise comes back pending, not waited for",
    firstToArrive === "still pending",
    `first ${firstToArrive}`,
  );

  let timesThenWasCalled = 0;
  const thenable = {
    then: (_onValue: (value: number) => void) => {
      timesThenWasCalled += 1;
    },
  };
  watched.takesAThenable(thenable);
  expect_that(
    "The machinery never calls the then of a thenable it copies",
    timesThenWasCalled === 0,
    `then called ${timesThenWasCalled} time(s)`,
  );

  // The dev log service throws while recording: the answer and the error stay the product's own.
  const throwingService = make_a_dev_log_service_that_stores_what_it_is_sent(() => "throw");
  const withThrowingService = await run_inside_a_scratch_recording(() => watched.add(2, 3), throwingService);
  expect_that(
    "With a recorder that throws while recording, the product's answer is the one it gives unwatched",
    withThrowingService.answer === 5,
    `answer ${String(withThrowingService.answer)}`,
  );

  const thrownWithThrowingService = await run_inside_a_scratch_recording(() => {
    try {
      watched.throwsItsOwnError();
      return undefined;
    } catch (error) {
      return error;
    }
  }, throwingService);
  expect_that(
    "With a recorder that throws while recording, a product that throws still throws its own error object",
    thrownWithThrowingService.answer instanceof RangeError &&
      thrownWithThrowingService.answer.message === "the product's own error",
    `error ${String(thrownWithThrowingService.answer)}`,
  );

  finish_the_check_and_set_the_exit_code();
}

await main();
