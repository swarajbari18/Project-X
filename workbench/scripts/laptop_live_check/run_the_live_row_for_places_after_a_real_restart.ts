/**
 * Live row 10.2-places-after-restart: "Run the Bloom story, restart the log service, then open
 * the attempt. Read the drawn map: every box still shows its function and class name. Broken
 * version: the names come only from the log service's memory, so the boxes are nameless after
 * the restart."
 *
 * The world is the three-process laptop topology plus one small story runner Worker:
 *   - workbench program, dev log service, the real registrar copy and the story runner, on the
 *     live-check ports (base, base+1, base+2, base+3),
 *     each a real wrangler dev program with this row's own --persist-to and one registry folder;
 *   - the story runner (the last live-check port, base+3) imports the Bloom write story and hands
 *     each of the four situation store Durable Objects the recording door value with the product's
 *     own `write_the_recording_door_value()`, so the store objects' lines join the story's
 *     recording as the mark would do in the instrumented copy. It hosts the four store classes
 *     from the registrar's built instrumented copy as its own Durable Objects, because a Wrangler
 *     dev Durable Object binding to another dev session goes through the outbound proxy and drops
 *     `state.id.name` (the store classes check their own name, R35); hosted in one Worker the real
 *     `state.id.name` path runs.
 * The story's kept run is stored by the dev log service under its own --persist-to folder. The
 * attempt is opened by reading that run from the run store through the runner's own binding and
 * drawing it with the product's layout function, before and after the log service is restarted
 * on the same folder.
 *
 * The broken version is the product's fault switch, passed on the service's own start command:
 * `--var WORKBENCH_GATE_FAULT_FOR_ONE_ROW:serve_the_place_names_from_memory_only` makes the run
 * store serve place names from an in-memory map filled on append, so names show before the
 * restart and are gone after it, and the same law check fails.
 *
 * Run from the repository root with:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_live_row_for_places_after_a_real_restart.ts
 *
 * Rejected: reading the place names from the log service's memory (they must come from its store,
 * so they survive a restart); a folder list asserted with `some` instead of every box's name.
 */
import path from "node:path";
import { pathToFileURL } from "node:url";

