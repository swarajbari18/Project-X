/**
 * GT3, for the gate rows that name broken versions: each row is run once as it is, then once
 * for each broken version, each alone, with one named piece of one product file's text replaced
 * in memory for that run only.
 *
 * A broken version is proved only when the row fails by its own expectation, with the words the
 * row expects, after the replacement was made, was loaded and really ran. A run that passes, or
 * fails some other way (a busy port, a missing file, a TypeError, a failed preparation), fails
 * this gate with its raw output.
 *
 * The script ends with 1 when any row is red, any broken version waits, or any broken version
 * was not proved: a waiting version or a red row is never a green gate.
 */
import path from "node:path";

import {
  decide_what_one_broken_run_proved,
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  escape_for_a_vitest_name_pattern,
  every_rows_own_failure_words,
  words_of_what_one_broken_run_proved,
} from "../tests/gate/one_broken_version_in_memory";
import { rows_that_have_a_broken_version } from "../tests/gate/rows_that_have_a_broken_version";
import {
  processes_of_one_run_still_alive,
  run_one_child_in_its_own_process_group,
} from "../tests/gate/load_one_broken_version_in_memory";

const WORKBENCH_FOLDER = path.resolve(import.meta.dirname, "..");
const POOL_CONFIG = "tests/gate/vitest_for_rows_with_one_broken_version.config.ts";
const PER_RUN_LIMIT_IN_MILLISECONDS = 5 * 60 * 1000;

async function run_the_spec(
  spec: string,
  broken_version_json: string | null,
  test_name_pattern: string | undefined,
): Promise<{
  exit_code: number | null;
  output: string;
  whether_stopped_by_its_time_limit: boolean;
  survivors_of_this_run: string[];
}> {
  const child_environment: NodeJS.ProcessEnv = { ...process.env };
  delete child_environment[ENV_NAME_OF_THE_ONE_BROKEN_VERSION];
  if (broken_version_json) {
    child_environment[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] = broken_version_json;
  }
  // One row of a spec file that holds several: only its own case runs under its fault, so the
  // other rows' cases never throw BROKEN VERSION DID NOT FAIL THE ROW for a fault not theirs.
  const arguments_ = ["vitest", "run", "--config", POOL_CONFIG, spec];
  if (test_name_pattern) {
    arguments_.push("-t", escape_for_a_vitest_name_pattern(test_name_pattern));
  }
  const run = await run_one_child_in_its_own_process_group({
    program: "npx",
    arguments_,
    cwd: WORKBENCH_FOLDER,
    environment: child_environment,
    limit_in_milliseconds: PER_RUN_LIMIT_IN_MILLISECONDS,
  });
  const survivors = await processes_of_one_run_still_alive(run.process_group_id);
  return { ...run, survivors_of_this_run: survivors };
}

/** Every failure line of a Vitest output, in the order printed, never only the last one. */
function the_rows_own_failure_words(output: string): string[] {
  return output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("Error: ") || line.startsWith("→ "));
}

/**
 * The joint a row fails at today: the first joint in the row's own order that any failure line
 * names, not the joint of the last error line, which in a spec with several cases may be a
 * later case's.
 */
function joint_where_the_row_fails_today(
  joints_in_order: readonly string[],
  failure_lines: readonly string[],
): number {
  return joints_in_order.findIndex((joint) =>
    failure_lines.some((line) => line.includes(joint)),
  );
}

