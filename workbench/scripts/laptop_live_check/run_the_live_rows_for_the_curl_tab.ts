/**
 * Live rows for the curl tab. It starts the three real programs on the private ports
 * (workbench program, dev log service and registrar on the live-check ports), sends the locked curl,
 * asks the workbench program for new temporary run keys the way the page does, prints what
 * it saw, and always stops what it started, by process id. Then it runs the launcher rows
 * (`npm run workbench-on-laptop`) on the same private ports.
 *
 * Run from the repository root, with the environment the owner's rules name:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_the_curl_tab.ts
 *
 * Another file can import the world functions below. The rows run only when this file is the
 * one that was started.
 */
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { make_fresh_uniquely_named_folder_that_git_ignores_itself, make_one_folder_that_git_ignores_itself } from "./make_fresh_folder_that_git_ignores_itself";
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./remove_or_keep_the_run_folders_when_the_run_ends";
import { send_the_locked_curl_to_the_registrar_copy } from "./send_the_locked_curl_to_the_registrar_copy";
import { fetch_text_and_status, sleep_for_milliseconds, wait_for_something_to_appear, wait_three_seconds_then_look_once, type LiveRowResult } from "./small_helpers_for_live_rows";
import {
  build_environment_for_private_wrangler_programs,
  exit_code_for_a_run_that_may_have_left_a_process,
  forget_the_process_group_started_by_this_script,
  PRIVATE_PORTS,
  remember_the_process_group_started_by_this_script,
  start_one_wrangler_dev_program,
  wait_until_url_answers_with_status,
  type RunningWranglerProgram,
} from "./start_and_stop_wrangler_programs_on_private_ports";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPOSITORY_ROOT_ABSOLUTE = path.resolve(here, "../../..");
const WORKBENCH_FOLDER_ABSOLUTE = path.join(REPOSITORY_ROOT_ABSOLUTE, "workbench");

/** Every wrangler dev program of this check is told to open no inspector port. */
const NO_INSPECTOR_PORT = 0;

/** A program started through `npm run` in its own process group, so one signal reaches npm and everything below it. */
export type RunningNpmScriptProgram = {
  name_in_words: string;
  process_id: number;
  port: number;
  log_file_absolute: string;
  whether_exited: () => boolean;
  /** The exit code the command ended with, or null while it runs or when a signal ended it. */
  exit_code: () => number | null;
  stop_whole_group_with_interrupt_first: () => Promise<string>;
};

export function start_one_npm_script_program_in_its_own_process_group(options: {
  name_in_words: string;
  npm_arguments: string[];
  port: number;
  registry_folder_absolute: string;
  log_file_absolute: string;
  process_id_record_file_absolute: string;
}): RunningNpmScriptProgram {
  make_one_folder_that_git_ignores_itself(path.dirname(options.log_file_absolute));
  const log_descriptor = fs.openSync(options.log_file_absolute, "a");
  const child: ChildProcess = spawn("npm", options.npm_arguments, {
    cwd: REPOSITORY_ROOT_ABSOLUTE,
    env: build_environment_for_private_wrangler_programs(options.registry_folder_absolute),
    stdio: ["ignore", log_descriptor, log_descriptor],
    detached: true,
  });
  if (!child.pid) {
    throw new Error(`Could not start ${options.name_in_words}: the process did not get a process id.`);
  }
  const process_id = child.pid;
  remember_the_process_group_started_by_this_script(process_id);
  fs.appendFileSync(options.process_id_record_file_absolute, `${options.name_in_words}\tprocess group id ${process_id}\tport ${options.port}\n`);
  let whether_exited = false;
  let exit_code_it_ended_with: number | null = null;
  child.on("exit", (code) => {
    whether_exited = true;
    exit_code_it_ended_with = code;
  });
  const wait_for_exit = async (milliseconds: number) => {
    for (let waited = 0; waited < milliseconds && !whether_exited; waited += 200) {
      await sleep_for_milliseconds(200);
    }
  };
  return {
    name_in_words: options.name_in_words,
    process_id,
    port: options.port,
    log_file_absolute: options.log_file_absolute,
    whether_exited: () => whether_exited,
    exit_code: () => exit_code_it_ended_with,
    stop_whole_group_with_interrupt_first: async () => {
      const whether_the_group_is_alive = (): boolean => {
        try {
          process.kill(-process_id, 0);
          return true;
        } catch {
          return false;
        }
      };
      if (!whether_the_group_is_alive()) {
        forget_the_process_group_started_by_this_script(process_id);
        return `${options.name_in_words} (process group ${process_id}) had already stopped.`;
      }
      try {
        process.kill(-process_id, "SIGINT");
      } catch {
        /* it ended between the check and the signal */
      }
      await wait_for_exit(15_000);
      if (whether_the_group_is_alive()) {
        try {
          process.kill(-process_id, "SIGTERM");
        } catch {
          /* it ended between the check and the signal */
        }
        await wait_for_exit(5_000);
        if (whether_the_group_is_alive()) {
          try {
            process.kill(-process_id, "SIGKILL");
          } catch {
            /* it ended between the check and the signal */
          }
          // Give the kill a moment to be seen, then forget the group only once it is really gone:
          // a group that survives stays tracked, so the proof at exit still finds and prints it.
          for (let waited = 0; waited < 2_000 && whether_the_group_is_alive(); waited += 100) {
            await sleep_for_milliseconds(100);
          }
          if (whether_the_group_is_alive()) {
            return `${options.name_in_words} (process group ${process_id}) did not stop after SIGKILL either, so it stays tracked for the exit proof.`;
          }
          forget_the_process_group_started_by_this_script(process_id);
          return `${options.name_in_words} (process group ${process_id}) did not stop after SIGINT and SIGTERM, so it was killed.`;
        }
        forget_the_process_group_started_by_this_script(process_id);
        return `${options.name_in_words} (process group ${process_id}) needed SIGTERM after SIGINT.`;
      }
      forget_the_process_group_started_by_this_script(process_id);
      return `${options.name_in_words} (process group ${process_id}) stopped after SIGINT.`;
    },
  };
}