import { read_recorded_run_from_dev_log_lines } from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import type { DevLogPlaceRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import type { LiveRowResult } from "./small_helpers_for_live_rows";
import { fetch_text_and_status } from "./small_helpers_for_live_rows";
import { make_fresh_uniquely_named_folder_that_git_ignores_itself, make_one_folder_that_git_ignores_itself } from "./make_fresh_folder_that_git_ignores_itself";
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./remove_or_keep_the_run_folders_when_the_run_ends";
import {
  PRIVATE_PORTS,
  exit_code_for_a_run_that_may_have_left_a_process,
  start_one_wrangler_dev_program,
  wait_until_url_answers_with_status,
  type RunningWranglerProgram,
} from "./start_and_stop_wrangler_programs_on_private_ports";
import {
  start_one_npm_script_program_in_its_own_process_group,
  type RunningNpmScriptProgram,
} from "./run_the_live_rows_for_the_curl_tab";

export const GATE_FAULT_THAT_SERVES_NAMES_FROM_MEMORY = "serve_the_place_names_from_memory_only";

const here = path.dirname(new URL(import.meta.url).pathname);
const REPOSITORY_ROOT_ABSOLUTE = path.resolve(here, "../../..");
const WORKBENCH_FOLDER_ABSOLUTE = path.join(REPOSITORY_ROOT_ABSOLUTE, "workbench");
const NO_INSPECTOR_PORT = 0;

/** The story runner's source, written into this row's own folder. It runs the shared Bloom story. */
const STORY_RUNNER_SOURCE = `
import { run_bloom_write_story_checks_save_freshness_then_starts_delivery } from "../../situation_registrar/tests/stories/bloom_write_story_checks_save_freshness_then_starts_delivery";
import { RECORDING_DOOR_HEADER_NAME, write_the_recording_door_value } from "../../workbench/dev_log_machinery/dev_log_runtime/recording_door";

/**
 * The four store classes come from the registrar's built instrumented copy. The registrar process
 * built that copy before this story runner started. Hosting them here keeps the real
 * state.id.name the store classes check (R35): a Wrangler dev Durable Object binding to another
 * dev session forwards the id as its hex string through the outbound proxy, so the name arrives
 * empty.
 */
export {
  AddressEntryStoreDurableObject,
  BusinessRegisterStoreDurableObject,
  PersonFileStoreDurableObject,
  SituationStoreDurableObject,
} from "../../situation_registrar/.workbench-instrumented/registrar_watched_worker_entry";

/**
 * Every store Durable Object the story calls lives in another program. The instrumented copy's
 * mark would write the recording door value on that call; this runner is not instrumented, so it
 * writes the same product value itself, for the story's recording only.
 */
function the_store_binding_that_carries_the_recording(store) {
  return {
    idFromName: (name) => store.idFromName(name),
    get: (id) => {
      const stub = store.get(id);
      return {
        fetch: (input, init) => {
          const door_value = write_the_recording_door_value();
          const headers = new Headers(init && init.headers);
          if (door_value) {
            headers.set(RECORDING_DOOR_HEADER_NAME, door_value);
          }
          return stub.fetch(input, { ...init, headers });
        },
      };
    },
  };
}

const THE_FOUR_STORE_BINDING_NAMES = [
  "SITUATION_STORE",
  "PERSON_FILE_STORE",
  "ADDRESS_ENTRY_STORE",
  "BUSINESS_REGISTER_STORE",
];

function with_the_recording_on_every_store_binding(env) {
  const with_the_recording = { ...env };
  for (const binding_name of THE_FOUR_STORE_BINDING_NAMES) {
    if (env[binding_name]) {
      with_the_recording[binding_name] = the_store_binding_that_carries_the_recording(env[binding_name]);
    }
  }
  return with_the_recording;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/run_bloom_story") {
      const env_with_the_recording_on_the_call = with_the_recording_on_every_store_binding(env);
      try {
        const answer = await run_bloom_write_story_checks_save_freshness_then_starts_delivery(env_with_the_recording_on_the_call);
        return Response.json({ ran: true, answer });
      } catch (error) {
        return Response.json({ ran: false, error: error instanceof Error ? error.message : String(error) }, { status: 500 });
      }
    }
    if (url.pathname === "/read_the_attempt") {
      const body = await request.json();
      const stub = env.RUN_STORE.get(env.RUN_STORE.idFromName(String(body.recording_key)));
      const answer = await stub.fetch("https://run-store/read_after_display_number", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ display_number_n: 0 }),
      });
      const read = await answer.json();
      return Response.json({ lines: read.lines ?? [], places: read.places ?? [] });
    }
    return new Response("story runner ok");
  },
};
`;

const STORY_RUNNER_WRANGLER_TOML = `name = "laptop-live-check-places-restart-story-runner"
main = "story_runner.ts"
compatibility_date = "2024-11-01"
compatibility_flags = [ "nodejs_compat" ]

[vars]
TEND_SHOP = "bloom"
TEND_AUTHOR = "conversation_manager"
TEND_STAGE = "local"

[[services]]
binding = "WORKBENCH_PROGRAM"
service = "workbench-program"

[[services]]
binding = "DEV_LOG_SERVICE"
service = "workbench-dev-log-service"
entrypoint = "ReceiveDevLogLines"

[[durable_objects.bindings]]
name = "SITUATION_STORE"
class_name = "SituationStoreDurableObject"

[[durable_objects.bindings]]
name = "PERSON_FILE_STORE"
class_name = "PersonFileStoreDurableObject"

[[durable_objects.bindings]]
name = "ADDRESS_ENTRY_STORE"
class_name = "AddressEntryStoreDurableObject"

[[durable_objects.bindings]]
name = "BUSINESS_REGISTER_STORE"
class_name = "BusinessRegisterStoreDurableObject"

[[migrations]]
tag = "v1-places-restart-four-stores"
new_sqlite_classes = [
  "SituationStoreDurableObject",
  "PersonFileStoreDurableObject",
  "AddressEntryStoreDurableObject",
  "BusinessRegisterStoreDurableObject",
]

[[durable_objects.bindings]]
name = "RUN_STORE"
class_name = "Tier1RunStoreDurableObject"
script_name = "workbench-dev-log-service"
`;

type PlacesRestartWorld = {
  check_folder_absolute: string;
  registry_folder_absolute: string;
  /** One storage folder per program, because the emulator's own databases are shared by folder. */
  persist_folders_absolute: { dev_log_service: string; workbench_program: string; registrar: string; story_runner: string };
  logs_folder_absolute: string;
  process_id_record_file_absolute: string;
  dev_log_service: RunningWranglerProgram;
  workbench_program: RunningWranglerProgram;
  registrar: RunningNpmScriptProgram;
  story_runner: RunningWranglerProgram;
  base_urls: { workbench_program: string; dev_log_service: string; registrar: string; story_runner: string };
};

function start_the_dev_log_service(
  world: Pick<PlacesRestartWorld, "registry_folder_absolute" | "persist_folders_absolute" | "logs_folder_absolute" | "process_id_record_file_absolute">,
  log_name: string,
  gate_fault: string | undefined,
): RunningWranglerProgram {
  return start_one_wrangler_dev_program({
    name_in_words: "dev log service",
    working_directory_absolute: REPOSITORY_ROOT_ABSOLUTE,
    wrangler_dev_arguments: [
      "--config",
      "workbench/dev_log_service/wrangler.toml",
      ...(gate_fault ? ["--var", `WORKBENCH_GATE_FAULT_FOR_ONE_ROW:${gate_fault}`] : []),
    ],
    port: PRIVATE_PORTS.dev_log_service.port,
    inspector_port: NO_INSPECTOR_PORT,
    persist_to_folder_absolute: world.persist_folders_absolute.dev_log_service,
    registry_folder_absolute: world.registry_folder_absolute,
    log_file_absolute: path.join(world.logs_folder_absolute, `${log_name}.log`),
    process_id_record_file_absolute: world.process_id_record_file_absolute,
  });
}

async function start_the_world(): Promise<PlacesRestartWorld> {
  const check_folder_absolute = make_fresh_uniquely_named_folder_that_git_ignores_itself(
    REPOSITORY_ROOT_ABSOLUTE,
    "laptop_live_check_places_restart_run",
  );
  const registry_folder_absolute = path.join(check_folder_absolute, "wrangler_registry");
  const persist_folders_absolute = {
    dev_log_service: path.join(check_folder_absolute, "persisted_state_dev_log_service"),
    workbench_program: path.join(check_folder_absolute, "persisted_state_workbench_program"),
    registrar: path.join(check_folder_absolute, "persisted_state_registrar"),
    story_runner: path.join(check_folder_absolute, "persisted_state_story_runner"),
  };
  const logs_folder_absolute = path.join(check_folder_absolute, "logs");
  const story_runner_folder_absolute = path.join(check_folder_absolute, "story_runner");
  const process_id_record_file_absolute = path.join(check_folder_absolute, "process_ids_started_by_this_check.txt");
  for (const folder of [registry_folder_absolute, ...Object.values(persist_folders_absolute), logs_folder_absolute, story_runner_folder_absolute]) {
    make_one_folder_that_git_ignores_itself(folder);
  }
  const fs = await import("node:fs");
  fs.writeFileSync(path.join(story_runner_folder_absolute, "story_runner.ts"), STORY_RUNNER_SOURCE, "utf8");
  fs.writeFileSync(path.join(story_runner_folder_absolute, "wrangler.toml"), STORY_RUNNER_WRANGLER_TOML, "utf8");

  const base = { registry_folder_absolute, persist_folders_absolute, logs_folder_absolute, process_id_record_file_absolute };
  const base_urls = {
    workbench_program: `http://localhost:${PRIVATE_PORTS.workbench_program.port}`,
    dev_log_service: `http://localhost:${PRIVATE_PORTS.dev_log_service.port}`,
    registrar: `http://localhost:${PRIVATE_PORTS.registrar_copy.port}`,
    story_runner: `http://localhost:${PRIVATE_PORTS.tee_probe.port}`,
  };
  const started: Array<{ stop: () => Promise<string> }> = [];
  const stop_what_started_so_far = async () => {
    for (const program of started.reverse()) {
      console.log(await program.stop());
    }
  };
  try {
    const dev_log_service = start_the_dev_log_service(base, "dev_log_service_first_start", undefined);
    started.push({ stop: dev_log_service.stop_by_process_id_with_interrupt_first });
    await dev_log_service.wait_until_ready_or_fail_loudly(60_000);
    const dev_log_up = await wait_until_url_answers_with_status(`${base_urls.dev_log_service}/health`, 200, 60_000);
    if (!dev_log_up.answered) {
      throw new Error(`The dev log service did not answer /health: ${dev_log_up.last_status_or_error}. Log: ${dev_log_service.log_file_absolute}`);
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
      throw new Error(`The workbench program did not answer GET /: ${workbench_up.last_status_or_error}. Log: ${workbench_program.log_file_absolute}`);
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
      throw new Error(`The registrar did not answer /health: ${registrar_up.last_status_or_error}. Log: ${registrar.log_file_absolute}`);
    }
    const story_runner = start_one_wrangler_dev_program({
      registry_folder_absolute,
      process_id_record_file_absolute,
      persist_to_folder_absolute: persist_folders_absolute.story_runner,
      name_in_words: "story runner",
      working_directory_absolute: story_runner_folder_absolute,
      wrangler_dev_arguments: ["--config", "wrangler.toml"],
      port: PRIVATE_PORTS.tee_probe.port,
      inspector_port: NO_INSPECTOR_PORT,
      log_file_absolute: path.join(logs_folder_absolute, "story_runner.log"),
    });
    started.push({ stop: story_runner.stop_by_process_id_with_interrupt_first });
    await story_runner.wait_until_ready_or_fail_loudly(60_000);
    const runner_up = await wait_until_url_answers_with_status(`${base_urls.story_runner}/`, 200, 60_000);
    if (!runner_up.answered) {
      throw new Error(`The story runner did not answer: ${runner_up.last_status_or_error}. Log: ${story_runner.log_file_absolute}`);
    }
    return { check_folder_absolute, ...base, dev_log_service, workbench_program, registrar, story_runner, base_urls };
  } catch (error) {
    await stop_what_started_so_far();
    throw error;
  }
}

async function restart_only_the_dev_log_service(world: PlacesRestartWorld, gate_fault: string | undefined, log_name: string): Promise<string> {
  const stop_line = await world.dev_log_service.stop_by_process_id_with_interrupt_first();
  const restarted = start_the_dev_log_service(world, log_name, gate_fault);
  world.dev_log_service = restarted;
  const up = await wait_until_url_answers_with_status(`${world.base_urls.dev_log_service}/health`, 200, 60_000);
  if (!up.answered) {
    throw new Error(`The restarted dev log service did not answer /health: ${up.last_status_or_error}. Log: ${restarted.log_file_absolute}`);
  }
  return `${stop_line} Started again with process id ${restarted.process_id}.`;
}

async function stop_the_world(world: PlacesRestartWorld): Promise<string[]> {
  return [
    await world.story_runner.stop_by_process_id_with_interrupt_first(),
    await world.registrar.stop_whole_group_with_interrupt_first(),
    await world.workbench_program.stop_by_process_id_with_interrupt_first(),
    await world.dev_log_service.stop_by_process_id_with_interrupt_first(),
  ];
}

type OneAttemptsMap = {
  boxes: Array<{ call: string; function_name: string; class_name: string }>;
  lineCount: number;
  placeCount: number;
};

/** Opens the attempt: reads its whole run from the run store and draws the map with the product's layout. */
async function open_the_attempt_and_read_the_drawn_map(world: PlacesRestartWorld, recordingKey: string): Promise<OneAttemptsMap> {
  const answer = await fetch_text_and_status(`${world.base_urls.story_runner}/read_the_attempt`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ recording_key: recordingKey }),
  });
  if (answer.status !== 200) {
    throw new Error(`Reading the attempt answered ${answer.status}: ${answer.text.slice(0, 300)}`);
  }
  const read = JSON.parse(answer.text) as {
    lines: Array<Record<string, unknown>>;
    places: Array<Record<string, unknown>>;
  };
  const placesByNumber = new Map((read.places as unknown as DevLogPlaceRow[]).map((place) => [place.place_number, place]));
  const layout = read_recorded_run_from_dev_log_lines(
    read.lines.map((line) => ({
      call: String(line.call),
      called_by: String(line.called_by),
      position: String(line.position),
      moment: String(line.moment),
      display_line_number: Number(line.display_line_number),
      place_row: placesByNumber.get(Number(line.place)) ?? null,
    })),
  );
  return {
    boxes: layout.calls_in_tree_order.map((call) => ({ call: String(call.call_id ?? ""), function_name: call.function_name, class_name: call.class_name })),
    lineCount: read.lines.length,
    placeCount: read.places.length,
  };
}

