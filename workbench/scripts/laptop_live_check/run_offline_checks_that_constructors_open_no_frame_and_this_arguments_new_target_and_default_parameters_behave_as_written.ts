/**
 * Offline checks, run through the real injector and the real runtime on small sample sources:
 *
 *  - A constructor opens no frame: no call named constructor goes in, the calls a constructor
 *    body makes hang under the call that ran `new`, and constructor_born attaches to that call.
 *    A derived class with `super(...)` and a TypeScript parameter property builds the same
 *    object as unwatched (the parameter property is assigned after super, as written).
 *  - `this`, `arguments`, `new.target` and default parameters (that read earlier parameters)
 *    behave as written in methods, functions, getters, setters and functions run with `new`.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_constructors_open_no_frame_and_this_arguments_new_target_and_default_parameters_behave_as_written.ts
 */
import {
  callers_of,
  expect_that,
  finish_the_check_and_set_the_exit_code,
  load_sample_unwatched_and_watched,
  name_of_the_call,
  print_the_call_tree,
  read_the_calls_that_went_in,
  run_inside_a_scratch_recording,
  whether_a_call_was_made_directly_by,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const SAMPLE = `
export function note_that_a_base_was_made(name: string): string {
  return "base " + name;
}
export function note_that_a_derived_was_made(extra: number): string {
  return "derived " + String(extra);
}
export class BaseThing {
  readonly name: string;
  readonly base_note: string;
  constructor(name: string) {
    this.name = name;
    this.base_note = note_that_a_base_was_made(name);
  }
}
export class DerivedThing extends BaseThing {
  readonly tag = "tagged";
  readonly derived_note: string;
  constructor(public readonly extra: number, name: string) {
    super(name);
    this.derived_note = note_that_a_derived_was_made(extra);
  }
}
export function build_a_derived_thing(): Record<string, unknown> {
  const thing = new DerivedThing(3, "x");
  return {
    extra: thing.extra,
    name: thing.name,
    tag: thing.tag,
    base_note: thing.base_note,
    derived_note: thing.derived_note,
    is_derived: thing instanceof DerivedThing,
    is_base: thing instanceof BaseThing,
    keys: Object.keys(thing).join(","),
  };
}
export class ThingThatThrowsWhileBeingBuilt {
  constructor() {
    throw THE_ERROR_FROM_THE_CONSTRUCTOR;
  }
}
export const THE_ERROR_FROM_THE_CONSTRUCTOR = new Error("constructor threw on purpose");
export function build_a_thing_whose_constructor_throws(): unknown {
  try {
    new ThingThatThrowsWhileBeingBuilt();
    return "no throw";
  } catch (error) {
    return error;
  }
}

export class CounterThatReadsThis {
  private count = 0;
  get doubled(): number {
    return this.count * 2;
  }
  set total(value: number) {
    this.count = value;
  }
  increment_by(step: number = 2, ...rest: number[]): number {
    this.count += step + rest.length;
    return this.count;
  }
  read_its_own_arguments(first: number, second: number): number {
    return arguments.length * 100 + first + second + this.count;
  }
  hand_out_a_function_that_keeps_this(): () => number {
    return () => this.count;
  }
}
export function use_the_counter(): number[] {
  const counter = new CounterThatReadsThis();
  const first = counter.increment_by();
  const second = counter.increment_by(5, 1, 1, 1);
  counter.total = 10;
  const kept = counter.hand_out_a_function_that_keeps_this();
  counter.increment_by(1);
  return [first, second, counter.doubled, counter.read_its_own_arguments(1, 2), kept()];
}
export function function_that_reads_its_arguments(first: number, second: number): number {
  return arguments.length * 1000 + first + second;
}
export function function_whose_default_parameters_read_earlier_ones(first: number, second: number = first * 2, third: number = second + 1): number[] {
  return [first, second, third];
}
export function ConstructedThing(this: { how?: string; got?: number }, got: number = 4): void {
  this.how = new.target === undefined ? "called" : "constructed";
  this.got = got;
}
export function function_that_reads_new_target_when_called(): string {
  return new.target === undefined ? "called" : "constructed";
}
export function use_a_function_with_new(): Record<string, unknown> {
  const made = new (ConstructedThing as unknown as new (got?: number) => { how: string; got: number })();
  return { how: made.how, got: made.got };
}
export function use_all_the_function_shapes(): unknown {
  return [
    function_that_reads_its_arguments(1, 2),
    function_whose_default_parameters_read_earlier_ones(5),
    function_whose_default_parameters_read_earlier_ones(5, 1),
    function_that_reads_new_target_when_called(),
    use_a_function_with_new(),
  ];
}
`;

async function main() {
  const sample = await load_sample_unwatched_and_watched("constructors_and_this", SAMPLE);

  {
    const run = await run_inside_a_scratch_recording(() => sample.watched.build_a_derived_thing());
    const unwatched_answer = sample.unwatched.build_a_derived_thing();
    const calls = read_the_calls_that_went_in(run.rows);
    console.log("\nCall tree for building a derived thing:");
    for (const line of print_the_call_tree(calls)) console.log(`  ${line}`);
    expect_that(
      "A derived class with super and a parameter property builds the same object as unwatched",
      JSON.stringify(run.answer) === JSON.stringify(unwatched_answer),
      `watched ${JSON.stringify(run.answer)}; unwatched ${JSON.stringify(unwatched_answer)}`,
    );
    expect_that(
      "A constructor opens no frame: no call named constructor went in",
      !calls.some((call) => call.name === "constructor" || call.name === "BaseThing" || call.name === "DerivedThing"),
      `calls: ${calls.map((call) => call.name).join(", ")}`,
    );
    expect_that(
      "The calls constructor bodies make hang under the call that ran new",
      whether_a_call_was_made_directly_by(calls, "note_that_a_base_was_made", "build_a_derived_thing") &&
        whether_a_call_was_made_directly_by(calls, "note_that_a_derived_was_made", "build_a_derived_thing"),
      `callers: ${callers_of(calls, "note_that_a_base_was_made").join(",")} / ${callers_of(calls, "note_that_a_derived_was_made").join(",")}`,
    );
    const building_call = calls.find((call) => call.name === "build_a_derived_thing");
    const born_rows = run.rows.filter((row) => row.moment === "constructor_born");
    expect_that(
      "constructor_born is recorded for both constructors and attaches to the call that ran new",
      born_rows.length === 2 && born_rows.every((row) => row.call === building_call?.call),
      `born rows: ${born_rows.map((row) => name_of_the_call(calls, row.call)).join(", ")}`,
    );
  }
  {
    const run = await run_inside_a_scratch_recording(() => sample.watched.build_a_thing_whose_constructor_throws());
    expect_that(
      "A constructor that throws gives the product's own error object to the caller",
      run.answer === sample.watched.THE_ERROR_FROM_THE_CONSTRUCTOR,
      `answer: ${String(run.answer)}`,
    );
  }

  {
    const run = await run_inside_a_scratch_recording(() => sample.watched.use_the_counter());
    const unwatched_answer = sample.unwatched.use_the_counter();
    expect_that(
      "Methods, getters and setters keep this, arguments and default/rest parameters as written",
      JSON.stringify(run.answer) === JSON.stringify(unwatched_answer),
      `watched ${JSON.stringify(run.answer)}; unwatched ${JSON.stringify(unwatched_answer)}`,
    );
  }
  {
    const run = await run_inside_a_scratch_recording(() => sample.watched.use_all_the_function_shapes());
    const unwatched_answer = sample.unwatched.use_all_the_function_shapes();
    expect_that(
      "Functions keep arguments, default parameters that read earlier ones, new.target (called and with new) as written",
      JSON.stringify(run.answer) === JSON.stringify(unwatched_answer),
      `watched ${JSON.stringify(run.answer)}; unwatched ${JSON.stringify(unwatched_answer)}`,
    );
  }
  finish_the_check_and_set_the_exit_code();
}

await main();
