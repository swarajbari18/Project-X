/**
 * Live row 10.2-storage-folders: each wrangler dev program of a live run gets its own --persist-to
 * folder. The programs of one run are started in the same second, 10 times over; no run's logs may
 * hold SQLITE_BUSY, and every round must have started.
 *
 * Broken version (the named fault `all_programs_on_one_folder` in the starter): every program of
 * the run shares one folder. The emulator keeps its own databases (cache, kv, d1, r2,
 * observability) under fixed names inside a persist folder, so two programs opening one folder at
 * the same moment hit SQLITE_BUSY. The broken version must hit it at least once in its rounds,
 * in a round where at least one program was really up; otherwise the row proves nothing.
 *
 * Why not the stricter bar "every program started and SQLITE_BUSY in that round": measured on
 * this laptop, a shared folder and a fully started round do not happen together. Started in the
 * same second, the round never fully starts: the first program gets its ready line and the later
 * ones die with SQLite's "database is locked: SQLITE_BUSY" (an uncaught exception in workerd, so
 * no ready line is ever printed). Started one after another, the round always starts and its
 * logs never hold SQLITE_BUSY, even with 60 real requests sent at once. The bar below is
 * therefore the strongest one the fault can reach: a program was up and SQLITE_BUSY was in the
 * same round's logs. Every round prints started/lines/SQLITE_BUSY, so a future run that reaches
 * the stricter bar would show it plainly.
 *
 * It runs as part of run_the_live_rows_for_steps_one_to_four.ts. Run from the repository root with:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_live_rows_for_steps_one_to_four.ts
 */
import fs from "node:fs";
import path from "node:path";

import type { LiveRowResult } from "./small_helpers_for_live_rows";
import {
  remove_or_keep_the_run_folders_made_since,
  the_run_folders_remembered_now,
} from "./remove_or_keep_the_run_folders_when_the_run_ends";
import {
  start_the_private_programs_around_a_temporary_registrar_copy,
  stop_every_program_this_check_started,
  type PrivateWorld,
} from "./start_the_private_programs_around_a_temporary_registrar_copy";

const ROUNDS = 10;
const LOCK_WORDS = /SQLITE_BUSY|database is locked/;
/** Wrangler's own line that says the program is listening on its port. */
const READY_LINE = /Ready on http:\/\/localhost:\d+/;

function logs_of_the_run(folder: string): string[] {
  const logsFolder = path.join(folder, "logs");
  if (!fs.existsSync(logsFolder)) {
    return [];
  }
  return fs
    .readdirSync(logsFolder)
    .filter((name) => name.endsWith(".log"))
    .map((name) => path.join(logsFolder, name));
}

function the_lock_in_the_logs_of(folder: string): string {
  for (const file of logs_of_the_run(folder)) {
    const text = fs.readFileSync(file, "utf8");
    if (LOCK_WORDS.test(text)) {
      const line = text.split("\n").find((candidate) => LOCK_WORDS.test(candidate)) ?? "";
      return `${path.basename(file)}: ${line.trim()}`;
    }
  }
  return "";
}

/** How many lines a log holds, with the final empty piece after the last newline not counted. */
function line_count_of(text: string): number {
  if (text === "") {
    return 0;
  }
  return text.replace(/\n$/, "").split("\n").length;
}

/** The program a log file belongs to, in product words. */
function program_name_of_log(log_name: string): string {
  const names: Record<string, string> = {
    "dev_log_service.log": "dev log service",
    "workbench_program.log": "workbench program",
    "tee_probe.log": "tee probe",
    "registrar_copy.log": "temporary registrar copy",
  };
  return names[log_name] ?? log_name.replace(/\.log$/, "");
}

/** The run folder one round made, when the start failed and no world was returned. */
function the_run_folder_made_since(mark_before_the_round: Set<string>): string | undefined {
  return [...the_run_folders_remembered_now()].find(
    (folder) => !mark_before_the_round.has(folder) && path.basename(folder).startsWith("laptop_live_check_builder_a_run_"),
  );
}

type WhatOneFaultRoundLeft = {
  round_number: number;
  whether_every_program_started: boolean;
  /** The programs whose own log holds wrangler's ready line, so they really were up. */
  programs_that_were_up: string[];
  line_counts: Array<{ log_name: string; lines: number }>;
  /** The first SQLITE_BUSY line of each log that holds one. */
  lock_lines: Array<{ log_name: string; line: string }>;
};

