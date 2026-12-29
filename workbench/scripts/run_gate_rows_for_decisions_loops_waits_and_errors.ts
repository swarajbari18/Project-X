/**
 * The gate rows for how a run decided, repeated, waited and failed: MK15, MK16, MK17, MK18,
 * MK19, MK20, MK21, MK22 and MK26 of the law (low_level_spec.md:1384-1391, :1395), and the
 * loop limits T5 and T6 (:1402-1403, DL29). A sample source is marked by the real mark step,
 * imported, run inside a scratch recording, and its stored lines are read.
 *
 * A row that has its broken version runs it too, in a fresh process: one named piece of
 * product text is replaced in memory, and the row must fail by its own words at the joint the
 * broken version names. A row whose product text does not exist yet is red today with its own
 * words, and its broken version waits in `tests/gate/rows_that_have_a_broken_version.ts`.
 *
 * Rows: MK15, MK16, MK17, MK18, MK19, MK20, MK21, MK22, MK26, T5 and T6 of the law.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  decide_what_one_broken_run_proved,
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  words_of_what_one_broken_run_proved,
  type OneBrokenVersionInMemory,
} from "../tests/gate/one_broken_version_in_memory";
import { run_one_child_in_its_own_process_group } from "../tests/gate/load_one_broken_version_in_memory";
import type { DevLogLineRow } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import {
  load_sample_unwatched_and_watched,
  places_of_the_sample,
  run_inside_a_scratch_recording,
} from "./laptop_live_check/support_for_offline_checks_that_run_instrumented_samples";
import {
  assert_the_branch_taken_way,
  broken_versions_of_the_branch_taken_row,
  MK15_SAMPLE_SOURCE,
} from "../tests/gate/mk15_the_branch_taken";
import {
  assert_the_conditional_value,
  broken_versions_of_the_conditional_value_row,
  MK16_SAMPLE_SOURCE,
} from "../tests/gate/mk16_the_conditional_value";
import {
  assert_the_default_argument_is_logged,
  broken_versions_of_the_default_argument_row,
  MK17_SAMPLE_SOURCE,
} from "../tests/gate/mk17_the_default_argument";
import {
  assert_the_loop_left_by_break,
  broken_versions_of_the_loop_left_by_break_row,
  MK18_SAMPLE_SOURCE,
} from "../tests/gate/mk18_the_loop_left_by_break";
import {
  assert_the_failed_wait_is_logged,
  broken_versions_of_the_failed_wait_row,
  MK19_SAMPLE_SOURCE,
} from "../tests/gate/mk19_the_failed_wait";
import {
  assert_the_yields_and_the_early_closing,
  broken_versions_of_the_yield_row,
  MK20_SAMPLE_SOURCE,
} from "../tests/gate/mk20_the_generator_closed_early";
import {
  assert_the_same_error_thrown_and_caught,
  broken_versions_of_the_error_thrown_and_caught_row,
  MK21_SAMPLE_SOURCE,
} from "../tests/gate/mk21_the_same_error_thrown_and_caught";
import {
  assert_the_finally_ran_after_a_return,
  broken_versions_of_the_finally_row,
  MK22_SAMPLE_SOURCE,
} from "../tests/gate/mk22_the_finally_after_a_return";
import {
  assert_the_levels_of_a_call_inside_itself,
  broken_versions_of_the_levels_row,
  run_the_price_of_sample_and_read_the_rows,
} from "../tests/gate/mk26_price_of_inside_itself";
import {
  assert_the_callbacks_stopped_at_the_cap,
  assert_the_loop_stopped_at_the_cap,
  broken_versions_of_the_callback_cap_row,
  broken_versions_of_the_loop_cap_row,
  run_the_callback_sample_and_read_the_rows,
  run_the_loop_sample_and_read_the_rows,
} from "../tests/gate/limit_rows";

const workbenchRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

type StoredRow = DevLogLineRow & { part?: string };

const failures: string[] = [];

function the_raw_words_of(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

type BrokenVersionOfOneRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

type OneRowOfThisGate = {
  id: string;
  run_the_row: () => Promise<void>;
  /** The row module that proves a broken version in its own child process, when it has one. */
  child_entry?: string;
  broken_version?: BrokenVersionOfOneRow;
  /** The joint the broken version must fail at, checked after the child ran. */
  the_joint_it_must_fail_at?: string;
};