export type CurlTabWorld = {
  check_folder_absolute: string;
  registry_folder_absolute: string;
  /** One storage folder per program, because the emulator's own databases are shared by folder. */
  persist_folders_absolute: { dev_log_service: string; workbench_program: string; registrar: string };
  logs_folder_absolute: string;
  process_id_record_file_absolute: string;
  dev_log_service: RunningWranglerProgram;
  workbench_program: RunningWranglerProgram;
  registrar: RunningNpmScriptProgram;
  base_urls: { workbench_program: string; dev_log_service: string; registrar: string };
};

function start_the_dev_log_service(world: Pick<CurlTabWorld, "registry_folder_absolute" | "persist_folders_absolute" | "logs_folder_absolute" | "process_id_record_file_absolute">, log_name: string): RunningWranglerProgram {
  return start_one_wrangler_dev_program({
    name_in_words: "dev log service",
    working_directory_absolute: REPOSITORY_ROOT_ABSOLUTE,
    wrangler_dev_arguments: ["--config", "workbench/dev_log_service/wrangler.toml"],
    port: PRIVATE_PORTS.dev_log_service.port,
    inspector_port: NO_INSPECTOR_PORT,
    persist_to_folder_absolute: world.persist_folders_absolute.dev_log_service,
    registry_folder_absolute: world.registry_folder_absolute,
    log_file_absolute: path.join(world.logs_folder_absolute, `${log_name}.log`),
    process_id_record_file_absolute: world.process_id_record_file_absolute,
  });
}

/** Starts the three programs in the order the live check needs, waits for each to answer, and returns the running world. */
export async function start_the_three_programs_for_the_curl_tab_rows(): Promise<CurlTabWorld> {
  const check_folder_absolute = make_fresh_uniquely_named_folder_that_git_ignores_itself(REPOSITORY_ROOT_ABSOLUTE, "laptop_live_check_curl_tab_run");
  const registry_folder_absolute = path.join(check_folder_absolute, "wrangler_registry");
  const persist_folders_absolute = {
    dev_log_service: path.join(check_folder_absolute, "persisted_state_dev_log_service"),
    workbench_program: path.join(check_folder_absolute, "persisted_state_workbench_program"),
    registrar: path.join(check_folder_absolute, "persisted_state_registrar"),
  };
  const logs_folder_absolute = path.join(check_folder_absolute, "logs");
  const process_id_record_file_absolute = path.join(check_folder_absolute, "process_ids_started_by_this_check.txt");
  for (const folder of [registry_folder_absolute, ...Object.values(persist_folders_absolute), logs_folder_absolute]) {
    make_one_folder_that_git_ignores_itself(folder);
  }
  const base = { registry_folder_absolute, persist_folders_absolute, logs_folder_absolute, process_id_record_file_absolute };
  const base_urls = {
    workbench_program: `http://localhost:${PRIVATE_PORTS.workbench_program.port}`,
    dev_log_service: `http://localhost:${PRIVATE_PORTS.dev_log_service.port}`,
    registrar: `http://localhost:${PRIVATE_PORTS.registrar_copy.port}`,
  };
  const started: { stop: () => Promise<string> }[] = [];
  const stop_what_started_so_far = async () => {
    for (const program of started.reverse()) {
      console.log(await program.stop());
    }
  };
  try {
    const dev_log_service = start_the_dev_log_service(base, "dev_log_service_first_start");
    started.push({ stop: dev_log_service.stop_by_process_id_with_interrupt_first });
    await dev_log_service.wait_until_ready_or_fail_loudly(60_000);
    const dev_log_up = await wait_until_url_answers_with_status(`${base_urls.dev_log_service}/health`, 200, 60_000);
    if (!dev_log_up.answered) {
      throw new Error(`The dev log service did not answer /health on port ${PRIVATE_PORTS.dev_log_service.port}: ${dev_log_up.last_status_or_error}. Log: ${dev_log_service.log_file_absolute}`);
    }
    const workbench_program = start_one_wrangler_dev_program({
      registry_folder_absolute,
      process_id_record_file_absolute,
      persist_to_folder_absolute: persist_folders_absolute.workbench_program,
      name_in_words: "workbench program",
      working_directory_absolute: WORKBENCH_FOLDER_ABSOLUTE,
      wrangler_dev_arguments: ["--config", "workbench_program/wrangler.toml"],
      port: PRIVATE_PORTS.workbench_program.port,
      inspector_port: NO_INSPECTOR_PORT,
      log_file_absolute: path.join(logs_folder_absolute, "workbench_program.log"),
    });
    started.push({ stop: workbench_program.stop_by_process_id_with_interrupt_first });
    await workbench_program.wait_until_ready_or_fail_loudly(60_000);
    const workbench_up = await wait_until_url_answers_with_status(`${base_urls.workbench_program}/`, 200, 60_000);
    if (!workbench_up.answered) {
      throw new Error(`The workbench program did not answer GET / on port ${PRIVATE_PORTS.workbench_program.port}: ${workbench_up.last_status_or_error}. Log: ${workbench_program.log_file_absolute}`);
    }
    const registrar = start_one_npm_script_program_in_its_own_process_group({
      name_in_words: "registrar (npm run registrar-on-laptop)",
      npm_arguments: [
        "run",
        "registrar-on-laptop",
        "--",
        "--port",
        String(PRIVATE_PORTS.registrar_copy.port),
        "--inspector-port",
        String(NO_INSPECTOR_PORT),
        "--persist-to",
        persist_folders_absolute.registrar,
        "--show-interactive-dev-session=false",
      ],
      port: PRIVATE_PORTS.registrar_copy.port,
      registry_folder_absolute,
      log_file_absolute: path.join(logs_folder_absolute, "registrar.log"),
      process_id_record_file_absolute,
    });
    started.push({ stop: registrar.stop_whole_group_with_interrupt_first });
    const registrar_up = await wait_until_url_answers_with_status(`${base_urls.registrar}/health`, 200, 90_000);
    if (!registrar_up.answered) {
      throw new Error(`The registrar did not answer /health on port ${PRIVATE_PORTS.registrar_copy.port}: ${registrar_up.last_status_or_error}. Log: ${registrar.log_file_absolute}`);
    }
    return { check_folder_absolute, ...base, dev_log_service, workbench_program, registrar, base_urls };
  } catch (error) {
    await stop_what_started_so_far();
    throw error;
  }
}

