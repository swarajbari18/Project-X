/**
 * Live row 10.2-scratch-key-not-saved, the half the law puts on the log service's persisted
 * storage: "Send a scratch delivery and close its tab, with the check on its own `--persist-to`
 * folder. Read the log service's persisted storage: the scratch tab's ephemeral watch key is in no
 * saved state. Broken version: the scratch tab's ephemeral watch key is saved."
 *
 * A real dev log service runs under wrangler dev with its own `--persist-to` folder, and a sender
 * Worker reaches its private door over HTTP, as in the 3 MiB row. A scratch delivery is sent, its
 * line is read back from the temporary buffer, its tab is closed, and a kept delivery is sent as
 * the contrast. Then the programs are stopped and every SQLite file under the persisted state
 * folder is opened read-only and every text column of every table is searched for both keys:
 * the kept run's key is found, and the scratch tab's key is nowhere.
 *
 * The broken version is the product switched into its fault by the service's own start command:
 * `--var WORKBENCH_GATE_FAULT_FOR_ONE_ROW:keep_the_scratch_key_in_the_ledger` makes the receive path
 * save the temporary run's key as if it were a kept run, so the same search finds it and the row
 * fails.
 *
 * Run from the repository root with:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_live_row_for_a_scratch_key_in_no_saved_state.ts
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

import type { DevLogBatchEnvelope, DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import type { LiveRowResult } from "./small_helpers_for_live_rows";
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./remove_or_keep_the_run_folders_when_the_run_ends";
import {
  start_the_large_line_world,
  stop_everything_the_large_line_row_started,
  type LargeLineWorld,
} from "./row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev";

export const GATE_FAULT_THAT_SAVES_THE_SCRATCH_KEY = "keep_the_scratch_key_in_the_ledger";

const SCRATCH_KEY = `live-scratch-tab-key-${process.pid}-${Date.now()}`;
const KEPT_KEY = `live-kept-run-key-${process.pid}-${Date.now()}`;

function the_envelope_of_one_line(tier: "tier_1" | "tier_2", key: string, text: string): DevLogBatchEnvelope {
  const line: DevLogLineRow = {
    program: "scratch-key-live-row-program-",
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
      thing_name_for_home_row: "Scratch Key Live Row",
      attempt_number_for_thing: tier === "tier_1" ? 1 : 0,
      how_this_run_was_started_when_known: "from_a_terminal",
      trigger_words_for_temporary_run: tier === "tier_2" ? "POST /situation/accept_write" : "",
    },
    build: "scratch-key-build",
    part: "Situation Registrar",
    program: "scratch-key-live-row-program-",
    places: [],
    hangs_under: { call: "0", position: 0 },
    delivery_number: 0,
    lines: [line],
    values: [],
  };
}

async function send_one_delivery(world: LargeLineWorld, delivery: DevLogBatchEnvelope): Promise<{ status: number; text: string }> {
  const answer = await fetch(`${world.sender_url}/forward`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(delivery),
  });
  return { status: answer.status, text: (await answer.text()).slice(0, 200) };
}

async function ask_the_service(world: LargeLineWorld, operation: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
  const answer = await fetch(`${world.sender_url}/forward`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(operation),
  });
  return { status: answer.status, body: (await answer.json()) as Record<string, unknown> };
}

/** Every text held in every table of every SQLite file under the persisted state's Durable Object folder. */
function every_text_in_the_persisted_sqlite_files(persist_to_folder_absolute: string): Array<{ file: string; table: string; column: string; text: string }> {
  const do_folder = path.join(persist_to_folder_absolute, "v3/do");
  const found: Array<{ file: string; table: string; column: string; text: string }> = [];
  const sqlite_files: string[] = [];
  const walk = (folder: string): void => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith(".sqlite")) {
        sqlite_files.push(full);
      }
    }
  };
  if (!fs.existsSync(do_folder)) {
    return found;
  }
  walk(do_folder);
  for (const file of sqlite_files) {
    const database = new DatabaseSync(file, { readOnly: true });
    try {
      const tables = database.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>;
      for (const table of tables) {
        const columns = database
          .prepare(`PRAGMA table_info("${table.name.replaceAll('"', '""')}")`)
          .all()
          .filter((column) => /TEXT/i.test(String(column.type))) as Array<{ name: string }>;
        for (const column of columns) {
          const rows = database
            .prepare(`SELECT "${column.name.replaceAll('"', '""')}" AS text FROM "${table.name.replaceAll('"', '""')}" WHERE "${column.name.replaceAll('"', '""')}" IS NOT NULL`)
            .all() as Array<{ text: string }>;
          for (const row of rows) {
            found.push({ file: path.basename(file), table: table.name, column: column.name, text: String(row.text) });
          }
        }
      }
    } finally {
      database.close();
    }
  }
  return found;
}

