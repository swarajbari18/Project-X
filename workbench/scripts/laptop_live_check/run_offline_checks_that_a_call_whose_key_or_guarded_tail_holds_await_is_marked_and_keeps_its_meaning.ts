/**
 * Offline checks, run through the real mark step and the real runtime on one sample source:
 *
 *  - A call whose key holds `await` is marked, and the key is evaluated once, after the object
 *    and before the callee is read (the FAIL before the fix: the call stayed as written).
 *  - A call whose key and arguments both hold `await` is marked, in the written order.
 *  - An optional chain whose guarded tail holds `await` is marked, and it short-circuits: when
 *    the guarded object is nullish, neither the key nor the arguments run.
 *  - An optional call whose arguments hold `await` is marked and short-circuits the same way.
 *
 * Each check compares the watched answer and the recorded side-effect order with the unwatched
 * answer and order, so meaning and evaluation order are both measured.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_call_whose_key_or_guarded_tail_holds_await_is_marked_and_keeps_its_meaning.ts
 */
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  load_sample_unwatched_and_watched,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const SAMPLE = `
export const order: string[] = [];
export function reset_order(): void {
  order.length = 0;
}
export function object_with_one_method(name: string): { method: (value: number) => number; inner: { method: (value: number) => number } } {
  return {
    method(value: number): number {
      order.push(name + ".method");
      return value + 1;
    },
    inner: {
      method(value: number): number {
        order.push(name + ".inner.method");
        return value + 10;
      },
    },
  };
}
export async function key_maker(name: string): Promise<"method"> {
  order.push(name);
  return "method";
}
export async function argument_maker(name: string, value: number): Promise<number> {
  order.push(name);
  return value;
}
export async function read_with_await_key(record: Record<string, (value: number) => number>, key: () => Promise<string>): Promise<number> {
  return record[await key()](1);
}
export async function read_with_await_key_and_arguments(record: Record<string, (value: number) => number>, key: () => Promise<string>, value: () => Promise<number>): Promise<number> {
  return record[await key()](await value());
}
export async function read_optional_tail(record: { method: (value: number) => number } | undefined, value: () => Promise<number>): Promise<number | undefined> {
  return record?.method(await value());
}
export async function read_optional_deep(record: { inner: { method: (value: number) => number } } | undefined, value: () => Promise<number>): Promise<number | undefined> {
  return record?.inner.method(await value());
}
export async function read_optional_call(record: { method?: (value: number) => number }, value: () => Promise<number>): Promise<number | undefined> {
  return record.method?.(await value());
}
export async function read_optional_key_call(record: Record<string, (value: number) => number>, key: () => Promise<string>): Promise<number | undefined> {
  return record[await key()]?.(1);
}
export async function read_optional_tail_and_call(record: { method?: (value: number) => number } | undefined, value: () => Promise<number>): Promise<number | undefined> {
  return record?.method?.(await value());
}
`;

type Watched = {
  order: string[];
  reset_order: () => void;
  object_with_one_method: (name: string) => { method: (value: number) => number; inner: { method: (value: number) => number } };
  key_maker: (name: string) => Promise<"method">;
  argument_maker: (name: string, value: number) => Promise<number>;
  read_with_await_key: (record: Record<string, (value: number) => number>, key: () => Promise<string>) => Promise<number>;
  read_with_await_key_and_arguments: (
    record: Record<string, (value: number) => number>,
    key: () => Promise<string>,
    value: () => Promise<number>,
  ) => Promise<number>;
  read_optional_tail: (record: { method: (value: number) => number } | undefined, value: () => Promise<number>) => Promise<number | undefined>;
  read_optional_deep: (record: { inner: { method: (value: number) => number } } | undefined, value: () => Promise<number>) => Promise<number | undefined>;
  read_optional_call: (record: { method?: (value: number) => number }, value: () => Promise<number>) => Promise<number | undefined>;
  read_optional_key_call: (record: Record<string, (value: number) => number>, key: () => Promise<string>) => Promise<number | undefined>;
  read_optional_tail_and_call: (record: { method?: (value: number) => number } | undefined, value: () => Promise<number>) => Promise<number | undefined>;
};