/** Stops the dev log service by process id and starts a new one on the same port, folders and registry. */
export async function restart_only_the_dev_log_service(world: CurlTabWorld): Promise<{ stop_line: string; new_process_id: number }> {
  const stop_line = await world.dev_log_service.stop_by_process_id_with_interrupt_first();
  const restarted = start_the_dev_log_service(world, "dev_log_service_second_start");
  world.dev_log_service = restarted;
  const up = await wait_until_url_answers_with_status(`${world.base_urls.dev_log_service}/health`, 200, 60_000);
  if (!up.answered) {
    throw new Error(`The restarted dev log service did not answer /health: ${up.last_status_or_error}. Log: ${restarted.log_file_absolute}`);
  }
  return { stop_line, new_process_id: restarted.process_id };
}

export async function stop_the_three_programs_by_process_id(world: CurlTabWorld): Promise<string[]> {
  const lines: string[] = [];
  lines.push(await world.registrar.stop_whole_group_with_interrupt_first());
  lines.push(await world.workbench_program.stop_by_process_id_with_interrupt_first());
  lines.push(await world.dev_log_service.stop_by_process_id_with_interrupt_first());
  return lines;
}

/** True when nothing answers on the port any more. */
export async function whether_nothing_answers_on_port(port: number): Promise<boolean> {
  try {
    await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(2_000) });
    return false;
  } catch {
    return true;
  }
}

export type PollAnswerFields = {
  new_keys: string[] | undefined;
  generation: number | undefined;
  start_id: string | undefined;
  raw_answer: Record<string, unknown>;
};

/** One poll to the workbench program, with no tab open, the way the page sends it. */
export async function poll_the_workbench_program_with_no_tab_open(
  world: { base_urls: { workbench_program: string } },
  options: { last_generation?: number; last_start_id?: string; closed_keys?: string[] },
): Promise<PollAnswerFields> {
  const body: Record<string, unknown> = {
    poll_client_request_version: 1,
    which_screen_is_visible: "home",
    whether_home_rows_are_frozen: false,
    open_watch_tabs: [],
    ephemeral_watch_keys_closed_by_user_this_session: options.closed_keys ?? [],
    // The page always sends the laptop's time zone; a poll without it is refused from piece 10.2.
    laptop_time_zone_for_civil_day: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
  if (options.last_generation !== undefined) {
    body.last_poll_generation_seen_for_scratch_discovery = options.last_generation;
  }
  if (options.last_start_id !== undefined) {
    body.last_dev_log_service_start_id_seen = options.last_start_id;
  }
  const answer = await fetch_text_and_status(`${world.base_urls.workbench_program}/workbench/poll_tick`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (answer.status !== 200) {
    throw new Error(`The poll answered status ${answer.status}: ${answer.text.slice(0, 300)}`);
  }
  const parsed = JSON.parse(answer.text) as Record<string, unknown>;
  const keys = parsed.new_ephemeral_watch_keys_to_open_tabs_for;
  return {
    new_keys: Array.isArray(keys) ? keys.map(String) : undefined,
    generation: typeof parsed.poll_generation_for_scratch_discovery === "number" ? parsed.poll_generation_for_scratch_discovery : undefined,
    start_id: typeof parsed.dev_log_service_start_id === "string" ? parsed.dev_log_service_start_id : undefined,
    raw_answer: parsed,
  };
}

export function describe_the_scratch_part_of_a_poll_answer(answer: PollAnswerFields): string {
  if (answer.new_keys === undefined) {
    return `the answer has no new_ephemeral_watch_keys_to_open_tabs_for list (answer fields: ${Object.keys(answer.raw_answer).join(", ")})`;
  }
  return `new keys [${answer.new_keys.join(", ")}], generation ${answer.generation}, start id ${answer.start_id}`;
}

function read_the_outcome_in_the_curl_answer(answer_text: string): string {
  try {
    return String((JSON.parse(answer_text) as { result?: { outcome?: string } }).result?.outcome ?? `no result.outcome in: ${answer_text.slice(0, 200)}`);
  } catch {
    return `not JSON: ${answer_text.slice(0, 200)}`;
  }
}

/** Polls with the same watermark until at least one new key shows up (or ten seconds pass). */
async function wait_for_new_keys_to_appear(world: CurlTabWorld, options: { last_generation?: number; last_start_id?: string; closed_keys?: string[] }): Promise<PollAnswerFields | undefined> {
  return wait_for_something_to_appear(async () => {
    const answer = await poll_the_workbench_program_with_no_tab_open(world, options).catch(() => undefined);
    return answer && answer.new_keys && answer.new_keys.length > 0 ? answer : undefined;
  });
}


export type WhatTheFirstTwoPollsAndTheCurlLeft = {
  watermark_before_the_curl: PollAnswerFields;
  key_found_by_the_poll: string | undefined;
  watermark_after_the_curl: PollAnswerFields | undefined;
};

async function run_row_one_curl_gives_the_saved_answer_and_the_next_poll_returns_exactly_one_new_key(world: CurlTabWorld): Promise<{ row: LiveRowResult; left: WhatTheFirstTwoPollsAndTheCurlLeft | undefined }> {
  const seen_lines: string[] = [];
  const watermark_before = await poll_the_workbench_program_with_no_tab_open(world, {});
  seen_lines.push(`Poll before any curl: ${describe_the_scratch_part_of_a_poll_answer(watermark_before)}`);
  const curl = send_the_locked_curl_to_the_registrar_copy();
  const outcome = read_the_outcome_in_the_curl_answer(curl.answer_text);
  seen_lines.push(`Curl exit code ${curl.exit_code}; result.outcome in the answer: ${outcome}`);
  const first_answer = await wait_for_new_keys_to_appear(world, { last_generation: watermark_before.generation, last_start_id: watermark_before.start_id });
  seen_lines.push(`Poll after the curl, with the watermark from before it: ${first_answer ? describe_the_scratch_part_of_a_poll_answer(first_answer) : "no new key appeared within 10 seconds"}`);
  await sleep_for_milliseconds(1_500);
  const second_answer = await poll_the_workbench_program_with_no_tab_open(world, { last_generation: watermark_before.generation, last_start_id: watermark_before.start_id });
  seen_lines.push(`Same poll again 1.5 seconds later: ${describe_the_scratch_part_of_a_poll_answer(second_answer)}`);
  const key = first_answer?.new_keys?.[0];
  const next_answer = first_answer ? await poll_the_workbench_program_with_no_tab_open(world, { last_generation: first_answer.generation, last_start_id: first_answer.start_id }) : undefined;
  seen_lines.push(`Poll with the watermark the first answer gave: ${next_answer ? describe_the_scratch_part_of_a_poll_answer(next_answer) : "not sent, there was no first answer"}`);
  /* From piece 10.2 a delivery cannot be sent straight to the service's open address (it answers 404,
     T14). The once-only behaviour is shown by the two polls with the old watermark and the poll
     after the watermark moved on. */
  const passed =
    outcome === "situation_write_save_done" &&
    first_answer?.new_keys?.length === 1 &&
    second_answer.new_keys?.length === 1 &&
    second_answer.new_keys[0] === key &&
    next_answer?.new_keys?.length === 0;
  return {
    row: { row_in_words: "The locked curl is answered situation_write_save_done and the next poll with no open tab returns exactly one new temporary run key, once, and none after the watermark moves on", passed, seen_lines },
    left: key ? { watermark_before_the_curl: watermark_before, key_found_by_the_poll: key, watermark_after_the_curl: first_answer } : undefined,
  };
}

async function run_row_a_health_request_to_the_registrar_returns_no_new_key(world: CurlTabWorld, watermark: PollAnswerFields | undefined): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const before = await poll_the_workbench_program_with_no_tab_open(world, { last_generation: watermark?.generation, last_start_id: watermark?.start_id });
  seen_lines.push(`Poll before the health request: ${describe_the_scratch_part_of_a_poll_answer(before)}`);
  const health = await fetch_text_and_status(`${world.base_urls.registrar}/health`);
  seen_lines.push(`GET /health on the registrar answered status ${health.status}`);
  const after = await wait_three_seconds_then_look_once(() => poll_the_workbench_program_with_no_tab_open(world, { last_generation: watermark?.generation, last_start_id: watermark?.start_id }));
  seen_lines.push(`Poll three seconds after it: ${describe_the_scratch_part_of_a_poll_answer(after)}`);
  const passed = health.status === 200 && before.new_keys?.length === 0 && after.new_keys !== undefined && after.new_keys.length === 0;
  return { row_in_words: "A health request to the registrar leaves no new temporary run key", passed, seen_lines };
}

async function run_row_a_closed_key_and_a_deleted_bucket_are_never_returned(world: CurlTabWorld, key: string | undefined, start_id: string | undefined): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  if (!key) {
    return { row_in_words: "A key in the closed list, and a key whose bucket was deleted, are never returned", passed: false, seen_lines: ["There was no key from the first row to test with."] };
  }
  seen_lines.push(`Key under test: ${key}`);
  const control = await poll_the_workbench_program_with_no_tab_open(world, { last_generation: 0, last_start_id: start_id, closed_keys: [] });
  seen_lines.push(`Control, from generation 0 and an empty closed list: ${describe_the_scratch_part_of_a_poll_answer(control)}`);
  const with_closed = await poll_the_workbench_program_with_no_tab_open(world, { last_generation: 0, last_start_id: start_id, closed_keys: [key] });
  seen_lines.push(`Poll from generation 0 with the key in the closed list: ${describe_the_scratch_part_of_a_poll_answer(with_closed)}`);
  const deleted = await fetch_text_and_status(`${world.base_urls.workbench_program}/workbench/scratch_delete_bucket`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ephemeral_watch_key_for_tier_2: key }),
  });
  seen_lines.push(`Deleting the bucket answered status ${deleted.status}: ${deleted.text.slice(0, 120)}`);
  const after_delete = await poll_the_workbench_program_with_no_tab_open(world, { last_generation: 0, last_start_id: start_id, closed_keys: [] });
  seen_lines.push(`Poll from generation 0 with an empty closed list after the delete: ${describe_the_scratch_part_of_a_poll_answer(after_delete)}`);
  /* From piece 10.2 a delivery cannot be sent straight to the service's open address (404, T14):
     the deleted bucket's key staying gone is shown by polling from generation 0 again. */
  const passed =
    (control.new_keys ?? []).includes(key) &&
    with_closed.new_keys !== undefined &&
    !with_closed.new_keys.includes(key) &&
    deleted.status === 200 &&
    after_delete.new_keys !== undefined &&
    !after_delete.new_keys.includes(key);
  return { row_in_words: "A key in the closed list is not returned, and a key whose bucket was deleted is not returned from generation 0 either (the control shows the key is returned when it is neither closed nor deleted)", passed, seen_lines };
}

