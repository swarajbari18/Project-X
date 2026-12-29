/**
 * The run folders this process made, and what happens to them when their run ends:
 *
 * - the run ended well: its folders are removed at once, so a later Ctrl+C cannot leave them;
 * - the run failed, was stopped (Ctrl+C) or hit a time limit: its folders stay, so a red run can
 *   still be read, and each one is named.
 *
 * Only folders this process made are ever touched: an older run's folder is never removed, and
 * the 971 folders of earlier runs in the repository root are none of this run's business.
 */
import fs from "node:fs";

const folders_made_by_runs_of_this_process = new Set<string>();

export function remember_the_run_folder_of_this_process(folder_absolute: string): void {
  folders_made_by_runs_of_this_process.add(folder_absolute);
}

/** The run folders remembered right now, so a caller can tell which ones one step made. */
export function the_run_folders_remembered_now(): Set<string> {
  return new Set(folders_made_by_runs_of_this_process);
}

/**
 * Ends one run whose folders are every remembered folder not in the mark: a start that failed
 * inside a row that still passed is part of that row, and goes with it.
 */
export function remove_or_keep_the_run_folders_made_since(options: {
  mark_before_the_run: Set<string>;
  whether_the_run_ended_well: boolean;
}): void {
  remove_or_keep_the_run_folders_when_the_run_ends({
    run_folders_absolute: [...folders_made_by_runs_of_this_process].filter(
      (folder_absolute) => !options.mark_before_the_run.has(folder_absolute),
    ),
    whether_the_run_ended_well: options.whether_the_run_ended_well,
  });
}

export function remove_or_keep_the_run_folders_when_the_run_ends(options: {
  run_folders_absolute: string[];
  whether_the_run_ended_well: boolean;
}): void {
  for (const folder_absolute of options.run_folders_absolute) {
    folders_made_by_runs_of_this_process.delete(folder_absolute);
    if (!fs.existsSync(folder_absolute)) {
      continue;
    }
    if (options.whether_the_run_ended_well) {
      fs.rmSync(folder_absolute, { recursive: true, force: true });
      console.log(`Run folder removed, because the run ended well: ${folder_absolute}`);
    } else {
      console.log(`Run folder kept, because the run did not end well: ${folder_absolute}`);
    }
  }
}

// A run that ends without its bookkeeping (a throw deep in a starter, a stop signal) still says
// where its folder is. Only a run that ended well removes its own.
process.on("exit", () => {
  for (const folder_absolute of folders_made_by_runs_of_this_process) {
    if (fs.existsSync(folder_absolute)) {
      console.log(`Run folder kept, because its run did not end well: ${folder_absolute}`);
    }
  }
});
