/**
 * Live row 10.2-nothing-left-running: whatever happens to a run (a failed start, a wait that
 * times out, a stop that leaves a program, or Ctrl+C), nothing it started survives.
 *
 * - Failed start: a plain socket holds the dev log service's port, so the start throws; no
 *   wrangler or workerd group of that start may be alive afterwards.
 * - Timeout: a plain socket holds the registrar copy's port, so a wait gives up; the world it
 *   started is stopped.
 * - Survivor (the named fault `leave_one_program_running`): one program's stop leaves its group
 *   running on purpose; the proof at exit must find it, kill it, print it from the real ps list,
 *   and the run must fail. The broken version is required to fail here.
 * - Ctrl+C: a child process runs a little live-row script; the parent sends it SIGINT; the child's
 *   ps-at-exit line must say nothing is alive, and its programs must be gone afterwards.
 *
 * Run from the repository root with:
 *   npx tsx workbench/scripts/laptop_live_check/run_the_live_row_for_nothing_left_running.ts
 *
 * Rejected: letting the broken half's survivor fail the whole command (the broken version runs
 * inside its row and is expected to fail there; only a real survivor fails the command); a
 * stand-in that answers a port without being a program (faults are switched in the real code).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { make_fresh_uniquely_named_folder_that_git_ignores_itself } from "./make_fresh_folder_that_git_ignores_itself";
import {
  remove_or_keep_the_run_folders_made_since,
  remove_or_keep_the_run_folders_when_the_run_ends,
  the_run_folders_remembered_now,
} from "./remove_or_keep_the_run_folders_when_the_run_ends";
import type { LiveRowResult } from "./small_helpers_for_live_rows";
import {
  run_rows_and_always_stop_the_programs_this_check_started,
  start_the_private_programs_around_a_temporary_registrar_copy,
} from "./start_the_private_programs_around_a_temporary_registrar_copy";
import {
  PRIVATE_PORTS,
  exit_code_for_a_run_that_may_have_left_a_process,
  prove_nothing_this_script_started_survives,
  switch_the_stop_fault_for_the_gate_row,
  wait_until_url_answers_with_status,
} from "./start_and_stop_wrangler_programs_on_private_ports";

const REPOSITORY_ROOT_ABSOLUTE = path.resolve(import.meta.dirname, "../../..");

/** Holds one port with a plain socket until it is closed. The socket never accepts, so a
 * connection to the port is queued and the client waits, exactly as a taken port behaves. */
async function hold_a_port(port: number): Promise<net.Server> {
  const holder = net.createServer({ pauseOnConnect: true }, (socket) => {
    socket.destroy();
  });
  holder.listen(port);
  await new Promise((resolve) => holder.once("listening", resolve));
  return holder;
}

async function close_a_held_port(holder: net.Server): Promise<void> {
  await new Promise<void>((resolve) => holder.close(() => resolve()));
}

async function run_the_failed_start_row(): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const holder = await hold_a_port(PRIVATE_PORTS.dev_log_service.port);
  let failed_as_it_must = false;
  try {
    await start_the_private_programs_around_a_temporary_registrar_copy({ whether_to_start_the_registrar_copy: false });
  } catch (error) {
    failed_as_it_must = true;
    seen_lines.push(`the start failed as it must: ${(error instanceof Error ? error.message : String(error)).split("\n")[0]}`);
  } finally {
    await close_a_held_port(holder);
  }
  const survivors = prove_nothing_this_script_started_survives();
  return {
    row_in_words: "[failed start] a held port makes the start throw, and no process group of that start is left",
    passed: failed_as_it_must && !survivors,
    seen_lines,
    how_it_was_read: "the group check of every process group this script started, after the failure",
  };
}

async function run_the_timeout_row(): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const holder = await hold_a_port(PRIVATE_PORTS.registrar_copy.port);
  let world: Awaited<ReturnType<typeof start_the_private_programs_around_a_temporary_registrar_copy>> | undefined;
  let outcome = { error: undefined as unknown, stop_lines: [] as string[] };
  try {
    world = await start_the_private_programs_around_a_temporary_registrar_copy({ whether_to_start_the_registrar_copy: false });
    outcome = await run_rows_and_always_stop_the_programs_this_check_started(world, async () => {
      // A short limit stands for a row's own wait: it gives up and the row fails.
      const up = await wait_until_url_answers_with_status(`http://localhost:${PRIVATE_PORTS.registrar_copy.port}/health`, 200, 3_000);
      if (!up.answered) {
        throw new Error(`the wait timed out as it must: ${up.last_status_or_error}`);
      }
      return "answered";
    });
  } finally {
    await close_a_held_port(holder);
  }
  seen_lines.push(`the row timed out: ${outcome.error instanceof Error ? outcome.error.message : String(outcome.error)}`);
  seen_lines.push(...outcome.stop_lines);
  const survivors = prove_nothing_this_script_started_survives();
  return {
    row_in_words: "[timeout] a wait gives up, and every program of the run is stopped",
    passed: outcome.error !== undefined && !survivors,
    seen_lines,
    how_it_was_read: "the stop lines of the world, then the group check of every process group this script started",
  };
}

