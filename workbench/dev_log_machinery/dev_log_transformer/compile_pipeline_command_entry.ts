#!/usr/bin/env -S npx --yes tsx
/**
 * PR18 / DL31 - the Wrangler [build].command entry: instrument the watched sources or skip.
 *
 * Order (the compile_pipeline_command_entry module spec):
 *   1. DL31 decides whether the copy is made.
 *   2. Read the consumer's workbench.toml.
 *   3. Resolve the watched source paths.
 *   4. Mark each listed .ts from the original sources, asking each kind to mark its own syntax.
 *   5. Wrap what the entry file exports.
 *   6. Build the code record of the build (DL38).
 *   7. Write the copy, with the generated place table and code record.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadActiveWorkbenchProfile } from "../../config/load_active_workbench_profile";
import type { WorkbenchProfileConfig } from "../../config/list_workbench_profile_config_keys";
import { mint_time_ordered_unique_string } from "../dev_log_runtime/mint_time_ordered_unique_string";
import type { DevLogPlaceRow } from "../dev_log_runtime/types_for_dev_log_line_and_envelope";
import type { RecordingSettingsInTheCopy } from "../dev_log_runtime/watch_a_program_entry";
import {
  build_the_code_record,
  generated_module_text_of_the_code_record,
} from "./build_the_code_record";
import { mark_every_moment_in_one_source_file } from "./mark_every_moment_in_one_source_file";
import { read_workbench_toml_for_watch_globs } from "./read_workbench_toml_for_watch_globs";
import { resolve_watched_source_paths_from_globs } from "./resolve_watched_source_paths_from_globs";
import { write_instrumented_source_tree } from "./write_instrumented_source_tree";
import { wrap_what_the_entry_file_exports } from "./wrap_what_the_entry_file_exports";

const WORKBENCH_PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

function fail(message: string): never {
  console.error(`workbench compile pipeline: ${message}`);
  process.exit(1);
}

const wranglerCommand = process.env.WRANGLER_COMMAND;
const consumerRoot = process.cwd();

function main_path_from_wrangler_toml(): string {
  const text = fs.readFileSync(path.join(consumerRoot, "wrangler.toml"), "utf8");
  const match = /^main\s*=\s*"([^"]+)"/m.exec(text);
  if (!match) {
    fail("wrangler.toml has no main entry file");
  }
  return match[1]!;
}

/** DL31: the copy is made for `wrangler dev`, and for a deploy with WORKBENCH_STAGE=simulation. */
function whether_the_copy_is_made(): boolean {
  if (!wranglerCommand || wranglerCommand === "dev") {
    return true;
  }
  if (wranglerCommand === "deploy") {
    const stage = process.env.WORKBENCH_STAGE;
    if (!stage) {
      return false;
    }
    if (stage === "simulation") {
      return true;
    }
    if (stage === "beta" || stage === "production") {
      return false;
    }
    fail(`unknown WORKBENCH_STAGE ${stage}; use simulation, beta or production`);
  }
  return false;
}

/** Any deploy made from the originals removes the copy's entry file, so the copy can never be deployed by mistake. */
function remove_the_copy_entry_file(): void {
  const entry_in_copy = path.join(consumerRoot, ".workbench-instrumented", main_path_from_wrangler_toml());
  if (fs.existsSync(entry_in_copy)) {
    fs.unlinkSync(entry_in_copy);
  }
}

if (!whether_the_copy_is_made()) {
  remove_the_copy_entry_file();
  if (wranglerCommand === "deploy" && process.env.WORKBENCH_STAGE === "beta") {
    fail("a beta deploy is refused; the copy is never deployed to beta");
  }
  console.error("workbench compile pipeline: skipped (this deploy is made from the originals)");
  process.exit(0);
}

