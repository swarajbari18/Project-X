/**
 * GT3: the helper that makes one broken version in memory is proved by its own check, in both
 * ways a gate row loads the product: the Workers test pool (a Durable Object included) and
 * plain tsx.
 *
 * Each case runs one fixture row and then reads what the run proved through the helper's own
 * classifier. A case passes only when the classifier says exactly what the case is for:
 * - a preparation error (a busy port, a TypeError, a failed preparation) is the gate's own raw
 *   failure, never the row's expectation;
 * - a text that occurs 0 times or twice is never replaced;
 * - a named file that is never loaded, and replaced code that never ran, are both errors;
 * - a row whose own expectation fails is the proof, and its words are printed.
 */
import { createHash } from "node:crypto";
import net from "node:net";
import fs from "node:fs";
import path from "node:path";

import {
  decide_what_one_broken_run_proved,
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  type OneBrokenVersionInMemory,
  type WhatOneBrokenRunProved,
  words_of_what_one_broken_run_proved,
} from "../tests/gate/one_broken_version_in_memory";
import {
  processes_of_one_run_still_alive,
  run_one_child_in_its_own_process_group,
} from "../tests/gate/load_one_broken_version_in_memory";

const WORKBENCH_FOLDER = path.resolve(import.meta.dirname, "..");
const POOL_ROW = "tests/gate/helper_check_rows/row_under_the_workers_pool.spec.ts";
const TSX_ROW = "tests/gate/helper_check_rows/row_with_plain_tsx.ts";
const POOL_CONFIG = "tests/gate/vitest_for_rows_with_one_broken_version.config.ts";
const BUSY_PORT = 18787;

type HelperCheckCase = {
  name: string;
  way: "plain_tsx" | "workers_test_pool";
  helper_case: string;
  broken_version: OneBrokenVersionInMemory | null;
  expected_kind: WhatOneBrokenRunProved["kind"];
  expected_text_in_the_words?: string;
  expected_text_in_the_raw_output?: string;
  hold_the_busy_port?: boolean;
  /** The row hangs on purpose here, so the run is stopped by its own limit. */
  limit_in_milliseconds?: number;
};

const THE_DEDUPE_FILE = "workbench_program/dedupe_watch_line_fragments_after_display_shift.ts";
const THE_DEDUPE_PIECE = "already.has(key)";
const THE_NEVER_LOADED_FILE = "dev_log_machinery/dev_log_transformer/write_instrumented_source_tree.ts";
const THE_NEVER_LOADED_PIECE =
  'return written === "." || written === ".." || written.startsWith("./") || written.startsWith("../");';

function the_expression_fault(): OneBrokenVersionInMemory {
  return { file: THE_DEDUPE_FILE, text: THE_DEDUPE_PIECE, by: "false", piece: "expression" };
}

/** Runs, but means the same thing: the row must still pass, and the helper must say so. */
function the_harmless_expression_fault(): OneBrokenVersionInMemory {
  return { file: THE_DEDUPE_FILE, text: THE_DEDUPE_PIECE, by: `(${THE_DEDUPE_PIECE})`, piece: "expression" };
}

/** Every process of any run that outlived it, for the closing ps proof line. */
const survivors_of_any_run: string[] = [];

