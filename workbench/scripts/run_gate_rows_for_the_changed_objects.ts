/**
 * The gate rows for the changed objects of piece 10.5: MK6, MK7, MK8 and MK9 of the law
 * (low_level_spec.md:1375-1378). A sample source is marked by the real mark step, imported,
 * run inside a scratch recording, and its stored lines are read - and for MK9 the product's
 * own layout draws the box lines from those stored lines.
 *
 * A row that has its broken version runs it too, in a fresh process: one named piece of
 * product text is replaced in memory, and the row must fail by its own words at the joint the
 * broken version names. A row whose product text does not exist yet is red today with its own
 * words, and its broken version waits in `tests/gate/rows_that_have_a_broken_version.ts`.
 *
 * Rows: MK6, MK7, MK8, MK9 of the law.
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
import {
  assert_the_map_before_and_after,
  MK6_SAMPLE_SOURCE,
  the_broken_version_of_the_map_row,
} from "../tests/gate/mk6_the_map_before_and_after";
import {
  assert_the_constructor_through_create,
  MK7_SAMPLE_SOURCE,
  the_broken_version_of_the_constructor_through_create_row,
} from "../tests/gate/mk7_constructor_through_create";
import {
  assert_the_constructor_chain,
  MK8_SAMPLE_SOURCE,
  the_broken_version_of_the_constructor_chain_row,
} from "../tests/gate/mk8_constructor_chain";
import {
  assert_two_objects_two_numbers,
  run_the_sample_and_read_the_rows_and_the_drawn_lines,
  the_broken_version_of_the_two_objects_row,
} from "../tests/gate/mk9_two_objects_two_numbers";
import {
  load_sample_unwatched_and_watched,
  run_inside_a_scratch_recording,
} from "./laptop_live_check/support_for_offline_checks_that_run_instrumented_samples";

const workbenchRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

type StoredRow = {
  number: number;
  moment: string;
  call: string;
  called_by: string;
  data: Record<string, unknown>;
};

const failures: string[] = [];

function the_raw_words_of(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/**
 * Runs one row as it is, then its broken version in a fresh process: one named piece of
 * product text replaced in memory, before the product loads. The broken version must fail the
 * row by the row's own words at the joint it names; anything else (a crash, a missing
 * replacement, another joint) fails the gate and is never counted as proof.
 */
async function row_with_its_broken_version(
  id: string,
  child_entry: string,
  run_the_row: () => Promise<void>,
  broken_version: OneBrokenVersionInMemory,
  the_joint_it_must_fail_at: string,
): Promise<void> {
  try {
    await run_the_row();
  } catch (error) {
    failures.push(`${id}: ${the_raw_words_of(error)}`);
    return;
  }
  const proved = await run_the_child_under_its_broken_version(child_entry, broken_version);
  if (proved.kind !== "the_row_failed_by_its_own_expectation") {
    failures.push(
      `${id}: the broken version was not proved by the row's own words: ${words_of_what_one_broken_run_proved(proved)}`,
    );
    return;
  }
  if (!proved.words_it_failed_with.startsWith(the_joint_it_must_fail_at)) {
    failures.push(
      `${id}: the broken version failed the row at another joint: expected ${JSON.stringify(the_joint_it_must_fail_at)}, got ${JSON.stringify(proved.words_it_failed_with)}`,
    );
    return;
  }
  console.log(`[one broken version] ${id}: the row failed by its own words: ${proved.words_it_failed_with}`);
  console.log(`PASS ${id}: the row held, and its broken version failed.`);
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

async function run_a_sample(
  sample_name: string,
  source: string,
  work: (module: Record<string, any>) => Promise<void> | void,
): Promise<StoredRow[]> {
  const sample = await load_sample_unwatched_and_watched(sample_name, source);
  const { rows } = await run_inside_a_scratch_recording(() =>
    work(sample.watched as Record<string, any>),
  );
  return rows;
}

async function main(): Promise<void> {
  await row_with_its_broken_version(
    "MK6",
    "tests/gate/mk6_the_map_before_and_after.ts",
    async () => {
      const rows = await run_a_sample("map_before_and_after_sample", MK6_SAMPLE_SOURCE, (module) => {
        module.use();
      });
      assert_the_map_before_and_after(rows);
    },
    the_broken_version_of_the_map_row,
    "The after:",
  );

  await row_with_its_broken_version(
    "MK7",
    "tests/gate/mk7_constructor_through_create.ts",
    async () => {
      const rows = await run_a_sample(
        "constructor_through_create_sample",
        MK7_SAMPLE_SOURCE,
        (module) => {
          module.use();
        },
      );
      assert_the_constructor_through_create(rows);
    },
    the_broken_version_of_the_constructor_through_create_row,
    "The check:",
  );

  await row_with_its_broken_version(
    "MK8",
    "tests/gate/mk8_constructor_chain.ts",
    async () => {
      const rows = await run_a_sample("constructor_chain_sample", MK8_SAMPLE_SOURCE, (module) => {
        module.use();
      });
      assert_the_constructor_chain(rows);
    },
    the_broken_version_of_the_constructor_chain_row,
    "The object:",
  );

  await row_with_its_broken_version(
    "MK9",
    "tests/gate/mk9_two_objects_two_numbers.ts",
    async () => {
      const { rows, drawn_moment_lines } = await run_the_sample_and_read_the_rows_and_the_drawn_lines();
      assert_two_objects_two_numbers(rows, drawn_moment_lines);
    },
    the_broken_version_of_the_two_objects_row,
    "The numbers:",
  );

  if (failures.length > 0) {
    console.error("workbench-gate (changed objects rows):");
    for (const words of failures) {
      console.error(`  - ${words}`);
    }
    process.exit(1);
  }
  console.log("workbench-gate (changed objects rows): every row held and every broken version failed - ok");
}

await main();
