/**
 * T21 of piece 10.8 (low_level_spec.md:1418), run by Node because the build step is a child
 * process the Workers test pool cannot start.
 *
 * The row drives the real compile pipeline entry three times on a made-up consumer, as
 * Wrangler drives it: `WRANGLER_COMMAND=deploy` with `WORKBENCH_STAGE` unset, `simulation` and
 * `beta`. It reads which sources the build used from the consumer's own
 * `.workbench-instrumented` folder and the exit code:
 *  - no stage: no copy used;
 *  - simulation: the copy used;
 *  - beta: the copy's entry file is removed and the build fails (T21, DL31).
 *
 * Each broken version it names runs alone, in a fresh child: one named piece of the product
 * text is replaced in memory for that run only. It is proved only when the row fails by its own
 * words at the joint it names, and never counted when the row is already red at that joint or
 * an earlier one.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  assert_the_stage_row,
  broken_versions_of_the_stage_row,
  joints_of_the_stage_row_in_order,
  make_the_made_up_consumer_folder,
  TheRowsOwnCheckFailure,
} from "../tests/gate/stage_builds_use_the_right_sources";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  WORDS_PRINTED_WHEN_THE_REPLACED_CODE_RAN,
  type OneBrokenVersionInMemory,
} from "../tests/gate/one_broken_version_in_memory";

const workbenchRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHILD_THAT_RUNS_THE_BUILD_STEP = path.join(
  workbenchRoot,
  "tests/gate/stage_builds_use_the_right_sources_child.ts",
);
const PER_RUN_LIMIT_IN_MILLISECONDS = 2 * 60 * 1000;

function run_the_build_step_in_a_child(options: {
  consumer_root_absolute: string;
  stage: "unset" | "simulation" | "beta";
  broken_version: OneBrokenVersionInMemory | undefined;
}): { exit_code: number | null; output: string } {
  const child_environment: NodeJS.ProcessEnv = { ...process.env };
  delete child_environment.WORKBENCH_STAGE;
  delete child_environment[ENV_NAME_OF_THE_ONE_BROKEN_VERSION];
  child_environment.WRANGLER_COMMAND = "deploy";
  if (options.stage !== "unset") {
    child_environment.WORKBENCH_STAGE = options.stage;
  }
  if (options.broken_version) {
    child_environment[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] = JSON.stringify(
      options.broken_version,
    );
  }
  const run = spawnSync(
    process.execPath,
    ["--import", "tsx", CHILD_THAT_RUNS_THE_BUILD_STEP, options.consumer_root_absolute],
    {
      cwd: workbenchRoot,
      env: child_environment,
      encoding: "utf8",
      timeout: PER_RUN_LIMIT_IN_MILLISECONDS,
      killSignal: "SIGKILL",
    },
  );
  const stopped_by_its_limit =
    run.error !== undefined && (run.error as NodeJS.ErrnoException).code === "ETIMEDOUT"
      ? `\nthe run was stopped by its time limit of ${PER_RUN_LIMIT_IN_MILLISECONDS} ms`
      : "";
  return {
    exit_code: run.status,
    output: `${run.stdout ?? ""}${run.stderr ?? ""}${stopped_by_its_limit}`,
  };
}

type OnePassOfTheRow = {
  failure: unknown;
  /** Every child run's output, in the order the row ran them. */
  outputs: string[];
};

function run_one_pass_of_the_row(options: {
  consumer_root_absolute: string;
  broken_version: OneBrokenVersionInMemory | undefined;
}): OnePassOfTheRow {
  const outputs: string[] = [];
  try {
    assert_the_stage_row({
      consumer_root_absolute: options.consumer_root_absolute,
      run_the_build_step: (stage) => {
        const one_run = run_the_build_step_in_a_child({
          consumer_root_absolute: options.consumer_root_absolute,
          stage,
          broken_version: options.broken_version,
        });
        outputs.push(`--- ${stage} ---\n${one_run.output}`);
        return one_run;
      },
    });
    return { failure: undefined, outputs };
  } catch (error) {
    return { failure: error, outputs };
  }
}

/** The joint a row's own failure names first, or -1 when its words match no joint. */
function joint_index_of(words: string): number {
  return joints_of_the_stage_row_in_order.findIndex((joint) => words.startsWith(joint));
}

