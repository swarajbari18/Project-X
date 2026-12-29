/**
 * Offline checks on the workbench.toml reader and on the compile step that Wrangler runs:
 *
 *  - The reader returns `component_name`, `ignore_folders` and `ignore_files` exactly as the
 *    file holds them (single-line and multi-line lists, comments, a commented-out list line
 *    does not count, a missing list is an empty list).
 *  - A missing, empty or blank `component_name` fails the reader with a message that names the
 *    workbench.toml path, and fails the compile step: non-zero exit, the message on stderr
 *    names that path, nothing is written under .workbench-instrumented/.
 *  - `ResolvedWatchPlan.create` carries `component_name`, and the resolver puts the part name
 *    of the program into the plan.
 *  - A file that an ignore list names (an `ignore_folders` entry, another folder name, an
 *    `ignore_files` entry) is copied into the logged tree as its original text with only the
 *    imports that leave the consumer root rewritten, and holds no run_call_inside_its_frame import.
 *    Deleting the ignore lines makes the same files instrumented. No built-in ignore for
 *    `tests` exists.
 *  - The compile step's one printed line says how many files the logged tree holds, how many of
 *    them were instrumented and how many were copied as written, and the numbers are true.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_the_workbench_toml_reader_returns_component_name_and_ignore_lists_exactly_and_ignored_files_are_copied_not_instrumented.ts
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { read_workbench_toml_for_watch_globs } from "../../dev_log_machinery/dev_log_transformer/read_workbench_toml_for_watch_globs";
import * as the_resolver_module from "../../dev_log_machinery/dev_log_transformer/resolve_watched_source_paths_from_globs";
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  make_a_fresh_folder_for_one_check,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const { resolve_watched_source_paths_from_globs } = the_resolver_module;
const ResolvedWatchPlan = (the_resolver_module as Record<string, unknown>).ResolvedWatchPlan as (new (...args: never[]) => unknown) | undefined;

const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const COMPILE_ENTRY = path.join(REPOSITORY_ROOT, "workbench/dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts");
const TSX = path.join(REPOSITORY_ROOT, "node_modules/.bin/tsx");
const LOGGED_FOLDER = ".workbench-instrumented";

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

function run_the_compile_step_in(consumer: string): { status: number | null; printed: string } {
  const wranglerPath = path.join(consumer, "wrangler.toml");
  if (!fs.existsSync(wranglerPath)) {
    fs.writeFileSync(wranglerPath, 'main = "main.ts"\n', "utf8");
  }
  const run = spawnSync(TSX, [COMPILE_ENTRY], {
    cwd: consumer,
    env: { ...process.env, WRANGLER_COMMAND: "dev", NO_COLOR: "1" },
    encoding: "utf8",
  });
  return { status: run.status, printed: `${run.stdout ?? ""}${run.stderr ?? ""}`.trim() };
}

function list_typescript_files_in_the_logged_tree(consumer: string): string[] {
  const out: string[] = [];
  const walk = (folder: string) => {
    if (!fs.existsSync(folder)) return;
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".ts")) out.push(path.relative(path.join(consumer, LOGGED_FOLDER), full).split(path.sep).join("/"));
    }
  };
  walk(path.join(consumer, LOGGED_FOLDER));
  return out.sort();
}

function the_logged_text_of(consumer: string, relative: string): string {
  return fs.readFileSync(path.join(consumer, LOGGED_FOLDER, relative), "utf8");
}

const MAIN_SOURCE = `export function main_work(): number {
  return helper_in_main() + 1;
}
export function helper_in_main(): number {
  return 41;
}
`;
const TYPES_ONLY_SOURCE = `export type NothingToWatchHere = { readonly name: string };
`;
const TEST_FILE_SOURCE = `import { outside_the_consumer_root } from "../../an_outside_file";
import { main_work } from "../main";
export function a_test_function(): number {
  return main_work() + outside_the_consumer_root();
}
`;
const OTHER_FOLDER_SOURCE = `export function function_in_another_skipped_folder(): string {
  return "other";
}
`;
const LONELY_FILE_SOURCE = `export function function_in_a_file_the_list_names(): string {
  return "lonely";
}
`;

const TOML_WITH_IGNORES = `# A watched program (made up for this check).
component_name = "Sample Consumer For Compile Checks"   # the part name
whether_instrumentation_runs = true
ignore_folders = [
  "tests",   # gate and story harnesses
  "other_skipped",
]
ignore_files = ["lonely_file.ts"]
`;
const TOML_WITHOUT_IGNORES = `component_name = "Sample Consumer For Compile Checks"
whether_instrumentation_runs = true
`;

const CONSUMER_FILES = {
  "main.ts": MAIN_SOURCE,
  "types_only.ts": TYPES_ONLY_SOURCE,
  "tests/helper_test.ts": TEST_FILE_SOURCE,
  "other_skipped/thing.ts": OTHER_FOLDER_SOURCE,
  "lonely_file.ts": LONELY_FILE_SOURCE,
};

function read_the_counts_in(printed: string): { holds: number; instrumented: number; copied: number } | undefined {
  const match = printed.match(/workbench compile pipeline: [^\n]*holds (\d+) file\(s\), (\d+) instrumented, (\d+) copied as written/);
  return match ? { holds: Number(match[1]), instrumented: Number(match[2]), copied: Number(match[3]) } : undefined;
}

function read_the_reader(consumer: string): { ok: true; value: ReturnType<typeof read_workbench_toml_for_watch_globs> } | { ok: false; message: string } {
  try {
    return { ok: true, value: read_workbench_toml_for_watch_globs(consumer) };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

async function main() {
  /* ---- the reader returns the lists exactly ---- */
  {
    const consumer = make_a_consumer("reader_with_lists", { "workbench.toml": TOML_WITH_IGNORES });
    const read = read_the_reader(consumer);
    const value = read.ok ? (read.value as Record<string, unknown>) : {};
    expect_that(
      "The reader returns component_name, ignore_folders and ignore_files exactly as written (multi-line list, comments)",
      read.ok &&
        value.component_name === "Sample Consumer For Compile Checks" &&
        JSON.stringify(value.ignore_folders) === JSON.stringify(["tests", "other_skipped"]) &&
        JSON.stringify(value.ignore_files) === JSON.stringify(["lonely_file.ts"]) &&
        value.whether_instrumentation_runs === true,
      read.ok ? JSON.stringify(value) : read.message,
    );
  }
  {
    const consumer = make_a_consumer("reader_without_lists", {
      "workbench.toml": `component_name = "No Lists"\nwhether_instrumentation_runs = true\n# ignore_folders = ["tests"]  (a comment, not a list)\n`,
    });
    const read = read_the_reader(consumer);
    const value = read.ok ? (read.value as Record<string, unknown>) : {};
    expect_that(
      "A missing list is an empty list, and a commented-out list line does not count",
      read.ok && JSON.stringify(value.ignore_folders) === "[]" && JSON.stringify(value.ignore_files) === "[]",
      read.ok ? JSON.stringify(value) : read.message,
    );
  }
  {
    const consumer = make_a_consumer("reader_with_empty_lists", {
      "workbench.toml": `component_name = "Empty Lists"\nwhether_instrumentation_runs = true\nignore_folders = []\nignore_files = [ ]\n`,
    });
    const read = read_the_reader(consumer);
    const value = read.ok ? (read.value as Record<string, unknown>) : {};
    expect_that(
      "An empty list is returned as an empty list",
      read.ok && JSON.stringify(value.ignore_folders) === "[]" && JSON.stringify(value.ignore_files) === "[]",
      read.ok ? JSON.stringify(value) : read.message,
    );
  }

  /* ---- story_door_file is read exactly as written, and a missing key is empty text ---- */
  {
    const consumer = make_a_consumer("reader_with_story_door", {
      "workbench.toml": `component_name = "Story Door Consumer"\nwhether_instrumentation_runs = true\nstory_door_file = "doors/story_door.ts"   # the private door\n`,
    });
    const read = read_the_reader(consumer);
    expect_that(
      "The reader returns story_door_file exactly as written",
      read.ok && read.value.story_door_file === "doors/story_door.ts",
      read.ok ? JSON.stringify(read.value) : read.message,
    );
  }
  {
    const consumer = make_a_consumer("reader_without_story_door", {
      "workbench.toml": `component_name = "No Story Door"\nwhether_instrumentation_runs = true\n# story_door_file = "commented_out.ts"  (a comment, not a key)\n`,
    });
    const read = read_the_reader(consumer);
    expect_that(
      "A missing story_door_file is empty text, meaning no story door",
      read.ok && read.value.story_door_file === "",
      read.ok ? JSON.stringify(read.value) : read.message,
    );
  }

  /* ---- a missing or empty component_name stops the build and names the toml ---- */
  for (const [how, toml_text] of [
    ["missing", `whether_instrumentation_runs = true\n`],
    ["empty", `component_name = ""\nwhether_instrumentation_runs = true\n`],
    ["blank", `component_name = "   "\nwhether_instrumentation_runs = true\n`],
  ] as const) {
    const consumer = make_a_consumer(`component_name_${how}`, { "workbench.toml": toml_text, "main.ts": MAIN_SOURCE });
    const toml_path = path.join(consumer, "workbench.toml");
    const read = read_the_reader(consumer);
    expect_that(
      `A ${how} component_name: the reader fails and the message names ${"the workbench.toml path"}`,
      !read.ok && read.message.includes(toml_path) && read.message.includes("component_name"),
      read.ok ? `the reader returned ${JSON.stringify(read.value)}` : read.message,
    );
    const compile = run_the_compile_step_in(consumer);
    expect_that(
      `A ${how} component_name: the compile step exits non-zero, names the toml path on stderr and writes no logged tree`,
      compile.status !== null && compile.status !== 0 && compile.printed.includes(toml_path) && !fs.existsSync(path.join(consumer, LOGGED_FOLDER)),
      `exit ${compile.status}; printed: ${compile.printed.slice(0, 300)}; logged tree exists: ${fs.existsSync(path.join(consumer, LOGGED_FOLDER))}`,
    );
  }

  /* ---- ResolvedWatchPlan carries component_name ---- */
  {
    const consumer = make_a_consumer("plan_with_component_name", { "workbench.toml": TOML_WITH_IGNORES, ...CONSUMER_FILES });
    const read = read_the_reader(consumer);
    let plan_text = "";
    try {
      if (!read.ok) throw new Error(read.message);
      const plan = resolve_watched_source_paths_from_globs(consumer, read.value as never);
      plan_text = JSON.stringify({
        is_a_class_instance: ResolvedWatchPlan !== undefined && plan instanceof ResolvedWatchPlan,
        component_name: (plan as unknown as Record<string, unknown>).component_name,
        paths: plan.relative_ts_paths_sorted,
      });
      expect_that(
        "The resolver returns a ResolvedWatchPlan class instance that carries component_name",
        (ResolvedWatchPlan !== undefined && plan instanceof ResolvedWatchPlan) && (plan as unknown as Record<string, unknown>).component_name === "Sample Consumer For Compile Checks",
        plan_text,
      );
      expect_that(
        "The resolver leaves out nothing but the built-in ignores: ignored folders and files stay in the plan's list only if the ignore lists do not name them",
        JSON.stringify(plan.relative_ts_paths_sorted) === JSON.stringify(["main.ts", "types_only.ts"]),
        plan_text,
      );
    } catch (error) {
      expect_that("The resolver returns a ResolvedWatchPlan class instance that carries component_name", false, error instanceof Error ? error.message : String(error));
      expect_that("The resolver leaves out what the ignore lists name", false, "no plan");
    }
  }

  /* ---- ignored files are copied as written, not instrumented ---- */
  {
    const consumer = make_a_consumer("ignored_files", { "workbench.toml": TOML_WITH_IGNORES, ...CONSUMER_FILES });
    const compile = run_the_compile_step_in(consumer);
    expect_that("The compile step with ignore lists exits 0", compile.status === 0, `exit ${compile.status}; printed: ${compile.printed.slice(0, 400)}`);
    const logged_files = list_typescript_files_in_the_logged_tree(consumer);
    expect_that(
      "The logged tree holds every .ts file once, ignored ones included",
      JSON.stringify(logged_files) === JSON.stringify(["lonely_file.ts", "main.ts", "other_skipped/thing.ts", "tests/helper_test.ts", "types_only.ts", "workbench_generated_code_record.ts", "workbench_generated_place_table.ts"]),
      JSON.stringify(logged_files),
    );
    if (logged_files.length === 7) {
      expect_that("main.ts is instrumented", the_logged_text_of(consumer, "main.ts").includes("run_call_inside_its_frame"), "no run_call_inside_its_frame in main.ts");
      const expected_test_file_copy = TEST_FILE_SOURCE.replace('"../../an_outside_file"', '"../../../an_outside_file"');
      expect_that(
        "The ignored test file is the original text with only the import that leaves the root rewritten, and no run_call_inside_its_frame import",
        the_logged_text_of(consumer, "tests/helper_test.ts") === expected_test_file_copy,
        the_logged_text_of(consumer, "tests/helper_test.ts").slice(0, 300),
      );
      expect_that(
        "A folder named in ignore_folders other than tests is copied as written",
        the_logged_text_of(consumer, "other_skipped/thing.ts") === OTHER_FOLDER_SOURCE,
        the_logged_text_of(consumer, "other_skipped/thing.ts").slice(0, 200),
      );
      expect_that(
        "A file named in ignore_files is copied as written",
        the_logged_text_of(consumer, "lonely_file.ts") === LONELY_FILE_SOURCE,
        the_logged_text_of(consumer, "lonely_file.ts").slice(0, 200),
      );
    }
    const counts = read_the_counts_in(compile.printed);
    const instrumented_on_disk = logged_files.filter((file) => the_logged_text_of(consumer, file).includes("run_call_inside_its_frame")).length;
    expect_that(
      "The printed line counts the logged tree truthfully: files held, instrumented, and copied as written (an ignored file counts as copied, a file with nothing to watch counts as copied)",
      counts !== undefined &&
        counts.holds === logged_files.length &&
        counts.instrumented === instrumented_on_disk &&
        counts.instrumented === 1 &&
        counts.copied === logged_files.length - instrumented_on_disk,
      `printed: ${compile.printed.slice(-300)}; files on disk ${logged_files.length}; instrumented on disk ${instrumented_on_disk}`,
    );
  }
  {
    const consumer = make_a_consumer("ignore_lines_deleted", { "workbench.toml": TOML_WITHOUT_IGNORES, ...CONSUMER_FILES });
    const compile = run_the_compile_step_in(consumer);
    expect_that("The compile step without ignore lines exits 0", compile.status === 0, `exit ${compile.status}; printed: ${compile.printed.slice(0, 400)}`);
    const logged_files = list_typescript_files_in_the_logged_tree(consumer);
    const instrumented = logged_files.filter((file) => the_logged_text_of(consumer, file).includes("run_call_inside_its_frame"));
    expect_that(
      "With the ignore lines deleted the same test file, other folder and lonely file are instrumented (tests is not a built-in ignore)",
      JSON.stringify(instrumented) === JSON.stringify(["lonely_file.ts", "main.ts", "other_skipped/thing.ts", "tests/helper_test.ts"]),
      `instrumented files: ${JSON.stringify(instrumented)}`,
    );
    const counts = read_the_counts_in(compile.printed);
    expect_that(
      "The printed line counts truthfully again: 7 files held, 4 instrumented, 3 copied as written",
      counts !== undefined && counts.holds === 7 && counts.instrumented === 4 && counts.copied === 3,
      `printed: ${compile.printed.slice(-300)}`,
    );
  }
  /* ---- the reader is a real reader: strings, brackets in strings, tables, bad input ---- */
  {
    const read = (toml_text: string) => {
      const folder = make_a_consumer("toml_reader_case", { "workbench.toml": toml_text });
      try {
        return { read: read_workbench_toml_for_watch_globs(folder), message: "", toml_path: path.join(folder, "workbench.toml") };
      } catch (error) {
        return { read: undefined, message: (error as Error).message, toml_path: path.join(folder, "workbench.toml") };
      }
    };
    const base = 'component_name = "X"\nwhether_instrumentation_runs = true\n';
    const bracket = read(`${base}ignore_folders = ["a]b", "tests"]\nignore_files = ['c]d.ts']\n`);
    expect_that(
      "A closing bracket inside a quoted list item does not end the list",
      JSON.stringify(bracket.read?.ignore_folders) === JSON.stringify(["a]b", "tests"]) &&
        JSON.stringify(bracket.read?.ignore_files) === JSON.stringify(["c]d.ts"]),
      JSON.stringify(bracket.read) + bracket.message,
    );
    const escapes = read(`component_name = "A \\"quoted\\" \\u0041"\nwhether_instrumentation_runs = true\nignore_folders = ["t\\u0041sts"]\n`);
    expect_that(
      "A name and a list item are unescaped the same way",
      escapes.read?.component_name === 'A "quoted" A' && escapes.read?.ignore_folders[0] === "tAsts",
      JSON.stringify(escapes.read) + escapes.message,
    );
    const in_a_table = read(`${base}[tables]\nignore_folders = ["not_top_level"]\ncomponent_name = "Y"\n`);
    expect_that(
      "A key written under a [table] header is not read as a top-level key",
      in_a_table.read?.ignore_folders.length === 0 && in_a_table.read?.component_name === "X",
      JSON.stringify(in_a_table.read) + in_a_table.message,
    );
    const not_a_list = read(`${base}ignore_folders = "tests"\n`);
    expect_that(
      "A value that is not a list of strings for ignore_folders fails the read and names the toml",
      not_a_list.read === undefined && not_a_list.message.includes(not_a_list.toml_path) && not_a_list.message.includes("ignore_folders"),
      not_a_list.message,
    );
    const twice = read(`${base}component_name = "Y"\n`);
    expect_that(
      "A component_name written twice fails the read and names the toml",
      twice.read === undefined && twice.message.includes(twice.toml_path),
      twice.message,
    );
    const junk = read(`${base}ignore_folders = ["tests"] junk\n`);
    expect_that(
      "Text after a value fails the read and names the toml",
      junk.read === undefined && junk.message.includes(junk.toml_path),
      junk.message,
    );
    const crlf_with_bom = read(`\uFEFF${base.replace(/\n/g, "\r\n")}ignore_folders = [\r\n  "a", # c\r\n  "b"\r\n]\r\n`);
    expect_that(
      "A file with a byte order mark and Windows line endings is read",
      JSON.stringify(crlf_with_bom.read?.ignore_folders) === JSON.stringify(["a", "b"]) && crlf_with_bom.read?.component_name === "X",
      JSON.stringify(crlf_with_bom.read) + crlf_with_bom.message,
    );
    const unclosed = read(`${base}o = {a=1\nignore_files = ["a.ts"]\n`);
    expect_that(
      "A { or [ that is never closed fails the read and names the toml (it does not swallow the keys after it)",
      unclosed.read === undefined && unclosed.message.includes(unclosed.toml_path),
      JSON.stringify(unclosed.read) + unclosed.message,
    );
    const triple = read(`component_name = """\nTriple"""\nwhether_instrumentation_runs = true\nignore_folders = ["a", # comment ]\n  "b"]\n`);
    expect_that(
      "A three-quote string and a list that spans lines with a comment are read",
      triple.read?.component_name === "Triple" && JSON.stringify(triple.read?.ignore_folders) === JSON.stringify(["a", "b"]),
      JSON.stringify(triple.read) + triple.message,
    );
  }

  /* ---- the resolver: every .ts file, hidden folders too, links not followed, nothing leaves the root ---- */
  {
    const consumer = make_a_consumer("resolver_every_file", {
      "a.ts": "export const a = 1;\n",
      "deep/in/b.ts": "export const b = 1;\n",
      ".hidden/c.ts": "export const c = 1;\n",
      ".hidden/.d.ts.ts": "export const d = 1;\n",
      "types.d.ts": "export type T = 1;\n",
      "node_modules/m/n.ts": "export const n = 1;\n",
      "tests/t.ts": "export const t = 1;\n",
      "workbench.toml": 'component_name = "X"\nwhether_instrumentation_runs = true\nignore_folders = ["tests"]\n',
    });
    fs.mkdirSync(path.join(path.dirname(consumer), `${path.basename(consumer)}_outside`), { recursive: true });
    const outside = path.join(path.dirname(consumer), `${path.basename(consumer)}_outside`);
    fs.writeFileSync(path.join(outside, "o.ts"), "export const o = 1;\n");
    fs.symlinkSync(outside, path.join(consumer, "linked_folder"));
    fs.symlinkSync(path.join(outside, "o.ts"), path.join(consumer, "linked_file.ts"));
    write_files(consumer, {
      ".h/.wrangler/w.ts": "export const w = 1;\n",
      ".h/.workbench-instrumented/i.ts": "export const i = 1;\n",
      "s/.h/tests/m.ts": "export const m = 1;\n",
    });
    const plan = resolve_watched_source_paths_from_globs(consumer, read_workbench_toml_for_watch_globs(consumer));
    expect_that(
      "The resolver lists every .ts file (hidden folders included), skips .d.ts, built-in and configured ignores, and never follows or lists a link",
      JSON.stringify(plan.relative_ts_paths_sorted) === JSON.stringify([".hidden/.d.ts.ts", ".hidden/c.ts", "a.ts", "deep/in/b.ts"]),
      JSON.stringify(plan.relative_ts_paths_sorted),
    );
  }

  /* ---- a source that only mentions the helper's name in a comment is not an instrumented source ---- */
  {
    const consumer = make_a_consumer("mentions_the_helper_name", {
      "main.ts": "// the logged copy imports run_call_inside_its_frame; this original does not\nexport function a_function() {\n  return 1;\n}\n",
      "workbench.toml": 'component_name = "X"\nwhether_instrumentation_runs = true\n',
    });
    const compile = run_the_compile_step_in(consumer);
    expect_that(
      "A source that mentions run_call_inside_its_frame only in a comment is instrumented as usual",
      compile.status === 0 && the_logged_text_of(consumer, "main.ts").includes("run_call_inside_its_frame"),
      compile.printed.slice(-300),
    );
  }

  /* ---- the "already instrumented" guard looks at imports, not at words ---- */
  {
    const no_semicolons = make_a_consumer("guard_no_semicolons", {
      "main.ts": 'import fs from "node:fs"\nexport function a_function() {\n  // import note: run_call_inside_its_frame is added by the build\n  return fs.existsSync("/");\n}\n',
      "workbench.toml": 'component_name = "X"\nwhether_instrumentation_runs = true\n',
    });
    const first = run_the_compile_step_in(no_semicolons);
    expect_that(
      "A source with an import, and a later comment that mentions run_call_inside_its_frame, is instrumented as usual",
      first.status === 0 && the_logged_text_of(no_semicolons, "main.ts").includes("run_call_inside_its_frame"),
      first.printed.slice(-300),
    );
    const really_instrumented = make_a_consumer("guard_real_import", {
      "main.ts": 'import { run_call_inside_its_frame } from "../elsewhere/run_call_inside_its_frame";\nexport function a_function() {\n  return 1;\n}\n',
      "workbench.toml": 'component_name = "X"\nwhether_instrumentation_runs = true\n',
    });
    const second = run_the_compile_step_in(really_instrumented);
    expect_that(
      "A source that really imports run_call_inside_its_frame stops the build and names the file",
      second.status !== 0 && second.printed.includes("main.ts"),
      second.printed.slice(-300),
    );
  }

  finish_the_check_and_set_the_exit_code();
}

await main();