let toml;
try {
  toml = read_workbench_toml_for_watch_globs(consumerRoot);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

if (!toml.whether_instrumentation_runs) {
  remove_the_copy_entry_file();
  console.error("workbench compile pipeline: skipped (whether_instrumentation_runs is false)");
  process.exit(0);
}

let plan;
try {
  plan = resolve_watched_source_paths_from_globs(consumerRoot, toml);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

let profile: WorkbenchProfileConfig;
try {
  profile = loadActiveWorkbenchProfile({ workbenchPackageRoot: WORKBENCH_PACKAGE_ROOT });
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

const settings: RecordingSettingsInTheCopy = {
  whether_all_moment_kinds_are_recorded: profile.whether_all_moment_kinds_are_recorded === "on",
  maximum_moment_lines_per_watched_call: Number(profile.maximum_moment_lines_per_watched_call),
  maximum_loop_iterations_logged_per_loop: Number(profile.maximum_loop_iterations_logged_per_loop),
  maximum_unsent_bytes_held_by_one_program: Number(profile.maximum_unsent_bytes_held_by_one_program),
  known_secret_field_names_for_redaction: (profile.known_secret_field_names_for_redaction as string[]) ?? [],
  names_that_are_not_secrets: toml.names_that_are_not_secrets,
  paths_never_watched: toml.paths_never_watched,
  alarm_trigger_words: toml.alarm_trigger_words,
};

const build_id = mint_time_ordered_unique_string();
const places: DevLogPlaceRow[] = [];
const transformed = new Map<string, string>();
const main_relative_path = plan.relative_ts_paths_sorted.find((rel) => rel === main_path_from_wrangler_toml()) ??
  main_path_from_wrangler_toml();
// Every watched source's text, once: the checker resolves each name against the real program.
const watched_source_texts = new Map<string, string>();
for (const rel of plan.relative_ts_paths_sorted) {
  watched_source_texts.set(rel, fs.readFileSync(path.join(consumerRoot, rel), "utf8"));
}

for (const rel of plan.relative_ts_paths_sorted) {
  const text = watched_source_texts.get(rel)!;
  if (/import\s*\{[^}]*run_call_inside_its_frame/.test(text)) {
    fail(`source already instrumented at ${rel}; read originals only`);
  }
  try {
    const marked = mark_every_moment_in_one_source_file(rel, text, {
      consumer_root_absolute: consumerRoot,
      component_name: plan.component_name,
      places,
      watched_source_texts,
    });
    if (marked.helper_names_used.size > 0) {
      transformed.set(rel, marked.marked_text);
    }
  } catch (error) {
    fail(`transform failed for ${rel}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

try {
  const entryText =
    transformed.get(main_relative_path) ??
    fs.readFileSync(path.join(consumerRoot, main_relative_path), "utf8");
  transformed.set(
    main_relative_path,
    wrap_what_the_entry_file_exports(entryText, {
      consumer_root_absolute: consumerRoot,
      entry_relative_path: main_relative_path,
      component_name: plan.component_name,
      settings,
      build_id,
      place_count: places.length,
      story_door_file: toml.story_door_file,
    }),
  );
} catch (error) {
  fail(`wrap failed for ${main_relative_path}: ${error instanceof Error ? error.message : String(error)}`);
}

const generatedFiles = new Map<string, string>();
generatedFiles.set(
  "workbench_generated_place_table.ts",
  [
    "// Generated by the workbench compile step. Not edited by hand.",
    `export const THE_BUILD_ID = ${JSON.stringify(build_id)};`,
    `export const THE_PART_OF_THIS_BUILD = ${JSON.stringify(plan.component_name)};`,
    `export const THE_PLACES_OF_THIS_BUILD = ${JSON.stringify(places, null, 2)};`,
    "",
  ].join("\n"),
);
// DL38: the code as it was, stored once per build. Built from the marked pass's places and the
// original texts they point into, and written into the copy before the copy is written.
generatedFiles.set(
  "workbench_generated_code_record.ts",
  generated_module_text_of_the_code_record(
    build_the_code_record({
      build: build_id,
      original_texts: watched_source_texts,
      places,
    }),
  ),
);

const outputRoot = write_instrumented_source_tree(plan, transformed, generatedFiles);

function count_typescript_files_under(folder: string): number {
  let count = 0;
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      count += count_typescript_files_under(full);
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      count += 1;
    }
  }
  return count;
}

const files_held = count_typescript_files_under(outputRoot);
console.error(
  `workbench compile pipeline: ${path.basename(outputRoot)}/ holds ${files_held} file(s), ${transformed.size} instrumented, ${files_held - transformed.size} copied as written, ${places.length} place(s)`,
);

// DL31: a deploy that is not a simulation deploy is made from the originals, so the copy's
// entry file is removed whatever path the build took, and the copy can never be deployed by
// mistake.
if (wranglerCommand === "deploy" && process.env.WORKBENCH_STAGE !== "simulation") {
  remove_the_copy_entry_file();
}
