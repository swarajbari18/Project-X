/**
 * DL4, DL22: instrumenting never changes what a function computes, for the awkward shapes:
 * a parameter redeclared with var, super inside generators (and inside a class nested in a
 * derived constructor), assignment values, and a failing async generator.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_instrumenting_never_changes_what_a_function_computes_for_redeclared_parameters_super_in_generators_and_assignment_values.ts
 */
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  load_sample_unwatched_and_watched,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const SOURCE = `
export function redeclaresAParameter(x: number): number {
  var x = x + 1;
  return x;
}
export class BaseSteps {
  *steps(): Generator<number, string, undefined> {
    yield 1;
    return "base done";
  }
}
export class ChildSteps extends BaseSteps {
  *steps(): Generator<number, string, undefined> {
    yield 0;
    const fromBase = yield* super.steps();
    return "child saw " + fromBase;
  }
}
export class WithNestedClass extends BaseSteps {
  constructor(public seen: string[]) {
    super();
    class Nested extends BaseSteps {
      *steps(): Generator<number, string, undefined> {
        yield 9;
        return yield* super.steps();
      }
    }
    this.seen.push([...new Nested().steps()].join(","));
  }
}
export function assignmentValues(): number {
  let a = 0;
  let b = 0;
  const fromAssignment = (a = 5);
  const { value = (b = 7) } = {} as { value?: number };
  return fromAssignment + a + b + value;
}
export async function* aFailingAsyncGenerator(): AsyncGenerator<number, void, undefined> {
  yield 1;
  throw new RangeError("the generator's own error");
}
`;

function drain(generator: Generator<number, string, undefined>): number[] {
  const seen: number[] = [];
  for (;;) {
    const step = generator.next();
    if (step.done) {
      return seen;
    }
    seen.push(step.value);
  }
}

async function main(): Promise<void> {
  const sample = await load_sample_unwatched_and_watched<Record<string, any>>("awkward_shapes_sample", SOURCE);
  const unwatched = sample.unwatched;
  const watched = sample.watched;

  expect_that(
    "A parameter redeclared with var computes the same",
    watched.redeclaresAParameter(1) === unwatched.redeclaresAParameter(1),
    `watched ${watched.redeclaresAParameter(1)} unwatched ${unwatched.redeclaresAParameter(1)}`,
  );

  expect_that(
    "A generator method that uses super yields the same values",
    drain(watched.ChildSteps.prototype.steps.call(new watched.ChildSteps())).join(",") ===
      drain(unwatched.ChildSteps.prototype.steps.call(new unwatched.ChildSteps())).join(","),
    `watched ${drain(watched.ChildSteps.prototype.steps.call(new watched.ChildSteps())).join(",")}`,
  );

  const watchedSeen: string[] = [];
  const unwatchedSeen: string[] = [];
  new watched.WithNestedClass(watchedSeen);
  new unwatched.WithNestedClass(unwatchedSeen);
  expect_that(
    "A super inside a class nested in a derived constructor finds its own class, as written",
    watchedSeen.join("|") === unwatchedSeen.join("|"),
    `watched ${watchedSeen.join("|")} unwatched ${unwatchedSeen.join("|")}`,
  );

  expect_that(
    "Assignment values are the values assigned, watched and unwatched",
    watched.assignmentValues() === unwatched.assignmentValues() && watched.assignmentValues() === 24,
    `watched ${watched.assignmentValues()} unwatched ${unwatched.assignmentValues()}`,
  );

  const watchedError = await (async () => {
    try {
      for await (const _value of watched.aFailingAsyncGenerator()) {
        // run it
      }
      return undefined;
    } catch (error) {
      return error;
    }
  })();
  const unwatchedError = await (async () => {
    try {
      for await (const _value of unwatched.aFailingAsyncGenerator()) {
        // run it
      }
      return undefined;
    } catch (error) {
      return error;
    }
  })();
  expect_that(
    "A failing async generator throws the same error, watched and unwatched",
    watchedError instanceof RangeError &&
      unwatchedError instanceof RangeError &&
      watchedError.message === unwatchedError.message,
    `watched ${String(watchedError)} unwatched ${String(unwatchedError)}`,
  );

  finish_the_check_and_set_the_exit_code();
}

await main();