async function run_row_after_the_dev_log_service_restarts_the_next_curl_gives_exactly_one_new_key_for_the_old_watermark(world: CurlTabWorld, old_watermark: PollAnswerFields | undefined): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  if (!old_watermark || old_watermark.generation === undefined || old_watermark.start_id === undefined) {
    return { row_in_words: "After the dev log service restarts, the next curl gives exactly one new key for the old watermark", passed: false, seen_lines: ["There was no watermark from before the restart to test with."] };
  }
  seen_lines.push(`Watermark from before the restart: generation ${old_watermark.generation}, start id ${old_watermark.start_id}`);
  const restarted = await restart_only_the_dev_log_service(world);
  seen_lines.push(restarted.stop_line);
  seen_lines.push(`Dev log service started again, process id ${restarted.new_process_id}`);
  /* The programs that call the log service through a binding may need a moment to find the new process. */
  await wait_for_something_to_appear(async () => {
    const answer = await poll_the_workbench_program_with_no_tab_open(world, { last_generation: old_watermark.generation, last_start_id: old_watermark.start_id }).catch(() => undefined);
    return answer && answer.start_id !== undefined && answer.start_id !== old_watermark.start_id ? answer : undefined;
  });
  const curl = send_the_locked_curl_to_the_registrar_copy();
  const outcome = read_the_outcome_in_the_curl_answer(curl.answer_text);
  seen_lines.push(`Curl exit code ${curl.exit_code}; result.outcome in the answer: ${outcome}`);
  const answer = await wait_for_new_keys_to_appear(world, { last_generation: old_watermark.generation, last_start_id: old_watermark.start_id });
  seen_lines.push(`Poll with the old generation and the old start id: ${answer ? describe_the_scratch_part_of_a_poll_answer(answer) : "no new key appeared within 10 seconds"}`);
  await sleep_for_milliseconds(1_500);
  const again = await poll_the_workbench_program_with_no_tab_open(world, { last_generation: old_watermark.generation, last_start_id: old_watermark.start_id });
  seen_lines.push(`Same poll again 1.5 seconds later: ${describe_the_scratch_part_of_a_poll_answer(again)}`);
  const passed = outcome === "situation_write_save_done" && answer?.new_keys?.length === 1 && again.new_keys?.length === 1 && answer.start_id !== old_watermark.start_id;
  return { row_in_words: "After the dev log service restarts, the next curl gives exactly one new key for the old generation and old start id, and the start id is a new one", passed, seen_lines };
}