/** Reads one round's own logs, after its programs stopped, into the facts the fault proof uses. */
function read_what_one_fault_round_left(
  folder: string,
): Pick<WhatOneFaultRoundLeft, "programs_that_were_up" | "line_counts" | "lock_lines"> {
  const programs_that_were_up: string[] = [];
  const line_counts: Array<{ log_name: string; lines: number }> = [];
  const lock_lines: Array<{ log_name: string; line: string }> = [];
  for (const file of logs_of_the_run(folder)) {
    const log_name = path.basename(file);
    const text = fs.readFileSync(file, "utf8");
    line_counts.push({ log_name, lines: line_count_of(text) });
    if (READY_LINE.test(text)) {
      programs_that_were_up.push(program_name_of_log(log_name));
    }
    const first_lock = text.split("\n").find((line) => LOCK_WORDS.test(line));
    if (first_lock) {
      lock_lines.push({ log_name, line: first_lock.trim() });
    }
  }
  return { programs_that_were_up, line_counts, lock_lines };
}

async function run_the_no_fault_rounds(): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  // Every folder this row makes, a failed start included, ends with the row.
  const mark_before_the_rounds = the_run_folders_remembered_now();
  let rounds_with_a_lock = 0;
  let rounds_that_started = 0;
  const folders_per_round: string[] = [];
  let first_lock = "";
  for (let round = 1; round <= ROUNDS; round += 1) {
    let world: PrivateWorld | undefined;
    let start_error = "";
    try {
      world = await start_the_private_programs_around_a_temporary_registrar_copy({
        whether_to_start_the_registrar_copy: false,
        start_the_programs_in_the_same_second: true,
      });
    } catch (error) {
      // A program that died at startup is a finding of this round, not a silent skip: its own
      // log is read, from the run folder the error names.
      start_error = error instanceof Error ? error.message : String(error);
      const folder = start_error.match(/\/[^ ]*laptop_live_check_builder_a_run_[^/]+/)?.[0];
      if (folder) {
        const lock = the_lock_in_the_logs_of(folder);
        if (lock) {
          rounds_with_a_lock += 1;
          first_lock ||= lock;
        }
      }
      seen_lines.push(`round ${round}: a program did not start: ${start_error.split("\n")[0]}`);
    }
    if (world) {
      rounds_that_started += 1;
      folders_per_round.push([...new Set(Object.values(world.persist_folders_absolute))].join(", "));
      const stopped = await stop_every_program_this_check_started(world);
      seen_lines.push(`round ${round}: stopped: ${stopped.join(" | ")}`);
      if (stopped.some((line) => line.includes("did not stop"))) {
        seen_lines.push(`round ${round}: a program did not stop: ${stopped.join(" | ")}`);
      }
      // The logs are read after the programs stopped, so nothing written later is missed.
      const lock = the_lock_in_the_logs_of(world.check_folder_absolute);
      if (lock) {
        rounds_with_a_lock += 1;
        first_lock ||= lock;
      }
      seen_lines.push(`round ${round}: ${lock ? "SQLITE_BUSY seen" : "no lock"}`);
    }
  }
  seen_lines.push(`${ROUNDS} rounds: ${rounds_with_a_lock} with SQLITE_BUSY, ${ROUNDS - rounds_with_a_lock} without; ${rounds_that_started} rounds started`);
  if (first_lock) {
    seen_lines.push(`first lock: ${first_lock}`);
  }
  // A round that did not start is not a clean round: every round must have started, and each
  // must have given its programs their own folder.
  const every_round_gave_each_program_its_own_folder = folders_per_round.every((folders) => {
    const list = folders.split(", ").filter(Boolean);
    return list.length > 1 && new Set(list).size === list.length;
  });
  const passed = rounds_that_started === ROUNDS && every_round_gave_each_program_its_own_folder && rounds_with_a_lock === 0;
  remove_or_keep_the_run_folders_made_since({ mark_before_the_run: mark_before_the_rounds, whether_the_run_ended_well: passed });
  return {
    row_in_words: `[no fault] one storage folder per program: all ${ROUNDS} rounds started, each program had its own folder, and no round has SQLITE_BUSY`,
    passed,
    seen_lines,
    how_it_was_read: "each round's own logs, read after its programs stopped",
  };
}