async function run_the_survivor_row(broken: boolean): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  const world = await start_the_private_programs_around_a_temporary_registrar_copy({ whether_to_start_the_registrar_copy: false });
  if (broken) {
    // The fault: the next stop leaves its program running on purpose.
    switch_the_stop_fault_for_the_gate_row("leave_one_program_running");
  }
  const stopped = await world.tee_probe.stop_by_process_id_with_interrupt_first();
  seen_lines.push(`the tee probe's stop said: ${stopped}`);
  // The other programs are stopped normally before the proof judges the whole run.
  seen_lines.push(await world.workbench_program.stop_by_process_id_with_interrupt_first());
  seen_lines.push(await world.dev_log_service.stop_by_process_id_with_interrupt_first());
  // In the broken half the survivor is what the fault is for: it is found and killed, and the
  // row passes only then, so it must not fail the whole command.
  const survivors = prove_nothing_this_script_started_survives({
    whether_a_survivor_is_expected: broken,
  });
  seen_lines.push(`the proof found a survivor: ${survivors}`);
  switch_the_stop_fault_for_the_gate_row("none");
  if (broken) {
    return {
      row_in_words: "[fault: leave_one_program_running] a stop leaves a program, so the exit proof must find it, kill it and fail the run",
      passed: survivors,
      seen_lines,
      how_it_was_read: "the group check of every process group this script started, after the faulty stop",
    };
  }
  return {
    row_in_words: "[no fault] every stop ends its program, so the exit proof finds no survivor",
    passed: !survivors,
    seen_lines,
    how_it_was_read: "the group check of every process group this script started, after the stops",
  };
}