export async function run_the_rows_that_use_the_three_programs(world: CurlTabWorld): Promise<LiveRowResult[]> {
  const results: LiveRowResult[] = [];
  const first = await run_row_one_curl_gives_the_saved_answer_and_the_next_poll_returns_exactly_one_new_key(world);
  results.push(first.row);
  const watermark_after_the_first_curl = first.left?.watermark_after_the_curl;
  results.push(await run_row_a_health_request_to_the_registrar_returns_no_new_key(world, watermark_after_the_first_curl));
  results.push(await run_row_a_closed_key_and_a_deleted_bucket_are_never_returned(world, first.left?.key_found_by_the_poll, watermark_after_the_first_curl?.start_id));
  results.push(await run_row_after_the_dev_log_service_restarts_the_next_curl_gives_exactly_one_new_key_for_the_old_watermark(world, watermark_after_the_first_curl));
  results.push(await run_row_unknown_workbench_operation_answers_400(world));
  results.push(await run_row_malformed_workbench_operation_answers_400(world));
  results.push(await run_row_home_day_follows_the_laptop_zone(world));
  results.push(await run_row_looked_at_scratch_tab_draws_the_scratch_run(world, first.left?.key_found_by_the_poll));
  results.push(await run_row_restored_scratch_tab_says_its_lines_are_gone(world, first.left?.key_found_by_the_poll));
  results.push(await run_row_stopping_the_dev_log_service_takes_both_stores_down(world));
  return results;
}

async function poll_the_workbench_program_with_body(world: CurlTabWorld, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const answer = await fetch_text_and_status(`${world.base_urls.workbench_program}/workbench/poll_tick`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      laptop_time_zone_for_civil_day: Intl.DateTimeFormat().resolvedOptions().timeZone,
      ...body,
    }),
  });
  if (answer.status !== 200) {
    throw new Error(`The poll answered status ${answer.status}: ${answer.text.slice(0, 300)}`);
  }
  return JSON.parse(answer.text) as Record<string, unknown>;
}

async function run_row_unknown_workbench_operation_answers_400(world: CurlTabWorld): Promise<LiveRowResult> {
  const response = await fetch(`${world.base_urls.dev_log_service}/`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ operation: "not_a_real_workbench_operation" }),
  });
  const text = await response.text();
  return {
    row_in_words: "An unknown workbench operation to the log service's open address answers 404 (from piece 10.2 the operations are behind the private door, which answers 400)",
    passed: response.status === 404,
    seen_lines: [`Status ${response.status}; body starts: ${text.slice(0, 160)}`],
  };
}

async function run_row_malformed_workbench_operation_answers_400(world: CurlTabWorld): Promise<LiveRowResult> {
  const response = await fetch(`${world.base_urls.dev_log_service}/`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ operation: "scratch_delete_bucket" }),
  });
  const text = await response.text();
  return {
    row_in_words: "A malformed workbench operation to the log service's open address answers 404 (from piece 10.2 the operations are behind the private door, which answers 400)",
    passed: response.status === 404,
    seen_lines: [`Status ${response.status}; body starts: ${text.slice(0, 160)}`],
  };
}