async function run_a_sample(
  sample_name: string,
  source: string,
  work: (module: Record<string, any>) => Promise<void> | void,
): Promise<StoredRow[]> {
  const sample = await load_sample_unwatched_and_watched(sample_name, source);
  const { rows } = await run_inside_a_scratch_recording(() =>
    work(sample.watched as Record<string, any>),
  );
  return rows as StoredRow[];
}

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
 * Runs one row; when it holds, runs its broken version in a fresh process and proves that the
 * row fails by its own words at the joint the broken version names. A row that is red today is
 * reported with its own words, and a row that holds without a broken version to prove is a
 * failure too: a waiting version is never a green gate.
 */
async function run_one_row(row: OneRowOfThisGate): Promise<void> {
  try {
    await row.run_the_row();
  } catch (error) {
    failures.push(`${row.id}: ${the_raw_words_of(error)}`);
    return;
  }
  const broken = row.broken_version;
  if (!broken?.broken_version) {
    failures.push(
      `${row.id}: the row held, but its broken version waits: ${broken?.name ?? "no broken version named"}${
        broken?.waiting_because ? ` · ${broken.waiting_because}` : ""
      }`,
    );
    return;
  }
  if (!row.child_entry || !row.the_joint_it_must_fail_at) {
    failures.push(`${row.id}: no child entry or joint named for its broken version.`);
    return;
  }
  const proved = await run_the_child_under_its_broken_version(row.child_entry, broken.broken_version);
  if (proved.kind !== "the_row_failed_by_its_own_expectation") {
    failures.push(
      `${row.id}: the broken version was not proved by the row's own words: ${words_of_what_one_broken_run_proved(proved)}`,
    );
    return;
  }
  if (!proved.words_it_failed_with.startsWith(row.the_joint_it_must_fail_at)) {
    failures.push(
      `${row.id}: the broken version failed the row at another joint: expected ${JSON.stringify(row.the_joint_it_must_fail_at)}, got ${JSON.stringify(proved.words_it_failed_with)}`,
    );
    return;
  }
  console.log(`[one broken version] ${row.id}: the row failed by its own words: ${proved.words_it_failed_with}`);
  console.log(`PASS ${row.id}: the row held, and its broken version failed.`);
}

