/**
 * The gate rows that need the real mark step and the real runtime together: a sample source is
 * marked by `mark_every_moment_in_one_source_file`, imported, run inside a scratch recording, and
 * its stored lines are read. Each row also runs its own broken version - the watched sample with
 * one named product fault switched on inside the real code path - and proves that version fails
 * the same assertion, so a row cannot pass by proving nothing.
 *
 * Rows: MK1, MK2, MK3, MK4, MK5, MK10, MK11, MK12, MK13, MK14, MK24, MK27 of the law, and
 * 10.2-method-on, 10.2-level, 10.2-start-id-after-restart and 10.2-places-after-restart of the
 * piece.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";

import type { DevLogLineRow, DevLogPlaceRow } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import {
  load_sample_unwatched_and_watched,
  places_of_the_sample,
  run_inside_a_scratch_recording,
} from "./laptop_live_check/support_for_offline_checks_that_run_instrumented_samples";
import { Tier1RunStoreDurableObject } from "../run_store/tier_1_run_store_durable_object";
import { sql_over_a_node_sqlite_database } from "./laptop_live_check/support_for_offline_checks_that_run_the_real_dev_log_service_in_process";
import { make_the_real_dev_log_service_in_process } from "./laptop_live_check/support_for_offline_checks_that_run_the_real_dev_log_service_in_process";
import {
  build_call_tree_layout_from_dev_log_lines,
  read_recorded_run_from_dev_log_lines,
} from "../workbench_program/build_call_tree_layout_from_dev_log_lines";
import { copy_a_value_for_a_line, switch_the_copy_fault_for_one_gate_row } from "../dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line";
import { switch_the_frame_fault_for_one_gate_row } from "../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { switch_the_call_tree_fault_for_one_gate_row } from "../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { switch_the_function_went_in_fault_for_one_gate_row } from "../dev_log_machinery/moment_kinds/function_went_in/make_this_line";
import { switch_the_callback_naming_fault_for_one_gate_row } from "../dev_log_machinery/moment_kinds/function_went_in/mark_this_kind_in_source";
import { mark_every_moment_in_one_source_file } from "../dev_log_machinery/dev_log_transformer/mark_every_moment_in_one_source_file";
import { switch_the_this_callee_fault_for_one_gate_row } from "../dev_log_machinery/dev_log_transformer/mark_every_moment_in_one_source_file";
import { switch_the_run_store_read_fault_for_one_gate_row } from "../run_store/read_tier_1_lines_after_display_number";
import {
  assert_the_getter_went_into_one_line,
  MK10_SAMPLE_SOURCE,
  the_broken_version_of_the_getter_row,
} from "../tests/gate/mk10_the_getter_lines";
import {
  assert_the_setter_wrote_its_value,
  MK11_SAMPLE_SOURCE,
  the_broken_version_of_the_setter_row,
} from "../tests/gate/mk11_the_setter_value";
import {
  assert_the_deleted_field_looks_like_a_delete,
  MK12_SAMPLE_SOURCE,
  the_broken_version_of_the_deleted_field_row,
} from "../tests/gate/mk12_the_deleted_field";
import {
  assert_the_local_writes_carry_their_old_value,
  MK13_SAMPLE_SOURCE,
  the_broken_version_of_the_local_writes_row,
} from "../tests/gate/mk13_the_local_writes";
import {
  assert_the_local_change_belongs_to_its_owner_call,
  MK14_SAMPLE_SOURCE,
  the_broken_version_of_the_nested_change_row,
} from "../tests/gate/mk14_the_local_owner";
import {
  assert_the_refusing_answer_is_marked,
  broken_versions_of_the_refusing_answer_row,
  MK23_SAMPLE_SOURCE,
  THE_REFUSAL,
} from "../tests/gate/mk23_the_refusing_answer";
import {
  assert_the_saved_mark_names_the_change,
  broken_versions_of_the_saved_mark_row,
  MK25_SAMPLE_SOURCE,
} from "../tests/gate/mk25_the_saved_mark";
import {
  assert_one_mark_per_record,
  broken_versions_of_the_one_mark_row,
  ONE_MARK_PER_RECORD_SAMPLE_SOURCE,
} from "../tests/gate/one_mark_per_record";
import {
  decide_what_one_broken_run_proved,
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  words_of_what_one_broken_run_proved,
  type OneBrokenVersionInMemory,
} from "../tests/gate/one_broken_version_in_memory";
import { run_one_child_in_its_own_process_group } from "../tests/gate/load_one_broken_version_in_memory";

const workbenchRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

type StoredRow = DevLogLineRow & { part?: string };

const failures: string[] = [];

async function row(id: string, run: (broken: boolean) => Promise<void>): Promise<void> {
  try {
    await run(false);
  } catch (error) {
    failures.push(`${id}: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  let theBrokenVersionsFailure: unknown;
  let theBrokenVersionFailed = false;
  try {
    await run(true);
  } catch (error) {
    theBrokenVersionFailed = true;
    theBrokenVersionsFailure = error;
  }
  if (!theBrokenVersionFailed) {
    failures.push(`${id}: the broken version passed, so the check proves nothing.`);
    return;
  }
  if (!(theBrokenVersionsFailure instanceof TheRowsOwnCheckFailure)) {
    failures.push(
      `${id}: the broken version failed, but not by the row's own check, so it proves nothing: ${the_raw_words_of(theBrokenVersionsFailure)}`,
    );
    return;
  }
  console.log(`PASS ${id}: the row held, and its broken version failed.`);
}

/**
 * Runs one row's broken version in a fresh process: the one named piece of product text is
 * replaced in memory there, before the product loads (a module already loaded in this process
 * can never be replaced), and the child prints the row's own failure words.
 */
async function run_the_child_under_its_broken_version(
  child_entry: string,
  broken_version: OneBrokenVersionInMemory,
): Promise<ReturnType<typeof decide_what_one_broken_run_proved>> {
  const child_environment: NodeJS.ProcessEnv = { ...process.env };
  delete child_environment[ENV_NAME_OF_THE_ONE_BROKEN_VERSION];
  child_environment[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] = JSON.stringify(broken_version);
  const child = await run_one_child_in_its_own_process_group({
    program: "npx",
    arguments_: ["tsx", child_entry],
    cwd: workbenchRoot,
    environment: child_environment,
    limit_in_milliseconds: 4 * 60 * 1000,
  });
  if (child.whether_stopped_by_its_time_limit) {
    return {
      kind: "the_gate_failed_with_its_own_raw_message",
      raw_output: `${child.output}\nthe run was stopped by its time limit`,
    };
  }
  return decide_what_one_broken_run_proved({
    exit_code: child.exit_code,
    output: child.output,
    whether_a_broken_version_was_asked_for: true,
  });
}

/**
 * Runs one row, then its broken version made in memory, each alone. The broken version must fail
 * the row by the row's own words at the joint it names: anything else (a crash, a missing
 * replacement, another joint) fails the gate and is never counted as proof.
 */
async function row_with_its_broken_version_made_in_memory(
  id: string,
  child_entry: string,
  run_the_row: () => Promise<void>,
  broken_version: OneBrokenVersionInMemory,
  the_joint_it_must_fail_at: string,
): Promise<void> {
  await row(id, async (broken) => {
    if (!broken) {
      await run_the_row();
      return;
    }
    const proved = await run_the_child_under_its_broken_version(child_entry, broken_version);
    if (proved.kind !== "the_row_failed_by_its_own_expectation") {
      throw new Error(
        `the broken version was not proved by the row's own words: ${words_of_what_one_broken_run_proved(proved)}`,
      );
    }
    if (!proved.words_it_failed_with.startsWith(the_joint_it_must_fail_at)) {
      throw new Error(
        `the broken version failed the row at another joint: expected ${JSON.stringify(the_joint_it_must_fail_at)}, got ${JSON.stringify(proved.words_it_failed_with)}`,
      );
    }
    console.log(
      `[one broken version] ${id}: the row failed by its own words: ${proved.words_it_failed_with}`,
    );
    throw new TheRowsOwnCheckFailure(proved.words_it_failed_with);
  });
}

