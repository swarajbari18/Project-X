/**
 * Live row: one line whose text is exactly 3 MiB goes through the real send path (the split into
 * deliveries of at most 2 MiB, each value cut into pieces of at most 512 KiB), is delivered by
 * real HTTP to the real dev log service running under wrangler dev, and is read back.
 *
 * A small sender Worker, started beside the service, holds the DEV_LOG_SERVICE binding and
 * forwards one delivery or one scratch-read operation at a time, so the check reaches the
 * service's private door over HTTP the way another program does.
 *
 * Tier 2 is read back through the service's own scratch read. Tier 1 has no read operation on
 * the service, so it is read from the SQLite file the run store object wrote under the private
 * persisted state folder. In both tiers the pieces are joined here by plain concatenation and
 * compared byte for byte with the text that was sent.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import {
  MOST_UTF8_BYTES_IN_ONE_VALUE_PIECE,
  split_a_dev_log_batch_into_deliveries_that_each_fit,
} from "../../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";
import type {
  DevLogBatchEnvelope,
  DevLogLineRow,
} from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { make_fresh_uniquely_named_folder_that_git_ignores_itself, make_one_folder_that_git_ignores_itself } from "./make_fresh_folder_that_git_ignores_itself";
import type { LiveRowResult } from "./small_helpers_for_live_rows";
import {
  PRIVATE_PORTS,
  start_one_wrangler_dev_program,
  wait_until_url_answers_with_status,
  type RunningWranglerProgram,
} from "./start_and_stop_wrangler_programs_on_private_ports";

const REPOSITORY_ROOT = path.resolve(import.meta.dirname, "../../..");
const MOST_BYTES_IN_ONE_DELIVERY = 2_097_152;

export type LargeLineWorld = {
  check_folder_absolute: string;
  registry_folder_absolute: string;
  /** One storage folder per program, because the emulator's own databases are shared by folder. */
  persist_folders_absolute: { dev_log_service: string; sender: string };
  logs_folder_absolute: string;
  process_id_record_file_absolute: string;
  dev_log_service: RunningWranglerProgram;
  sender: RunningWranglerProgram;
  sender_url: string;
};

const SENDER_SOURCE = `
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/forward") {
      const body = await request.text();
      const answer = await env.DEV_LOG_SERVICE.fetch(
        new Request("https://dev-log-service.internal/", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
        }),
      );
      return new Response(await answer.text(), { status: answer.status, headers: { "content-type": "application/json" } });
    }
    return new Response("sender ok");
  },
};
`;

/**
 * Starts the private dev log service and a sender that reaches its private door, on the live-check
 * ports (`WORKBENCH_LIVE_CHECK_PORT_BASE`: the dev log service is base+1, the sender base+0).
 * `extra_service_arguments` lets one row start the same service with a gate fault switched on; no other caller passes anything.
 */
export async function start_the_large_line_world(options?: {
  extra_service_arguments?: string[];
}): Promise<LargeLineWorld> {
  const check_folder_absolute = make_fresh_uniquely_named_folder_that_git_ignores_itself(
    REPOSITORY_ROOT,
    "laptop_live_check_large_line_run",
  );
  const registry_folder_absolute = path.join(check_folder_absolute, "wrangler_registry");
  const persist_folders_absolute = {
    dev_log_service: path.join(check_folder_absolute, "persisted_state_dev_log_service"),
    sender: path.join(check_folder_absolute, "persisted_state_sender"),
  };
  const logs_folder_absolute = path.join(check_folder_absolute, "logs");
  const sender_folder_absolute = path.join(check_folder_absolute, "sender");
  const process_id_record_file_absolute = path.join(check_folder_absolute, "process_ids_started_by_this_check.txt");
  for (const folder of [registry_folder_absolute, ...Object.values(persist_folders_absolute), logs_folder_absolute, sender_folder_absolute]) {
    make_one_folder_that_git_ignores_itself(folder);
  }
  fs.writeFileSync(path.join(sender_folder_absolute, "sender.mjs"), SENDER_SOURCE, "utf8");
  fs.writeFileSync(
    path.join(sender_folder_absolute, "wrangler.toml"),
    [
      'name = "laptop-live-check-large-line-sender"',
      'main = "sender.mjs"',
      'compatibility_date = "2024-11-01"',
      'compatibility_flags = [ "nodejs_compat" ]',
      "",
      "[[services]]",
      'binding = "DEV_LOG_SERVICE"',
      'service = "workbench-dev-log-service"',
      'entrypoint = "ReceiveDevLogLines"',
      "",
    ].join("\n"),
    "utf8",
  );

  const dev_log_service = start_one_wrangler_dev_program({
    registry_folder_absolute,
    process_id_record_file_absolute,
    persist_to_folder_absolute: persist_folders_absolute.dev_log_service,
    name_in_words: "dev log service",
    working_directory_absolute: REPOSITORY_ROOT,
    wrangler_dev_arguments: ["--config", "workbench/dev_log_service/wrangler.toml", ...(options?.extra_service_arguments ?? [])],
    port: PRIVATE_PORTS.dev_log_service.port,
    inspector_port: PRIVATE_PORTS.dev_log_service.inspector_port,
    log_file_absolute: path.join(logs_folder_absolute, "dev_log_service.log"),
  });
  const sender = await (async () => {
    try {
      const service_up = await wait_until_url_answers_with_status(
        `http://localhost:${PRIVATE_PORTS.dev_log_service.port}/health`,
        200,
        60_000,
      );
      if (!service_up.answered) {
        throw new Error(`The dev log service did not answer /health: ${service_up.last_status_or_error}; log ${dev_log_service.log_file_absolute}`);
      }
      const started_sender = start_one_wrangler_dev_program({
        registry_folder_absolute,
        process_id_record_file_absolute,
        persist_to_folder_absolute: persist_folders_absolute.sender,
        name_in_words: "large line sender",
        working_directory_absolute: sender_folder_absolute,
        wrangler_dev_arguments: ["--config", "wrangler.toml"],
        port: PRIVATE_PORTS.workbench_program.port,
        inspector_port: PRIVATE_PORTS.workbench_program.inspector_port,
        log_file_absolute: path.join(logs_folder_absolute, "sender.log"),
      });
      const sender_url = `http://localhost:${PRIVATE_PORTS.workbench_program.port}`;
      const sender_up = await wait_until_url_answers_with_status(`${sender_url}/`, 200, 60_000);
      if (!sender_up.answered) {
        await started_sender.stop_by_process_id_with_interrupt_first();
        throw new Error(`The sender did not answer: ${sender_up.last_status_or_error}; log ${started_sender.log_file_absolute}`);
      }
      return started_sender;
    } catch (error) {
      // A failure after the service started must not leave it running.
      await dev_log_service.stop_by_process_id_with_interrupt_first();
      throw error;
    }
  })();
  const sender_url = `http://localhost:${PRIVATE_PORTS.workbench_program.port}`;
  return {
    check_folder_absolute,
    registry_folder_absolute,
    persist_folders_absolute,
    logs_folder_absolute,
    process_id_record_file_absolute,
    dev_log_service,
    sender,
    sender_url,
  };
}

