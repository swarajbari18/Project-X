/**
 * MK28: the code record of a build keeps a list at the top of a file once.
 *
 * Law, low_level_spec.md:
 *  - DL38 (:278): "The code as it was is stored once per build: file texts, functions, places
 *    and start-up values. A build is one UUID version 7 per compile-pipeline run, minted by the
 *    one generator WR10 names, written into the copy as `THE_BUILD_ID` and carried on every
 *    delivery as `build`. A rebuild makes a new build id; a run keeps the build id it started
 *    with. Start-up values are the names and values of each watched file's top-level variables
 *    as they are when that file has finished loading in the running program; they are copied by
 *    table 1.3 and hidden by DL30 exactly as line values are."
 *  - the code record's rows (:776): "file texts keyed (`build`, `file`); functions keyed
 *    (`build`, `file`, function name, class name, start line), holding the line where each
 *    ends; places keyed (`build`, `place_number`); start-up values keyed (`build`, `file`,
 *    name). A second write of one row changes nothing."
 *  - MK28 (:1397): "A list at the top of a file | The stored code record of that build | kept
 *    once with the code | Yes | Not kept".
 *
 * Three joints, each a real effect:
 *  1. the real mark step marks a sample with a list at its top, the marked sample is imported,
 *     and the list reaches the runtime once, copied as table 1.3 copies it, after the file's
 *     own code;
 *  2. the real compile step runs on a made-up consumer (spawned with tsx), and the BUILT
 *     copy's generated module and entry are read;
 *  3. one build's record is delivered through the real dev log service in process, and read
 *     back from a real CodeOfOneBuildDurableObject over node:sqlite: the list is there once,
 *     and a second delivery writes nothing new.
 *
 * Broken version: the product's fault switch_the_startup_value_fault_for_one_gate_row
 * ("capture_nothing") is switched inside the row; the row then fails by its own words.
 *
 * Run: npx tsx workbench/scripts/run_gate_row_for_the_code_record_of_a_build.ts
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

import { flush_dev_log_batch_to_service, run_with_dev_log_batch_buffer } from "../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { remember_the_places_and_build_of_this_program } from "../dev_log_machinery/dev_log_runtime/make_one_line";
import { with_call_tree_for_recording_scope } from "../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { mint_time_ordered_unique_string } from "../dev_log_machinery/dev_log_runtime/mint_time_ordered_unique_string";
import { run_call_inside_its_frame } from "../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { run_inside_watched_recording_context, WatchedRecordingContext } from "../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import { receive_dev_log_batch_from_watched_worker } from "../dev_log_service/receive_dev_log_batch_from_watched_worker";
import { Tier1RunStoreDurableObject } from "../run_store/tier_1_run_store_durable_object";
import {
  load_sample_unwatched_and_watched,
  make_a_fresh_folder_for_one_check,
} from "./laptop_live_check/support_for_offline_checks_that_run_instrumented_samples";
import { sql_over_a_node_sqlite_database } from "./laptop_live_check/support_for_offline_checks_that_run_the_real_dev_log_service_in_process";

const workbenchRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repositoryRoot = path.resolve(workbenchRoot, "..");
const TSX = path.join(repositoryRoot, "node_modules/.bin/tsx");
const COMPILE_ENTRY = path.join(
  workbenchRoot,
  "dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts",
);
const LOGGED_FOLDER = ".workbench-instrumented";

const THE_SAMPLE_SOURCE = `export const the_flowers = ["rose", "lily"];

export function the_flower_count(): number {
  return the_flowers.length;
}
`;

const THE_LIST_AS_COPIED = '["rose","lily"]';
const THE_LIST_AT_THE_TOP_OF_THE_FILE = "export const the_flowers";

/* ---------- the row's own check and its broken version ---------- */

class TheRowsOwnCheckFailure extends Error {}

function expect(condition: unknown, words: string): void {
  if (!condition) {
    throw new TheRowsOwnCheckFailure(words);
  }
}

