import fs from "node:fs";
import path from "node:path";

export function make_one_folder_that_git_ignores_itself(folder_absolute: string): void {
  fs.mkdirSync(folder_absolute, { recursive: true });
  const ignore_file = path.join(folder_absolute, ".gitignore");
  if (!fs.existsSync(ignore_file)) {
    fs.writeFileSync(ignore_file, "*\n", "utf8");
  }
}

/**
 * Makes a new, uniquely named folder next to nothing else, leaves it in place when the
 * check ends, and never deletes an older one. Git ignores everything inside it.
 */
export function make_fresh_uniquely_named_folder_that_git_ignores_itself(
  parent_folder_absolute: string,
  name_start: string,
): string {
  const unique_part = `${new Date().toISOString().replace(/[-:.TZ]/g, "")}_${Math.random().toString(36).slice(2, 8)}`;
  const folder = path.join(parent_folder_absolute, `${name_start}_${unique_part}`);
  make_one_folder_that_git_ignores_itself(folder);
  return folder;
}
