/**
 * Runs the compile pipeline command (the same bin Wrangler runs) three times with the
 * temporary registrar copy as the working folder. The logged tree must hold the same number of
 * files after every run and must never contain a logged folder of its own.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import type { PrivateWorld } from "./start_the_private_programs_around_a_temporary_registrar_copy";
import type { LiveRowResult } from "./small_helpers_for_live_rows";

const NAME_OF_THE_LOGGED_FOLDER = ".workbench-instrumented";

function list_every_file_under(folder: string): string[] {
  if (!fs.existsSync(folder)) {
    return [];
  }
  const files: string[] = [];
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      files.push(...list_every_file_under(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

function list_every_folder_named_like_the_logged_folder_under(folder: string): string[] {
  const found: string[] = [];
  if (!fs.existsSync(folder)) {
    return found;
  }
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }
    const full = path.join(folder, entry.name);
    if (entry.name === NAME_OF_THE_LOGGED_FOLDER) {
      found.push(full);
    }
    found.push(...list_every_folder_named_like_the_logged_folder_under(full));
  }
  return found;
}

export async function run_row_running_the_compile_pipeline_three_times_keeps_the_same_file_count_and_makes_no_copy_inside_the_copy(
  world: PrivateWorld,
): Promise<LiveRowResult> {
  const copy_root = world.registrar_copy_root_absolute;
  const logged_tree = path.join(copy_root, NAME_OF_THE_LOGGED_FOLDER);
  const seen_lines: string[] = [];
  const counts: number[] = [];
  let every_run_exited_zero = true;
  for (let run_number = 1; run_number <= 3; run_number += 1) {
    const run = spawnSync("npx", ["run_workbench_compile_pipeline_before_wrangler"], {
      cwd: copy_root,
      env: { ...process.env, WRANGLER_COMMAND: "dev", NO_COLOR: "1" },
      encoding: "utf8",
    });
    const count = list_every_file_under(logged_tree).length;
    counts.push(count);
    const printed = `${run.stdout ?? ""}${run.stderr ?? ""}`.trim().split("\n").slice(-1)[0];
    seen_lines.push(`Run ${run_number}: exit ${run.status}, ${count} files in ${NAME_OF_THE_LOGGED_FOLDER}/, last printed line: ${printed}`);
    if (run.status !== 0) {
      every_run_exited_zero = false;
    }
  }
  const nested = list_every_folder_named_like_the_logged_folder_under(logged_tree);
  seen_lines.push(`Folders named ${NAME_OF_THE_LOGGED_FOLDER} inside the logged tree: ${nested.length === 0 ? "none" : nested.join(", ")}`);
  const passed =
    every_run_exited_zero && counts[0]! > 0 && counts.every((count) => count === counts[0]) && nested.length === 0;
  return {
    row_in_words: "Running the compile pipeline three times keeps the same file count and makes no copy inside the copy",
    passed,
    seen_lines,
  };
}