async function main(): Promise<void> {
  const rows: OneRowOfThisGate[] = [
    {
      id: "MK15",
      run_the_row: async () => {
        const rows = await run_a_sample("branch_taken_sample", MK15_SAMPLE_SOURCE, (module) =>
          module.use(),
        );
        assert_the_branch_taken_way(rows);
      },
      broken_version: broken_versions_of_the_branch_taken_row[0]!,
      child_entry: "tests/gate/mk15_the_branch_taken.ts",
      the_joint_it_must_fail_at: "The way:",
    },
    {
      id: "MK16",
      run_the_row: async () => {
        const rows = await run_a_sample("conditional_value_sample", MK16_SAMPLE_SOURCE, (module) =>
          module.use(),
        );
        assert_the_conditional_value(rows);
      },
      broken_version: broken_versions_of_the_conditional_value_row[0]!,
      child_entry: "tests/gate/mk16_the_conditional_value.ts",
      the_joint_it_must_fail_at: "The branch line:",
    },
    {
      id: "MK17",
      run_the_row: async () => {
        const rows = await run_a_sample("default_argument_sample", MK17_SAMPLE_SOURCE, (module) =>
          module.use(),
        );
        assert_the_default_argument_is_logged(rows, places_of_the_sample());
      },
      broken_version: broken_versions_of_the_default_argument_row[0]!,
      child_entry: "tests/gate/mk17_the_default_argument.ts",
      the_joint_it_must_fail_at: "The default:",
    },
    {
      id: "MK18",
      run_the_row: async () => {
        const rows = await run_a_sample("loop_left_by_break_sample", MK18_SAMPLE_SOURCE, (module) =>
          module.use(),
        );
        assert_the_loop_left_by_break(rows);
      },
      broken_version: broken_versions_of_the_loop_left_by_break_row[0]!,
      child_entry: "tests/gate/mk18_the_loop_left_by_break.ts",
      the_joint_it_must_fail_at: "The reason:",
    },
    {
      id: "MK19",
      run_the_row: async () => {
        const rows = await run_a_sample("failed_wait_sample", MK19_SAMPLE_SOURCE, (module) =>
          module.use(),
        );
        assert_the_failed_wait_is_logged(rows);
      },
      broken_version: broken_versions_of_the_failed_wait_row[0]!,
      child_entry: "tests/gate/mk19_the_failed_wait.ts",
      the_joint_it_must_fail_at: "The failure:",
    },
    {
      id: "MK20",
      run_the_row: async () => {
        const rows = await run_a_sample("generator_closed_early_sample", MK20_SAMPLE_SOURCE, (module) =>
          module.use(),
        );
        assert_the_yields_and_the_early_closing(rows);
      },
      broken_version: broken_versions_of_the_yield_row[0]!,
      child_entry: "tests/gate/mk20_the_generator_closed_early.ts",
      the_joint_it_must_fail_at: "The closing:",
    },
    {
      id: "MK21",
      run_the_row: async () => {
        const rows = await run_a_sample("same_error_sample", MK21_SAMPLE_SOURCE, (module) =>
          module.use(1),
        );
        assert_the_same_error_thrown_and_caught(rows, places_of_the_sample());
      },
      broken_version: broken_versions_of_the_error_thrown_and_caught_row[0]!,
      child_entry: "tests/gate/mk21_the_same_error_thrown_and_caught.ts",
      the_joint_it_must_fail_at: "The catch:",
    },
    {
      id: "MK22",
      run_the_row: async () => {
        const rows = await run_a_sample("finally_after_return_sample", MK22_SAMPLE_SOURCE, (module) =>
          module.use(),
        );
        assert_the_finally_ran_after_a_return(rows);
      },
      broken_version: broken_versions_of_the_finally_row[0]!,
      child_entry: "tests/gate/mk22_the_finally_after_a_return.ts",
      the_joint_it_must_fail_at: "What it ran after:",
    },
    {
      id: "MK26",
      run_the_row: async () => {
        const { rows, places } = await run_the_price_of_sample_and_read_the_rows();
        assert_the_levels_of_a_call_inside_itself(rows, places);
      },
      child_entry: "tests/gate/mk26_price_of_inside_itself.ts",
      broken_version: broken_versions_of_the_levels_row[0]!,
      the_joint_it_must_fail_at: "The level:",
    },
    {
      id: "T5",
      run_the_row: async () => {
        const { rows, places } = await run_the_loop_sample_and_read_the_rows();
        assert_the_loop_stopped_at_the_cap(rows, places);
      },
      broken_version: broken_versions_of_the_loop_cap_row[0]!,
      child_entry: "tests/gate/limit_rows.ts",
      the_joint_it_must_fail_at: "The rounds:",
    },
    {
      id: "T6",
      run_the_row: async () => {
        const rows = await run_the_callback_sample_and_read_the_rows();
        assert_the_callbacks_stopped_at_the_cap(rows);
      },
      broken_version: broken_versions_of_the_callback_cap_row[0]!,
      child_entry: "tests/gate/limit_rows.ts",
      the_joint_it_must_fail_at: "The callbacks:",
    },
  ];
  for (const row of rows) {
    await run_one_row(row);
  }
  if (failures.length > 0) {
    console.error("workbench-gate (decisions, loops, waits and errors rows):");
    for (const words of failures) {
      console.error(`  - ${words}`);
    }
    process.exit(1);
  }
  console.log(
    "workbench-gate (decisions, loops, waits and errors rows): every row held and every broken version failed - ok",
  );
}

await main();