function raw_words_of(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

const made_up_consumer = make_the_made_up_consumer_folder();
const failures: string[] = [];
let proved = 0;
let waiting = 0;
let red = 0;

try {
  const the_row_as_it_is = run_one_pass_of_the_row({
    consumer_root_absolute: made_up_consumer,
    broken_version: undefined,
  });
  let joint_where_the_row_is_red_today = joints_of_the_stage_row_in_order.length;
  if (the_row_as_it_is.failure) {
    if (!(the_row_as_it_is.failure instanceof TheRowsOwnCheckFailure)) {
      failures.push(`T21 as it is: ${raw_words_of(the_row_as_it_is.failure)}`);
      joint_where_the_row_is_red_today = -1;
    } else {
      red += 1;
      joint_where_the_row_is_red_today = joint_index_of(the_row_as_it_is.failure.message);
      console.log(`RED T21 · as it is · ${the_row_as_it_is.failure.message}`);
      if (joint_where_the_row_is_red_today === -1) {
        failures.push(
          `T21 as it is: its words match no joint in ${JSON.stringify(joints_of_the_stage_row_in_order)}: ${the_row_as_it_is.failure.message}`,
        );
      }
    }
  } else {
    console.log("PASS T21 · as it is");
  }

  for (const broken of broken_versions_of_the_stage_row) {
    const the_joint = joint_index_of(broken.the_words_the_row_fails_with);
    if (the_joint === -1) {
      failures.push(
        `T21 · ${broken.name}: its joint ${JSON.stringify(broken.the_words_the_row_fails_with)} matches no joint in ${JSON.stringify(joints_of_the_stage_row_in_order)}`,
      );
      continue;
    }
    if (!broken.broken_version) {
      waiting += 1;
      console.log(`WAITING T21 · ${broken.name} · ${broken.waiting_because ?? ""}`);
      continue;
    }
    if (the_joint >= joint_where_the_row_is_red_today) {
      waiting += 1;
      console.log(
        `WAITING T21 · ${broken.name} · the row already fails today at ${joints_of_the_stage_row_in_order[joint_where_the_row_is_red_today] ?? "its end"}, so this broken version cannot be told apart from it`,
      );
      continue;
    }
    fs.rmSync(path.join(made_up_consumer, ".workbench-instrumented"), {
      recursive: true,
      force: true,
    });
    const the_broken_run = run_one_pass_of_the_row({
      consumer_root_absolute: made_up_consumer,
      broken_version: broken.broken_version,
    });
    if (!the_broken_run.failure) {
      failures.push(`T21 · ${broken.name}: the broken version passed, so it proves nothing`);
      continue;
    }
    if (!(the_broken_run.failure instanceof TheRowsOwnCheckFailure)) {
      failures.push(`T21 · ${broken.name}: ${raw_words_of(the_broken_run.failure)}`);
      continue;
    }
    if (!the_broken_run.outputs.join("\n").includes(WORDS_PRINTED_WHEN_THE_REPLACED_CODE_RAN)) {
      failures.push(
        `T21 · ${broken.name}: the replaced code never ran, so the fault proves nothing: ${the_broken_run.failure.message}`,
      );
      continue;
    }
    const joint_where_the_broken_run_failed = joint_index_of(the_broken_run.failure.message);
    if (joint_where_the_broken_run_failed !== the_joint) {
      failures.push(
        `T21 · ${broken.name}: expected the row to fail at ${JSON.stringify(broken.the_words_the_row_fails_with)}, got ${JSON.stringify(the_broken_run.failure.message)}`,
      );
      continue;
    }
    proved += 1;
    console.log(`PASS T21 · ${broken.name} · ${the_broken_run.failure.message}`);
  }
} finally {
  fs.rmSync(made_up_consumer, { recursive: true, force: true });
}

console.log(
  `\nT21: ${proved} broken version(s) proved, ${waiting} waiting, ${red} red today, ${failures.length} failed.`,
);
for (const words of failures) {
  console.error(`  - ${words}`);
}
if (failures.length > 0 || waiting > 0 || red > 0) {
  process.exit(1);
}
console.log("T21 is green and every broken version it names is proved.");
