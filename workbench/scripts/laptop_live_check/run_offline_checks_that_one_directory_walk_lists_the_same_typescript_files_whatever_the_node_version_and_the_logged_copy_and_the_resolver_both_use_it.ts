/**
 * Offline checks on the one directory walk of the compile step.
 *
 * What is observed, not reported by the code under test:
 *  - the files the walk, the resolver and the logged copy really list, on a scratch tree built in a
 *    fresh folder (hidden folders, a hidden file, a `.d.ts`, links to a file and to folders, files
 *    under node_modules, dist, tests and a configured folder, names that sort differently by
 *    letters and by code units);
 *  - whether Node's built-in file search (`fs.globSync`) is called at all while the resolver and the
 *    copy run: a spy on the real function counts the calls;
 *  - whether the walk reads the directory-entry properties that exist only on some Node versions
 *    (`parentPath`, `path`): the directory entries are wrapped and every property read is recorded;
 *  - the same tree built a second time in the opposite creation order gives the same list.
 *
 * The expected lists are written out below, from the rules: the walk enters hidden folders, never
 * enters or lists a link, sorts by code-unit order and returns forward-slash relative paths; the
 * copy skips node_modules, .wrangler and the output folder; the resolver then drops `.d.ts`, the
 * four built-in ignores and the configured ignores.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_one_directory_walk_lists_the_same_typescript_files_whatever_the_node_version_and_the_logged_copy_and_the_resolver_both_use_it.ts
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { read_workbench_toml_for_watch_globs } from "../../dev_log_machinery/dev_log_transformer/read_workbench_toml_for_watch_globs";
import * as the_resolver_module from "../../dev_log_machinery/dev_log_transformer/resolve_watched_source_paths_from_globs";
import {
  DEFAULT_INSTRUMENTED_OUTPUT_DIR,
  write_instrumented_source_tree,
} from "../../dev_log_machinery/dev_log_transformer/write_instrumented_source_tree";
import { make_fresh_uniquely_named_folder_that_git_ignores_itself } from "./make_fresh_folder_that_git_ignores_itself";
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./remove_or_keep_the_run_folders_when_the_run_ends";
import { expect_that, finish_the_check_and_set_the_exit_code } from "./support_for_offline_checks_that_run_instrumented_samples";

const { resolve_watched_source_paths_from_globs } = the_resolver_module;
const the_walk = (the_resolver_module as Record<string, unknown>)
  .list_every_typescript_file_under_the_consumer_root_without_following_links as
  | ((consumer_root_absolute: string, output_folder_name?: string) => string[])
  | undefined;

const TOML_TEXT =
  'component_name = "Sample Consumer For Walk Checks"\nwhether_instrumentation_runs = true\nignore_folders = ["tests", "configured_skip"]\nignore_files = ["lonely.ts", "s/specific.ts"]\n';

/** Every `.ts` file of the scratch tree. Each one is made by the check, so the expected lists below are known. */
const TYPESCRIPT_FILES_OF_THE_SCRATCH_TREE = [
  "a/b.ts",
  "a/.hid/deep/c.ts",
  "x/.dot.ts",
  "y/types.d.ts",
  "Z.ts",
  "a.ts",
  "é.ts",
  "s/specific.ts",
  "s/other.ts",
  "lonely.ts",
  "node_modules/m/n.ts",
  "dist/d.ts",
  "tests/t.ts",
  "configured_skip/k.ts",
  ".wrangler/w.ts",
  ".workbench-instrumented/i.ts",
  ".h/.wrangler/w.ts",
  ".h/.workbench-instrumented/i.ts",
  "s/.h/tests/m.ts",
];

/** What the walk lists: everything except under node_modules, .wrangler and the root output folder; no link. Code-unit order. */
const EXPECTED_WALK = [
  ".h/.workbench-instrumented/i.ts",
  "Z.ts",
  "a.ts",
  "a/.hid/deep/c.ts",
  "a/b.ts",
  "configured_skip/k.ts",
  "dist/d.ts",
  "lonely.ts",
  "s/.h/tests/m.ts",
  "s/other.ts",
  "s/specific.ts",
  "tests/t.ts",
  "x/.dot.ts",
  "y/types.d.ts",
  "é.ts",
];

/** What the resolver plans: the walk, then without `.d.ts`, built-in and configured ignores. */
const EXPECTED_PLAN = ["Z.ts", "a.ts", "a/.hid/deep/c.ts", "a/b.ts", "s/other.ts", "x/.dot.ts", "é.ts"];

function build_the_scratch_tree(consumer: string, in_reverse_creation_order: boolean): void {
  const outside = `${consumer}_outside`;
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(outside, "o.ts"), "export const o = 1;\n");
  const files = in_reverse_creation_order
    ? [...TYPESCRIPT_FILES_OF_THE_SCRATCH_TREE].reverse()
    : TYPESCRIPT_FILES_OF_THE_SCRATCH_TREE;
  for (const relative of files) {
    const full = path.join(consumer, relative);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, "export const present = 1;\n", "utf8");
  }
  fs.writeFileSync(path.join(consumer, "workbench.toml"), TOML_TEXT, "utf8");
  fs.symlinkSync(path.join(outside, "o.ts"), path.join(consumer, "linked_file.ts"));
  fs.symlinkSync(outside, path.join(consumer, "linked_folder"));
  fs.symlinkSync(path.join(consumer, "a"), path.join(consumer, "linked_to_a_folder_inside"));
}