async function run_the_fault_rounds(): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const mark_before_the_rounds = the_run_folders_remembered_now();
  const rounds: WhatOneFaultRoundLeft[] = [];
  for (let round = 1; round <= ROUNDS; round += 1) {
    const mark_before_the_round = the_run_folders_remembered_now();
    let world: PrivateWorld | undefined;
    let start_error = "";
    try {
      world = await start_the_private_programs_around_a_temporary_registrar_copy({
        whether_to_start_the_registrar_copy: false,
        storage_folder_fault: "all_programs_on_one_folder",
        start_the_programs_in_the_same_second: true,
      });
    } catch (error) {
      start_error = error instanceof Error ? error.message : String(error);
    }
    if (world) {
      const stopped = await stop_every_program_this_check_started(world);
      seen_lines.push(`round ${round}: stopped: ${stopped.join(" | ")}`);
      if (stopped.some((line) => line.includes("did not stop"))) {
        seen_lines.push(`round ${round}: a program did not stop: ${stopped.join(" | ")}`);
      }
    } else {
      seen_lines.push(`round ${round}: a program did not start: ${start_error.split("\n")[0]}`);
    }
    // The logs are read after the programs stopped, from the folder this round made: the start's
    // error names only one program, and every program of the round writes into the same folder.
    const folder = world?.check_folder_absolute ?? the_run_folder_made_since(mark_before_the_round);
    const read = folder
      ? read_what_one_fault_round_left(folder)
      : { programs_that_were_up: [], line_counts: [], lock_lines: [] };
    rounds.push({ round_number: round, whether_every_program_started: world !== undefined, ...read });
    seen_lines.push(`round ${round}: every program started: ${world ? "yes" : "no"}`);
    seen_lines.push(`round ${round}: programs that printed their ready line: ${read.programs_that_were_up.join(", ") || "none"}`);
    seen_lines.push(`round ${round}: log lines read: ${read.line_counts.map((count) => `${count.log_name} ${count.lines}`).join(", ") || "no logs"}`);
    seen_lines.push(
      `round ${round}: SQLITE_BUSY: ${read.lock_lines.length > 0 ? read.lock_lines.map((lock) => `${lock.log_name}: ${lock.line}`).join(" | ") : "no"}`,
    );
  }
  const rounds_with_a_lock = rounds.filter((round) => round.lock_lines.length > 0).length;
  const rounds_where_every_program_started = rounds.filter((round) => round.whether_every_program_started).length;
  const rounds_with_a_program_up = rounds.filter((round) => round.programs_that_were_up.length > 0).length;
  const rounds_with_a_program_up_and_a_lock = rounds.filter(
    (round) => round.programs_that_were_up.length > 0 && round.lock_lines.length > 0,
  ).length;
  seen_lines.push(
    `${ROUNDS} rounds: ${rounds_with_a_lock} with SQLITE_BUSY, ${ROUNDS - rounds_with_a_lock} without; ` +
      `${rounds_where_every_program_started} rounds where every program started; ` +
      `${rounds_with_a_program_up} rounds where at least one program was up; ` +
      `${rounds_with_a_program_up_and_a_lock} rounds where a program was up and SQLITE_BUSY was in the same round's logs`,
  );
  const first_lock = rounds.flatMap((round) => round.lock_lines)[0];
  if (first_lock) {
    seen_lines.push(`first lock: ${first_lock.log_name}: ${first_lock.line}`);
  }
  // The fault half passes only on a round where a program was really up and SQLITE_BUSY was in
  // the same round's logs: a round where nothing started proves nothing (see the file comment
  // for the measured reason the stricter "every program started" bar cannot be reached).
  const passed = rounds_with_a_program_up_and_a_lock > 0;
  remove_or_keep_the_run_folders_made_since({ mark_before_the_run: mark_before_the_rounds, whether_the_run_ended_well: passed });
  return {
    row_in_words: "[fault: all_programs_on_one_folder] the programs of one run share one storage folder, so SQLITE_BUSY must happen in a round where at least one program was really up",
    passed,
    seen_lines,
    how_it_was_read: "each round's own logs, read after its programs stopped",
  };
}

export async function run_the_live_row_for_one_storage_folder_per_program(): Promise<LiveRowResult[]> {
  return [await run_the_no_fault_rounds(), await run_the_fault_rounds()];
}
