/**
 * Offline checks on the entry wrap and the story door (low_level_spec.md line 623):
 *
 * "wrap_what_the_entry_file_exports.ts | Wraps exports in the copy. Reads `main` from
 * wrangler.toml. When `story_door_file` is not empty, it adds to the entry copy an export of
 * the story door adapter, which extends `RegistrarStoryEntrypoint`; the story door is not
 * passed through the product-export wrap | No such file: build fails"
 *
 * A small made-up consumer is written into a fresh folder: a wrangler.toml with
 * `main = "main.ts"`, a workbench.toml, a main.ts with a default fetch export, and a
 * story_door.ts exporting a class named RegistrarStoryEntrypoint. The wrap runs on it (the Node
 * module, directly) and the entry text of the copy is read:
 *
 *  (a) the copy's entry holds an export named RegistrarStoryEntrypoint;
 *  (b) that export is the adapter: the text extends the imported RegistrarStoryEntrypoint, and
 *      it is NOT passed through watch_an_exported_value;
 *  (c) the original main.ts is unchanged after the build;
 *  (d) with story_door_file empty, the entry copy holds no story-door export, even though a
 *      story door file sits in the folder (empty text means no story door);
 *  (e) when the toml names a door file that does not exist, the build fails with a message
 *      naming that file.
 *
 * Broken version: the product fault "wrap_the_story_door_as_a_product_export" is switched on,
 * and the adapter check must fail by its own words.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_the_story_door_is_exported_from_the_entry_copy_and_never_wrapped_as_a_product_export.ts
 */
import fs from "node:fs";
import path from "node:path";

import * as the_wrap_module from "../../dev_log_machinery/dev_log_transformer/wrap_what_the_entry_file_exports";
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  make_a_fresh_folder_for_one_check,
} from "./support_for_offline_checks_that_run_instrumented_samples";

type StoryDoorFaultForOneGateRow = "none" | "wrap_the_story_door_as_a_product_export";

/**
 * The wrap as this check calls it. It is a loose view so the check pins the law (the entry
 * text of the copy) and not the exact option type of the day.
 */
const wrap_the_entry_file_exports = the_wrap_module.wrap_what_the_entry_file_exports as unknown as (
  marked_entry_text: string,
  options: Record<string, unknown>,
) => string;

const switch_the_story_door_fault = (
  the_wrap_module as unknown as Record<string, unknown>
).switch_the_story_door_fault_for_one_gate_row as
  | ((fault: StoryDoorFaultForOneGateRow) => void)
  | undefined;

const COMPONENT_NAME = "Story Door Consumer For Offline Checks";

const SETTINGS_FOR_THIS_CHECK = {
  whether_all_moment_kinds_are_recorded: true,
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  known_secret_field_names_for_redaction: [],
  names_that_are_not_secrets: [],
  paths_never_watched: [],
};

const MAIN_SOURCE = `export default {
  async fetch(): Promise<Response> {
    return new Response("ok");
  },
};
`;

const STORY_DOOR_SOURCE = `import { WorkerEntrypoint } from "cloudflare:workers";

export const STORY_IDS_THE_DOOR_RUNS: readonly string[] = ["a_story_for_the_offline_check"];

export class RegistrarStoryEntrypoint extends WorkerEntrypoint {
  async run_story(args: { story_id: string }): Promise<string> {
    return args.story_id;
  }
}
`;

function write_files(folder: string, files: Record<string, string>): void {
  for (const [relative, text] of Object.entries(files)) {
    const full = path.join(folder, relative);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, text, "utf8");
  }
}

function make_a_consumer(sample_name: string, files: Record<string, string>): string {
  const folder = make_a_fresh_folder_for_one_check(sample_name);
  write_files(folder, files);
  return folder;
}

/** Wraps the consumer's main.ts as the compile pipeline does and returns the entry text of the copy. */
function wrap_the_entry(consumer: string, story_door_file: string): string {
  return wrap_the_entry_file_exports(fs.readFileSync(path.join(consumer, "main.ts"), "utf8"), {
    consumer_root_absolute: consumer,
    entry_relative_path: "main.ts",
    component_name: COMPONENT_NAME,
    settings: SETTINGS_FOR_THIS_CHECK,
    build_id: "offline_check_build",
    place_count: 0,
    story_door_file,
  });
}

type StoryDoorExportRead = {
  holds_an_export: boolean;
  extends_the_imported_class: boolean;
  passed_through_the_product_export_wrap: boolean;
  detail: string;
};