export async function stop_everything_the_large_line_row_started(world: LargeLineWorld): Promise<string[]> {
  return [
    await world.sender.stop_by_process_id_with_interrupt_first(),
    await world.dev_log_service.stop_by_process_id_with_interrupt_first(),
  ];
}

const BYTES_IN_THREE_MEBIBYTES = 3 * 1024 * 1024;

/** A text of exactly 3 MiB: one-, two-, three- and four-byte characters, so cuts fall inside characters. */
function a_three_mebibyte_text(): string {
  const piece = "aé€😀";
  const bytesOfPiece = new TextEncoder().encode(piece).length;
  const text = piece.repeat(Math.floor(BYTES_IN_THREE_MEBIBYTES / bytesOfPiece));
  const missing = BYTES_IN_THREE_MEBIBYTES - new TextEncoder().encode(text).length;
  return text + "a".repeat(missing);
}

function the_envelope_of_one_three_mebibyte_line(
  tier: "tier_1" | "tier_2",
  key: string,
  text: string,
): DevLogBatchEnvelope {
  const line: DevLogLineRow = {
    program: "large-line-program-",
    number: 1,
    moment: "function_went_in",
    place: 0,
    call: "1",
    called_by: "0",
    position: "0",
    time: 1,
    data: { given: text },
  };
  return {
    wire_version: 2,
    recording: {
      which_watched_recording_tier: tier,
      recording_key_for_tier_1: tier === "tier_1" ? key : "",
      ephemeral_watch_key_for_tier_2: tier === "tier_2" ? key : "",
      thing_name_for_home_row: "Large Line Live Row",
      attempt_number_for_thing: tier === "tier_1" ? 1 : 0,
      how_this_run_was_started_when_known: "from_a_terminal",
      trigger_words_for_temporary_run: tier === "tier_2" ? "POST /situation/accept_write" : "",
    },
    build: "large-line-build",
    part: "Situation Registrar",
    program: "large-line-program-",
    places: [],
    hangs_under: { call: "0", position: 0 },
    delivery_number: 0,
    lines: [line],
    values: [],
  };
}

async function send_one_delivery(world: LargeLineWorld, delivery: DevLogBatchEnvelope): Promise<{ status: number; text: string; bytes: number }> {
  const body = JSON.stringify(delivery);
  const answer = await fetch(`${world.sender_url}/forward`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
  return { status: answer.status, text: (await answer.text()).slice(0, 200), bytes: new TextEncoder().encode(body).length };
}

async function read_the_temporary_run_lines(
  world: LargeLineWorld,
  key: string,
  valueNumbers: number[],
): Promise<{ lines: Array<Record<string, unknown>>; values: Array<{ piece: number; text: string }> }> {
  const answer = await fetch(`${world.sender_url}/forward`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      operation: "scratch_read_lines_after_display_number",
      ephemeral_watch_key: key,
      after_display_number: 0,
      value_numbers_the_page_does_not_hold: valueNumbers.map((value_number) => ({
        program: "large-line-program-",
        value_number,
      })),
    }),
  });
  const body = (await answer.json()) as { lines?: Array<Record<string, unknown>>; values?: Array<{ piece: number; text: string }> };
  return { lines: body.lines ?? [], values: body.values ?? [] };
}