function the_raw_words_of(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/* ---------- reading the product by its own names (nothing is guessed) ---------- */

function the_runtime_folder(): string {
  return path.join(workbenchRoot, "dev_log_machinery/dev_log_runtime");
}

function the_runtime_files(): string[] {
  return fs
    .readdirSync(the_runtime_folder())
    .filter((entry) => entry.endsWith(".ts"))
    .sort();
}

function the_runtime_file_that_exports(name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const declares_it = new RegExp(`export\\s+(async\\s+)?function\\s+${escaped}\\b`);
  const file = the_runtime_files().find((candidate) =>
    declares_it.test(fs.readFileSync(path.join(the_runtime_folder(), candidate), "utf8")),
  );
  return file === undefined ? undefined : path.join(the_runtime_folder(), file);
}

async function import_a_module_at(file: string): Promise<Record<string, unknown>> {
  return (await import(pathToFileURL(file).href)) as Record<string, unknown>;
}

async function the_runtime_export_named(name: string): Promise<unknown> {
  const file = the_runtime_file_that_exports(name);
  expect(
    file !== undefined,
    `the runtime exports no ${name} yet, so the code record of a build cannot be kept (DL38)`,
  );
  const module = await import_a_module_at(file!);
  return module[name];
}

/**
 * The runtime file the mark step appends the start-up value call from: the one runtime file it
 * names besides the call frames.
 */
function the_startup_value_runtime_file(): string | undefined {
  const mark_step = fs.readFileSync(
    path.join(workbenchRoot, "dev_log_machinery/dev_log_transformer/mark_every_moment_in_one_source_file.ts"),
    "utf8",
  );
  const names = [
    ...new Set(
      [...mark_step.matchAll(/import_specifier_for_runtime_file\(\s*["'`]([^"'`]+)["'`]/g)].map(
        (match) => match[1]!,
      ),
    ),
  ];
  const call_frames = [
    "run_call_inside_its_frame",
    "run_generator_call_inside_its_frame",
    "run_an_outside_call_inside_its_frame",
  ];
  const not_a_call_frame = names.filter((name) => !call_frames.includes(name));
  if (not_a_call_frame.length !== 1) {
    return undefined;
  }
  const file = path.join(the_runtime_folder(), `${not_a_call_frame[0]}.ts`);
  return fs.existsSync(file) ? file : undefined;
}

async function the_startup_value_module(): Promise<{
  module: Record<string, unknown>;
  receiver_name: string;
}> {
  const file = the_startup_value_runtime_file();
  expect(
    file !== undefined,
    "the mark step appends no start-up value call to a watched file, so a list at the top of a file never reaches the runtime (DL38)",
  );
  const module = await import_a_module_at(file!);
  const mark_step = fs.readFileSync(
    path.join(workbenchRoot, "dev_log_machinery/dev_log_transformer/mark_every_moment_in_one_source_file.ts"),
    "utf8",
  );
  const named_in_the_mark_step = Object.keys(module).filter(
    (name) => typeof module[name] === "function" && mark_step.includes(name),
  );
  expect(
    named_in_the_mark_step.length === 1,
    `the start-up value module must export the one function the mark step appends; it exports ${named_in_the_mark_step.length} (${named_in_the_mark_step.join(", ")})`,
  );
  return { module, receiver_name: named_in_the_mark_step[0]! };
}

/** Switches the product's start-up value capture off for the broken version, and back on. */
async function with_the_capture_fault_if_broken(
  broken: boolean,
  check: () => Promise<void>,
): Promise<void> {
  if (!broken) {
    await check();
    return;
  }
  const { module } = await the_startup_value_module();
  const switch_it = module["switch_the_startup_value_fault_for_one_gate_row"];
  expect(
    typeof switch_it === "function",
    "the product has no fault switch switch_the_startup_value_fault_for_one_gate_row yet, so the row's broken version cannot be proved",
  );
  (switch_it as (fault: string) => void)("capture_nothing");
  try {
    await check();
  } finally {
    (switch_it as (fault: string) => void)("none");
  }
}

/* ---------- what a delivered request carried ---------- */

function every_string_in(value: unknown, into: string[] = []): string[] {
  if (typeof value === "string") {
    into.push(value);
    return into;
  }
  if (Array.isArray(value)) {
    into.push(JSON.stringify(value));
    for (const item of value) {
      every_string_in(item, into);
    }
    return into;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value as Record<string, unknown>)) {
      every_string_in(item, into);
    }
  }
  return into;
}

function how_many_delivered_bodies_carry(delivered: readonly string[], wanted: string): number {
  return delivered.filter((body) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      return false;
    }
    return every_string_in(parsed).some((text) => text.replace(/\\"/g, '"').includes(wanted));
  }).length;
}

/* ---------- a watched tier 1 run through a service binding ---------- */

async function one_watched_tier_1_run(
  service: { fetch: typeof fetch },
  work: () => void,
): Promise<void> {
  const context = WatchedRecordingContext.create({
    which_watched_recording_tier: "tier_1",
    recording_key_for_tier_1: mint_time_ordered_unique_string(),
    ephemeral_watch_key_for_tier_2: "",
    thing_name_for_home_row: "MK28 made-up consumer",
    attempt_number_for_thing: 1,
    how_this_run_was_started_when_known: "gate",
    trigger_words_for_temporary_run: "",
  });
  await run_with_dev_log_batch_buffer(() =>
    with_call_tree_for_recording_scope(() =>
      run_inside_watched_recording_context(context, async () => {
        work();
        await flush_dev_log_batch_to_service({ DEV_LOG_SERVICE: service } as never);
      }),
    ),
  );
}

function one_watched_call(): void {
  run_call_inside_its_frame(
    { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
    0,
    "the_watched_call",
    undefined,
    false,
    () => [],
    () => undefined,
  );
}

/* ---------- joint 1: the mark step hands a top-level list to the runtime ---------- */

async function the_mark_step_hands_a_top_level_list_to_the_runtime(): Promise<void> {
  const delivered: string[] = [];
  let the_record_was_seen = false;
  const service = {
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(String(input), init);
      const body = await request.text();
      delivered.push(body);
      if (how_many_delivered_bodies_carry([body], THE_LIST_AS_COPIED) > 0) {
        the_record_was_seen = true;
      }
      return Response.json({
        accepted_line_count: 1,
        code_record_of_this_build_is_kept: the_record_was_seen,
      });
    }) as typeof fetch,
  };

  const sample = await load_sample_unwatched_and_watched("startup_list_sample", THE_SAMPLE_SOURCE);
  const { receiver_name } = await the_startup_value_module();

  await one_watched_tier_1_run(service, () => {
    sample.watched.the_flower_count();
    sample.watched.the_flower_count();
  });

  const times = how_many_delivered_bodies_carry(delivered, THE_LIST_AS_COPIED);
  expect(
    times === 1,
    `the top-level list must arrive once, copied as table 1.3 copies it (["rose","lily"]); it arrived ${times} time(s) in ${delivered.length} deliver(ies)`,
  );

  const marked = sample.instrumented_text;
  const the_capture_at = marked.lastIndexOf(receiver_name);
  const the_function_at = marked.indexOf("function the_flower_count");
  expect(
    the_capture_at > the_function_at && the_function_at !== -1,
    `the start-up value call must come after the file's own code, when the file has finished loading; it is at ${the_capture_at}, the function at ${the_function_at}`,
  );
  expect(
    marked.slice(the_capture_at).includes("the_flowers"),
    "the start-up value call must hand the top-level name the_flowers",
  );
}

/* ---------- joint 2: the compile step writes the record into the copy ---------- */

function write_files(folder: string, files: Record<string, string>): void {
  for (const [relative, text] of Object.entries(files)) {
    const full = path.join(folder, relative);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, text, "utf8");
  }
}

function line_number_of(text: string, wanted: string): number {
  const index = text.split("\n").findIndex((line) => line.includes(wanted));
  return index === -1 ? -1 : index + 1;
}

async function the_compile_step_writes_the_code_record_into_the_copy(): Promise<void> {
  const consumer = make_a_fresh_folder_for_one_check("code_record_compile");
  const main_source = [
    `export const the_flowers = ["rose", "lily"];`,
    "",
    "export function the_flower_count(): number {",
    "  return the_flowers.length;",
    "}",
    "",
  ].join("\n");
  write_files(consumer, {
    "workbench.toml": 'component_name = "MK28 Made-Up Consumer"\nwhether_instrumentation_runs = true\n',
    "wrangler.toml": 'main = "main.ts"\n',
    "main.ts": main_source,
  });

  const run = spawnSync(TSX, [COMPILE_ENTRY], {
    cwd: consumer,
    env: { ...process.env, WRANGLER_COMMAND: "dev", NO_COLOR: "1" },
    encoding: "utf8",
  });
  const printed = `${run.stdout ?? ""}${run.stderr ?? ""}`.trim();
  expect(run.status === 0, `the compile step must succeed; exit ${run.status}: ${printed.slice(-500)}`);

  const copy = path.join(consumer, LOGGED_FOLDER);
  const record_file = path.join(copy, "workbench_generated_code_record.ts");
  expect(
    fs.existsSync(record_file),
    `the built copy has no workbench_generated_code_record.ts, so the code record of the build is not written into the copy (DL38); the copy holds ${fs.existsSync(copy) ? fs.readdirSync(copy).join(", ") : "nothing"}`,
  );
  const record_module = await import_a_module_at(record_file);
  const the_record = record_module["THE_CODE_RECORD_OF_THIS_BUILD"] as Record<string, unknown> | undefined;
  expect(
    Boolean(the_record) && typeof the_record === "object",
    "the generated module must export THE_CODE_RECORD_OF_THIS_BUILD",
  );
  for (const key of ["build", "file_texts", "functions", "places"]) {
    expect(key in the_record!, `the code record must hold ${key} (:776)`);
  }
  const place_table = await import_a_module_at(path.join(copy, "workbench_generated_place_table.ts"));
  expect(
    the_record!.build === place_table["THE_BUILD_ID"],
    `the record's build must be the copy's THE_BUILD_ID; got ${String(the_record!.build)} and ${String(place_table["THE_BUILD_ID"])}`,
  );
  const file_texts = JSON.stringify(the_record!.file_texts);
  expect(
    file_texts.split(THE_LIST_AT_THE_TOP_OF_THE_FILE).length - 1 === 1,
    `the file's text must be kept once; it is kept ${file_texts.split(THE_LIST_AT_THE_TOP_OF_THE_FILE).length - 1} time(s)`,
  );
  const function_end_line = line_number_of(main_source, "}");
  const the_function_row = JSON.stringify(the_record!.functions);
  expect(
    the_function_row.includes("the_flower_count"),
    "the functions must hold the function by name",
  );
  expect(
    Object.values(the_record!.functions as Array<Record<string, unknown>>).some((one) =>
      Object.values(one).some((value) => Number(value) === function_end_line),
    ),
    `the function's row must hold the line where it ends (${function_end_line})`,
  );

  const entry_text = fs.readFileSync(path.join(copy, "main.ts"), "utf8");
  expect(
    /import\s*\{[^}]*THE_CODE_RECORD_OF_THIS_BUILD[^}]*\}\s*from\s*["'][^"']*workbench_generated_code_record["']/.test(
      entry_text,
    ),
    "the entry copy must import THE_CODE_RECORD_OF_THIS_BUILD from workbench_generated_code_record",
  );
  const entry_lines = entry_text.split("\n");
  const place_line = entry_lines.findIndex((line) => line.includes("remember_the_places_and_build_of_this_program("));
  const record_line = entry_lines.findIndex((line) => line.includes("remember_the_code_record_of_this_program(THE_CODE_RECORD_OF_THIS_BUILD)"));
  expect(
    place_line !== -1 && record_line !== -1 && Math.abs(record_line - place_line) <= 1,
    `the entry copy must call remember_the_code_record_of_this_program(THE_CODE_RECORD_OF_THIS_BUILD) beside the place table's call; place at ${place_line}, record at ${record_line}`,
  );
}

/* ---------- joint 3: the record of one build is kept once ---------- */

function a_durable_object_state_over(database: DatabaseSync, name: string) {
  return {
    id: { name, toString: () => name },
    storage: {
      sql: sql_over_a_node_sqlite_database(database),
      transactionSync(work: () => void) {
        database.exec("BEGIN");
        try {
          work();
          database.exec("COMMIT");
        } catch (error) {
          database.exec("ROLLBACK");
          throw error;
        }
      },
    },
  };
}

function a_namespace_over_sqlite(
  make_object: (name: string, database: DatabaseSync) => { fetch: (request: Request) => Promise<Response> },
  databases: Map<string, DatabaseSync>,
) {
  const objects = new Map<string, { fetch: (request: Request) => Promise<Response> }>();
  return {
    idFromName: (name: string) => ({ name, toString: () => name }),
    get: (id: { name: string }) => {
      let object = objects.get(id.name);
      if (!object) {
        const database = new DatabaseSync(":memory:");
        databases.set(id.name, database);
        object = make_object(id.name, database);
        objects.set(id.name, object);
      }
      const made = object;
      return {
        fetch: (input: RequestInfo | URL, init?: RequestInit) =>
          made.fetch(input instanceof Request ? input : new Request(String(input), init)),
      };
    },
  };
}

/** Every text a row of the code record's database holds, at any depth. */
function every_text_in_the_database(database: DatabaseSync): string[] {
  const tables = database
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all() as Array<{ name: string }>;
  const texts: string[] = [];
  for (const { name } of tables) {
    const rows = database.prepare(`SELECT * FROM "${name}"`).all() as Array<Record<string, unknown>>;
    for (const one of rows) {
      every_string_in(one, texts);
    }
  }
  return texts.map((text) => text.replace(/\\"/g, '"'));
}

async function the_record_of_one_build_is_kept_once(broken: boolean): Promise<void> {
  const code_record_file = path.join(workbenchRoot, "run_store/code_of_one_build_durable_object.ts");
  expect(
    fs.existsSync(code_record_file),
    "workbench/run_store/code_of_one_build_durable_object.ts does not exist yet, so the stored code record of a build cannot be kept or read (DL38)",
  );
  const code_record_module = await import_a_module_at(code_record_file);
  const CodeOfOneBuildDurableObject = code_record_module["CodeOfOneBuildDurableObject"];
  expect(
    typeof CodeOfOneBuildDurableObject === "function",
    "the code record store must export CodeOfOneBuildDurableObject",
  );

  const the_build = mint_time_ordered_unique_string();
  remember_the_places_and_build_of_this_program([], the_build, "MK28 made-up consumer");

  const code_record_databases = new Map<string, DatabaseSync>();
  const code_record_namespace = a_namespace_over_sqlite(
    (name, database) =>
      new (CodeOfOneBuildDurableObject as new (state: unknown, env: unknown) => {
        fetch: (request: Request) => Promise<Response>;
      })(a_durable_object_state_over(database, name), {}),
    code_record_databases,
  );
  const run_store_databases = new Map<string, DatabaseSync>();
  const run_store_namespace = a_namespace_over_sqlite(
    (name, database) => new Tier1RunStoreDurableObject(a_durable_object_state_over(database, name) as never, {}),
    run_store_databases,
  );
  const service_env = {
    RUN_STORE: run_store_namespace,
    CODE_RECORD_OF_ONE_BUILD: code_record_namespace,
  };
  const service_binding = {
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(String(input), init);
      const body = (await request.json()) as never;
      return receive_dev_log_batch_from_watched_worker(service_env as never, body);
    }) as typeof fetch,
  };

  const the_file_text = THE_SAMPLE_SOURCE;
  const the_registrar = await the_runtime_export_named("remember_the_code_record_of_this_program");
  expect(
    typeof the_registrar === "function",
    "the runtime exports no remember_the_code_record_of_this_program, so a build's code record cannot be held (DL38)",
  );
  const register = the_registrar as (record: unknown) => void;
  const the_record = (file_text: string) => ({
    build: the_build,
    file_texts: [{ build: the_build, file: "made_up_consumer_file_with_a_list_at_the_top.ts", text: file_text }],
    functions: [
      {
        build: the_build,
        file: "made_up_consumer_file_with_a_list_at_the_top.ts",
        function_name: "the_flower_count",
        class_name: "",
        start_line: 3,
        end_line: 5,
      },
    ],
    places: [],
  });
  register(the_record(the_file_text));

  await with_the_capture_fault_if_broken(broken, async () => {
    const { module, receiver_name } = await the_startup_value_module();
    (module[receiver_name] as (...args: unknown[]) => void)(
      "made_up_consumer_file_with_a_list_at_the_top.ts",
      { the_flowers: ["rose", "lily"] },
    );
    await one_watched_tier_1_run(service_binding, one_watched_call);
  });

  const the_database = [...code_record_databases.values()][0];
  expect(
    the_database !== undefined,
    "the dev log service never asked the code record store for this build, so the record was not kept",
  );
  const texts = every_text_in_the_database(the_database!);
  const times = texts.filter((text) => text.includes(THE_LIST_AS_COPIED)).length;
  expect(
    times === 1,
    `the stored code record of the build must hold the start-up value the_flowers = ["rose","lily"] exactly once; it holds it ${times} time(s)`,
  );
  expect(
    texts.filter((text) => text.includes(THE_LIST_AT_THE_TOP_OF_THE_FILE)).length === 1,
    "the stored code record must hold the file's text once (:776, file texts keyed by build and file)",
  );

  // A second delivery with a changed record: the first rows stand, so nothing new is written.
  register(the_record("export const the_flowers = [];"));
  await one_watched_tier_1_run(service_binding, one_watched_call);
  const texts_after_the_second_delivery = every_text_in_the_database(the_database!);
  expect(
    texts_after_the_second_delivery.filter((text) => text.includes(THE_LIST_AS_COPIED)).length === 1,
    "a second write of one row changes nothing (:776); the start-up value is no longer there once",
  );
  expect(
    texts_after_the_second_delivery.filter((text) => text.includes("export const the_flowers = [];")).length === 0,
    "a second write of one row changes nothing (:776); the changed file text was written",
  );
}

/* ---------- the row ---------- */

async function main(): Promise<void> {
  const the_joints: Array<{ words: string; check: () => Promise<void> | void }> = [
    { words: "the mark step hands a top-level list to the runtime", check: the_mark_step_hands_a_top_level_list_to_the_runtime },
    { words: "the compile step writes the code record into the copy", check: the_compile_step_writes_the_code_record_into_the_copy },
    { words: "the record of one build is kept once", check: () => the_record_of_one_build_is_kept_once(false) },
  ];
  const the_red_joints: string[] = [];
  for (const joint of the_joints) {
    try {
      await joint.check();
    } catch (error) {
      the_red_joints.push(`${joint.words}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (the_red_joints.length > 0) {
    console.error(`\nMK28 is red at ${the_red_joints.length} joint(s):`);
    for (const red of the_red_joints) {
      console.error(`  - MK28: ${red}`);
    }
    process.exitCode = 1;
    return;
  }

  // Broken version: the product's start-up value capture switched off must fail joint 1 by
  // the row's own words.
  let the_broken_versions_failure: unknown;
  let the_broken_version_failed = false;
  try {
    await with_the_capture_fault_if_broken(true, the_mark_step_hands_a_top_level_list_to_the_runtime);
  } catch (error) {
    the_broken_version_failed = true;
    the_broken_versions_failure = error;
  }
  if (!the_broken_version_failed) {
    console.error("MK28: the broken version passed, so the check proves nothing.");
    process.exitCode = 1;
    return;
  }
  if (!(the_broken_versions_failure instanceof TheRowsOwnCheckFailure)) {
    console.error(
      `MK28: the broken version failed, but not by the row's own check, so it proves nothing: ${the_raw_words_of(the_broken_versions_failure)}`,
    );
    process.exitCode = 1;
    return;
  }
  console.log("PASS MK28: the row held, and its broken version failed by its own words.");
}

await main();