async function run_the_ctrl_c_row(options: { ctrl_c_child_root?: string }): Promise<LiveRowResult> {
  const seen_lines: string[] = [];
  // The root of this row's scratch: the folder the caller named, or a fresh run folder of this
  // run under the repository root. The child makes its own run folder inside it.
  const child_root =
    options.ctrl_c_child_root ??
    make_fresh_uniquely_named_folder_that_git_ignores_itself(REPOSITORY_ROOT_ABSOLUTE, "laptop_ctrl_c_scratch_root");
  const whether_the_child_root_is_this_runs_own = options.ctrl_c_child_root === undefined;
  fs.mkdirSync(child_root, { recursive: true });
  // A shared root may hold old run folders: only the folders made by this row are ever touched.
  const child_run_folder_names_before = new Set(
    fs.readdirSync(child_root).filter((name) => name.startsWith("laptop_ctrl_c_run_")),
  );
  // A little live-row script: it starts one program, says it is ready, then waits forever.
  const child_source = `
import path from "node:path";
import { start_one_wrangler_dev_program, PRIVATE_PORTS } from ${JSON.stringify(pathToFileURL(path.join(import.meta.dirname, "start_and_stop_wrangler_programs_on_private_ports.ts")).href)};
import { make_fresh_uniquely_named_folder_that_git_ignores_itself, make_one_folder_that_git_ignores_itself } from ${JSON.stringify(pathToFileURL(path.join(import.meta.dirname, "make_fresh_folder_that_git_ignores_itself.ts")).href)};

const folder = make_fresh_uniquely_named_folder_that_git_ignores_itself(${JSON.stringify(child_root)}, "laptop_ctrl_c_run");
for (const made of ["registry", "persisted_state_dev_log_service", "logs"]) {
  make_one_folder_that_git_ignores_itself(path.join(folder, made));
}
const program = start_one_wrangler_dev_program({
  name_in_words: "dev log service",
  working_directory_absolute: ${JSON.stringify(REPOSITORY_ROOT_ABSOLUTE)},
  wrangler_dev_arguments: ["--config", "workbench/dev_log_service/wrangler.toml"],
  port: PRIVATE_PORTS.dev_log_service.port,
  inspector_port: 0,
  persist_to_folder_absolute: path.join(folder, "persisted_state_dev_log_service"),
  registry_folder_absolute: path.join(folder, "registry"),
  log_file_absolute: path.join(folder, "logs", "dev_log_service.log"),
  process_id_record_file_absolute: path.join(folder, "process_ids.txt"),
});
await program.wait_until_ready_or_fail_loudly(60_000);
console.log("the child's program is ready");
await new Promise(() => {});
`;
  const child_file = path.join(child_root, `child_${Date.now()}.mts`);
  fs.writeFileSync(child_file, child_source, "utf8");
  const child = spawn(process.execPath, ["--import", "tsx", child_file], { cwd: REPOSITORY_ROOT_ABSOLUTE, stdio: ["ignore", "pipe", "pipe"] });
  let child_output = "";
  child.stdout.on("data", (chunk) => {
    child_output += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    child_output += chunk.toString();
  });
  const exited = new Promise<number | null>((resolve) => child.on("exit", (code) => resolve(code)));
  // Wait until the child's program is ready, then send the Ctrl+C.
  for (let waited = 0; waited < 90_000 && !child_output.includes("the child's program is ready"); waited += 500) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  child.kill("SIGINT");
  const exit_code = await exited;
  seen_lines.push(`the child exited with ${exit_code}`);
  const child_ps = child_output.split("\n").filter((line) => line.includes("ps at exit")).join("\n");
  seen_lines.push(`the child's ps line: ${child_ps || "(none printed)"}`);
  if (!child_ps) {
    seen_lines.push(`the child's output:\n${child_output.split("\n").slice(0, 18).join("\n")}`);
  }
  const child_run_folders_made = fs
    .readdirSync(child_root)
    .filter((name) => name.startsWith("laptop_ctrl_c_run_") && !child_run_folder_names_before.has(name))
    .sort()
    .map((name) => path.join(child_root, name));
  // Nothing of the child's program may be left: its run folder names its process group.
  const child_run_folder = child_run_folders_made.at(-1);
  let survivors_after = 0;
  if (child_run_folder) {
    const record = path.join(child_run_folder, "process_ids.txt");
    const groups = fs
      .readFileSync(record, "utf8")
      .split("\n")
      .map((line) => Number(line.match(/process id (\d+)/)?.[1] ?? 0))
      .filter(Boolean);
    survivors_after = groups.filter((group) => {
      try {
        process.kill(-group, 0);
        return true;
      } catch {
        return false;
      }
    }).length;
  }
  seen_lines.push(`the child's process groups still alive afterwards: ${survivors_after}`);
  const passed = child_ps.includes("no wrangler or workerd process group this run started is alive") && survivors_after === 0;
  // The child root's folder(s) and the child file are this row's own: removed when the row passes,
  // kept (and named) when it fails, so the red row can still be read.
  remove_or_keep_the_run_folders_when_the_run_ends({
    run_folders_absolute: [...child_run_folders_made, ...(whether_the_child_root_is_this_runs_own ? [child_root] : [])],
    whether_the_run_ended_well: passed,
  });
  if (passed) {
    fs.rmSync(child_file, { force: true });
  } else {
    seen_lines.push(`the child file kept for reading: ${child_file}`);
  }
  return {
    row_in_words: "[Ctrl+C] a running live-row script gets SIGINT: it prints its ps line and none of its programs is left",
    passed,
    seen_lines,
    how_it_was_read: "the child's own ps-at-exit line, then a group check of the ids it recorded",
  };
}

export async function run_the_live_row_for_nothing_left_running(options: { ctrl_c_child_root?: string } = {}): Promise<LiveRowResult[]> {
  const rows: LiveRowResult[] = [];
  const step = async (name: string, run: () => Promise<LiveRowResult>) => {
    console.log(`[row] starting ${name}`);
    const mark_before_the_row = the_run_folders_remembered_now();
    let whether_the_row_ended_well = false;
    try {
      const row = await run();
      whether_the_row_ended_well = row.passed;
      rows.push(row);
    } finally {
      // The row has read what it needs from its world, so the world ends here: its folders are
      // removed when the row passed, and kept (and named) when it failed or threw.
      remove_or_keep_the_run_folders_made_since({
        mark_before_the_run: mark_before_the_row,
        whether_the_run_ended_well: whether_the_row_ended_well,
      });
    }
    console.log(`[row] finished ${name}`);
  };
  await step("failed start", run_the_failed_start_row);
  await step("timeout", run_the_timeout_row);
  await step("survivor, no fault", () => run_the_survivor_row(false));
  await step("survivor, fault", () => run_the_survivor_row(true));
  await step("Ctrl+C", () => run_the_ctrl_c_row(options));
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = await run_the_live_row_for_nothing_left_running();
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