/**
 * The failure of a row's own check, thrown only by `expect`. A broken version is proved only
 * when this is what failed: any other error (a port in use, a TypeError, a failed preparation)
 * is reported with its raw words and proves nothing.
 */
class TheRowsOwnCheckFailure extends Error {}

/** The error's own words, so a report never swallows why a run failed. */
function the_raw_words_of(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function expect(condition: unknown, words: string): void {
  if (!condition) {
    throw new TheRowsOwnCheckFailure(words);
  }
}

/**
 * Runs one check, then switches the product's fault on inside it and proves the same check now
 * fails. The fault is always switched back off.
 */
function check_it_holds_and_its_switched_fault_fails(
  check: () => void,
  switch_the_fault_on: () => void,
  words: string,
): void {
  check();
  switch_the_fault_on();
  let theFaultyVersionsFailure: unknown;
  let theFaultyVersionFailed = false;
  try {
    check();
  } catch (error) {
    theFaultyVersionFailed = true;
    theFaultyVersionsFailure = error;
  } finally {
    switch_the_copy_fault_for_one_gate_row("none");
  }
  if (!theFaultyVersionFailed) {
    throw new Error(`${words}: the broken version passed, so the check proves nothing.`);
  }
  if (!(theFaultyVersionsFailure instanceof TheRowsOwnCheckFailure)) {
    throw new Error(
      `${words}: the broken version failed, but not by the check's own words, so it proves nothing: ${the_raw_words_of(theFaultyVersionsFailure)}`,
    );
  }
}

/**
 * Runs one row's check, and for its broken version switches one named product fault on inside the
 * real path first. The fault is always switched back off. The watched sample runs in both versions.
 */
async function with_the_fault_if_broken<F extends string>(
  broken: boolean,
  fault: F,
  switch_it: (fault: F | "none") => void,
  check: () => Promise<void> | void,
): Promise<void> {
  if (!broken) {
    await check();
    return;
  }
  switch_it(fault);
  try {
    await check();
  } finally {
    switch_it("none");
  }
}

async function run_a_sample(
  sample_name: string,
  source: string,
  work: (module: Record<string, any>) => Promise<void> | void,
): Promise<StoredRow[]> {
  const sample = await load_sample_unwatched_and_watched(sample_name, source);
  const { rows } = await run_inside_a_scratch_recording(() => work(sample.watched as Record<string, any>));
  return rows;
}

/** MK1's broken version: the same sample run with no watching, so no line is recorded at all. */
async function run_a_sample_without_watching(
  sample_name: string,
  source: string,
  work: (module: Record<string, any>) => Promise<void> | void,
): Promise<StoredRow[]> {
  const sample = await load_sample_unwatched_and_watched(sample_name, source);
  const { rows } = await run_inside_a_scratch_recording(() => work(sample.unwatched as Record<string, any>));
  return rows;
}

const went_in_lines = (rows: StoredRow[]) => rows.filter((line) => line.moment === "function_went_in");
const came_out_lines = (rows: StoredRow[]) => rows.filter((line) => line.moment === "function_came_out");
const outside_went_in_lines = (rows: StoredRow[]) => rows.filter((line) => line.moment === "outside_call_went_in");
const outside_came_out_lines = (rows: StoredRow[]) => rows.filter((line) => line.moment === "outside_call_came_out");
const place_name = (placeNumber: number) =>
  places_of_the_sample().find((place) => place.place_number === placeNumber)?.function_name ?? "";

async function main(): Promise<void> {
  await row("MK1", async (broken) => {
    const run_it = broken ? run_a_sample_without_watching : run_a_sample;
    const rows = await run_it(
      "rename_sample",
      `export function rename(flower: string): string {\n  return flower;\n}\n`,
      (module) => {
        module.rename("rose");
      },
    );
    const wentIn = went_in_lines(rows);
    expect(wentIn.length === 1, `one function_went_in expected for rename; got ${wentIn.length}`);
    expect(
      wentIn[0]!.data.given === `flower "rose"`,
      `data.given must be flower "rose"; got ${JSON.stringify(wentIn[0]!.data.given)}`,
    );
  });

  await row("MK2", async (broken) => {
    await with_the_fault_if_broken(broken, "write_the_promise_instead_of_its_answer", switch_the_frame_fault_for_one_gate_row, async () => {
      const rows = await run_a_sample(
        "pay_sample",
        `export async function pay(): Promise<string> {\n  return "paid";\n}\n`,
        async (module) => {
          await module.pay();
        },
      );
      const cameOut = came_out_lines(rows);
      expect(cameOut.length === 1, `one function_came_out expected for pay; got ${cameOut.length}`);
      expect(cameOut[0]!.data.answer === `"paid"`, `data.answer must be the settled answer "paid"; got ${String(cameOut[0]!.data.answer)}`);
    });
  });

  await row("MK3", async (broken) => {
    await with_the_fault_if_broken(broken, "hang_a_callback_under_the_root", switch_the_call_tree_fault_for_one_gate_row, async () => {
      const rows = await run_a_sample(
        "filter_sample",
        `export function filterFlowers(flowers: string[]): string[] {\n  return flowers.filter((flower) => flower === "rose");\n}\n`,
        (module) => {
          module.filterFlowers(["rose", "lily"]);
        },
      );
      const filterCall = outside_went_in_lines(rows).find((line) =>
        went_in_lines(rows).some((child) => child.called_by === line.call),
      );
      expect(Boolean(filterCall), "the filter call must be recorded as an outside call");
      const callbackWentIn = went_in_lines(rows).filter((line) => line.called_by === filterCall!.call);
      const callbackCameOut = came_out_lines(rows).filter((line) => line.called_by === filterCall!.call);
      expect(callbackWentIn.length === 2, `both callbacks must be stored under the filter call; got ${callbackWentIn.length}`);
      expect(callbackCameOut.length === 2, `both callback answers must be stored; got ${callbackCameOut.length}`);
      const answers = callbackCameOut.map((line) => String(line.data.answer)).sort();
      expect(answers.join("|") === "false|true", `the callback answers must be true and false; got ${answers.join("|")}`);
    });
  });

  await row("MK4", async (broken) => {
    await with_the_fault_if_broken(broken, "write_only_the_went_in_line", switch_the_frame_fault_for_one_gate_row, async () => {
      const rows = await run_a_sample(
        "parse_sample",
        `export function readIt(text: string): unknown {\n  return JSON.parse(text);\n}\n`,
        (module) => {
          module.readIt('{"flower":"rose"}');
        },
      );
      const wentIn = outside_went_in_lines(rows);
      const cameOut = outside_came_out_lines(rows);
      expect(wentIn.length === 1 && cameOut.length === 1, `one outside call has one went-in and one came-out; got ${wentIn.length} and ${cameOut.length}`);
      expect(String(wentIn[0]!.data.given).includes("flower"), `the text given must be recorded; got ${String(wentIn[0]!.data.given)}`);
      expect(String(cameOut[0]!.data.answer) === `{flower:"rose"}`, `the answer must be {flower:"rose"}; got ${String(cameOut[0]!.data.answer)}`);
    });
  });

  await row("MK5", async (broken) => {
    await with_the_fault_if_broken(broken, "drop_left_by_error", switch_the_frame_fault_for_one_gate_row, async () => {
      const rows = await run_a_sample(
        "parse_bad_sample",
        `export function readIt(text: string): unknown {\n  return JSON.parse(text);\n}\n`,
        (module) => {
          try {
            module.readIt("not json");
          } catch {
            // The product's error is expected; the line was made before it left the call.
          }
        },
      );
      const cameOut = outside_came_out_lines(rows);
      expect(cameOut.length === 1, `one outside_call_came_out expected; got ${cameOut.length}`);
      const leftByError = String(cameOut[0]!.data.left_by_error ?? "");
      expect(leftByError.includes("SyntaxError"), `the line must say it left by SyntaxError; got ${leftByError}`);
    });
  });

  // MK10-MK14: the changed kinds. Each sample is marked by the real mark step, imported and run
  // in a scratch recording; the row reads the stored lines of its own kind, then runs its broken
  // version made in memory (one named piece of product text replaced in a fresh process).
  await row_with_its_broken_version_made_in_memory(
    "MK10",
    "tests/gate/mk10_the_getter_lines.ts",
    async () => {
      const rows = await run_a_sample("getter_sample", MK10_SAMPLE_SOURCE, (module) => {
        module.use();
      });
      assert_the_getter_went_into_one_line(rows);
    },
    the_broken_version_of_the_getter_row,
    "The getter line:",
  );

  await row_with_its_broken_version_made_in_memory(
    "MK11",
    "tests/gate/mk11_the_setter_value.ts",
    async () => {
      const rows = await run_a_sample("setter_sample", MK11_SAMPLE_SOURCE, (module) => {
        module.use();
      });
      assert_the_setter_wrote_its_value(rows);
    },
    the_broken_version_of_the_setter_row,
    "The setter's value:",
  );

  await row_with_its_broken_version_made_in_memory(
    "MK12",
    "tests/gate/mk12_the_deleted_field.ts",
    async () => {
      const rows = await run_a_sample("deleted_field_sample", MK12_SAMPLE_SOURCE, (module) => {
        module.use();
      });
      assert_the_deleted_field_looks_like_a_delete(rows);
    },
    the_broken_version_of_the_deleted_field_row,
    "The field line:",
  );

  await row_with_its_broken_version_made_in_memory(
    "MK13",
    "tests/gate/mk13_the_local_writes.ts",
    async () => {
      const rows = await run_a_sample("local_writes_sample", MK13_SAMPLE_SOURCE, (module) => {
        module.set_and_change();
      });
      assert_the_local_writes_carry_their_old_value(rows);
    },
    the_broken_version_of_the_local_writes_row,
    "The old value:",
  );

  await row_with_its_broken_version_made_in_memory(
    "MK14",
    "tests/gate/mk14_the_local_owner.ts",
    async () => {
      const rows = await run_a_sample("local_owner_sample", MK14_SAMPLE_SOURCE, (module) => {
        module.outer();
      });
      assert_the_local_change_belongs_to_its_owner_call(rows);
    },
    the_broken_version_of_the_nested_change_row,
    "The owner:",
  );

  // The marks of piece 10.5: a refused answer and a saved change. Each row runs its own check,
  // then its registered fault alone in a fresh process.
  await row_with_its_broken_version_made_in_memory(
    "MK23",
    "tests/gate/mk23_the_refusing_answer.ts",
    async () => {
      const rows = await run_a_sample("refusing_answer_sample", MK23_SAMPLE_SOURCE, (module) => {
        module.save_order({ update: () => THE_REFUSAL });
      });
      assert_the_refusing_answer_is_marked(rows);
    },
    broken_versions_of_the_refusing_answer_row[0]!.broken_version!,
    "The answer line of the outside call:",
  );

  await row_with_its_broken_version_made_in_memory(
    "MK25",
    "tests/gate/mk25_the_saved_mark.ts",
    async () => {
      const rows = await run_a_sample("saved_mark_sample", MK25_SAMPLE_SOURCE, (module) => {
        module.save_order();
      });
      assert_the_saved_mark_names_the_change(rows);
    },
    broken_versions_of_the_saved_mark_row[0]!.broken_version!,
    "The old value:",
  );

  await row_with_its_broken_version_made_in_memory(
    "10.5-one-mark-per-record",
    "tests/gate/one_mark_per_record.ts",
    async () => {
      const rows = await run_a_sample("one_mark_per_record_sample", ONE_MARK_PER_RECORD_SAMPLE_SOURCE, (module) => {
        module.handle_save();
      });
      const places = places_of_the_sample();
      assert_one_mark_per_record(
        rows,
        (placeNumber) => places.find((place) => place.place_number === placeNumber)?.function_name ?? "",
      );
    },
    broken_versions_of_the_one_mark_row[0]!.broken_version!,
    "The saved mark:",
  );

  await row("MK24", async (broken) => {
    await with_the_fault_if_broken(broken, "write_only_the_went_in_line", switch_the_frame_fault_for_one_gate_row, async () => {
      const rows = await run_a_sample(
        "env_call_sample",
        `export async function ask(env: { SERVICE: { fetch: (request: Request) => Promise<Response> } }, request: Request): Promise<Response> {\n  return env.SERVICE.fetch(request);\n}\n`,
        async (module) => {
          const service = { fetch: async () => new Response("ok", { status: 200 }) };
          await module.ask({ SERVICE: service }, new Request("https://example.test/thing", { method: "POST", body: "x" }));
        },
      );
      const wentIn = outside_went_in_lines(rows);
      const cameOut = outside_came_out_lines(rows);
      expect(wentIn.length >= 1 && cameOut.length >= 1, `one outside call has one went-in and one came-out; got ${wentIn.length} and ${cameOut.length}`);
      expect(String(wentIn[0]!.data.given).includes("POST /thing"), `the address must be in the went-in line; got ${String(wentIn[0]!.data.given)}`);
      expect(String(cameOut[0]!.data.answer) === "200 · body not read", `the answer must be 200 · body not read; got ${String(cameOut[0]!.data.answer)}`);
    });
  });

  await row("MK27", async (broken) => {
    await with_the_fault_if_broken(broken, "give_both_calls_one_id", switch_the_call_tree_fault_for_one_gate_row, async () => {
      const rows = await run_a_sample(
        "two_calls_sample",
        `export async function inner(): Promise<void> {}\nexport async function outer(): Promise<void> {\n  const first = inner();\n  const second = inner();\n  await first;\n  await second;\n}\n`,
        async (module) => {
          await module.outer();
        },
      );
      const outerWentIn = went_in_lines(rows).find((line) => place_name(line.place).includes("outer"));
      const innerWentIn = went_in_lines(rows).filter((line) => place_name(line.place).includes("inner"));
      expect(Boolean(outerWentIn), "the outer call must be recorded");
      expect(innerWentIn.length === 2, `two inner calls expected; got ${innerWentIn.length}`);
      const callers = new Set(innerWentIn.map((line) => line.called_by));
      expect(callers.size === 1 && callers.has(outerWentIn!.call), `both inner calls must hang under the outer call; got ${[...callers].join(", ")}`);
      expect(new Set(innerWentIn.map((line) => line.call)).size === 2, "the two inner calls must have two call ids");
    });
  });

  await row("10.2-method-on", async (broken) => {
    await with_the_fault_if_broken(broken, "put_the_receiver_in_given", switch_the_function_went_in_fault_for_one_gate_row, async () => {
      const rows = await run_a_sample(
        "method_sample",
        `export class Counter {\n  add(n: number): number {\n    return n + 1;\n  }\n}\nexport function plain(n: number): number {\n  return n;\n}\n`,
        (module) => {
          const counter = new module.Counter();
          counter.add(1);
          module.plain(2);
        },
      );
      const methodWentIn = went_in_lines(rows).find((line) => place_name(line.place) === "add");
      const plainWentIn = went_in_lines(rows).find((line) => place_name(line.place) === "plain");
      expect(Boolean(methodWentIn) && Boolean(plainWentIn), "both calls must be recorded");
      expect(String(methodWentIn!.data.given) === "n 1", `a method's given holds only its parameters; got ${String(methodWentIn!.data.given)}`);
      expect(String(methodWentIn!.data.on).includes("Counter"), `a method's on holds the receiver; got ${String(methodWentIn!.data.on)}`);
      expect(!("on" in plainWentIn!.data), "a plain function's line has no on");
    });
  });

  await row("10.2-this-method-is-watched", async (broken) => {
    // A call on `this` to a method of the watched class is a watched call, not an outside call
    // (the law's rule at the mark step: only a call whose target cannot be resolved is outside).
    await with_the_fault_if_broken(broken, "treat_this_method_as_outside_code", switch_the_this_callee_fault_for_one_gate_row, async () => {
      const source_text = `export class Counter {\n  answer(request: number): number {\n    return request + 1;\n  }\n  bump(request: number): number {\n    return this.answer(request);\n  }\n}\n`;
      const rows = await run_a_sample("this_method_sample", source_text, (module) => {
        new module.Counter().bump(1);
      });
      // The stored lines: the call of answer through `this` is a function frame, not an outside one.
      const answerWentIn = went_in_lines(rows).find((line) => place_name(line.place) === "answer");
      expect(Boolean(answerWentIn), `this.answer must be stored as a watched call; got ${rows.map((line) => `${line.moment}:${place_name(line.place)}`).join(", ")}`);
      const outsideNamedAnswer = outside_went_in_lines(rows).filter((line) => place_name(line.place).includes("answer"));
      expect(outsideNamedAnswer.length === 0, `this.answer must not be stored as an outside call; got ${outsideNamedAnswer.map((line) => place_name(line.place)).join(", ")}`);
      // And the marked source itself: the call is made through the frame helper, not the outside one.
      const marked = mark_every_moment_in_one_source_file("counter.ts", source_text, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["counter.ts", source_text]]),
      }).marked_text;
      const lineCallingAnswer = marked.split("\n").find((text) => text.includes("__wb_receiver.answer"));
      expect(Boolean(lineCallingAnswer), "the marked source must hold the call of this.answer");
      expect(
        !lineCallingAnswer!.includes("run_an_outside_call_inside_its_frame"),
        `this.answer must not be marked as an outside call; got ${lineCallingAnswer}`,
      );

      // A call on `this` whose name is no member of the class is not watched just because a
      // top-level function has that name: it cannot be resolved, so it counts as outside code
      // and is recorded as one.
      const stray_source = `function render(): number {\n  return 1;\n}\nexport function paint(): number {\n  const helper = function inner(this: { render: () => number }): number {\n    return this.render();\n  };\n  return helper.call({ render }) + render();\n}\n`;
      const strayRows = await run_a_sample("stray_this_sample", stray_source, (module) => {
        module.paint();
      });
      const strayOutside = outside_went_in_lines(strayRows).filter((line) => place_name(line.place).includes("render"));
      expect(strayOutside.length >= 1, `this.render() is no member of the class of this, so it must be stored as an outside call; got ${strayRows.map((line) => `${line.moment}:${place_name(line.place)}`).join(", ")}`);

      // A local object's methods are read from the declaration of the variable that is in
      // scope, not from the first declaration with that name anywhere in the file.
      const scoped_source = `export class Thing {\n  m(): number {\n    return 1;\n  }\n}\nexport function use(): number {\n  {\n    const thing = { m: 2 };\n    thing.m;\n  }\n  const thing = new Thing();\n  return thing.m();\n}\n`;
      const scopedMarked = mark_every_moment_in_one_source_file("scoped.ts", scoped_source, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["scoped.ts", scoped_source]]),
      }).marked_text;
      const scopedOutside = scopedMarked.split("\n").filter((text) => text.includes("run_an_outside_call_inside_its_frame"));
      expect(scopedOutside.length === 0, `thing.m() calls the class's own method, in scope, so nothing is an outside call; got ${scopedOutside.join(" | ")}`);

      // A declaration in a block that has ended is not in scope: the call resolves to the
      // declaration the language sees, here a class instance, so it is watched.
      const siblingThenClass = `export class Thing2 {\n  m(): number {\n    return 1;\n  }\n}\nexport function use2(): number {\n  {\n    const thing2 = { n: 1 };\n    thing2;\n  }\n  const thing2 = new Thing2();\n  return thing2.m();\n}\n`;
      const siblingThenClassMarked = mark_every_moment_in_one_source_file("sibling.ts", siblingThenClass, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["sibling.ts", siblingThenClass]]),
      }).marked_text;
      const siblingThenClassOutside = siblingThenClassMarked.split("\n").filter((text) => text.includes("run_an_outside_call_inside_its_frame"));
      expect(siblingThenClassOutside.length === 0, `thing2.m() calls the class's method in scope; the object in the ended block is not it; got ${siblingThenClassOutside.join(" | ")}`);

      // The same the other way: the call resolves to the plain object in scope, which has no
      // `m`, so it is outside code, whatever a class instance in an ended block had.
      const siblingThenObject = `export class Thing3 {\n  m(): number {\n    return 1;\n  }\n}\nexport function use3(): number {\n  {\n    const thing3 = new Thing3();\n    thing3;\n  }\n  const thing3 = { n: 1 };\n  return thing3.m();\n}\n`;
      const siblingThenObjectMarked = mark_every_moment_in_one_source_file("sibling2.ts", siblingThenObject, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["sibling2.ts", siblingThenObject]]),
      }).marked_text;
      const siblingThenObjectOutside = siblingThenObjectMarked.split("\n").filter((text) => text.includes("run_an_outside_call_inside_its_frame"));
      expect(siblingThenObjectOutside.length >= 1, `thing3.m() is no method of the object in scope, so it is an outside call; got ${siblingThenObjectMarked.split("\n").filter((text) => text.includes("thing3")).join(" | ")}`);

      // A catch parameter is in scope only inside its catch block.
      const catchShapes = `export class Thing4 {\n  m(): number {\n    return 1;\n  }\n}\nexport function use4(): number {\n  try {\n    throw 1;\n  } catch (thing4) {\n    thing4.m();\n  }\n  const thing4 = new Thing4();\n  return thing4.m();\n}\n`;
      const catchMarked = mark_every_moment_in_one_source_file("catch.ts", catchShapes, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["catch.ts", catchShapes]]),
      }).marked_text;
      const catchCalls = catchMarked.split("\n").filter((text) => text.includes("__wb_receiver.m"));
      const catchVerdicts = catchCalls.map((line) => (line.includes("run_an_outside_call_inside_its_frame") ? "outside" : "watched"));
      expect(catchVerdicts.join(",") === "outside,watched", `the catch parameter shadows only inside catch, and the class instance outside it is watched; got ${catchVerdicts.join(",")}`);

      // A class declaration hoists to the top of its block and shadows the outer name there.
      const hoistedClass = `export class Outer2 {\n  m(): number {\n    return 1;\n  }\n}\nexport class Inner2 {\n  n(): number {\n    return 2;\n  }\n}\nexport function use5(): number {\n  const shadowed = new Outer2();\n  {\n    const shadowed = new Inner2();\n    shadowed.n();\n    shadowed.m();\n  }\n  return shadowed.m();\n}\n`;
      const hoistedMarked = mark_every_moment_in_one_source_file("hoisted.ts", hoistedClass, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["hoisted.ts", hoistedClass]]),
      }).marked_text;
      const hoistedCalls = hoistedMarked.split("\n").filter((text) => text.includes("__wb_receiver."));
      const hoistedVerdicts = hoistedCalls.map((line) => (line.includes("run_an_outside_call_inside_its_frame") ? "outside" : "watched"));
      // shadowed.n() is the inner instance's method (watched); shadowed.m() inside the block is no
      // member of the inner class (outside); shadowed.m() after the block is the outer class's (watched).
      expect(hoistedVerdicts.join(",") === "watched,outside,watched", `the inner block's declaration shadows the outer name in it; got ${hoistedVerdicts.join(",")}`);

      // A class or function declaration beside the call shadows an outer name in the whole
      // block (hoisted), so the call resolves against it, not against the const above.
      for (const [words, declaration] of [
        ["class", "class shadowed { }"],
        ["function", "function shadowed(): number { return 2; }"],
      ] as const) {
        const shadowedSource = `export class Thing6 {\n  m(): number {\n    return 1;\n  }\n}\nexport function use6(): number {\n  ${declaration}\n  const shadowed = new Thing6();\n  shadowed.m();\n  return 0;\n}\n`;
        const shadowedMarked = mark_every_moment_in_one_source_file("shadowed.ts", shadowedSource, {
          consumer_root_absolute: workbenchRoot,
          component_name: "Gate",
          places: [],
          watched_source_texts: new Map([["shadowed.ts", shadowedSource]]),
        }).marked_text;
        const shadowedCall = shadowedMarked.split("\n").find((text) => text.includes("__wb_receiver.m"));
        expect(
          Boolean(shadowedCall) && shadowedCall!.includes("run_an_outside_call_inside_its_frame"),
          `a ${words} declaration beside the call shadows the const, so shadowed.m() is an outside call; got ${shadowedCall}`,
        );
      }

      // A static method's `this` is the class, so an instance-only method is not resolved there.
      const staticSource = `export class Thing7 {\n  answer(): number {\n    return 1;\n  }\n  static bump(): number {\n    return this.answer();\n  }\n}\n`;
      const staticMarked = mark_every_moment_in_one_source_file("static.ts", staticSource, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["static.ts", staticSource]]),
      }).marked_text;
      const staticCall = staticMarked.split("\n").find((text) => text.includes("__wb_receiver.answer"));
      expect(
        Boolean(staticCall) && staticCall!.includes("run_an_outside_call_inside_its_frame"),
        `in a static method this is the class, which has no instance method answer, so it is an outside call; got ${staticCall}`,
      );

      // A base written as ns.Base is the class inside ns, not the first class named Base.
      const qualifiedNames = `class Base {\n  other(): number {\n    return 0;\n  }\n}\nnamespace shapes {\n  export class Base {\n    answer(): number {\n      return 1;\n    }\n  }\n}\nexport class Thing8 extends shapes.Base {\n  bump(): number {\n    return this.answer();\n  }\n}\n`;
      const qualifiedNamesMarked = mark_every_moment_in_one_source_file("qualified2.ts", qualifiedNames, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["qualified2.ts", qualifiedNames]]),
      }).marked_text;
      const qualifiedNamesCall = qualifiedNamesMarked.split("\n").find((text) => text.includes("__wb_receiver.answer"));
      expect(
        Boolean(qualifiedNamesCall) && !qualifiedNamesCall!.includes("run_an_outside_call_inside_its_frame"),
        `this.answer() is a method of shapes.Base, so it is not an outside call; got ${qualifiedNamesCall}`,
      );

      // A base class named through a qualified name in the same file is still the base class.
      const qualified_source = `namespace shapes {\n  export class Base {\n    answer(): number {\n      return 1;\n    }\n  }\n}\nexport class Child extends shapes.Base {\n  bump(): number {\n    return this.answer();\n  }\n}\n`;
      const qualifiedMarked = mark_every_moment_in_one_source_file("qualified.ts", qualified_source, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["qualified.ts", qualified_source]]),
      }).marked_text;
      const qualifiedOutside = qualifiedMarked.split("\n").filter((text) => text.includes("run_an_outside_call_inside_its_frame"));
      expect(qualifiedOutside.length === 0, `this.answer() is the base class's method, so it is not an outside call; got ${qualifiedOutside.join(" | ")}`);

      // The element access with a literal key and a function held in a field are marked code
      // (DL22), so neither is an outside call.
      const moreWatchedShapes = `export class Box {\n  fieldArrow = (): number => 1;\n  answer(): number {\n    return 2;\n  }\n  use(): number {\n    const byKey = this["answer"]();\n    const byField = this.fieldArrow();\n    return byKey + byField;\n  }\n}\n`;
      const moreWatchedMarked = mark_every_moment_in_one_source_file("more.ts", moreWatchedShapes, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["more.ts", moreWatchedShapes]]),
      }).marked_text;
      const moreWatchedOutside = moreWatchedMarked.split("\n").filter((text) => text.includes("run_an_outside_call_inside_its_frame"));
      expect(moreWatchedOutside.length === 0, `this["answer"]() and this.fieldArrow() are marked code, so neither is an outside call; got ${moreWatchedOutside.join(" | ")}`);

      // A file whose name is the end of another watched file's path is still its own file.
      const shortName = `export class Short {\n  m(): number {\n    return 1;\n  }\n  use(): number {\n    return this.m();\n  }\n}\n`;
      const longerName = `export class Longer {\n  other(): number {\n    return 2;\n  }\n}\n`;
      const shortNameMarked = mark_every_moment_in_one_source_file("b.ts", shortName, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([
          ["a/b.ts", longerName],
          ["b.ts", shortName],
        ]),
      }).marked_text;
      const shortNameOutside = shortNameMarked.split("\n").filter((text) => text.includes("run_an_outside_call_inside_its_frame"));
      expect(shortNameOutside.length === 0, `this.m() is b.ts's own method, so it is not an outside call; got ${shortNameOutside.join(" | ")}`);

      // A helper imported from a file outside the watched set is not watched code: the call is an
      // outside call, recorded as one. The helper is a real file the program pulls from disk and
      // is not among the watched sources.
      const callerOfOutsideHelper = `import { wait_for_something_to_appear } from "./scripts/laptop_live_check/small_helpers_for_live_rows";\nexport function use(): unknown {\n  return wait_for_something_to_appear(() => 1);\n}\n`;
      const outsideHelperMarked = mark_every_moment_in_one_source_file("caller.ts", callerOfOutsideHelper, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["caller.ts", callerOfOutsideHelper]]),
      }).marked_text;
      const outsideHelperCall = outsideHelperMarked.split("\n").find((text) => text.includes("__wb_args, () => Reflect.apply"));
      expect(
        Boolean(outsideHelperCall) && outsideHelperCall!.includes("run_an_outside_call_inside_its_frame"),
        `a helper outside the watched set is an outside call; got ${outsideHelperCall}`,
      );

      // A function held in an object literal's property is marked code (DL22), like a method.
      const objectHoldingAFunction = `export function use(): number {\n  const helpers = { m: () => 1 };\n  return helpers.m();\n}\n`;
      const objectHoldingAFunctionMarked = mark_every_moment_in_one_source_file("object.ts", objectHoldingAFunction, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["object.ts", objectHoldingAFunction]]),
      }).marked_text;
      const objectHoldingAFunctionCall = objectHoldingAFunctionMarked.split("\n").find((text) => text.includes("__wb_receiver.m"));
      expect(
        Boolean(objectHoldingAFunctionCall) && !objectHoldingAFunctionCall!.includes("run_an_outside_call_inside_its_frame"),
        `helpers.m() is a function held in a property, so it is not an outside call; got ${objectHoldingAFunctionCall}`,
      );

      // A call whose callee is itself a call: the inner call is judged by its own callee, not by
      // the outer one (both start at the same place).
      const innerAndOuter = `import { makeOutside } from "./scripts/laptop_live_check/small_helpers_for_live_rows";\nexport function use(): unknown {\n  return (makeOutside as unknown as () => { m: () => unknown })().m();\n}\n`;
      const innerAndOuterMarked = mark_every_moment_in_one_source_file("inner_outer.ts", innerAndOuter, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["inner_outer.ts", innerAndOuter]]),
      }).marked_text;
      const innerCall = innerAndOuterMarked.split("\n").find((text) => text.includes('run_an_outside_call_inside_its_frame(1, "(makeOutside'));
      expect(
        Boolean(innerCall),
        `makeOutside is outside the watched set, so its call is an outside call; got ${innerAndOuterMarked.split("\n").filter((text) => text.includes("makeOutside")).join(" | ")}`,
      );

      // A property that holds a watched function by reference is watched code too, like one
      // holding it literally: shorthand `{ m }` and `{ m: m2 }`.
      const heldByReference = `export function m(): number {\n  return 1;\n}\nexport function use(): number {\n  const shorthand = { m };\n  const byReference = { renamed: m };\n  return shorthand.m() + byReference.renamed();\n}\n`;
      const heldByReferenceMarked = mark_every_moment_in_one_source_file("reference.ts", heldByReference, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["reference.ts", heldByReference]]),
      }).marked_text;
      const heldByReferenceOutside = heldByReferenceMarked.split("\n").filter((text) => text.includes("run_an_outside_call_inside_its_frame"));
      expect(heldByReferenceOutside.length === 0, `a property holding a watched function by reference is watched code; got ${heldByReferenceOutside.join(" | ")}`);

      // A call the language cannot resolve is outside code (the mark step's rule): a static
      // member reached through an instance `this`, and a method on a parameter that shadows an
      // outer instance of a class that has it.
      const unresolvable = `export class Counter2 {\n  static helper(): number {\n    return 1;\n  }\n  m(): number {\n    return 2;\n  }\n  instanceUse(): number {\n    return this.helper();\n  }\n}\nexport function useShadow(thing: { n: number }): number {\n  return thing.m();\n}\nexport class Thing9 {\n  m(): number {\n    return 3;\n  }\n}\nconst thing = new Thing9();\n`;
      const unresolvableMarked = mark_every_moment_in_one_source_file("unresolvable.ts", unresolvable, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["unresolvable.ts", unresolvable]]),
      }).marked_text;
      for (const needle of ["__wb_receiver.helper", "__wb_receiver.m"]) {
        const allLinesWithTheCall = unresolvableMarked.split("\n").filter((text) => text.includes(needle));
        expect(
          allLinesWithTheCall.length > 0 && allLinesWithTheCall.every((text) => text.includes("run_an_outside_call_inside_its_frame")),
          `a call the language cannot resolve (${needle}) is an outside call; got ${allLinesWithTheCall.join(" | ")}`,
        );
      }

      // A wrapped callee is still the function it names: the checker has no symbol at the
      // wrapper, but its type resolves to the marked method, so the call is watched.
      const wrappedCallee = `export class Wrapped {\n  answer(): number {\n    return 1;\n  }\n  other(): number {\n    return 2;\n  }\n  use(): number {\n    const key = "answer";\n    return (this.answer)() + this.answer!() + (0, this.answer)() + (true ? this.answer : this.other)() + this[key]();\n  }\n}\n`;
      const wrappedCalleeMarked = mark_every_moment_in_one_source_file("wrapped.ts", wrappedCallee, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["wrapped.ts", wrappedCallee]]),
      }).marked_text;
      const wrappedCalleeOutside = wrappedCalleeMarked.split("\n").filter((text) => text.includes("run_an_outside_call_inside_its_frame"));
      expect(wrappedCalleeOutside.length === 0, `a wrapped callee naming a marked method is watched; got ${wrappedCalleeOutside.join(" | ")}`);

      // A call to a watched function through its own result, f()(), is marked without a crash.
      const chainedCall = `export function f(): () => number {\n  return () => 1;\n}\nexport function use(): number {\n  return f()();\n}\n`;
      const chainedMarked = mark_every_moment_in_one_source_file("chained.ts", chainedCall, {
        consumer_root_absolute: workbenchRoot,
        component_name: "Gate",
        places: [],
        watched_source_texts: new Map([["chained.ts", chainedCall]]),
      }).marked_text;
      expect(chainedMarked.includes("use"), "the chained call f()() must be marked, not crash");
    });
  });

  await row("10.2-callback-name", async (broken) => {
    await with_the_fault_if_broken(broken, "name_the_callback_from_its_own_argument_text", switch_the_callback_naming_fault_for_one_gate_row, async () => {
      // The law's own sample (implementation_pieces.md:806): orders.map((o) => ...) and
      // retry(a, () => ..., () => ...). It runs through the REAL dev log service, in process, so
      // the place rows can be read back from its run store.
      const service = make_the_real_dev_log_service_in_process();
      const sample = await load_sample_unwatched_and_watched(
        "callback_name_sample",
        `export function retry(a: number, first: () => void, second: () => void): void {\n  first();\n  second();\n}\nexport function use(orders: number[]): void {\n  orders.map((o) => o + 1);\n  retry(orders.length, () => undefined, () => undefined);\n}\n`,
      );
      const recording_key = "recording-key-for-the-callback-name-row";
      const { rows: _rows } = await run_inside_a_scratch_recording(
        () => sample.watched.use([1, 2]),
        {
          ...service,
          lines_in_arrival_order: [],
          batches_received: 0,
          attempts_made: 0,
          env: {
            DEV_LOG_SERVICE: {
              fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
                const request = input instanceof Request ? input : new Request(String(input), init);
                const envelope = (await request.json()) as Record<string, unknown>;
                const recording = envelope.recording as Record<string, unknown>;
                return service.env_for_a_sender.DEV_LOG_SERVICE.fetch(
                  new Request("https://dev-log-service/batch", {
                    method: "POST",
                    body: JSON.stringify({
                      ...envelope,
                      recording: {
                        ...recording,
                        which_watched_recording_tier: "tier_1",
                        recording_key_for_tier_1: recording_key,
                        ephemeral_watch_key_for_tier_2: "",
                        thing_name_for_home_row: "10.2-callback-name",
                        attempt_number_for_thing: 1,
                        how_this_run_was_started_when_known: "gate",
                        trigger_words_for_temporary_run: "",
                      },
                    }),
                  }),
                );
              },
            },
          },
        },
      );
      const database = service.run_store_database_of(recording_key);
      const storedPlaces = database
        .prepare(`SELECT place_number, function, class FROM places`)
        .all() as Array<{ place_number: number; function: string; class: string }>;
      const storedNames = storedPlaces.map((place) => place.function);
      expect(storedNames.includes("callback of orders.map"), `the stored place rows must hold callback of orders.map; got ${storedNames.join(", ")}`);
      expect(storedNames.includes("callback 2 of retry"), `the stored place rows must hold callback 2 of retry; got ${storedNames.join(", ")}`);
      expect(storedNames.includes("callback 3 of retry"), `the stored place rows must hold callback 3 of retry; got ${storedNames.join(", ")}`);
      // The drawn boxes: the product's own read of the attempt, then the product's layout.
      const runStore = service.env_for_the_reader.RUN_STORE as {
        idFromName: (name: string) => unknown;
        get: (id: unknown) => { fetch: (input: string, init?: RequestInit) => Promise<Response> };
      };
      const read = await runStore.get(runStore.idFromName(recording_key)).fetch(
        "https://run-store/read_after_display_number",
        { method: "POST", body: JSON.stringify({ display_number_n: 0 }) },
      );
      const readBody = (await read.json()) as {
        lines: Array<Record<string, unknown>>;
        places: DevLogPlaceRow[];
      };
      const readPlacesByNumber = new Map(readBody.places.map((place) => [place.place_number, place]));
      const layout = read_recorded_run_from_dev_log_lines(
        readBody.lines.map((line) => ({
          call: String(line.call),
          called_by: String(line.called_by),
          position: String(line.position),
          moment: String(line.moment),
          display_line_number: Number(line.display_line_number),
          place_row: readPlacesByNumber.get(Number(line.place)) ?? null,
        })),
      );
      const drawnNames = layout.calls_in_tree_order.map((call) => call.function_name);
      expect(drawnNames.includes("callback of orders.map"), `the drawn boxes must read callback of orders.map; got ${drawnNames.join(", ")}`);
      expect(drawnNames.includes("callback 2 of retry"), `the drawn boxes must read callback 2 of retry; got ${drawnNames.join(", ")}`);
      expect(drawnNames.includes("callback 3 of retry"), `the drawn boxes must read callback 3 of retry; got ${drawnNames.join(", ")}`);
      expect(
        ![...storedNames, ...drawnNames].some((name) => name.includes("=>")),
        `no box may be named from its own argument text; got ${storedNames.join(", ")} / ${drawnNames.join(", ")}`,
      );
    });
  });

  await row("10.2-level", async (broken) => {
    await with_the_fault_if_broken(broken, "count_a_level_across_every_open_call", switch_the_call_tree_fault_for_one_gate_row, async () => {
      const rows = await run_a_sample(
        "level_sample",
        `export function countdown(n: number): number {\n  return n === 0 ? 0 : countdown(n - 1);\n}\nexport function other(): number {\n  return 1;\n}\n`,
        (module) => {
          module.countdown(2);
          module.other();
        },
      );
      const countdownLevels = went_in_lines(rows)
        .filter((line) => place_name(line.place) === "countdown")
        .map((line) => Number(line.data.level ?? 1));
      const otherLevel = Number(went_in_lines(rows).find((line) => place_name(line.place) === "other")?.data.level ?? 1);
      expect(countdownLevels.join(",") === "1,2,3", `countdown must be levels 1, 2, 3; got ${countdownLevels.join(",")}`);
      expect(otherLevel === 1, `a different function starts at level 1; got ${otherLevel}`);
    });
  });

  await row("10.2-start-id-after-restart", async (broken) => {
    const prefixFromAFreshProcess = (withTheFault: boolean): string => {
      const moduleUrl = pathToFileURL(
        path.join(workbenchRoot, "dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run.ts"),
      ).href;
      const switchLine = withTheFault ? `m.switch_the_call_tree_fault_for_one_gate_row("reuse_the_first_start_id"); ` : "";
      const script = `import(${JSON.stringify(moduleUrl)}).then((m) => { ${switchLine}console.log(m.program_prefix_of_this_isolate()) })`;
      const result = spawnSync(process.execPath, ["--import", "tsx", "-e", script], {
        cwd: workbenchRoot,
        encoding: "utf8",
      });
      if (result.status !== 0) {
        throw new Error(`the fresh process failed: ${result.stderr}`);
      }
      return result.stdout.trim();
    };
    // Two fresh processes are two isolates. Under the fault both repeat one start id, as a
    // restart that kept the old id would.
    const first = prefixFromAFreshProcess(broken);
    const second = prefixFromAFreshProcess(broken);
    const database = new DatabaseSync(":memory:");
    const object = new Tier1RunStoreDurableObject(
      {
        id: { name: "restart-row", toString: () => "restart-row" },
        storage: {
          sql: sql_over_a_node_sqlite_database(database),
          transactionSync: (work: () => void) => work(),
        },
      } as never,
      {},
    );
    const append = async (program: string) =>
      object.fetch(
        new Request("https://run-store/append", {
          method: "POST",
          body: JSON.stringify({
            program,
            part: "Gate",
            build: "gate",
            places: [],
            hangs_under: { call: "0", position: 0 },
            lines: [{ program, number: 1, moment: "function_went_in", place: 0, call: "1", called_by: "0", position: "0", time: 1, data: {} }],
            values: [],
          }),
        }),
      );
    await append(first);
    await append(second);
    const read = await object.fetch(
      new Request("https://run-store/read_after_display_number", { method: "POST", body: JSON.stringify({ display_number_n: 0 }) }),
    );
    const body = (await read.json()) as { lines: unknown[] };
    expect(body.lines.length === 2, `repeating numbers from a restarted isolate must be kept; got ${body.lines.length}`);
    expect(first !== second, `two isolates must have two different start ids; got ${first} and ${second}`);
  });

  await row("10.2-places-after-restart", async (broken) => {
    const database = new DatabaseSync(":memory:");
    const makeObject = () =>
      new Tier1RunStoreDurableObject(
        {
          id: { name: "places-row", toString: () => "places-row" },
          storage: {
            sql: sql_over_a_node_sqlite_database(database),
            transactionSync: (work: () => void) => work(),
          },
        } as never,
        {},
      );
    const places: DevLogPlaceRow[] = [
      {
        place_number: 1,
        file: "registrar_watched_worker_entry.ts",
        line: 10,
        function_name: "handle_registrar_watched_request",
        class_name: "SituationRegistrar",
        name: "handle_registrar_watched_request",
        kind_word: "function_went_in",
        source_text_of_the_test: "",
        written_types: "",
        written_inside: "",
        asks_an_ai_model: false,
      },
    ];
    await makeObject().fetch(
      new Request("https://run-store/append", {
        method: "POST",
        body: JSON.stringify({
          program: "places-program-",
          part: "Situation Registrar",
          build: "places-build",
          places: broken ? [] : places,
          hangs_under: { call: "0", position: 0 },
          lines: [{ program: "places-program-", number: 1, moment: "function_went_in", place: 1, call: "1", called_by: "0", position: "0", time: 1, data: {} }],
          values: [],
        }),
      }),
    );
    // A new instance over the same database is a restart: nothing of the first instance is in memory.
    const restarted = makeObject();
    const read = await restarted.fetch(
      new Request("https://run-store/read_after_display_number", { method: "POST", body: JSON.stringify({ display_number_n: 0 }) }),
    );
    const body = (await read.json()) as {
      lines: Array<Record<string, unknown>>;
      places: DevLogPlaceRow[];
    };
    const placesByNumber = new Map(body.places.map((place) => [place.place_number, place]));
    const layout = read_recorded_run_from_dev_log_lines(
      body.lines.map((line) => ({
        call: String(line.call),
        called_by: String(line.called_by),
        position: String(line.position),
        moment: String(line.moment),
        display_line_number: Number(line.display_line_number),
        place_row: placesByNumber.get(Number(line.place)) ?? null,
      })),
    );
    const names = layout.calls_in_tree_order.map((call) => call.function_name);
    expect(
      names.includes("handle_registrar_watched_request"),
      `the box must keep its function name after a restart; got ${names.join(", ")}`,
    );
  });

  await row("T17", async (broken) => {
    const database = new DatabaseSync(":memory:");
    database.exec(`CREATE TABLE run_store_meta (schema_version INTEGER NOT NULL)`);
    database.exec(`INSERT INTO run_store_meta (schema_version) VALUES (1)`);
    database.exec(`
      CREATE TABLE tier_1_dev_log_lines (
        storage_insert_seq INTEGER PRIMARY KEY AUTOINCREMENT,
        logical_line_id TEXT NOT NULL,
        fragment_index INTEGER NOT NULL,
        fragment_count INTEGER NOT NULL,
        run TEXT NOT NULL,
        call TEXT NOT NULL,
        called_by TEXT NOT NULL,
        position TEXT NOT NULL,
        part TEXT NOT NULL,
        "where" TEXT NOT NULL,
        moment TEXT NOT NULL,
        outcome TEXT,
        changed_json TEXT,
        full_data_pointer TEXT,
        payload_json TEXT NOT NULL,
        display_line_number INTEGER NOT NULL,
        UNIQUE (logical_line_id, fragment_index),
        UNIQUE (display_line_number)
      )
    `);
    // A run saved before the new form: one small tree of several calls, as the old table kept it.
    const oldRunLines = [
      { call: "1", called_by: "0", position: "0", moment: "function_went_in", payload: { name: "place_order" }, where: "orders/place_order.ts:12" },
      { call: "2", called_by: "1", position: "0", moment: "function_went_in", payload: { name: "check_stock" }, where: "orders/check_stock.ts:4" },
      { call: "3", called_by: "2", position: "0", moment: "function_went_in", payload: { name: "read_warehouse" }, where: "orders/read_warehouse.ts:7" },
      { call: "3", called_by: "2", position: "0", moment: "function_came_out", payload: { answer: "twelve in stock" }, where: "orders/read_warehouse.ts:7" },
      { call: "2", called_by: "1", position: "0", moment: "function_came_out", payload: { answer: true }, where: "orders/check_stock.ts:4" },
      { call: "4", called_by: "1", position: "1", moment: "function_went_in", payload: { name: "charge_card" }, where: "orders/charge_card.ts:9" },
      { call: "4", called_by: "1", position: "1", moment: "function_came_out", payload: { answer: "paid" }, where: "orders/charge_card.ts:9" },
      { call: "1", called_by: "0", position: "0", moment: "function_came_out", payload: { answer: "placed" }, where: "orders/place_order.ts:12" },
    ];
    const insertOneOldLine = database.prepare(
      `INSERT INTO tier_1_dev_log_lines (logical_line_id, fragment_index, fragment_count, run, call, called_by, position, part, "where", moment, payload_json, display_line_number) VALUES (?, 0, 1, 'old-run-key', ?, ?, ?, 'Orders', ?, ?, ?, ?)`,
    );
    oldRunLines.forEach((line, index) => {
      insertOneOldLine.run(
        `old-line-${index + 1}`,
        line.call,
        line.called_by,
        line.position,
        line.where,
        line.moment,
        JSON.stringify(line.payload),
        index + 1,
      );
    });
    await with_the_fault_if_broken(broken, "do_not_read_the_old_table", switch_the_run_store_read_fault_for_one_gate_row, async () => {
      const object = new Tier1RunStoreDurableObject(
        {
          id: { name: "old-run-key", toString: () => "old-run-key" },
          storage: {
            sql: sql_over_a_node_sqlite_database(database),
            transactionSync: (work: () => void) => work(),
          },
        } as never,
        {},
      );
      const read = await object.fetch(
        new Request("https://run-store/read_after_display_number", { method: "POST", body: JSON.stringify({ display_number_n: 0 }) }),
      );
      const body = (await read.json()) as { lines: Array<Record<string, unknown>> };
      // The drawn map, built by the product from the lines the old table answered.
      const layout = build_call_tree_layout_from_dev_log_lines(
        body.lines.map((line) => ({
          call: String(line.call),
          called_by: String(line.called_by),
          position: String(line.position),
          part: String(line.part),
          where: String(line.where),
          moment: String(line.moment),
          display_line_number: Number(line.display_line_number),
          payload: (line.payload ?? {}) as Record<string, unknown>,
        })),
      );
      const boxes = layout.boxes.map((box) => `${box.number_label}: ${box.function_name} of ${box.part}`);
      expect(
        boxes.join(" | ") ===
          "1: place_order of Orders | 2: check_stock of Orders | 3: read_warehouse of Orders | 4: charge_card of Orders",
        `A run saved before the new form must open from the old table with the same boxes; got ${boxes.join(" | ") || "no boxes"}.`,
      );
    });
  });

  await row("10.2-value-pieces", async (broken) => {
    const database = new DatabaseSync(":memory:");
    const longText = "rose-".repeat(80);
    const object = new Tier1RunStoreDurableObject(
      {
        id: { name: "value-row", toString: () => "value-row" },
        storage: {
          sql: sql_over_a_node_sqlite_database(database),
          transactionSync: (work: () => void) => work(),
        },
      } as never,
      {},
    );
    const firstHalf = longText.slice(0, 160);
    const secondHalf = longText.slice(160);
    await object.fetch(
      new Request("https://run-store/append", {
        method: "POST",
        body: JSON.stringify({
          program: "value-program-",
          part: "Gate",
          build: "value-build",
          places: [],
          hangs_under: { call: "0", position: 0 },
          lines: [
            { program: "value-program-", number: 1, moment: "function_went_in", place: 0, call: "1", called_by: "0", position: "0", time: 1, data: { given: '{"$stored_value":1}' } },
          ],
          values: [
            { program: "value-program-", value_number: 1, piece: 0, pieces: 2, text: firstHalf },
            { program: "value-program-", value_number: 1, piece: 1, pieces: 2, text: secondHalf },
          ],
        }),
      }),
    );
    await with_the_fault_if_broken(broken, "return_no_pieces", switch_the_run_store_read_fault_for_one_gate_row, async () => {
      const read = await object.fetch(
        new Request("https://run-store/read_after_display_number", {
          method: "POST",
          body: JSON.stringify({
            display_number_n: 0,
            value_numbers_the_page_does_not_hold: [{ program: "value-program-", value_number: 1 }],
          }),
        }),
      );
      const body = (await read.json()) as {
        lines: Array<{ data: Record<string, unknown> }>;
        values: Array<{ piece: number; text: string }>;
      };
      expect(String(body.lines[0]!.data.given) === '{"$stored_value":1}', `The line must hold the mark; got ${String(body.lines[0]!.data.given)}.`);
      const joined = body.values.sort((left, right) => left.piece - right.piece).map((piece) => piece.text).join("");
      expect(joined === longText, `Every piece asked for must come back and join to the text; got ${joined.length} of ${longText.length}.`);
    });
  });

  await row("10.2-private-fields", async (broken) => {
    const sample = await load_sample_unwatched_and_watched(
      "private_fields_sample",
      `export class Wallet {\n  #amount: number;\n  constructor(amount: number) {\n    this.#amount = amount;\n  }\n  amount(): number {\n    return this.#amount;\n  }\n}\n` +
        `export class BaseThing {\n  #secret: number;\n  constructor(secret: number) {\n    this.#secret = secret;\n  }\n}\n` +
        `export class ChildThing extends BaseThing {\n  #own: number;\n  constructor(secret: number, own: number) {\n    super(secret);\n    this.#own = own;\n  }\n}\n` +
        `export class SpecialMap extends Map<string, number> { extra = 5; }\n` +
        `export class SpecialSet extends Set<string> { extra = 6; }\n` +
        `export class SpecialArray extends Array<number> { extra = 7; }\n` +
        `export class SpecialDate extends Date { note = "day"; }\n` +
        `export class SpecialError extends Error { code = 9; }\n` +
        `export class SpecialPromise extends Promise<number> { note = "wait"; }\n`,
    );
    const module = (broken ? sample.unwatched : sample.watched) as Record<string, any>;
    const wallet = new module.Wallet(7);
    const copied = copy_a_value_for_a_line(wallet, "wallet");
    expect(
      copied.includes("#amount:7"),
      `A watched class's #private field must be in the line; got ${copied}`,
    );
    const child = new module.ChildThing(1, 2);
    const childCopied = copy_a_value_for_a_line(child, "child");
    expect(
      childCopied.includes("#secret:1") && childCopied.includes("#own:2"),
      `A watched class inherits its parent's #private fields beside its own; got ${childCopied}`,
    );

    // The Proxy: the product shows its kind and number, and its traps never run. The broken
    // version is the same copy with that one branch switched off.
    const proxy = new Proxy(new module.Wallet(7), {
      get() {
        throw new Error("a get trap ran");
      },
      getPrototypeOf() {
        throw new Error("a getPrototypeOf trap ran");
      },
      ownKeys() {
        throw new Error("an ownKeys trap ran");
      },
    });
    check_it_holds_and_its_switched_fault_fails(
      () => {
        const proxyCopied = copy_a_value_for_a_line(proxy, "proxy");
        expect(
          /^Proxy #\d+$/.test(proxyCopied),
          `A Proxy must be shown by kind and number only, with no trap run; got ${proxyCopied}`,
        );
      },
      () => switch_the_copy_fault_for_one_gate_row("copy_a_proxy_as_if_it_were_a_plain_object"),
      "A Proxy is shown as Proxy #N",
    );

    // A watched class that extends a built-in keeps the built-in part and its own fields.
    const specialMap = new module.SpecialMap();
    specialMap.set("a", 1);
    const specialSet = new module.SpecialSet();
    specialSet.add("a");
    const specialArray = new module.SpecialArray();
    specialArray.push(1, 2);
    const specialDate = new module.SpecialDate(0);
    const specialError = new module.SpecialError("boom");
    const specialPromise = new module.SpecialPromise((resolve: (value: number) => void) => resolve(1));
    const expected_parts = [
      [specialMap, "SpecialMap", 'Map{"a"=>1}', "extra:5"],
      [specialSet, "SpecialSet", 'Set{"a"}', "extra:6"],
      [specialArray, "SpecialArray", "[1,2]", "extra:7"],
      [specialDate, "SpecialDate", "Date(1970-01-01T00:00:00.000Z)", 'note:"day"'],
      [specialError, "SpecialError", "Error: boom", "code:9"],
      [specialPromise, "SpecialPromise", "[promise #", 'note:"wait"'],
    ] as const;
    check_it_holds_and_its_switched_fault_fails(
      () => {
        for (const [value, className, builtinPart, field] of expected_parts) {
          const text = copy_a_value_for_a_line(value, "special");
          expect(
            new RegExp(`${className} #\\d+`).test(text) && text.includes(builtinPart) && text.includes(field),
            `A watched subclass of a built-in shows ${className} #N, ${builtinPart} and its field ${field}; got ${text}`,
          );
        }
      },
      () => switch_the_copy_fault_for_one_gate_row("drop_the_extra_fields_beside_a_builtin_part"),
      "A watched subclass of a built-in shows its fields",
    );
  });
}

await main();
if (failures.length > 0) {
  console.error("workbench-gate (new dev log path rows):");
  for (const words of failures) {
    console.error(`  - ${words}`);
  }
  process.exit(1);
}
console.log("workbench-gate (new dev log path rows): every row held and every broken version failed - ok");
