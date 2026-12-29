import fs from "node:fs";
import path from "node:path";

import type { WorkbenchTomlReadResult } from "./read_workbench_toml_for_watch_globs";

/**
 * What the compile step instruments: the consumer root, the `.ts` files it holds apart from the
 * ignores, whether instrumentation runs, and the part name every call of this program carries.
 * Built only by `create`, which checks its parts.
 */
export class ResolvedWatchPlan {
  private constructor(
    readonly consumer_root_absolute: string,
    readonly relative_ts_paths_sorted: string[],
    readonly whether_instrumentation_runs: boolean,
    readonly component_name: string,
  ) {}

  static create(parts: {
    consumer_root_absolute: string;
    relative_ts_paths_sorted: string[];
    whether_instrumentation_runs: boolean;
    component_name: string;
  }): ResolvedWatchPlan {
    if (!path.isAbsolute(parts.consumer_root_absolute)) {
      throw new Error(`ResolvedWatchPlan needs an absolute consumer root, got ${parts.consumer_root_absolute}`);
    }
    if (typeof parts.component_name !== "string" || parts.component_name.trim() === "") {
      throw new Error("ResolvedWatchPlan needs a component_name");
    }
    for (const relative of parts.relative_ts_paths_sorted) {
      if (path.isAbsolute(relative) || relative.split("/").includes("..")) {
        throw new Error(`ResolvedWatchPlan path leaves the consumer root: ${relative}`);
      }
    }
    return new ResolvedWatchPlan(
      parts.consumer_root_absolute,
      [...parts.relative_ts_paths_sorted],
      parts.whether_instrumentation_runs,
      parts.component_name,
    );
  }
}

const BUILT_IN_IGNORE_FOLDERS = new Set([
  "node_modules",
  ".wrangler",
  "dist",
  ".workbench-instrumented",
]);

/** The output folder of the logged copy, which the walk skips at the consumer root. */
export const NAME_OF_THE_LOGGED_COPY_FOLDER = ".workbench-instrumented";

/** Folders the walk never enters, at any depth. */
const FOLDERS_THE_WALK_NEVER_ENTERS = new Set(["node_modules", ".wrangler"]);

/**
 * The one directory walk of the compile step, the same on every Node version. It reads each folder
 * with `fs.readdirSync(folder, { withFileTypes: true })` and builds each path with
 * `path.join(folder, entry.name)`; it reads no entry property that only some Node versions have.
 *
 * - Every `.ts` file at any depth is listed, hidden folders and hidden files included.
 * - A symbolic link is never entered and never listed, whether it points to a file or a folder.
 * - `node_modules` and `.wrangler` are not entered at any depth. The logged copy's own folder is not
 *   entered at the consumer root, so the copy never holds a copy of itself.
 * - The paths are relative to the consumer root, with forward slashes, in code-unit order.
 *
 * The resolver below and the logged copy both start from this list.
 */
export function list_every_typescript_file_under_the_consumer_root_without_following_links(
  consumer_root_absolute: string,
  output_folder_name: string = NAME_OF_THE_LOGGED_COPY_FOLDER,
): string[] {
  const found: string[] = [];
  const folders_still_to_read = [{ absolute: consumer_root_absolute, relative_parts: [] as string[] }];
  while (folders_still_to_read.length > 0) {
    const folder = folders_still_to_read.pop()!;
    for (const entry of fs.readdirSync(folder.absolute, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) {
        continue;
      }
      if (entry.isDirectory()) {
        const is_the_copy_folder_at_the_root = folder.relative_parts.length === 0 && entry.name === output_folder_name;
        if (FOLDERS_THE_WALK_NEVER_ENTERS.has(entry.name) || is_the_copy_folder_at_the_root) {
          continue;
        }
        folders_still_to_read.push({
          absolute: path.join(folder.absolute, entry.name),
          relative_parts: [...folder.relative_parts, entry.name],
        });
      } else if (entry.isFile() && entry.name.endsWith(".ts")) {
        found.push([...folder.relative_parts, entry.name].join("/"));
      }
    }
  }
  return found.sort();
}