function civil_day_in_zone(time_zone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: time_zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

async function run_row_home_day_follows_the_laptop_zone(world: CurlTabWorld): Promise<LiveRowResult> {
  const utc_day = new Date().toISOString().slice(0, 10);
  const zones = ["America/Los_Angeles", "Pacific/Honolulu", "Pacific/Kiritimati", "Asia/Kolkata"];
  const zone = zones.find((name) => civil_day_in_zone(name) !== utc_day) ?? "America/Los_Angeles";
  const laptop_day = civil_day_in_zone(zone);
  const answer = await poll_the_workbench_program_with_body(world, {
    poll_client_request_version: 1,
    which_screen_is_visible: "home",
    whether_home_rows_are_frozen: false,
    open_watch_tabs: [],
    laptop_time_zone_for_civil_day: zone,
  });
  const home = answer.home_screen_slice as { today_day_key?: string; day_words?: string } | undefined;
  const seen = `UTC day ${utc_day}; zone ${zone} civil day ${laptop_day}; Home today key ${home?.today_day_key}; day words ${JSON.stringify(home?.day_words)}`;
  return {
    row_in_words: "Home's today follows the laptop civil day named by the page, not the UTC day",
    passed: laptop_day !== utc_day && home?.today_day_key === laptop_day && home?.today_day_key !== utc_day,
    seen_lines: [seen],
  };
}

async function run_row_looked_at_scratch_tab_draws_the_scratch_run(world: CurlTabWorld, scratch_key: string | undefined): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const seed = await fetch(`${world.base_urls.workbench_program}/workbench/seed_one_finished_tier_1_attempt_for_laptop_home_visual`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  const seed_text = await seed.text();
  let kept: string | undefined;
  try {
    kept = (JSON.parse(seed_text) as { recording_key?: string }).recording_key;
  } catch {
    kept = undefined;
  }
  seen_lines.push(`Seed of a kept run answered ${seed.status}; kept key ${kept ?? "none"}; body starts: ${seed_text.slice(0, 120)}`);
  const before = await poll_the_workbench_program_with_no_tab_open(world, {});
  const curl = send_the_locked_curl_to_the_registrar_copy();
  seen_lines.push(`Fresh curl exit ${curl.exit_code}`);
  const fresh = await wait_for_new_keys_to_appear(world, { last_generation: before.generation, last_start_id: before.start_id });
  const key = fresh?.new_keys?.[0];
  if (!key || key === scratch_key) {
    return {
      row_in_words: "With a kept tab open and the scratch tab sent first, the strip key is the scratch key and the map holds accept_situation_write",
      passed: false,
      seen_lines: [...seen_lines, `No new scratch key appeared after the fresh curl. Old key was ${scratch_key ?? "none"}.`],
    };
  }
  const open_watch_tabs: Record<string, unknown>[] = [
    {
      which_watched_recording_tier: "tier_2",
      ephemeral_watch_key_for_tier_2: key,
      display_line_number_after_which_to_read: 0,
      client_known_line_identities: [],
    },
  ];
  if (kept) {
    open_watch_tabs.push({
      which_watched_recording_tier: "tier_1",
      recording_key_for_tier_1: kept,
      display_line_number_after_which_to_read: 0,
      client_known_line_identities: [],
    });
  }
  const drawn = await wait_for_something_to_appear(async () => {
    const answer = await poll_the_workbench_program_with_body(world, {
      poll_client_request_version: 1,
      which_screen_is_visible: "run_tab",
      whether_home_rows_are_frozen: false,
      open_watch_tabs,
    });
    const strip = answer.run_strip_screen_slice as { recording_key?: string } | undefined;
    const boxes = ((answer.run_map_layout_slice as { layout?: { boxes?: Array<{ function_name?: string }> } } | undefined)?.layout?.boxes ?? []);
    const holds = boxes.some((box) => box.function_name === "accept_situation_write");
    if (strip?.recording_key === key && holds) {
      return { strip_key: strip.recording_key, holds, box_count: boxes.length };
    }
    return undefined;
  });
  seen_lines.push(`Scratch key ${key}; kept key ${kept ?? "none"}`);
  seen_lines.push(
    drawn
      ? `Strip key ${drawn.strip_key}; map holds accept_situation_write: ${drawn.holds}; box count ${drawn.box_count}`
      : "The scratch run's map never showed accept_situation_write within 10 seconds",
  );
  return {
    row_in_words: "With a kept tab open and the scratch tab sent first, the strip key is the scratch key and the map holds accept_situation_write",
    passed: Boolean(kept) && curl.exit_code === 0 && drawn?.strip_key === key && drawn.holds === true && drawn.strip_key !== kept,
    seen_lines,
  };
}

async function run_row_restored_scratch_tab_says_its_lines_are_gone(world: CurlTabWorld, scratch_key: string | undefined): Promise<LiveRowResult> {
  if (!scratch_key) {
    return { row_in_words: "A restored scratch tab whose lines are gone is marked gone", passed: false, seen_lines: ["There was no scratch key from before the log service restart."] };
  }
  const answer = await poll_the_workbench_program_with_body(world, {
    poll_client_request_version: 1,
    which_screen_is_visible: "run_tab",
    whether_home_rows_are_frozen: false,
    open_watch_tabs: [
      {
        which_watched_recording_tier: "tier_2",
        ephemeral_watch_key_for_tier_2: scratch_key,
        display_line_number_after_which_to_read: 0,
        client_known_line_identities: [],
      },
    ],
  });
  const strip = answer.run_strip_screen_slice as { recording_key?: string; whether_temporary_run_lines_are_gone?: boolean; state_word?: string } | undefined;
  return {
    row_in_words: "After the log service restarts, a scratch tab whose whole record from 0 is empty is marked as lines gone, and is not treated as a live run",
    passed: strip?.recording_key === scratch_key && strip?.whether_temporary_run_lines_are_gone === true && strip?.state_word !== "running",
    seen_lines: [`Strip key ${strip?.recording_key}; lines gone ${String(strip?.whether_temporary_run_lines_are_gone)}; state ${strip?.state_word}`],
  };
}

/**
 * The dev log service is stopped, and from piece 10.3 (point E) it owns the shared run store's
 * Durable Object class, so one stopped process takes both stores down. The page must say both
 * cannot be reached, in the exact both-down words, and never an empty line that could be read
 * as "nothing ran". The log-only words need a world where only the log service is unreachable:
 * the gate pool makes that world by stubbing the one binding (story_lines_from_the_right_store.spec.ts).
 */
async function run_row_stopping_the_dev_log_service_takes_both_stores_down(world: CurlTabWorld): Promise<LiveRowResult> {
  const stop_line = await world.dev_log_service.stop_by_process_id_with_interrupt_first();
  let message = "";
  let log_reachable: unknown;
  let runs_reachable: unknown;
  try {
    const answer = await poll_the_workbench_program_with_body(world, {
      poll_client_request_version: 1,
      which_screen_is_visible: "home",
      whether_home_rows_are_frozen: false,
      open_watch_tabs: [],
    });
    const reach = answer.reachability as { reachability_message_for_page?: string; whether_dev_log_service_binding_reachable?: boolean; whether_run_store_binding_reachable?: boolean } | undefined;
    message = reach?.reachability_message_for_page ?? "";
    log_reachable = reach?.whether_dev_log_service_binding_reachable;
    runs_reachable = reach?.whether_run_store_binding_reachable;
  } finally {
    const restarted = start_the_dev_log_service(world, "dev_log_service_after_reachability_row");
    world.dev_log_service = restarted;
    await wait_until_url_answers_with_status(`${world.base_urls.dev_log_service}/health`, 200, 60_000);
  }
  const wanted = "The log service cannot be reached, and the workbench could not reach where runs are kept, so this screen may be missing runs. It is not saying that nothing ran.";
  return {
    row_in_words: "When the dev log service is stopped, both stores are unreachable (it owns the run store), so the screen says both cannot be reached in the exact both-down words, and never an empty screen that reads as nothing ran",
    passed: log_reachable === false && runs_reachable === false && message === wanted,
    seen_lines: [stop_line, `Log reachable ${String(log_reachable)}; runs reachable ${String(runs_reachable)}; words: ${message}`],
  };
}

/* ---------------------------------------------------------------------------------------------
 * Launcher rows: `npm run workbench-on-laptop` starts both programs, says which port is taken,
 * stops the other when one dies, and stops both on Ctrl+C.
 * ------------------------------------------------------------------------------------------- */

/** The launcher gives each program its own process group, so the programs are found by what their command line holds. The persist folder is new for every run, so it names only this run's programs. */
function find_process_ids_whose_command_line_contains_all(texts: string[]): number[] {
  const found: number[] = [];
  for (const entry of fs.readdirSync("/proc")) {
    if (!/^\d+$/.test(entry) || Number(entry) === process.pid) {
      continue;
    }
    try {
      const command_line = fs.readFileSync(`/proc/${entry}/cmdline`, "utf8").split("\0").join(" ");
      if (texts.every((text) => command_line.includes(text))) {
        found.push(Number(entry));
      }
    } catch {
      /* the process ended while looking */
    }
  }
  return found;
}

function start_the_launcher_through_npm(options: { check_folder_absolute: string; log_name: string; workbench_port: number; log_service_port: number }): RunningNpmScriptProgram {
  const registry = path.join(options.check_folder_absolute, "launcher_registry");
  const persist = path.join(options.check_folder_absolute, "launcher_persisted_state");
  make_one_folder_that_git_ignores_itself(persist);
  return start_one_npm_script_program_in_its_own_process_group({
    name_in_words: "launcher (npm run workbench-on-laptop)",
    npm_arguments: ["run", "workbench-on-laptop", "--", "--workbench-port", String(options.workbench_port), "--log-service-port", String(options.log_service_port), "--persist-to", persist],
    port: options.workbench_port,
    registry_folder_absolute: registry,
    log_file_absolute: path.join(options.check_folder_absolute, "logs", `${options.log_name}.log`),
    process_id_record_file_absolute: path.join(options.check_folder_absolute, "process_ids_started_by_this_check.txt"),
  });
}

async function wait_until_a_program_has_exited(program: RunningNpmScriptProgram, milliseconds: number): Promise<boolean> {
  for (let waited = 0; waited < milliseconds && !program.whether_exited(); waited += 200) {
    await sleep_for_milliseconds(200);
  }
  return program.whether_exited();
}

/** Waits for an address to answer, and gives up early when the launcher that should serve it has already ended. */
async function wait_until_address_answers_or_launcher_ends(url: string, launcher: RunningNpmScriptProgram, milliseconds: number): Promise<boolean> {
  for (let waited = 0; waited < milliseconds && !launcher.whether_exited(); waited += 500) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
      if (response.status === 200) {
        return true;
      }
    } catch {
      /* not up yet */
    }
    await sleep_for_milliseconds(500);
  }
  return false;
}