async function poll_the_workbench_program_for_the_attempt(world: PlacesRestartWorld, recordingKey: string): Promise<{ status: number; boxesRead: number; text: string }> {
  const answer = await fetch_text_and_status(`${world.base_urls.workbench_program}/workbench/poll_tick`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      poll_client_request_version: 1,
      which_screen_is_visible: "run_tab",
      whether_home_rows_are_frozen: false,
      open_watch_tabs: [
        {
          which_watched_recording_tier: "tier_1",
          recording_key_for_tier_1: recordingKey,
          display_line_number_after_which_to_read: 0,
          client_known_line_identities: [],
        },
      ],
      laptop_time_zone_for_civil_day: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  });
  let boxesRead = -1;
  try {
    const parsed = JSON.parse(answer.text) as { run_map_layout_slice?: { layout?: { boxes?: unknown[] } } };
    boxesRead = parsed.run_map_layout_slice?.layout?.boxes?.length ?? 0;
  } catch {
    boxesRead = -1;
  }
  return { status: answer.status, boxesRead, text: answer.text.slice(0, 160) };
}

const namesOf = (map: OneAttemptsMap) => map.boxes.map((box) => `${box.class_name}.${box.function_name}`);

async function run_one_version(options: { fault: boolean }): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const world = await start_the_world();
  seen_lines.push(`run folder: ${world.check_folder_absolute}`);
  let before: OneAttemptsMap | undefined;
  let after: OneAttemptsMap | undefined;
  let programPoll = "";
  let storyAnswer = "";
  try {
    const firstFault = options.fault ? GATE_FAULT_THAT_SERVES_NAMES_FROM_MEMORY : undefined;
    if (options.fault) {
      seen_lines.push(await restart_only_the_dev_log_service(world, firstFault, "dev_log_service_with_the_fault"));
    }
    const story = await fetch_text_and_status(`${world.base_urls.story_runner}/run_bloom_story`, { method: "POST" });
    storyAnswer = story.text.slice(0, 400);
    seen_lines.push(`the Bloom story answered ${story.status}: ${storyAnswer}`);
    const parsed = JSON.parse(story.text) as { ran?: boolean; answer?: { recording_key?: string }; error?: string };
    if (!parsed.ran || !parsed.answer?.recording_key) {
      throw new Error(`The Bloom story did not finish: ${parsed.error ?? story.text.slice(0, 300)}`);
    }
    const recordingKey = parsed.answer.recording_key;
    seen_lines.push(`the story's recording key: ${recordingKey}`);
    before = await open_the_attempt_and_read_the_drawn_map(world, recordingKey);
    const poll = await poll_the_workbench_program_for_the_attempt(world, recordingKey);
    programPoll = `the workbench program poll answered ${poll.status} with ${poll.boxesRead} box(es): ${poll.text}`;
    seen_lines.push(programPoll);
    seen_lines.push(`before the restart: ${before.lineCount} line(s), ${before.placeCount} place(s), ${before.boxes.length} box(es)`);
    seen_lines.push(await restart_only_the_dev_log_service(world, firstFault, "dev_log_service_after_the_restart"));
    after = await open_the_attempt_and_read_the_drawn_map(world, recordingKey);
    seen_lines.push(`after the restart: ${after.lineCount} line(s), ${after.placeCount} place(s), ${after.boxes.length} box(es)`);
    seen_lines.push(`names before: ${namesOf(before).join(", ")}`);
    seen_lines.push(`names after:  ${namesOf(after).join(", ")}`);
  } finally {
    seen_lines.push("Stopped by process id:");
    for (const line of await stop_the_world(world)) {
      seen_lines.push(`  ${line}`);
    }
  }
  const enoughBoxes = (before?.boxes.length ?? 0) > 5;
  // Every box that the map draws must carry its function name, and the boxes inside a class
  // must carry their class name too. A plain function or an outside call has no class, so the
  // class is checked on the boxes that have one, not demanded of every box.
  const everyBoxNamed = (map: OneAttemptsMap) =>
    map.boxes.length > 0 &&
    map.boxes.every((box) => box.function_name.trim() !== "") &&
    map.boxes.some((box) => box.class_name.trim() !== "");
  // The whole drawn map, box by box: number, function and class. The after-restart map must be
  // the same map, so a box that loses its class fails even when another keeps one.
  const boxNamesOf = (map: OneAttemptsMap) =>
    map.boxes.map((box) => `${box.call}:${box.class_name}.${box.function_name}`);
  const theLawCheckHolds =
    enoughBoxes &&
    everyBoxNamed(before!) &&
    everyBoxNamed(after!) &&
    namesOf(before!).join("|") === namesOf(after!).join("|") &&
    boxNamesOf(before!).join("|") === boxNamesOf(after!).join("|");
  let result: LiveRowResult;
  if (options.fault) {
    result = {
      row_in_words: `[fault: ${GATE_FAULT_THAT_SERVES_NAMES_FROM_MEMORY}] the broken version serves the names from the service's memory, so the boxes lose their names after the restart and the law's check fails as it must`,
      passed: enoughBoxes && everyBoxNamed(before!) && !theLawCheckHolds,
      seen_lines,
      how_it_was_read: "the attempt's run read from the dev log service's run store through the story runner's binding, drawn by the product's layout",
    };
  } else {
    result = {
      row_in_words: "[no fault] every box still shows its function and class name after the log service restarts",
      passed: theLawCheckHolds,
      seen_lines,
      how_it_was_read: "the attempt's run read from the dev log service's run store through the story runner's binding, drawn by the product's layout",
    };
  }
  remove_or_keep_the_run_folders_when_the_run_ends({ run_folders_absolute: [world.check_folder_absolute], whether_the_run_ended_well: result.passed });
  return result;
}

export async function run_the_live_row_for_places_after_a_real_restart(): Promise<LiveRowResult[]> {
  return [await run_one_version({ fault: false }), await run_one_version({ fault: true })];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = await run_the_live_row_for_places_after_a_real_restart();
  for (const row of rows) {
    console.log(`\n${row.passed ? "PASS" : "FAIL"}: ${row.row_in_words}`);
    if (row.how_it_was_read) {
      console.log(`  read: ${row.how_it_was_read}`);
    }
    for (const line of row.seen_lines) {
      console.log(`  ${line}`);
    }
  }
  process.exitCode = exit_code_for_a_run_that_may_have_left_a_process(rows.some((row) => !row.passed) ? 1 : 0);
}