const worlds_made_by_this_check: string[] = [];

function make_a_consumer(in_reverse_creation_order: boolean): string {
  const world = make_fresh_uniquely_named_folder_that_git_ignores_itself(os.tmpdir(), "one_directory_walk_check");
  worlds_made_by_this_check.push(world);
  const consumer = path.join(world, "consumer");
  build_the_scratch_tree(consumer, in_reverse_creation_order);
  return consumer;
}

type WhatTheSpiesSaw = {
  glob_calls: number;
  readdir_calls_with_file_types: number;
  entry_properties_read: Set<string>;
};

/** Runs `work` with spies on the real `fs.globSync` and `fs.readdirSync`; puts both back afterwards. */
function run_with_spies_on_the_file_system<T>(work: () => T): { result: T; saw: WhatTheSpiesSaw } {
  const saw: WhatTheSpiesSaw = { glob_calls: 0, readdir_calls_with_file_types: 0, entry_properties_read: new Set() };
  const real_glob = (fs as unknown as Record<string, unknown>).globSync as ((...args: unknown[]) => unknown) | undefined;
  const real_readdir = fs.readdirSync as unknown as (...args: unknown[]) => unknown;
  (fs as unknown as Record<string, unknown>).globSync = (...args: unknown[]) => {
    saw.glob_calls += 1;
    return real_glob!(...args);
  };
  (fs as unknown as Record<string, unknown>).readdirSync = (...args: unknown[]) => {
    const entries = real_readdir(...args) as unknown[];
    const options = args[1] as { withFileTypes?: boolean } | undefined;
    if (!options?.withFileTypes) {
      return entries;
    }
    saw.readdir_calls_with_file_types += 1;
    return entries.map(
      (entry) =>
        new Proxy(entry as object, {
          get(target, property) {
            saw.entry_properties_read.add(String(property));
            const value = Reflect.get(target, property, target);
            return typeof value === "function" ? value.bind(target) : value;
          },
        }),
    );
  };
  try {
    return { result: work(), saw };
  } finally {
    (fs as unknown as Record<string, unknown>).globSync = real_glob;
    (fs as unknown as Record<string, unknown>).readdirSync = real_readdir;
  }
}

function list_every_typescript_file_in_the_copy(consumer: string): string[] {
  const found: string[] = [];
  const stack = [path.join(consumer, DEFAULT_INSTRUMENTED_OUTPUT_DIR)];
  while (stack.length > 0) {
    const folder = stack.pop()!;
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile() && entry.name.endsWith(".ts")) {
        found.push(path.relative(path.join(consumer, DEFAULT_INSTRUMENTED_OUTPUT_DIR), full).split(path.sep).join("/"));
      }
    }
  }
  return found.sort();
}

const as_text = (list: unknown): string => JSON.stringify(list);

/* ---- the walk ---- */
const consumer = make_a_consumer(false);
expect_that(
  "The resolver module exports one walk function, list_every_typescript_file_under_the_consumer_root_without_following_links",
  typeof the_walk === "function",
  `exports: ${Object.keys(the_resolver_module).join(", ")}`,
);
if (typeof the_walk === "function") {
  const walked = run_with_spies_on_the_file_system(() => the_walk(consumer, DEFAULT_INSTRUMENTED_OUTPUT_DIR));
  expect_that(
    "The walk lists every .ts file, hidden folders and hidden files included, skips node_modules, .wrangler and the output folder, never enters or lists a link, in code-unit order with forward slashes",
    as_text(walked.result) === as_text(EXPECTED_WALK),
    as_text(walked.result),
  );
  expect_that(
    "The walk lists the same files again on a second call, and on a second tree made in the opposite creation order",
    as_text(the_walk(consumer, DEFAULT_INSTRUMENTED_OUTPUT_DIR)) === as_text(walked.result) &&
      as_text(the_walk(make_a_consumer(true), DEFAULT_INSTRUMENTED_OUTPUT_DIR)) === as_text(walked.result),
    as_text(walked.result),
  );
  expect_that(
    "The walk is made of directory reads with file types and reads no entry property that only some Node versions have (parentPath, path)",
    walked.saw.readdir_calls_with_file_types > 0 &&
      !walked.saw.entry_properties_read.has("parentPath") &&
      !walked.saw.entry_properties_read.has("path") &&
      walked.saw.glob_calls === 0,
    `directory reads with file types: ${walked.saw.readdir_calls_with_file_types}; entry properties read: ${[...walked.saw.entry_properties_read].join(", ")}; glob calls: ${walked.saw.glob_calls}`,
  );
  expect_that(
    "No listed path leaves the consumer root: none is absolute or starts with ..",
    walked.result.every((listed) => !path.isAbsolute(listed) && !listed.startsWith("../") && !listed.includes("\\")),
    as_text(walked.result),
  );
}