function wait_for_a_server_on_a_port_that_answers_every_request(port: number): Promise<http.Server> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((_request, response) => {
      response.end("a program that is not the workbench holds this port");
    });
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

export async function run_the_launcher_rows(check_folder_absolute: string): Promise<LiveRowResult[]> {
  const results: LiveRowResult[] = [];
  const workbench_port = PRIVATE_PORTS.workbench_program.port;
  const log_service_port = PRIVATE_PORTS.dev_log_service.port;

  /* Row: a port already in use. Nothing is started, the message names the port, exit 1. */
  {
    const seen_lines: string[] = [];
    const blocker = await wait_for_a_server_on_a_port_that_answers_every_request(log_service_port);
    let launcher: RunningNpmScriptProgram | undefined;
    try {
      launcher = start_the_launcher_through_npm({ check_folder_absolute, log_name: "launcher_port_taken", workbench_port, log_service_port });
      const exited = await wait_until_a_program_has_exited(launcher, 90_000);
      const workbench_port_closed = await whether_nothing_answers_on_port(workbench_port);
      const wrangler_processes = find_process_ids_whose_command_line_contains_all(["wrangler", path.join(check_folder_absolute, "launcher_persisted_state")]);
      if (!exited) {
        seen_lines.push(await launcher.stop_whole_group_with_interrupt_first());
      }
      const log_text = fs.existsSync(launcher.log_file_absolute) ? fs.readFileSync(launcher.log_file_absolute, "utf8") : "";
      const log_tail = log_text.split("\n").slice(-12).join("\n");
      seen_lines.push(`Launcher exited by itself: ${exited}. Port ${workbench_port} answers nothing: ${workbench_port_closed}. wrangler processes of this launcher left: ${wrangler_processes.length}.`);
      seen_lines.push(`Last lines the launcher printed:\n${log_tail}`);
      seen_lines.push(`Exit code the command ended with: ${launcher.exit_code()}`);
      results.push({
        row_in_words: "The launcher finds the log service port taken, says in its own words which port, starts nothing, and exits with 1",
        passed:
          exited &&
          launcher.exit_code() === 1 &&
          workbench_port_closed &&
          wrangler_processes.length === 0 &&
          log_text.includes(`Port ${log_service_port} is already in use`),
        seen_lines,
      });
    } finally {
      // Whatever happened in the row, the launcher's group is stopped before the next row.
      if (launcher) {
        await launcher.stop_whole_group_with_interrupt_first();
      }
      await new Promise<void>((resolve) => blocker.close(() => resolve()));
    }
  }

  /* Row: both start, both addresses are printed, Ctrl+C stops both. */
  {
    const seen_lines: string[] = [];
    const launcher = start_the_launcher_through_npm({ check_folder_absolute, log_name: "launcher_normal", workbench_port, log_service_port });
    try {
      const log_up = { answered: await wait_until_address_answers_or_launcher_ends(`http://localhost:${log_service_port}/health`, launcher, 90_000) };
      const workbench_up = { answered: await wait_until_address_answers_or_launcher_ends(`http://localhost:${workbench_port}/`, launcher, 90_000) };
      seen_lines.push(`Log service /health answered 200: ${log_up.answered}. Workbench program GET / answered 200: ${workbench_up.answered}.`);
      await sleep_for_milliseconds(1_500);
      const log_text_when_ready = fs.readFileSync(launcher.log_file_absolute, "utf8");
      const both_addresses_printed = log_text_when_ready.includes(`http://localhost:${workbench_port}`) && log_text_when_ready.includes(`http://localhost:${log_service_port}`);
      seen_lines.push(`Both addresses printed: ${both_addresses_printed}`);
      let poll_summary = "not sent";
      let reached_the_log_service_through_the_program = false;
      try {
        const poll = await poll_the_workbench_program_with_no_tab_open({ base_urls: { workbench_program: `http://localhost:${workbench_port}` } }, {});
        const reachability = poll.raw_answer.reachability as { whether_dev_log_service_binding_reachable?: boolean } | undefined;
        reached_the_log_service_through_the_program = reachability?.whether_dev_log_service_binding_reachable === true && poll.new_keys !== undefined;
        poll_summary = `${describe_the_scratch_part_of_a_poll_answer(poll)}; log service reachable from the program: ${reachability?.whether_dev_log_service_binding_reachable}`;
      } catch (error) {
        poll_summary = `poll failed: ${error instanceof Error ? error.message : String(error)}`;
      }
      seen_lines.push(`A poll through the launcher's workbench program: ${poll_summary}`);
      const stop_line = await launcher.stop_whole_group_with_interrupt_first();
      seen_lines.push(stop_line);
      const workbench_closed = await whether_nothing_answers_on_port(workbench_port);
      const log_closed = await whether_nothing_answers_on_port(log_service_port);
      seen_lines.push(`After Ctrl+C: port ${workbench_port} answers nothing: ${workbench_closed}; port ${log_service_port} answers nothing: ${log_closed}.`);
      results.push({
        row_in_words: "The launcher starts the log service and then the workbench program, prints both addresses, the program reaches the log service, and Ctrl+C stops both",
        passed: log_up.answered && workbench_up.answered && both_addresses_printed && reached_the_log_service_through_the_program && workbench_closed && log_closed,
        seen_lines,
      });
    } finally {
      await launcher.stop_whole_group_with_interrupt_first();
    }
  }

  /* Row: one program dies, the launcher stops the other and exits. */
  {
    const seen_lines: string[] = [];
    const launcher = start_the_launcher_through_npm({ check_folder_absolute, log_name: "launcher_one_program_dies", workbench_port, log_service_port });
    try {
      const log_up = { answered: await wait_until_address_answers_or_launcher_ends(`http://localhost:${log_service_port}/health`, launcher, 90_000) };
      const workbench_up = { answered: await wait_until_address_answers_or_launcher_ends(`http://localhost:${workbench_port}/`, launcher, 90_000) };
      seen_lines.push(`Both answered before the kill: ${log_up.answered && workbench_up.answered}`);
      const victims = find_process_ids_whose_command_line_contains_all(["wrangler", `--port ${workbench_port}`, path.join(check_folder_absolute, "launcher_persisted_state")]);
      seen_lines.push(`Killing (SIGKILL) the workbench program's wrangler process(es) started by this launcher: ${victims.join(", ") || "none found"}`);
      for (const victim of victims) {
        process.kill(victim, "SIGKILL");
      }
      const exited = await wait_until_a_program_has_exited(launcher, 30_000);
      if (!exited) {
        seen_lines.push(await launcher.stop_whole_group_with_interrupt_first());
      }
      const log_closed = await whether_nothing_answers_on_port(log_service_port);
      const workbench_closed = await whether_nothing_answers_on_port(workbench_port);
      const log_text = fs.readFileSync(launcher.log_file_absolute, "utf8");
      seen_lines.push(`Launcher exited by itself: ${exited}. Port ${log_service_port} answers nothing: ${log_closed}. Port ${workbench_port} answers nothing: ${workbench_closed}.`);
      seen_lines.push(`Last lines the launcher printed:\n${log_text.split("\n").slice(-12).join("\n")}`);
      seen_lines.push(`Exit code the command ended with: ${launcher.exit_code()}`);
      results.push({
        row_in_words: "When the workbench program dies, the launcher stops the log service, says in its own words that the workbench program stopped, and exits with 1",
        passed: victims.length > 0 && exited && launcher.exit_code() === 1 && log_closed && workbench_closed && log_text.includes("The workbench program stopped"),
        seen_lines,
      });
    } finally {
      await launcher.stop_whole_group_with_interrupt_first();
    }
  }
  return results;
}

