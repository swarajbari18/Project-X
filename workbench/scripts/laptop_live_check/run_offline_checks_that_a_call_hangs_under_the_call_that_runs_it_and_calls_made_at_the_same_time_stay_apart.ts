/**
 * Offline checks, run through the real injector and the real runtime on small sample sources:
 *
 *  - In the shape of the real situation Durable Object (a method that is not async and returns
 *    `request.json().then(callback)`), the direct caller of accept_situation_write is
 *    handle_accept_write, the caller of handle_accept_write is the object's fetch, and the
 *    caller of that fetch is handle_registrar_watched_request.
 *  - The five calls the callback makes after the work it waited for hang under the same caller.
 *  - Two calls made at the same time by one caller (Promise.all of two async functions that each
 *    wait and then call an inner function) are siblings with different positions, and each
 *    one's inner call stays under it. The same with the two in the other order.
 *  - A callback another watched function calls directly hangs under that function; a callback
 *    given to setTimeout and one given to .then hang under the call that registered it; a
 *    callback run with no open frame hangs under the root.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_call_hangs_under_the_call_that_runs_it_and_calls_made_at_the_same_time_stay_apart.ts
 */
import {
  callers_of,
  COMPONENT_NAME_FOR_SAMPLES,
  expect_that,
  finish_the_check_and_set_the_exit_code,
  load_sample_unwatched_and_watched,
  print_the_call_tree,
  read_the_calls_that_went_in,
  run_inside_a_scratch_recording,
  whether_a_call_hangs_under_exactly,
  whether_a_call_was_made_directly_by,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import {
  switch_the_call_tree_fault_for_one_gate_row,
  type CallTreeFaultForOneGateRow,
} from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";

/** Runs the rows with one named product fault switched on; the caller checks that the row failed. */
async function with_the_fault(
  fault: CallTreeFaultForOneGateRow,
  rows: () => Promise<void>,
): Promise<void> {
  switch_the_call_tree_fault_for_one_gate_row(fault);
  try {
    await rows();
  } finally {
    switch_the_call_tree_fault_for_one_gate_row("none");
  }
}

/**
 * The broken version of a row: under this named product fault the law check must fail. When it
 * still holds, that is a failure of this check, because the check proves nothing.
 */
async function expect_that_the_fault_makes_the_row_fail(
  description: string,
  fault: CallTreeFaultForOneGateRow,
  whether_the_law_holds: () => Promise<{ holds: boolean; detail: string }>,
): Promise<void> {
  let outcome = { holds: true, detail: "it was not run" };
  await with_the_fault(fault, async () => {
    outcome = await whether_the_law_holds();
  });
  expect_that(
    `${description} [broken version: ${fault}]`,
    !outcome.holds,
    `the broken version passed, so the check proves nothing; ${outcome.detail}`,
  );
}

const SITUATION_OBJECT_SHAPE = `
export function accept_situation_write(raw_write: unknown): string {
  return raw_write === undefined ? "nothing" : "situation_write_save_done";
}
export function list_pending_acting_hearers_for_version(situation_id: string, version: number): string[] {
  return [situation_id + String(version)];
}
export function list_pending_freshness_hearers_for_version(situation_id: string, version: number): string[] {
  return [situation_id + String(version)];
}
export function read_tip_snapshot_for_situation(situation_id: string): { ok: boolean } {
  return { ok: situation_id.length > 0 };
}
export function delivery_retry_wake_is_armed(): boolean {
  return false;
}
export function version_held_for_situation(person: string, situation: string): number {
  return person.length + situation.length;
}

export class SampleSituationDurableObject {
  async fetch(request: Request): Promise<Response> {
    return this.handle_accept_write(request);
  }

  private handle_accept_write(request: Request): Promise<Response> {
    return request.json().then((raw_body: unknown) => {
      const result = accept_situation_write(raw_body);
      const pending_acting = list_pending_acting_hearers_for_version("S-1", 1);
      const pending_freshness = list_pending_freshness_hearers_for_version("S-1", 1);
      const tip = read_tip_snapshot_for_situation("S-1");
      const armed = delivery_retry_wake_is_armed();
      const held = version_held_for_situation("person", "S-1");
      return Response.json({ result, pending_acting, pending_freshness, tip, armed, held });
    });
  }
}

export async function handle_registrar_watched_request(request: Request): Promise<Response> {
  const object = new SampleSituationDurableObject();
  return object.fetch(request);
}
`;

const CALLS_MADE_AT_THE_SAME_TIME = `
export function inner_work(label: string): string {
  return "inner " + label;
}
export async function slow_one(label: string): Promise<string> {
  await Promise.resolve();
  await Promise.resolve();
  return inner_work(label);
}
export async function slow_two(label: string): Promise<string> {
  await Promise.resolve();
  return inner_work(label);
}
export async function make_the_two_calls_one_then_two(): Promise<string[]> {
  return Promise.all([slow_one("a"), slow_two("b")]);
}
export async function make_the_two_calls_two_then_one(): Promise<string[]> {
  return Promise.all([slow_two("b"), slow_one("a")]);
}
`;

const CALLBACKS = `
export function h_called_by_a_callback(): number {
  return 1;
}
export function g_runs_the_callback_it_was_given(callback: () => void): void {
  callback();
}
export function f_hands_a_callback_to_another_watched_function(): void {
  g_runs_the_callback_it_was_given(() => {
    h_called_by_a_callback();
  });
}
export async function f_registers_a_timer_callback(): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(() => {
      h_called_by_a_callback();
      resolve();
    }, 0);
  });
}
export function f_registers_a_then_callback(): Promise<number> {
  return Promise.resolve(5).then((five: number) => {
    h_called_by_a_callback();
    return five;
  });
}
export function f_registers_a_listener_and_the_registry_runs_it(): void {
  const listeners: Array<() => void> = [];
  listeners.push(() => {
    h_called_by_a_callback();
  });
  for (const listener of listeners) {
    listener();
  }
}
`;

async function main() {
  const situation = await load_sample_unwatched_and_watched("situation_object_shape", SITUATION_OBJECT_SHAPE);
  {
    const run = await run_inside_a_scratch_recording(async () => {
      const response = await situation.watched.handle_registrar_watched_request(
        new Request("https://situation/accept_write", { method: "POST", body: JSON.stringify({ a: 1 }) }),
      );
      return response.status;
    });
    const calls = read_the_calls_that_went_in(run.rows);
    console.log("\nCall tree recorded for the situation Durable Object shape:");
    for (const line of print_the_call_tree(calls)) {
      console.log(`  ${line}`);
    }
    expect_that(
      "The direct caller of accept_situation_write is callback of request.json().then, which hangs under request.json().then, under SampleSituationDurableObject.handle_accept_write, under SampleSituationDurableObject.fetch, under handle_registrar_watched_request",
      whether_a_call_hangs_under_exactly(calls, "accept_situation_write", [
        "callback of request.json().then",
        "request.json().then",
        "SampleSituationDurableObject.handle_accept_write",
        "SampleSituationDurableObject.fetch",
        "handle_registrar_watched_request",
      ]),
      `callers: ${callers_of(calls, "accept_situation_write").join(", ")}`,
    );
    expect_that(
      "The caller of SampleSituationDurableObject.handle_accept_write is SampleSituationDurableObject.fetch",
      whether_a_call_was_made_directly_by(calls, "SampleSituationDurableObject.handle_accept_write", "SampleSituationDurableObject.fetch"),
      `callers: ${callers_of(calls, "SampleSituationDurableObject.handle_accept_write").join(", ")}`,
    );
    expect_that(
      "The caller of SampleSituationDurableObject.fetch is handle_registrar_watched_request",
      whether_a_call_was_made_directly_by(calls, "SampleSituationDurableObject.fetch", "handle_registrar_watched_request"),
      `callers: ${callers_of(calls, "SampleSituationDurableObject.fetch").join(", ")}`,
    );
    for (const later_call of [
      "list_pending_acting_hearers_for_version",
      "list_pending_freshness_hearers_for_version",
      "read_tip_snapshot_for_situation",
      "delivery_retry_wake_is_armed",
      "version_held_for_situation",
    ]) {
      expect_that(
        `${later_call} hangs under exactly callback of request.json().then -> request.json().then -> SampleSituationDurableObject.handle_accept_write -> SampleSituationDurableObject.fetch -> handle_registrar_watched_request`,
        whether_a_call_hangs_under_exactly(calls, later_call, [
          "callback of request.json().then",
          "request.json().then",
          "SampleSituationDurableObject.handle_accept_write",
          "SampleSituationDurableObject.fetch",
          "handle_registrar_watched_request",
        ]),
        `callers: ${callers_of(calls, later_call).join(", ")}`,
      );
    }
    expect_that(
      "Every call went in with the component name as its part",
      calls.length > 0 && calls.every((call) => call.part === COMPONENT_NAME_FOR_SAMPLES),
      `parts: ${[...new Set(calls.map((call) => call.part))].join(" | ")}`,
    );
  }

  const same_time = await load_sample_unwatched_and_watched("calls_made_at_the_same_time", CALLS_MADE_AT_THE_SAME_TIME);
  for (const [entry, first, second] of [
    ["make_the_two_calls_one_then_two", "slow_one", "slow_two"],
    ["make_the_two_calls_two_then_one", "slow_two", "slow_one"],
  ] as const) {
    const run = await run_inside_a_scratch_recording(() => same_time.watched[entry]());
    const calls = read_the_calls_that_went_in(run.rows);
    console.log(`\nCall tree recorded for ${entry}:`);
    for (const line of print_the_call_tree(calls)) {
      console.log(`  ${line}`);
    }
    const first_call = calls.find((call) => call.name === first);
    const second_call = calls.find((call) => call.name === second);
    expect_that(
      `${entry}: ${first} and ${second} are siblings under ${entry} with different positions, in the order they were made`,
      first_call !== undefined &&
        second_call !== undefined &&
        calls.find((call) => call.call === first_call.called_by)?.name === entry &&
        first_call.called_by === second_call.called_by &&
        first_call.position < second_call.position,
      `${first}: ${JSON.stringify(first_call)}; ${second}: ${JSON.stringify(second_call)}`,
    );
    const inner_callers = callers_of(calls, "inner_work").sort();
    expect_that(
      `${entry}: each inner_work call stays under the call that made it (one under slow_one, one under slow_two)`,
      inner_callers.length === 2 && inner_callers[0] === "slow_one" && inner_callers[1] === "slow_two",
      `inner_work callers: ${inner_callers.join(", ")}`,
    );
  }

  const callbacks = await load_sample_unwatched_and_watched("callbacks", CALLBACKS);
  const callback_chains = [
    {
      entry: "f_hands_a_callback_to_another_watched_function",
      expected: ["callback of g_runs_the_callback_it_was_given", "callback", "g_runs_the_callback_it_was_given", "f_hands_a_callback_to_another_watched_function"],
    },
    { entry: "f_registers_a_timer_callback", expected: ["callback of setTimeout", "setTimeout", "callback of Promise", "f_registers_a_timer_callback"] },
    { entry: "f_registers_a_then_callback", expected: ["callback of Promise.resolve(5).then", "Promise.resolve(5).then", "f_registers_a_then_callback"] },
    {
      entry: "f_registers_a_listener_and_the_registry_runs_it",
      expected: ["callback of listeners.push", "listener", "f_registers_a_listener_and_the_registry_runs_it"],
    },
  ];
  for (const { entry, expected } of callback_chains) {
    const run = await run_inside_a_scratch_recording(() => callbacks.watched[entry]());
    const calls = read_the_calls_that_went_in(run.rows);
    expect_that(
      `${entry}: h_called_by_a_callback hangs under exactly ${expected.join(" -> ")}`,
      whether_a_call_hangs_under_exactly(calls, "h_called_by_a_callback", expected),
      `tree: ${print_the_call_tree(calls).join(" / ")}`,
    );
  }
  // The broken versions: each named product fault must make the exact-chain check fail.
  for (const { entry, expected } of callback_chains) {
    for (const fault of [
      "skip_to_the_nearest_named_frame",
      "hang_a_callback_under_the_root",
      "hang_a_callback_under_the_frame_that_made_the_outside_call",
    ] as const) {
      await expect_that_the_fault_makes_the_row_fail(`${entry}: ${expected.join(" -> ")}`, fault, async () => {
        const run = await run_inside_a_scratch_recording(() => callbacks.watched[entry]());
        const calls = read_the_calls_that_went_in(run.rows);
        return {
          holds: whether_a_call_hangs_under_exactly(calls, "h_called_by_a_callback", expected),
          detail: `tree: ${print_the_call_tree(calls).join(" / ")}`,
        };
      });
    }
  }
  {
    const run = await run_inside_a_scratch_recording(() => callbacks.watched.h_called_by_a_callback());
    const calls = read_the_calls_that_went_in(run.rows);
    expect_that(
      "A call made with no open frame hangs under the root (called_by 0, position 0)",
      calls.length === 1 && calls[0]!.called_by === "0" && calls[0]!.position === 0,
      `calls: ${JSON.stringify(calls)}`,
    );
  }
  finish_the_check_and_set_the_exit_code();
}

// The good version first, then the same rows with the named product fault switched on: each row
// must fail then, so a row that passes proves its check.
await main();
