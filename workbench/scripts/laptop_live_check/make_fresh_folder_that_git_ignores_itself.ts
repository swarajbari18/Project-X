import fs from "node:fs";
import path from "node:path";

import { remember_the_run_folder_of_this_process } from "./remove_or_keep_the_run_folders_when_the_run_ends";

export function make_one_folder_that_git_ignores_itself(folder_absolute: string): void {
  fs.mkdirSync(folder_absolute, { recursive: true });
  const ignore_file = path.join(folder_absolute, ".gitignore");
  if (!fs.existsSync(ignore_file)) {
    fs.writeFileSync(ignore_file, "*\n", "utf8");
  }
}

/**
 * Makes a new, uniquely named folder next to nothing else, and remembers it as a run folder:
 * the run that made it removes it when the run ends well, and keeps it after a failure, a time
 * limit or Ctrl+C. It never deletes an older one. Git ignores everything inside it.
 */
export function make_fresh_uniquely_named_folder_that_git_ignores_itself(
  parent_folder_absolute: string,
  name_start: string,
): string {
  const unique_part = `${new Date().toISOString().replace(/[-:.TZ]/g, "")}_${Math.random().toString(36).slice(2, 8)}`;
  const folder = path.join(parent_folder_absolute, `${name_start}_${unique_part}`);
  make_one_folder_that_git_ignores_itself(folder);
  remember_the_run_folder_of_this_process(folder);
  return folder;
}