async function main() {
  const sample = await load_sample_unwatched_and_watched<Watched>("await_shapes", SAMPLE);
  const marked = sample.instrumented_text;

  async function both(
    description: string,
    run: (module: Watched) => Promise<unknown>,
  ): Promise<{ watched: unknown; unwatched: unknown; watched_order: string[]; unwatched_order: string[] }> {
    sample.watched.reset_order();
    const watched = await run(sample.watched);
    const watched_order = [...sample.watched.order];
    sample.unwatched.reset_order();
    const unwatched = await run(sample.unwatched);
    const unwatched_order = [...sample.unwatched.order];
    expect_that(
      `${description}: the watched answer is the unwatched answer`,
      JSON.stringify(watched) === JSON.stringify(unwatched),
      `watched ${JSON.stringify(watched)}; unwatched ${JSON.stringify(unwatched)}`,
    );
    expect_that(
      `${description}: the watched side effects happen in the written order`,
      JSON.stringify(watched_order) === JSON.stringify(unwatched_order),
      `watched ${JSON.stringify(watched_order)}; unwatched ${JSON.stringify(unwatched_order)}`,
    );
    return { watched, unwatched, watched_order, unwatched_order };
  }

  {
    const result = await both("a call whose key holds await", (module) =>
      module.read_with_await_key(module.object_with_one_method("key") as unknown as Record<string, (value: number) => number>, () => module.key_maker("key")),
    );
    expect_that(
      "a call whose key holds await is marked (FAIL before the fix: it stayed as written)",
      marked.includes("run_an_outside_call_inside_its_frame"),
      "no outside call frame in the marked source",
    );
    expect_that(
      "a call whose key holds await reads the object, then the key, then the method",
      JSON.stringify(result.watched_order) === JSON.stringify(["key", "key.method"]),
      `order ${JSON.stringify(result.watched_order)}`,
    );
  }

  {
    const result = await both("a call whose key and arguments hold await", (module) =>
      module.read_with_await_key_and_arguments(
        module.object_with_one_method("both") as unknown as Record<string, (value: number) => number>,
        () => module.key_maker("key"),
        () => module.argument_maker("argument", 2),
      ),
    );
    expect_that(
      "a call whose key and arguments hold await keeps the written order: key, then arguments, then the method",
      JSON.stringify(result.watched_order) === JSON.stringify(["key", "argument", "both.method"]),
      `order ${JSON.stringify(result.watched_order)}`,
    );
  }

  {
    await both("an optional tail with await runs when the object is there", (module) =>
      module.read_optional_tail(module.object_with_one_method("there") as unknown as { method: (value: number) => number }, () => module.argument_maker("arg", 3)),
    );
    const missing = await both("an optional tail with await short-circuits on a nullish object", (module) =>
      module.read_optional_tail(undefined, () => module.argument_maker("arg", 3)),
    );
    expect_that(
      "an optional tail with await does not run its arguments when the object is nullish",
      missing.watched === undefined && missing.watched_order.length === 0,
      `answer ${JSON.stringify(missing.watched)}; order ${JSON.stringify(missing.watched_order)}`,
    );
  }

  {
    const deep = await both("an optional deep tail with await", (module) =>
      module.read_optional_deep(module.object_with_one_method("deep") as unknown as { inner: { method: (value: number) => number } }, () => module.argument_maker("arg", 4)),
    );
    expect_that(
      "an optional deep tail reads the receiver once and the method once",
      JSON.stringify(deep.watched_order) === JSON.stringify(["arg", "deep.inner.method"]),
      `order ${JSON.stringify(deep.watched_order)}`,
    );
    const missing = await both("an optional deep tail short-circuits", (module) =>
      module.read_optional_deep(undefined, () => module.argument_maker("arg", 4)),
    );
    expect_that(
      "an optional deep tail does not run its arguments when the object is nullish",
      missing.watched === undefined && missing.watched_order.length === 0,
      `answer ${JSON.stringify(missing.watched)}; order ${JSON.stringify(missing.watched_order)}`,
    );
  }

  {
    const called = await both("an optional call with await runs when the method is there", (module) =>
      module.read_optional_call(module.object_with_one_method("called") as unknown as { method?: (value: number) => number }, () => module.argument_maker("arg", 5)),
    );
    expect_that(
      "an optional call with await runs its arguments before the method when the method is there",
      JSON.stringify(called.watched_order) === JSON.stringify(["arg", "called.method"]),
      `order ${JSON.stringify(called.watched_order)}`,
    );
    const missing = await both("an optional call with await short-circuits on a missing method", (module) =>
      module.read_optional_call({}, () => module.argument_maker("arg", 5)),
    );
    expect_that(
      "an optional call with await does not run its arguments when the method is missing",
      missing.watched === undefined && missing.watched_order.length === 0,
      `answer ${JSON.stringify(missing.watched)}; order ${JSON.stringify(missing.watched_order)}`,
    );
  }

  {
    const called = await both("an optional call with an await key", (module) =>
      module.read_optional_key_call(module.object_with_one_method("pair") as unknown as Record<string, (value: number) => number>, () => module.key_maker("key")),
    );
    expect_that(
      "an optional call with an await key still runs the method when it is there",
      called.watched === 2 && JSON.stringify(called.watched_order) === JSON.stringify(["key", "pair.method"]),
      `answer ${JSON.stringify(called.watched)}; order ${JSON.stringify(called.watched_order)}`,
    );
    const missing = await both("an optional call with an await key short-circuits", (module) =>
      module.read_optional_key_call({}, () => module.key_maker("key")),
    );
    expect_that(
      "an optional call with an await key still reads the key (the key is before the call) but calls nothing",
      missing.watched === undefined && JSON.stringify(missing.watched_order) === JSON.stringify(["key"]),
      `answer ${JSON.stringify(missing.watched)}; order ${JSON.stringify(missing.watched_order)}`,
    );
  }

  {
    const called = await both("an optional tail and optional call with await", (module) =>
      module.read_optional_tail_and_call(module.object_with_one_method("both") as unknown as { method?: (value: number) => number }, () => module.argument_maker("arg", 6)),
    );
    expect_that(
      "an optional tail and optional call with await runs when both are there",
      called.watched === 7 && JSON.stringify(called.watched_order) === JSON.stringify(["arg", "both.method"]),
      `answer ${JSON.stringify(called.watched)}; order ${JSON.stringify(called.watched_order)}`,
    );
    const noMethod = await both("an optional tail and optional call with await short-circuits on a missing method", (module) =>
      module.read_optional_tail_and_call({}, () => module.argument_maker("arg", 6)),
    );
    expect_that(
      "an optional tail and optional call with await does not run its arguments when the method is missing",
      noMethod.watched === undefined && noMethod.watched_order.length === 0,
      `answer ${JSON.stringify(noMethod.watched)}; order ${JSON.stringify(noMethod.watched_order)}`,
    );
    const noObject = await both("an optional tail and optional call with await short-circuits on a nullish object", (module) =>
      module.read_optional_tail_and_call(undefined, () => module.argument_maker("arg", 6)),
    );
    expect_that(
      "an optional tail and optional call with await does not run its arguments when the object is nullish",
      noObject.watched === undefined && noObject.watched_order.length === 0,
      `answer ${JSON.stringify(noObject.watched)}; order ${JSON.stringify(noObject.watched_order)}`,
    );
  }

  finish_the_check_and_set_the_exit_code();
}

await main();