/* ---- the resolver ---- */
{
  const toml = read_workbench_toml_for_watch_globs(consumer);
  const resolved = run_with_spies_on_the_file_system(() => resolve_watched_source_paths_from_globs(consumer, toml));
  expect_that(
    "The resolver lists every .ts file except .d.ts, the four built-in ignores, the configured ignore_folders and ignore_files, and any link; the same list on this Node, and on every Node",
    as_text(resolved.result.relative_ts_paths_sorted) === as_text(EXPECTED_PLAN),
    `node ${process.version}: ${as_text(resolved.result.relative_ts_paths_sorted)}`,
  );
  expect_that(
    "The resolver never calls Node's built-in file search (fs.globSync) and reads no entry property that only some Node versions have",
    resolved.saw.glob_calls === 0 &&
      resolved.saw.readdir_calls_with_file_types > 0 &&
      !resolved.saw.entry_properties_read.has("parentPath") &&
      !resolved.saw.entry_properties_read.has("path"),
    `glob calls: ${resolved.saw.glob_calls}; directory reads with file types: ${resolved.saw.readdir_calls_with_file_types}; entry properties read: ${[...resolved.saw.entry_properties_read].join(", ")}`,
  );

  /* ---- the logged copy ---- */
  const copied = run_with_spies_on_the_file_system(() => write_instrumented_source_tree(resolved.result, new Map()));
  const copy_list = list_every_typescript_file_in_the_copy(consumer);
  expect_that(
    "The logged copy holds exactly the files the walk lists: every .ts file once, .d.ts, dist, tests and configured folders included, nothing from a link, nothing from node_modules or .wrangler or the output folder",
    as_text(copy_list) === as_text(EXPECTED_WALK),
    as_text(copy_list),
  );
  expect_that(
    "Every file the resolver planned is in the logged copy",
    resolved.result.relative_ts_paths_sorted.every((planned) => copy_list.includes(planned)),
    `planned ${as_text(resolved.result.relative_ts_paths_sorted)}; copy ${as_text(copy_list)}`,
  );
  expect_that(
    "The logged copy step calls no file search and reads no entry property that only some Node versions have",
    copied.saw.glob_calls === 0 &&
      copied.saw.readdir_calls_with_file_types > 0 &&
      !copied.saw.entry_properties_read.has("parentPath") &&
      !copied.saw.entry_properties_read.has("path"),
    `glob calls: ${copied.saw.glob_calls}; directory reads with file types: ${copied.saw.readdir_calls_with_file_types}; entry properties read: ${[...copied.saw.entry_properties_read].join(", ")}`,
  );
  const links_found_in_the_copy: string[] = [];
  const folders_to_look_in = [path.join(consumer, DEFAULT_INSTRUMENTED_OUTPUT_DIR)];
  while (folders_to_look_in.length > 0) {
    const folder = folders_to_look_in.pop()!;
    for (const name of fs.readdirSync(folder)) {
      const full = path.join(folder, name);
      const kind = fs.lstatSync(full);
      if (kind.isSymbolicLink()) links_found_in_the_copy.push(full);
      else if (kind.isDirectory()) folders_to_look_in.push(full);
    }
  }
  expect_that(
    "No entry in the logged copy is a link (each entry of the copy is looked at with lstat)",
    links_found_in_the_copy.length === 0,
    links_found_in_the_copy.join(", "),
  );
  expect_that(
    "A second copy step changes nothing about the list",
    (() => {
      write_instrumented_source_tree(resolved.result, new Map());
      return as_text(list_every_typescript_file_in_the_copy(consumer)) === as_text(copy_list);
    })(),
    as_text(list_every_typescript_file_in_the_copy(consumer)),
  );
  const stale_file_in_the_copy = path.join(consumer, DEFAULT_INSTRUMENTED_OUTPUT_DIR, "gone", "deep", "stale.ts");
  fs.mkdirSync(path.dirname(stale_file_in_the_copy), { recursive: true });
  fs.writeFileSync(stale_file_in_the_copy, "export const stale = 1;\n", "utf8");
  write_instrumented_source_tree(resolved.result, new Map());
  expect_that(
    "A file in the copy whose original does not exist is removed, with its empty folders",
    !fs.existsSync(path.join(consumer, DEFAULT_INSTRUMENTED_OUTPUT_DIR, "gone")),
    as_text(list_every_typescript_file_in_the_copy(consumer)),
  );
}

console.log(`(node ${process.version})`);
finish_the_check_and_set_the_exit_code();
remove_or_keep_the_run_folders_when_the_run_ends({
  run_folders_absolute: worlds_made_by_this_check,
  whether_the_run_ended_well: (process.exitCode ?? 0) === 0,
});
