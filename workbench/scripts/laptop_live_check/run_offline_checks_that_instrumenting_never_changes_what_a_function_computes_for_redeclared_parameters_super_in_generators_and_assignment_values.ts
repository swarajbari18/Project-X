/**
 * Offline checks, run through the real injector and the real runtime on small sample sources.
 * Each result of a watched function must equal the unwatched result:
 *
 *  - A body that redeclares a parameter with `var` (`var x = x || 7`) still names the parameter.
 *  - A generator method that uses `super` loads and yields what the unwatched one yields, and is
 *    one call named for the method.
 *  - An assignment used as a value (`const z = (y = 5)`) still has the assigned value.
 *  - A generator that redeclares a parameter with `var` behaves as written.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_instrumenting_never_changes_what_a_function_computes_for_redeclared_parameters_super_in_generators_and_assignment_values.ts
 */
import { inject_went_in_and_came_out_calls } from "../../dev_log_machinery/dev_log_transformer/inject_went_in_and_came_out_calls";
import {
  arrival_places_of,
  expect_that,
  finish_the_check_and_set_the_exit_code,
  load_sample_unwatched_and_watched,
  run_inside_a_scratch_recording,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const SAMPLE = `
export function redeclares_a_parameter_with_var(x: number): number {
  var x = x || 7;
  return x;
}
export async function redeclares_a_parameter_with_var_in_an_async_function(x: number): Promise<number> {
  await null;
  var x = x || 7;
  return x;
}
export function* generator_that_redeclares_a_parameter_with_var(x: number): Generator<number> {
  var x = x || 7;
  yield x;
  yield x + 1;
}
export function takes_a_destructured_parameter_and_redeclares_a_name({ a, b }: { a: number; b: number }): number {
  var a = a + 100;
  return a + b;
}
export class Parent {
  describe(): string {
    return "parent";
  }
  *numbers(): Generator<number> {
    yield 1;
  }
}
export class Child extends Parent {
  *numbers(): Generator<number> {
    yield* super.numbers();
    yield 2;
  }
  async *more_numbers(): AsyncGenerator<string> {
    yield super.describe();
    yield "child";
  }
  static *from_the_static_side(): Generator<string> {
    yield "static";
  }
}
export function collect_from_a_generator_method(): number[] {
  return [...new Child().numbers()];
}
export async function collect_from_an_async_generator_method(): Promise<string[]> {
  const seen: string[] = [];
  for await (const value of new Child().more_numbers()) {
    seen.push(value);
  }
  return seen;
}
export function collect_from_a_static_generator_method(): string[] {
  return [...Child.from_the_static_side()];
}
export function use_an_assignment_as_a_value(): number {
  let y = 0;
  const z = (y = 5);
  return z + y;
}
export function* a_generator_that_finishes_at_once(): Generator<number> {
  yield 1;
}
export function throw_into_a_finished_generator(): string {
  const generator = a_generator_that_finishes_at_once();
  [...generator];
  try {
    generator.throw(new Error("thrown into a generator that has finished"));
  } catch {
    return "threw as unwatched does";
  }
  return "did not throw";
}
export function destructuring_assignments_with_defaults(): number[] {
  let a = 0;
  let b = 0;
  let c = 0;
  let rest: number[] = [];
  [a = 5] = [];
  ({ k: b = 6 } = {} as { k?: number });
  [[c = 7], ...rest] = [[], 8, 9];
  for ([a = 10] of [[]]) {
    b += a;
  }
  const inner = [a = 3];
  return [a, b, c, ...rest, ...inner];
}
function the_base_constructor_helper(): number {
  return 1;
}
export class TheBase {
  value = 0;
  constructor() {
    this.value = the_base_constructor_helper();
  }
}
export class TheDerived extends TheBase {
  other: number;
  constructor() {
    const before_super = 2;
    super();
    this.other = before_super + this.value;
  }
}
export function make_a_derived_one(): number[] {
  const made = new TheDerived();
  return [made.value, made.other];
}
export function a_shorthand_default_that_holds_a_real_assignment(): number[] {
  let a = 0;
  let b = 0;
  ({ a = b = 2 } = {} as { a?: number });
  return [a, b];
}
export class TheArrowBase {
  value = 0;
  constructor() {
    this.value = the_base_constructor_helper();
  }
}
export class TheArrowDerived extends TheArrowBase {
  other: number;
  constructor() {
    const call_it_later = () => {
      class Inner extends TheArrowBase {
        constructor() {
          super();
        }
      }
      return new Inner();
    };
    super();
    this.other = call_it_later().value + this.value;
  }
}
export function make_an_arrow_derived_one(): number[] {
  const made = new TheArrowDerived();
  return [made.value, made.other];
}
export function* a_generator_that_redeclares_a_parameter_and_has_a_nested_function_using_arguments(x: number): Generator<number> {
  yield (function () {
    return arguments.length;
  })(1, 2, 3);
  var x = x || 4;
  yield x;
}
export async function* an_async_generator_that_fails_with_requests_queued(): AsyncGenerator<number> {
  await null;
  throw new Error("the body failed");
}
export async function drive_an_async_generator_with_queued_requests(): Promise<string> {
  const generator = an_async_generator_that_fails_with_requests_queued();
  const results = await Promise.allSettled([generator.next(), generator.throw(new Error("second")), generator.next(), generator.return(5)]);
  return results.map((one) => one.status).join(",");
}
export function use_a_let_arrow(): number {
  let arrow = (n: number) => n + 1;
  return arrow(1);
}
`;

async function main() {
  const sample = await load_sample_unwatched_and_watched("computes_the_same", SAMPLE);
  const same = async (description: string, call: (module: Record<string, any>) => unknown | Promise<unknown>) => {
    const unwatched = await call(sample.unwatched);
    const run = await run_inside_a_scratch_recording(() => call(sample.watched));
    const watched = await run.answer;
    expect_that(
      `${description}: watched gives what unwatched gives`,
      JSON.stringify(watched) === JSON.stringify(unwatched),
      `watched ${JSON.stringify(watched)}; unwatched ${JSON.stringify(unwatched)}`,
    );
    return run;
  };
  await same("a body that redeclares a parameter with var (given 3)", (m) => m.redeclares_a_parameter_with_var(3));
  await same("a body that redeclares a parameter with var (given 0)", (m) => m.redeclares_a_parameter_with_var(0));
  await same("an async body that redeclares a parameter with var", (m) => m.redeclares_a_parameter_with_var_in_an_async_function(3));
  await same("a generator that redeclares a parameter with var", (m) => [...m.generator_that_redeclares_a_parameter_with_var(3)]);
  await same("a destructured parameter whose name is redeclared with var", (m) => m.takes_a_destructured_parameter_and_redeclares_a_name({ a: 1, b: 2 }));
  const generator_run = await same("a generator method that uses super", (m) => m.collect_from_a_generator_method());
  await same("an async generator method that uses super", (m) => m.collect_from_an_async_generator_method());
  await same("a static generator method", (m) => m.collect_from_a_static_generator_method());
  await same("an assignment used as a value", (m) => m.use_an_assignment_as_a_value());
  await same("an arrow assigned with let", (m) => m.use_a_let_arrow());
  await same("destructuring assignments with defaults, a for-of target and an array that holds an assignment", (m) => m.destructuring_assignments_with_defaults());
  const derived_run = await same("a constructor whose super() is not its first statement", (m) => m.make_a_derived_one());
  const order_of_moments = derived_run.rows.map((one: { moment: string; payload?: { name?: string } }) => `${one.moment}:${one.payload?.name ?? ""}`);
  const born_at = order_of_moments.reduce((found: number[], entry: string, index: number) => (entry === "constructor_born:constructor" ? [...found, index] : found), []);
  const helper_came_out_at = order_of_moments.indexOf("function_came_out:the_base_constructor_helper");
  expect_that(
    "The derived constructor's constructor_born is written after its super() call has run the base constructor (the base writes its own first)",
    born_at.length === 2 && helper_came_out_at > born_at[0]! && born_at[1]! > helper_came_out_at,
    order_of_moments.join(" | "),
  );

  const shorthand_run = await same("a shorthand default that holds a real assignment", (m) => m.a_shorthand_default_that_holds_a_real_assignment());
  expect_that(
    "The real assignment inside a shorthand default is watched: a local_changed line for b is written",
    shorthand_run.rows.some((one: { moment: string; payload?: { name?: string } }) => one.moment === "local_changed" && one.payload?.name === "b"),
    shorthand_run.rows.map((one: { moment: string }) => one.moment).join(","),
  );
  const arrow_run = await same("a constructor whose first statement declares an arrow with a nested class that calls super()", (m) => m.make_an_arrow_derived_one());
  const arrow_moments = arrow_run.rows.map((one: { moment: string; payload?: { name?: string } }) => `${one.moment}:${one.payload?.name ?? ""}`);
  const arrow_borns = arrow_moments.reduce((found: number[], entry: string, index: number) => (entry === "constructor_born:constructor" ? [...found, index] : found), []);
  expect_that(
    "A super() inside a nested class does not count: the outer derived constructor's constructor_born (the second one written, after the base's) comes after the base constructor's helper has come out",
    arrow_moments.indexOf("function_came_out:the_base_constructor_helper") >= 0 && arrow_borns[1]! > arrow_moments.indexOf("function_came_out:the_base_constructor_helper"),
    arrow_moments.join(" | "),
  );

  await same("a generator that redeclares a parameter with var, whose nested function reads its own arguments", (m) => [...m.a_generator_that_redeclares_a_parameter_and_has_a_nested_function_using_arguments(0)]);
  const queued_run = await same("an async generator that fails while requests are queued", (m) => m.drive_an_async_generator_with_queued_requests());
  const queued_places = arrival_places_of(queued_run.rows, "an_async_generator_that_fails_with_requests_queued");
  expect_that(
    "No line is written for a call after its came_out: the failing async generator has exactly one threw, before its one came_out",
    queued_places.came_out.length === 1 && queued_places.threw.length === 1 && queued_places.threw[0]! < queued_places.came_out[0]!,
    `threw at ${queued_places.threw}; came_out at ${queued_places.came_out}`,
  );
  const same_method_same_line = "export class A {\n  *items(): Generator<string> {\n    yield* super.items();\n  }\n}\n";
  const keys_of = (path: string) =>
    (inject_went_in_and_came_out_calls(path, same_method_same_line, { component_name: "P" }).match(/Symbol\.for\("workbench_generator_body[^"]*"\)/g) ?? []);
  const first_keys = keys_of("one/a.ts");
  const second_keys = keys_of("two/a.ts");
  expect_that(
    "Two generator methods with the same name on the same line in different files get different keys, so a super chain across files cannot find itself",
    first_keys.length >= 1 && second_keys.length >= 1 && first_keys[0] !== second_keys[0],
    `${first_keys} | ${second_keys}`,
  );

  const finished_run = await same("a throw into a generator that has finished", (m) => m.throw_into_a_finished_generator());
  const finished_places = arrival_places_of(finished_run.rows, "a_generator_that_finishes_at_once");
  expect_that(
    "A throw into a generator that has already come out writes no further line for that call",
    finished_places.came_out.length === 1 && finished_places.threw.length === 0,
    `came_out rows ${finished_places.came_out.length}; threw rows ${finished_places.threw.length}`,
  );

  const places = arrival_places_of(generator_run.rows, "numbers");
  expect_that(
    "A generator method that uses super is one call named for the method, and it comes out when the generator finishes",
    places.went_in.length >= 1 && places.came_out.length === places.went_in.length,
    `went_in rows ${places.went_in.length}; came_out rows ${places.came_out.length}`,
  );
  finish_the_check_and_set_the_exit_code();
}

await main();