let proved = 0;
let waiting = 0;
let red = 0;
let failures = 0;
for (const row of rows_that_have_a_broken_version) {
  const healthy = await run_the_spec(
    row.spec_relative_to_workbench,
    null,
    row.test_name_pattern,
  );
  const survivors_of_the_healthy_run = healthy.survivors_of_this_run;
  const healthy_is_green = healthy.exit_code === 0;
  const healthy_words = healthy_is_green ? [] : the_rows_own_failure_words(healthy.output);
  if (healthy_is_green) {
    console.log(`PASS ${row.row_id} · as it is`);
  } else {
    red += 1;
    console.log(
      `RED ${row.row_id} · as it is · ${healthy_words[healthy_words.length - 1] ?? "(no failure words in the output)"}`,
    );
  }
  if (healthy.whether_stopped_by_its_time_limit) {
    failures += 1;
    console.log(`FAIL ${row.row_id} · the run as it is was stopped by its time limit`);
  }
  if (survivors_of_the_healthy_run.length > 0) {
    failures += 1;
    console.log(
      `FAIL ${row.row_id} · a process of the run as it is survives: ${survivors_of_the_healthy_run.join(" | ")}`,
    );
  }
  const joint_where_the_row_is_red_today = healthy_is_green
    ? row.joints_in_order.length
    : joint_where_the_row_fails_today(row.joints_in_order, healthy_words);
  if (!healthy_is_green && joint_where_the_row_is_red_today === -1) {
    failures += 1;
    console.log(
      `FAIL ${row.row_id} · the failure words match no joint in ${JSON.stringify(row.joints_in_order)}: ${healthy_words.join(" | ")}`,
    );
  }
  for (const broken of row.broken_versions) {
    if (!broken.broken_version) {
      waiting += 1;
      console.log(`WAITING ${row.row_id} · ${broken.name} · ${broken.waiting_because ?? ""}`);
      continue;
    }
    // Paired by the same rule the proof uses: the declared words begin with the joint, so a
    // suffix the real failure carries ("Request 1:", "The later lines must be stored") matches.
    const joint_of_this_broken_version = row.joints_in_order.findIndex((joint) =>
      broken.the_words_the_row_fails_with.startsWith(joint),
    );
    if (joint_of_this_broken_version === -1) {
      failures += 1;
      console.log(
        `FAIL ${row.row_id} · ${broken.name} · its words ${JSON.stringify(broken.the_words_the_row_fails_with)} match no joint in ${JSON.stringify(row.joints_in_order)}`,
      );
      continue;
    }
    if (joint_of_this_broken_version >= joint_where_the_row_is_red_today) {
      waiting += 1;
      console.log(
        `WAITING ${row.row_id} · ${broken.name} · the row already fails today at ${row.joints_in_order[joint_where_the_row_is_red_today] ?? "its end"}, so this broken version cannot be told apart from it`,
      );
      continue;
    }
    const run = await run_the_spec(
      row.spec_relative_to_workbench,
      JSON.stringify(broken.broken_version),
      row.test_name_pattern,
    );
    const survivors_of_the_broken_run = run.survivors_of_this_run;
    const proved_run = decide_what_one_broken_run_proved({
      exit_code: run.exit_code,
      output: run.output,
      whether_a_broken_version_was_asked_for: true,
    });
    // The words of the case this broken version belongs to, found by its joint, never the
    // first or last error line of a spec that runs several cases.
    const own_failure_lines = every_rows_own_failure_words(run.output);
    const words_of_the_broken_versions_case = own_failure_lines.find((words) =>
      words.startsWith(broken.the_words_the_row_fails_with),
    );
    const words =
      proved_run.kind === "the_row_failed_by_its_own_expectation"
        ? words_of_the_broken_versions_case ?? proved_run.words_it_failed_with
        : "";
    const proved_the_row =
      proved_run.kind === "the_row_failed_by_its_own_expectation" &&
      words_of_the_broken_versions_case !== undefined;
    if (!proved_the_row) {
      failures += 1;
      console.log(`FAIL ${row.row_id} · ${broken.name}`);
      console.log(
        `  expected the row to fail with ${JSON.stringify(broken.the_words_the_row_fails_with)}; got ${words_of_what_one_broken_run_proved(proved_run)}`,
      );
      if ("raw_output" in proved_run) {
        console.log(
          proved_run.raw_output
            .split("\n")
            .filter((line) => line.trim())
            .slice(-25)
            .join("\n"),
        );
      }
    } else {
      proved += 1;
      console.log(`PASS ${row.row_id} · ${broken.name} · ${words}`);
    }
    if (run.whether_stopped_by_its_time_limit) {
      failures += 1;
      console.log(`FAIL ${row.row_id} · ${broken.name} · the run was stopped by its time limit`);
    }
    if (survivors_of_the_broken_run.length > 0) {
      failures += 1;
      console.log(
        `FAIL ${row.row_id} · ${broken.name} · a process of the run survives: ${survivors_of_the_broken_run.join(" | ")}`,
      );
    }
  }
}

console.log(
  `\nRows with a broken version: ${proved} proved, ${waiting} waiting, ${red} red, ${failures} failed.`,
);
if (failures > 0 || waiting > 0 || red > 0) {
  process.exit(1);
}
console.log("Every row is green and every broken version it names is proved.");