function read_the_kept_run_from_the_persisted_state(
  world: LargeLineWorld,
): Array<{ data_json: string; value_number: number; piece: number; text: string }> {
  const folder = path.join(world.persist_folders_absolute.dev_log_service, "v3/do/workbench-dev-log-service-Tier1RunStoreDurableObject");
  const files = fs.existsSync(folder)
    ? fs.readdirSync(folder).filter((name) => name.endsWith(".sqlite") && name !== "metadata.sqlite")
    : [];
  const found: Array<{ data_json: string; value_number: number; piece: number; text: string }> = [];
  for (const file of files) {
    const database = new DatabaseSync(path.join(folder, file), { readOnly: true });
    try {
      const lines = database.prepare("SELECT data_json FROM lines").all() as Array<{ data_json: string }>;
      const values = database
        .prepare("SELECT value_number, piece, text FROM line_values ORDER BY value_number, piece")
        .all() as Array<{ value_number: number; piece: number; text: string }>;
      for (const line of lines) {
        found.push({ data_json: line.data_json, value_number: 0, piece: 0, text: "" });
      }
      for (const value of values) {
        found.push({ data_json: "", ...value });
      }
    } catch {
      // A file that is not a run store of lines holds nothing for this row.
    } finally {
      database.close();
    }
  }
  return found;
}

async function run_one_tier(world: LargeLineWorld, tier: "tier_1" | "tier_2"): Promise<LiveRowResult> {
  const text = a_three_mebibyte_text();
  const key = `live-large-line-${tier}-${process.pid}-${Date.now()}`;
  const deliveries = split_a_dev_log_batch_into_deliveries_that_each_fit(
    the_envelope_of_one_three_mebibyte_line(tier, key, text),
  );
  const answers: Array<{ status: number; text: string; bytes: number }> = [];
  for (const delivery of deliveries) {
    answers.push(await send_one_delivery(world, delivery));
  }
  const valueNumbers = [
    ...new Set(
      deliveries.flatMap((delivery) =>
        delivery.values.filter((piece) => piece.program === "large-line-program-").map((piece) => piece.value_number),
      ),
    ),
  ];

  let joined = "";
  let lineText = "";
  let howItWasRead = "";
  if (tier === "tier_2") {
    const readBack = await read_the_temporary_run_lines(world, key, valueNumbers);
    lineText = String(readBack.lines[0]?.data ? (readBack.lines[0]!.data as Record<string, unknown>).given : "");
    joined = readBack.values.sort((left, right) => left.piece - right.piece).map((piece) => piece.text).join("");
    howItWasRead = "through the dev log service's own scratch read under wrangler dev";
  } else {
    const stored = read_the_kept_run_from_the_persisted_state(world);
    lineText = String((JSON.parse(stored.find((row) => row.data_json)?.data_json ?? "{}") as Record<string, unknown>).given ?? "");
    joined = stored.filter((row) => row.value_number > 0).sort((left, right) => left.piece - right.piece).map((row) => row.text).join("");
    howItWasRead = "from the SQLite file the run store object wrote under the private persisted state folder";
  }
  const mark = /\{"\$stored_value":(\d+)\}/.exec(lineText);
  const joinedMatches = joined === text;

  const passed =
    answers.every((answer) => answer.status >= 200 && answer.status < 300) &&
    answers.every((answer) => answer.bytes <= MOST_BYTES_IN_ONE_DELIVERY) &&
    deliveries.length >= 2 &&
    mark !== null &&
    !lineText.includes("😀") &&
    valueNumbers.length >= 1 &&
    joinedMatches;
  return {
    row_in_words: `[${tier}] a line whose text is exactly 3 MiB is accepted by the dev log service under wrangler dev, sent in deliveries of at most 2 MiB with pieces of at most 512 KiB, and read back byte for byte`,
    passed,
    seen_lines: [
      `text sent: ${new TextEncoder().encode(text).length} bytes`,
      `deliveries: ${deliveries.length}; body bytes of each: ${answers.map((answer) => answer.bytes).join(", ")} (most allowed ${MOST_BYTES_IN_ONE_DELIVERY})`,
      `the service's answers: ${answers.map((answer) => `${answer.status} ${answer.text}`).join(" | ")}`,
      `value pieces: ${valueNumbers.length} value(s); every piece at most 512 KiB: ${deliveries.flatMap((delivery) => delivery.values).every((piece) => new TextEncoder().encode(piece.text).length <= MOST_UTF8_BYTES_IN_ONE_VALUE_PIECE)}`,
      `the line holds the mark: ${mark !== null}; the pieces joined: ${new TextEncoder().encode(joined).length} bytes; byte for byte equal to what was sent: ${joinedMatches}`,
    ],
    how_it_was_read: howItWasRead,
  };
}

export async function run_row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev(
  world: LargeLineWorld,
): Promise<LiveRowResult[]> {
  return [await run_one_tier(world, "tier_2"), await run_one_tier(world, "tier_1")];
}