async function run_one_version(options: { fault: boolean }): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const world = await start_the_large_line_world(
    options.fault
      ? { extra_service_arguments: ["--var", `WORKBENCH_GATE_FAULT_FOR_ONE_ROW:${GATE_FAULT_THAT_SAVES_THE_SCRATCH_KEY}`] }
      : undefined,
  );
  seen_lines.push(`run folder: ${world.check_folder_absolute}`);
  let theReadBackLines = 0;
  let theDeleteAnswer = "";
  try {
    const scratchSent = await send_one_delivery(world, the_envelope_of_one_line("tier_2", SCRATCH_KEY, "the scratch tab's line"));
    seen_lines.push(`scratch delivery answered ${scratchSent.status} ${scratchSent.text}`);
    const buffer = await ask_the_service(world, {
      operation: "scratch_read_lines_after_display_number",
      ephemeral_watch_key: SCRATCH_KEY,
      after_display_number: 0,
    });
    theReadBackLines = Array.isArray(buffer.body.lines) ? buffer.body.lines.length : 0;
    seen_lines.push(`the temporary buffer holds ${theReadBackLines} line(s) for the scratch key before the tab is closed`);
    const deleted = await ask_the_service(world, { operation: "scratch_delete_bucket", ephemeral_watch_key: SCRATCH_KEY });
    theDeleteAnswer = `${deleted.status} ${JSON.stringify(deleted.body)}`;
    seen_lines.push(`closing the scratch tab answered ${theDeleteAnswer}`);
    const keptSent = await send_one_delivery(world, the_envelope_of_one_line("tier_1", KEPT_KEY, "the kept run's line"));
    seen_lines.push(`kept delivery answered ${keptSent.status} ${keptSent.text}`);
  } finally {
    seen_lines.push("Stopped by process id:");
    for (const line of await stop_everything_the_large_line_row_started(world)) {
      seen_lines.push(`  ${line}`);
    }
  }
  // The log service's own storage folder: each program of a live run has its own.
  const savedTexts = every_text_in_the_persisted_sqlite_files(world.persist_folders_absolute.dev_log_service);
  const placesHolding = (key: string) => savedTexts.filter((entry) => entry.text.includes(key));
  const scratchPlaces = placesHolding(SCRATCH_KEY);
  const keptPlaces = placesHolding(KEPT_KEY);
  seenTexts: {
    seen_lines.push(`${savedTexts.length} text value(s) read from the persisted SQLite files`);
    seen_lines.push(`the scratch tab's key is saved in: ${scratchPlaces.length === 0 ? "nowhere" : scratchPlaces.map((place) => `${place.file} ${place.table}.${place.column}`).join(", ")}`);
    seen_lines.push(`the kept run's key is saved in: ${keptPlaces.length === 0 ? "nowhere" : keptPlaces.map((place) => `${place.file} ${place.table}.${place.column}`).join(", ")}`);
  }
  const theLawCheckHolds = scratchPlaces.length === 0 && keptPlaces.length > 0;
  const everythingElseHeld = theReadBackLines === 1 && theDeleteAnswer.startsWith("200");
  let result: LiveRowResult;
  if (options.fault) {
    result = {
      row_in_words: `[fault: ${GATE_FAULT_THAT_SAVES_THE_SCRATCH_KEY}] the broken version saves the scratch tab's key, so the law's check fails as it must`,
      passed: everythingElseHeld && !theLawCheckHolds && scratchPlaces.length > 0,
      seen_lines,
      how_it_was_read: "from every SQLite file under the private persisted state folder, opened read-only after the programs stopped",
    };
  } else {
    result = {
      row_in_words: "[no fault] the scratch tab's key is in no saved state, and a kept run's key is saved (the contrast)",
      passed: everythingElseHeld && theLawCheckHolds,
      seen_lines,
      how_it_was_read: "from every SQLite file under the private persisted state folder, opened read-only after the programs stopped",
    };
  }
  remove_or_keep_the_run_folders_when_the_run_ends({ run_folders_absolute: [world.check_folder_absolute], whether_the_run_ended_well: result.passed });
  return result;
}

export async function run_the_live_row_for_a_scratch_key_in_no_saved_state(): Promise<LiveRowResult[]> {
  return [await run_one_version({ fault: false }), await run_one_version({ fault: true })];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = await run_the_live_row_for_a_scratch_key_in_no_saved_state();
  for (const row of rows) {
    console.log(`\n${row.passed ? "PASS" : "FAIL"}: ${row.row_in_words}`);
    if (row.how_it_was_read) {
      console.log(`  read: ${row.how_it_was_read}`);
    }
    for (const line of row.seen_lines) {
      console.log(`  ${line}`);
    }
  }
  process.exitCode = rows.some((row) => !row.passed) ? 1 : 0;
}