const cases: HelperCheckCase[] = [
  {
    name: "a row that passes without a broken version",
    way: "workers_test_pool",
    helper_case: "the_row_passes_without_the_broken_version",
    broken_version: null,
    expected_kind: "the_row_passed_without_a_broken_version",
  },
  {
    name: "a row whose own expectation fails under its broken version (pool)",
    way: "workers_test_pool",
    helper_case: "the_row_fails_by_its_own_expectation",
    broken_version: the_expression_fault(),
    expected_kind: "the_row_failed_by_its_own_expectation",
    expected_text_in_the_words: "A line the page already holds must be dropped",
  },
  {
    name: "code inside a Durable Object runs under its broken version (pool)",
    way: "workers_test_pool",
    helper_case: "the_code_inside_a_durable_object_ran_with_its_broken_version",
    broken_version: {
      file: "run_store/read_tier_1_lines_after_display_number.ts",
      text: 'read_fault_for_the_gate_row === "return_no_pieces"',
      by: "true",
      piece: "expression",
    },
    expected_kind: "the_row_failed_by_its_own_expectation",
    expected_text_in_the_words: "The run store must answer the pieces of the value the page asked for",
  },
  {
    name: "a TypeError in preparation (pool)",
    way: "workers_test_pool",
    helper_case: "a_type_error_in_preparation",
    broken_version: null,
    expected_kind: "the_gate_failed_with_its_own_raw_message",
    expected_text_in_the_raw_output: "TypeError: the preparation read a field of nothing",
  },
  {
    name: "a failed preparation (pool)",
    way: "workers_test_pool",
    helper_case: "a_failed_preparation",
    broken_version: null,
    expected_kind: "the_gate_failed_with_its_own_raw_message",
    expected_text_in_the_raw_output: "the preparation could not open its store",
  },
  {
    name: "a preparation failure after the replaced code ran (pool)",
    way: "workers_test_pool",
    helper_case: "a_preparation_failure_after_the_replaced_code_ran",
    broken_version: the_expression_fault(),
    expected_kind: "the_gate_failed_with_its_own_raw_message",
    expected_text_in_the_raw_output: "TypeError: the preparation failed after the replaced code ran",
  },
  {
    name: "a TypeError inside the row's own expectation, broken version active (pool)",
    way: "workers_test_pool",
    helper_case: "a_type_error_inside_the_expectation",
    broken_version: the_expression_fault(),
    expected_kind: "the_gate_failed_with_its_own_raw_message",
    expected_text_in_the_raw_output: "TypeError: the expectation read a field of nothing",
  },
  {
    name: "a text that occurs 0 times (pool)",
    way: "workers_test_pool",
    helper_case: "the_row_passes_without_the_broken_version",
    broken_version: { file: THE_DEDUPE_FILE, text: "no such text in this file", by: "false", piece: "expression" },
    expected_kind: "the_broken_version_was_never_made",
    expected_text_in_the_raw_output: "occurs 0 times",
  },
  {
    name: "a text that occurs twice (pool)",
    way: "workers_test_pool",
    helper_case: "the_row_passes_without_the_broken_version",
    broken_version: {
      file: "dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts",
      text: "remove_the_copy_entry_file();",
      by: "0;",
      piece: "statement",
    },
    expected_kind: "the_broken_version_was_never_made",
    expected_text_in_the_raw_output: "occurs 2 times",
  },
  {
    name: "a file that is never loaded (pool)",
    way: "workers_test_pool",
    helper_case: "the_named_file_was_never_loaded",
    broken_version: {
      file: THE_NEVER_LOADED_FILE,
      text: THE_NEVER_LOADED_PIECE,
      by: "return false;",
      piece: "expression",
    },
    expected_kind: "the_named_file_was_never_loaded",
  },
  {
    name: "replaced code that never ran (pool)",
    way: "workers_test_pool",
    helper_case: "the_replaced_code_never_ran",
    broken_version: the_expression_fault(),
    expected_kind: "the_replaced_code_never_ran",
  },
  {
    name: "a broken version runs and the row still passes (pool)",
    way: "workers_test_pool",
    helper_case: "the_row_passes_under_its_broken_version",
    broken_version: the_harmless_expression_fault(),
    expected_kind: "the_broken_version_did_not_fail_the_row",
  },
  {
    name: "a run stopped by its time limit leaves no process of its group (pool)",
    way: "workers_test_pool",
    helper_case: "a_run_stopped_by_its_time_limit",
    broken_version: null,
    expected_kind: "the_gate_failed_with_its_own_raw_message",
    expected_text_in_the_raw_output: "the run was stopped by its time limit",
    limit_in_milliseconds: 20 * 1000,
  },
  {
    name: "a row that passes without a broken version",
    way: "plain_tsx",
    helper_case: "the_row_passes_without_the_broken_version",
    broken_version: null,
    expected_kind: "the_row_passed_without_a_broken_version",
  },
  {
    name: "a row whose own expectation fails under its broken version (tsx)",
    way: "plain_tsx",
    helper_case: "the_row_fails_by_its_own_expectation",
    broken_version: the_expression_fault(),
    expected_kind: "the_row_failed_by_its_own_expectation",
    expected_text_in_the_words: "A line the page already holds must be dropped",
  },
  {
    name: "a TypeError in preparation (tsx)",
    way: "plain_tsx",
    helper_case: "a_type_error_in_preparation",
    broken_version: null,
    expected_kind: "the_gate_failed_with_its_own_raw_message",
    expected_text_in_the_raw_output: "TypeError: the preparation read a field of nothing",
  },
  {
    name: "a failed preparation (tsx)",
    way: "plain_tsx",
    helper_case: "a_failed_preparation",
    broken_version: null,
    expected_kind: "the_gate_failed_with_its_own_raw_message",
    expected_text_in_the_raw_output: "the preparation could not open its store",
  },
  {
    name: "a busy port (tsx)",
    way: "plain_tsx",
    helper_case: "a_busy_port",
    broken_version: null,
    expected_kind: "the_gate_failed_with_its_own_raw_message",
    expected_text_in_the_raw_output: "EADDRINUSE",
    hold_the_busy_port: true,
  },
  {
    name: "a preparation failure after the replaced code ran (tsx)",
    way: "plain_tsx",
    helper_case: "a_preparation_failure_after_the_replaced_code_ran",
    broken_version: the_expression_fault(),
    expected_kind: "the_gate_failed_with_its_own_raw_message",
    expected_text_in_the_raw_output: "TypeError: the preparation failed after the replaced code ran",
  },
  {
    name: "a TypeError inside the row's own expectation, broken version active (tsx)",
    way: "plain_tsx",
    helper_case: "a_type_error_inside_the_expectation",
    broken_version: the_expression_fault(),
    expected_kind: "the_gate_failed_with_its_own_raw_message",
    expected_text_in_the_raw_output: "TypeError: the expectation read a field of nothing",
  },
  {
    name: "a text that occurs 0 times (tsx)",
    way: "plain_tsx",
    helper_case: "the_row_passes_without_the_broken_version",
    broken_version: { file: THE_DEDUPE_FILE, text: "no such text in this file", by: "false", piece: "expression" },
    expected_kind: "the_broken_version_was_never_made",
    expected_text_in_the_raw_output: "occurs 0 times",
  },
  {
    name: "a text that occurs twice (tsx)",
    way: "plain_tsx",
    helper_case: "the_row_passes_without_the_broken_version",
    broken_version: {
      file: "dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts",
      text: "remove_the_copy_entry_file();",
      by: "0;",
      piece: "statement",
    },
    expected_kind: "the_broken_version_was_never_made",
    expected_text_in_the_raw_output: "occurs 2 times",
  },
  {
    name: "a file that is never loaded (tsx)",
    way: "plain_tsx",
    helper_case: "the_named_file_was_never_loaded",
    broken_version: {
      file: THE_NEVER_LOADED_FILE,
      text: THE_NEVER_LOADED_PIECE,
      by: "return false;",
      piece: "expression",
    },
    expected_kind: "the_named_file_was_never_loaded",
  },
  {
    name: "replaced code that never ran (tsx)",
    way: "plain_tsx",
    helper_case: "the_replaced_code_never_ran",
    broken_version: the_expression_fault(),
    expected_kind: "the_replaced_code_never_ran",
  },
  {
    name: "a broken version runs and the row still passes (tsx)",
    way: "plain_tsx",
    helper_case: "the_row_passes_under_its_broken_version",
    broken_version: the_harmless_expression_fault(),
    expected_kind: "the_broken_version_did_not_fail_the_row",
  },
  {
    name: "a run stopped by its time limit leaves no process of its group (tsx)",
    way: "plain_tsx",
    helper_case: "a_run_stopped_by_its_time_limit",
    broken_version: null,
    expected_kind: "the_gate_failed_with_its_own_raw_message",
    expected_text_in_the_raw_output: "the run was stopped by its time limit",
    limit_in_milliseconds: 6 * 1000,
  },
];