/** Reads the entry copy for the three things the law says about the story door export. */
function read_the_story_door_export(entry: string): StoryDoorExportRead {
  const holds_an_export = /export\s+(class|const)\s+RegistrarStoryEntrypoint\b/.test(entry);
  const extends_match = /export\s+class\s+RegistrarStoryEntrypoint\s+extends\s+([\w$.]+)/.exec(entry);
  const base_name = extends_match?.[1]?.split(".").pop() ?? "";
  const imports_the_door = /from\s+"[^"]*story_door[^"]*"/.test(entry);
  return {
    holds_an_export,
    extends_the_imported_class:
      extends_match !== null && base_name.includes("RegistrarStoryEntrypoint") && imports_the_door,
    passed_through_the_product_export_wrap: entry.includes("watch_an_exported_value"),
    detail: `export: ${holds_an_export}; extends: ${extends_match?.[1] ?? "(none)"}; imports the door: ${imports_the_door}; holds watch_an_exported_value: ${entry.includes("watch_an_exported_value")}; entry: ${entry.slice(0, 300)}`,
  };
}

function main(): void {
  const consumer_with_the_door = make_a_consumer("story_door_export", {
    "wrangler.toml": 'main = "main.ts"\n',
    "workbench.toml": `component_name = "${COMPONENT_NAME}"\nwhether_instrumentation_runs = true\nstory_door_file = "story_door.ts"\n`,
    "main.ts": MAIN_SOURCE,
    "story_door.ts": STORY_DOOR_SOURCE,
  });

  /* ---- (a) (b) (c): the adapter export, never the product-export wrap, originals untouched ---- */
  {
    const main_before = fs.readFileSync(path.join(consumer_with_the_door, "main.ts"), "utf8");
    const entry = wrap_the_entry(consumer_with_the_door, "story_door.ts");
    const read = read_the_story_door_export(entry);
    expect_that(
      "The entry copy holds an export named RegistrarStoryEntrypoint (the story door adapter)",
      read.holds_an_export,
      read.detail,
    );
    expect_that(
      "That export is the adapter: the entry text extends the RegistrarStoryEntrypoint imported from the story door file",
      read.extends_the_imported_class,
      read.detail,
    );
    expect_that(
      "The story door is not passed through the product-export wrap (watch_an_exported_value)",
      !read.passed_through_the_product_export_wrap,
      read.detail,
    );
    expect_that(
      "The original main.ts is unchanged after the build",
      fs.readFileSync(path.join(consumer_with_the_door, "main.ts"), "utf8") === main_before,
      "main.ts was rewritten",
    );
  }

  /* ---- (d) empty story_door_file: no story-door export ---- */
  {
    const consumer_without_the_door_named = make_a_consumer("story_door_not_named", {
      "wrangler.toml": 'main = "main.ts"\n',
      "workbench.toml": `component_name = "${COMPONENT_NAME}"\nwhether_instrumentation_runs = true\n`,
      "main.ts": MAIN_SOURCE,
      // The file is there, but the toml does not name it: empty text means no story door.
      "story_door.ts": STORY_DOOR_SOURCE,
    });
    const entry = wrap_the_entry(consumer_without_the_door_named, "");
    expect_that(
      "With story_door_file empty the entry copy holds no story-door export, even though a story door file sits in the folder",
      !entry.includes("RegistrarStoryEntrypoint") && !/from\s+"[^"]*story_door[^"]*"/.test(entry),
      entry.slice(0, 400),
    );
  }

  /* ---- (e) the toml names a door file that does not exist: the build fails naming it ---- */
  {
    const consumer_with_a_missing_door = make_a_consumer("story_door_missing", {
      "wrangler.toml": 'main = "main.ts"\n',
      "workbench.toml": `component_name = "${COMPONENT_NAME}"\nwhether_instrumentation_runs = true\nstory_door_file = "missing_door.ts"\n`,
      "main.ts": MAIN_SOURCE,
    });
    let failure = "";
    try {
      wrap_the_entry(consumer_with_a_missing_door, "missing_door.ts");
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
    expect_that(
      "When the toml names a door file that does not exist the build fails with a message naming that file",
      failure.includes("missing_door.ts"),
      failure === "" ? "the wrap returned text instead of failing" : failure,
    );
  }

  /* ---- the broken version: the story door passed through the product-export wrap ---- */
  {
    if (switch_the_story_door_fault === undefined) {
      expect_that(
        "The story door fault switch is exported so the broken version can be proved",
        false,
        "switch_the_story_door_fault_for_one_gate_row is not exported from wrap_what_the_entry_file_exports.ts",
      );
    } else {
      let the_adapter_check_holds = true;
      let detail = "it was not run";
      switch_the_story_door_fault("wrap_the_story_door_as_a_product_export");
      try {
        const entry = wrap_the_entry(consumer_with_the_door, "story_door.ts");
        const read = read_the_story_door_export(entry);
        the_adapter_check_holds =
          read.holds_an_export && read.extends_the_imported_class && !read.passed_through_the_product_export_wrap;
        detail = read.detail;
      } finally {
        switch_the_story_door_fault("none");
      }
      expect_that(
        "Broken version (wrap_the_story_door_as_a_product_export): the story door is passed through the product-export wrap, so the adapter check fails",
        !the_adapter_check_holds,
        `the broken version passed, so the check proves nothing; ${detail}`,
      );
    }
  }

  finish_the_check_and_set_the_exit_code();
}

main();