/**
 * The files the compile step instruments: the walk's list without `.d.ts` files, without any file
 * under a built-in ignore folder or a configured ignore folder (at any depth), and without a
 * configured ignore file (named by its path from the root or by its file name).
 */
function collectTsFiles(
  root: string,
  ignore_folders: Set<string>,
  ignore_files: Set<string>,
): string[] {
  const root_absolute = path.resolve(root);
  const out: string[] = [];
  for (const rel of list_every_typescript_file_under_the_consumer_root_without_following_links(root_absolute)) {
    if (rel.startsWith("../") || path.isAbsolute(rel)) {
      throw new Error(`a source path leaves the consumer root ${root_absolute}: ${rel}`);
    }
    const parts = rel.split("/");
    const file_name = parts[parts.length - 1]!;
    if (file_name.endsWith(".d.ts")) {
      continue;
    }
    if (parts.slice(0, -1).some((folder) => BUILT_IN_IGNORE_FOLDERS.has(folder) || ignore_folders.has(folder))) {
      continue;
    }
    if (ignore_files.has(rel) || ignore_files.has(file_name)) {
      continue;
    }
    out.push(rel);
  }
  return out;
}

/**
 * Fails the build for an ignore entry that cannot mean what it says. An `ignore_folders` entry is
 * the name of one folder, so an entry that is empty (or only spaces) or holds a `/` or a `\` names
 * no folder. An `ignore_files` entry is a file name or a path from the consumer root, so an entry
 * that is absolute (a `/` or `\` start, a drive letter) or holds a `..` step points outside the
 * consumer root. The message names the workbench.toml path, the list and the entry. The reader
 * returns the lists as written; this is where the rule lives.
 */
function fail_the_build_for_an_ignore_entry_that_cannot_mean_what_it_says(
  consumerRoot: string,
  toml: WorkbenchTomlReadResult,
): void {
  const toml_path = path.join(consumerRoot, "workbench.toml");
  for (const entry of toml.ignore_folders) {
    if (entry.trim() === "" || entry.includes("/") || entry.includes("\\")) {
      throw new Error(
        `${toml_path}: ignore_folders entry ${JSON.stringify(entry)} is not the name of one folder; write only the folder's name, for example ignore_folders = ["tests"] (no slash, not empty)`,
      );
    }
  }
  for (const entry of toml.ignore_files) {
    const is_absolute = path.posix.isAbsolute(entry) || path.win32.isAbsolute(entry);
    const leaves_the_root = entry.split(/[\\/]/).includes("..");
    if (is_absolute || leaves_the_root) {
      throw new Error(
        `${toml_path}: ignore_files entry ${JSON.stringify(entry)} ${is_absolute ? "is an absolute path" : "holds a .. step"}; write a file name or a path from the program's own folder, for example ignore_files = ["src/sample.ts"]`,
      );
    }
  }
}

export function resolve_watched_source_paths_from_globs(
  consumerRoot: string,
  toml: WorkbenchTomlReadResult,
): ResolvedWatchPlan {
  if (!fs.existsSync(consumerRoot)) {
    throw new Error(`consumer root missing: ${consumerRoot}`);
  }
  fail_the_build_for_an_ignore_entry_that_cannot_mean_what_it_says(consumerRoot, toml);
  const paths = collectTsFiles(
    consumerRoot,
    new Set(toml.ignore_folders),
    new Set(toml.ignore_files),
  ).sort();
  if (toml.whether_instrumentation_runs && paths.length === 0) {
    throw new Error(`no TypeScript sources under ${consumerRoot}`);
  }
  return ResolvedWatchPlan.create({
    consumer_root_absolute: path.resolve(consumerRoot),
    relative_ts_paths_sorted: paths,
    whether_instrumentation_runs: toml.whether_instrumentation_runs,
    component_name: toml.component_name,
  });
}