/**
 * Every file a case of this check loads: the product files whose text is replaced, the two
 * fixture rows and the pool config. These are the files a run could write to, so these are the
 * ones hashed. Hashing every file under workbench would fail on another agent's edit in a
 * shared folder, which is not a write by one of these runs.
 */
function files_this_check_loads(): string[] {
  const named = new Set<string>([POOL_ROW, TSX_ROW, POOL_CONFIG]);
  for (const check of cases) {
    if (check.broken_version) {
      named.add(check.broken_version.file);
    }
  }
  return [...named].sort();
}

async function hash_of_the_files_this_check_loads(): Promise<string> {
  const hash = createHash("sha256");
  for (const file of files_this_check_loads()) {
    hash.update(file);
    hash.update(fs.readFileSync(path.join(WORKBENCH_FOLDER, file)));
  }
  return hash.digest("hex");
}

async function hold_the_busy_port(): Promise<{ release: () => Promise<void> }> {
  const server = net.createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(BUSY_PORT, "127.0.0.1", resolve);
  });
  return {
    release: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

async function run_one_case(check: HelperCheckCase): Promise<WhatOneBrokenRunProved> {
  const child_environment: NodeJS.ProcessEnv = { ...process.env };
  delete child_environment[ENV_NAME_OF_THE_ONE_BROKEN_VERSION];
  child_environment.WB_BROKEN_VERSION_HELPER_CHECK_CASE = check.helper_case;
  if (check.broken_version) {
    child_environment[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] = JSON.stringify(check.broken_version);
  }
  if (check.hold_the_busy_port) {
    child_environment.WB_HELPER_CHECK_BUSY_PORT = String(BUSY_PORT);
  }
  const command =
    check.way === "workers_test_pool"
      ? { program: "npx", arguments_: ["vitest", "run", "--config", POOL_CONFIG, POOL_ROW] }
      : { program: "npx", arguments_: ["tsx", TSX_ROW] };
  const result = await run_one_child_in_its_own_process_group({
    program: command.program,
    arguments_: command.arguments_,
    cwd: WORKBENCH_FOLDER,
    environment: child_environment,
    limit_in_milliseconds: check.limit_in_milliseconds ?? 4 * 60 * 1000,
  });
  // Read even when the run was stopped by its limit: that is exactly the run whose children
  // (npx's workerd, node) could outlive it, so the proof must be made there too.
  const survivors = await processes_of_one_run_still_alive(result.process_group_id);
  survivors_of_any_run.push(...survivors);
  const stopped = result.whether_stopped_by_its_time_limit ? "\nthe run was stopped by its time limit" : "";
  if (survivors.length > 0) {
    return {
      kind: "the_gate_failed_with_its_own_raw_message",
      raw_output: `${result.output}${stopped}\na process of this run survives:\n${survivors.join("\n")}`,
    };
  }
  if (result.whether_stopped_by_its_time_limit) {
    return {
      kind: "the_gate_failed_with_its_own_raw_message",
      raw_output: `${result.output}${stopped}`,
    };
  }
  return decide_what_one_broken_run_proved({
    exit_code: result.exit_code,
    output: result.output,
    whether_a_broken_version_was_asked_for: check.broken_version !== null,
  });
}

const hash_before = await hash_of_the_files_this_check_loads();
let failures = 0;
for (const check of cases) {
  const held = check.hold_the_busy_port ? await hold_the_busy_port() : null;
  let proved: WhatOneBrokenRunProved;
  try {
    proved = await run_one_case(check);
  } finally {
    await held?.release();
  }
  let why_it_did_not_match = "";
  if (proved.kind !== check.expected_kind) {
    why_it_did_not_match = `expected ${check.expected_kind}, got ${proved.kind}`;
  } else if (check.expected_text_in_the_words && proved.kind === "the_row_failed_by_its_own_expectation" && !proved.words_it_failed_with.includes(check.expected_text_in_the_words)) {
    why_it_did_not_match = `the words did not hold ${JSON.stringify(check.expected_text_in_the_words)}`;
  } else if (check.expected_text_in_the_raw_output && "raw_output" in proved && !proved.raw_output.includes(check.expected_text_in_the_raw_output)) {
    why_it_did_not_match = `the raw output did not hold ${JSON.stringify(check.expected_text_in_the_raw_output)}`;
  }
  const passed = why_it_did_not_match === "";
  if (!passed) {
    failures += 1;
  }
  const shown = proved.kind === "the_row_failed_by_its_own_expectation" ? proved.words_it_failed_with : words_of_what_one_broken_run_proved(proved);
  console.log(`${passed ? "PASS" : "FAIL"} ${check.way} · ${check.name} · ${shown}`);
  if (!passed) {
    console.log(`  ${why_it_did_not_match}`);
    if ("raw_output" in proved) {
      console.log(
        proved.raw_output
          .split("\n")
          .filter((line) => line.trim())
          .slice(-25)
          .join("\n"),
      );
    }
  }
}

const hash_after = await hash_of_the_files_this_check_loads();
if (hash_before !== hash_after) {
  failures += 1;
  console.log("FAIL every file this check loads has the same hash after the runs");
}
// Every run's own process group was read when it ended; this line repeats what was found.
console.log(
  survivors_of_any_run.length > 0
    ? `FAIL a process of a run survives: ${survivors_of_any_run.join(" | ")}`
    : "PASS no process of any run survives (ps)",
);
if (survivors_of_any_run.length > 0) {
  failures += 1;
}
if (failures > 0) {
  console.error(`\n${failures} broken-version helper check(s) failed.`);
  process.exit(1);
}
console.log(`\nAll ${cases.length} broken-version helper checks passed, both ways of loading.`);