/* ---------------------------------------------------------------------------------------------
 * Main: only when this file is the one that was started.
 * ------------------------------------------------------------------------------------------- */

async function run_everything_and_print_it(): Promise<{ code: number; run_folder_absolute: string }> {
  const world = await start_the_three_programs_for_the_curl_tab_rows();
  console.log(`Run folder: ${world.check_folder_absolute}`);
  console.log(`Process ids started: workbench program ${world.workbench_program.process_id}, dev log service ${world.dev_log_service.process_id}, registrar process group ${world.registrar.process_id}`);
  let results: LiveRowResult[] = [];
  let error: unknown;
  try {
    results = await run_the_rows_that_use_the_three_programs(world);
  } catch (caught) {
    error = caught;
  }
  const stop_lines = await stop_the_three_programs_by_process_id(world);
  for (const line of stop_lines) {
    console.log(line);
  }
  try {
    results.push(...(await run_the_launcher_rows(world.check_folder_absolute)));
  } catch (caught) {
    error ??= caught;
  }
  for (const row of results) {
    console.log(`\n${row.passed ? "PASS" : "FAIL"}: ${row.row_in_words}`);
    for (const line of row.seen_lines) {
      console.log(`  ${line}`);
    }
  }
  for (const port of [PRIVATE_PORTS.workbench_program.port, PRIVATE_PORTS.dev_log_service.port, PRIVATE_PORTS.registrar_copy.port]) {
    console.log(`Port ${port} answers nothing after the check: ${await whether_nothing_answers_on_port(port)}`);
  }
  if (error) {
    console.log(`\nThe check stopped with an error: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  }
  console.log(`\nProcess ids written to ${world.process_id_record_file_absolute}:`);
  console.log(fs.readFileSync(world.process_id_record_file_absolute, "utf8"));
  return {
    code: !error && results.length > 0 && results.every((row) => row.passed) ? 0 : 1,
    run_folder_absolute: world.check_folder_absolute,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const run = await run_everything_and_print_it();
  // The exit proof may have found a surviving process group; then the run fails whatever the rows said.
  const final_code = exit_code_for_a_run_that_may_have_left_a_process(run.code);
  remove_or_keep_the_run_folders_when_the_run_ends({ run_folders_absolute: [run.run_folder_absolute], whether_the_run_ended_well: final_code === 0 });
  process.exit(final_code);
}