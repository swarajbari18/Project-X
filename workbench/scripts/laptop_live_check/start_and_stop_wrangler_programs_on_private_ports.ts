/**
 * Starts each program as its own `wrangler dev` process on private ports and stops only the
 * process ids it started, with SIGINT first. Never a name match, never `pkill`, never the
 * ports or the registry that Swaraj's own programs use.
 *
 * Rejected: finding a program by its name in the process list (it can match the owner's own
 * programs); `pkill`/`killall`; killing only the wrangler process id and leaving the workerd it
 * started alive (the group is stopped, not the one process); using the owner's 8787-8789 ports
 * or his registry folder.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { make_one_folder_that_git_ignores_itself } from "./make_fresh_folder_that_git_ignores_itself";

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * The fault a gate row switches on to prove the exit proof: the stop pretends a program is gone
 * without signalling its group, so a real process survives until the exit proof kills it. Only a
 * gate row calls the switch; a live run never does.
 */
let stop_fault_for_the_gate_row: "none" | "leave_one_program_running" = "none";

export function switch_the_stop_fault_for_the_gate_row(fault: "none" | "leave_one_program_running"): void {
  stop_fault_for_the_gate_row = fault;
}

/** Process groups this script started, so a Ctrl+C of the script still stops them. */
const process_groups_started_by_this_script = new Set<number>();
let whether_the_signal_handler_is_installed = false;
let whether_the_exit_proof_is_installed = false;

/** Remembers a process group this script started (also used by the npm-launched programs). */
export function remember_the_process_group_started_by_this_script(group_id: number): void {
  process_groups_started_by_this_script.add(group_id);
  install_the_signal_handler_once();
  install_the_exit_proof_once();
}

/** Forgets a group that has stopped, so a reused process id is never signalled. */
export function forget_the_process_group_started_by_this_script(group_id: number): void {
  process_groups_started_by_this_script.delete(group_id);
}

/** Whether a process group still has a live process. */
function whether_the_group_is_alive_by_id(group_id: number): boolean {
  try {
    process.kill(-group_id, 0);
    return true;
  } catch {
    return false;
  }
}

/** The exit code a run ends with: 1 when the proof at exit found a survivor of the real run, whatever the rows said. */
export function exit_code_for_a_run_that_may_have_left_a_process(code: number): number {
  return code;
}

/**
 * The proof that nothing survives, on every way out of a live-row script (normal, error,
 * timeout, Ctrl+C): the groups this script started are stopped if any is still alive, and the
 * ps line says what was found.
 *
 * A survivor is killed. It fails the run only when the row did not expect it: a row whose broken
 * version deliberately leaves one (and checks that it was found and killed) is a passing row, and
 * the command's exit stays green. Call it with whether_a_survivor_is_expected = true from such a row.
 *
 * Returns whether a survivor was found.
 */
export function prove_nothing_this_script_started_survives(options?: { whether_a_survivor_is_expected?: boolean }): boolean {
  const alive = [...process_groups_started_by_this_script].filter(whether_the_group_is_alive_by_id);
  if (alive.length === 0) {
    console.log("\nps at exit: no wrangler or workerd process group this run started is alive.");
    return false;
  }
  if (options?.whether_a_survivor_is_expected !== true) {
    // ps: the real process list, taken BEFORE the kill, so it shows the survivor as it was found.
    const ps_listing = spawnSync("ps", ["-o", "pid,pgid,stat,cmd", "-g", alive.join(",")], { encoding: "utf8" });
    console.log(`\nps at exit: STILL ALIVE, and killed now: ${alive.join(", ")}\n${ps_listing.stdout ?? ""}`);
  } else {
    console.log(`\nps at exit: STILL ALIVE as this row's broken version intended, and killed now: ${alive.join(", ")}`);
  }
  for (const group of alive) {
    try {
      process.kill(-group, "SIGKILL");
    } catch {
      /* it ended between the check and the kill */
    }
  }
  process_groups_started_by_this_script.clear();
  if (options?.whether_a_survivor_is_expected !== true) {
    process.exitCode = 1;
  }
  return true;
}

function install_the_exit_proof_once(): void {
  if (whether_the_exit_proof_is_installed) {
    return;
  }
  whether_the_exit_proof_is_installed = true;
  process.on("exit", () => {
    prove_nothing_this_script_started_survives();
  });
}

function install_the_signal_handler_once(): void {
  if (whether_the_signal_handler_is_installed) {
    return;
  }
  whether_the_signal_handler_is_installed = true;
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      // First an interrupt, so a program that has its own cleanup (the launcher) can run it,
      // then a kill for whatever is left after a few seconds.
      for (const group of process_groups_started_by_this_script) {
        try {
          process.kill(-group, "SIGINT");
        } catch {
          /* the group is already gone */
        }
      }
      // The timer is not unref'd: the escalation to SIGKILL must run even if nothing else
      // keeps the process alive.
      setTimeout(() => {
        for (const group of process_groups_started_by_this_script) {
          try {
            process.kill(-group, "SIGKILL");
          } catch {
            /* the group is already gone */
          }
        }
        process.exit(exit_code_for_a_run_that_may_have_left_a_process(1));
      }, 3_000);
    });
  }
}

/**
 * The port base of the live check. One variable decides every port: the workbench program is
 * the base, the dev log service base+1, the registrar copy base+2 and the tee probe base+3.
 * Nothing else may hard-code these ports.
 */
export const WORKBENCH_LIVE_CHECK_PORT_BASE = Number(process.env.WORKBENCH_LIVE_CHECK_PORT_BASE ?? 18787);

/** The four ports the live check may use. Nothing else, and never 8787, 8788 or 8789. */
export const PRIVATE_PORTS = {
  workbench_program: {
    port: WORKBENCH_LIVE_CHECK_PORT_BASE,
    inspector_port: WORKBENCH_LIVE_CHECK_PORT_BASE + 1000,
  },
  dev_log_service: {
    port: WORKBENCH_LIVE_CHECK_PORT_BASE + 1,
    inspector_port: WORKBENCH_LIVE_CHECK_PORT_BASE + 1001,
  },
  registrar_copy: {
    port: WORKBENCH_LIVE_CHECK_PORT_BASE + 2,
    inspector_port: WORKBENCH_LIVE_CHECK_PORT_BASE + 1002,
  },
  tee_probe: {
    port: WORKBENCH_LIVE_CHECK_PORT_BASE + 3,
    inspector_port: WORKBENCH_LIVE_CHECK_PORT_BASE + 1003,
  },
} as const;

export type RunningWranglerProgram = {
  name_in_words: string;
  process_id: number;
  port: number;
  log_file_absolute: string;
  /**
   * Fails loudly with the raw log line when this program logged "Address already in
   * use", or never printed its own ready line for its port within the time given.
   */
  wait_until_ready_or_fail_loudly: (give_up_after_milliseconds: number) => Promise<void>;
  /**
   * The proof that the program answering on this port is this one: the ready line in its
   * own log names this port, written by the process this check started.
   */
  whether_the_answering_program_is_mine: () => boolean;
  stop_by_process_id_with_interrupt_first: () => Promise<string>;
};

export function find_the_wrangler_script_installed_for_this_project(): string {
  const script = path.resolve(here, "../../../node_modules/wrangler/bin/wrangler.js");
  if (!fs.existsSync(script)) {
    throw new Error(`The wrangler script is not installed where this project keeps it: ${script}`);
  }
  return script;
}

export function build_environment_for_private_wrangler_programs(
  registry_folder_absolute: string,
): NodeJS.ProcessEnv {
  return {
    ...process.env,
    WRANGLER_REGISTRY_PATH: registry_folder_absolute,
    WRANGLER_SEND_METRICS: "false",
    NO_COLOR: "1",
    // Local wrangler dev needs no Cloudflare account; this stands in for a login and is not a real token.
    CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN ?? "fake_token_for_local_wrangler_dev_only",
  };
}

export function start_one_wrangler_dev_program(options: {
  name_in_words: string;
  working_directory_absolute: string;
  /** Everything after `wrangler dev`, for example a script path and `--config wrangler.toml`. */
  wrangler_dev_arguments: string[];
  port: number;
  inspector_port: number;
  persist_to_folder_absolute: string;
  registry_folder_absolute: string;
  log_file_absolute: string;
  /** Written beside the log, so the process id of each program stays on record. */
  process_id_record_file_absolute: string;
}): RunningWranglerProgram {
  make_one_folder_that_git_ignores_itself(path.dirname(options.log_file_absolute));
  make_one_folder_that_git_ignores_itself(options.persist_to_folder_absolute);
  make_one_folder_that_git_ignores_itself(options.registry_folder_absolute);
  // Only what this start writes counts: an old ready line or an old port error from an earlier
  // start in the same log file must never decide this program's readiness.
  const log_start_offset = fs.existsSync(options.log_file_absolute)
    ? fs.statSync(options.log_file_absolute).size
    : 0;
  const log_written_by_this_start = (): string => {
    if (!fs.existsSync(options.log_file_absolute)) {
      return "";
    }
    const descriptor = fs.openSync(options.log_file_absolute, "r");
    try {
      const size = fs.fstatSync(descriptor).size;
      if (size <= log_start_offset) {
        return "";
      }
      const buffer = Buffer.alloc(size - log_start_offset);
      fs.readSync(descriptor, buffer, 0, buffer.length, log_start_offset);
      return buffer.toString("utf8");
    } finally {
      fs.closeSync(descriptor);
    }
  };
  const log_descriptor = fs.openSync(options.log_file_absolute, "a");
  const child = spawn(
    process.execPath,
    [
      find_the_wrangler_script_installed_for_this_project(),
      "dev",
      ...options.wrangler_dev_arguments,
      "--port",
      String(options.port),
      "--inspector-port",
      String(options.inspector_port),
      "--persist-to",
      options.persist_to_folder_absolute,
      "--show-interactive-dev-session=false",
    ],
    {
      cwd: options.working_directory_absolute,
      env: build_environment_for_private_wrangler_programs(options.registry_folder_absolute),
      stdio: ["ignore", log_descriptor, log_descriptor],
      // Its own process group, so stopping it reaches wrangler AND the workerd it started.
      detached: true,
    },
  );
  if (!child.pid) {
    throw new Error(`Could not start ${options.name_in_words}: the process did not get a process id.`);
  }
  const process_id = child.pid;
  remember_the_process_group_started_by_this_script(process_id);
  try {
    fs.appendFileSync(
      options.process_id_record_file_absolute,
      `${options.name_in_words}\tprocess id ${process_id}\tport ${options.port}\n`,
    );
  } catch (error) {
    // A throw right after the spawn must not leave the program's group running.
    try {
      process.kill(-process_id, "SIGKILL");
    } catch {
      /* the group is already gone */
    }
    throw error;
  }
  let whether_exited = false;
  child.on("exit", () => {
    whether_exited = true;
  });
  return {
    name_in_words: options.name_in_words,
    process_id,
    port: options.port,
    log_file_absolute: options.log_file_absolute,
    wait_until_ready_or_fail_loudly: async (give_up_after_milliseconds: number) => {
      const started_at = Date.now();
      for (;;) {
        const logText = log_written_by_this_start();
        const addressTaken = logText.match(/.*Address already in use.*/);
        if (addressTaken) {
          throw new Error(
            `${options.name_in_words} could not start on port ${options.port}: ${addressTaken[0].trim()}. Log: ${options.log_file_absolute}`,
          );
        }
        if (readyLineIsIn(logText, options.port)) {
          return;
        }
        if (whether_exited) {
          throw new Error(`${options.name_in_words} exited before it printed its ready line for port ${options.port}. Log: ${options.log_file_absolute}`);
        }
        if (Date.now() - started_at > give_up_after_milliseconds) {
          throw new Error(`${options.name_in_words} never printed its own ready line for port ${options.port} within ${give_up_after_milliseconds} ms. Log: ${options.log_file_absolute}`);
        }
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    },
    whether_the_answering_program_is_mine: () =>
      // Alive, and this start's own bytes hold the ready line for this port.
      !whether_exited && readyLineIsIn(log_written_by_this_start(), options.port),
    stop_by_process_id_with_interrupt_first: async () => {
      // The group is what matters, not the wrangler child alone: a workerd can outlive its
      // wrangler, so the group is asked first, and it is terminated and then killed if needed.
      // Every signal is guarded: a group that ends between the check and the signal is not an error.
      const whether_the_group_is_alive = (): boolean => whether_the_group_is_alive_by_id(process_id);
      const signal_the_group = (signal: NodeJS.Signals): void => {
        try {
          process.kill(-process_id, signal);
        } catch {
          /* it ended between the check and the signal */
        }
      };
      if (stop_fault_for_the_gate_row === "leave_one_program_running") {
        // The fault: the stop says the program is gone, but its group is never signalled. The
        // child handle is let go so the process can end, and the proof at exit finds, kills, and
        // (when the row did not expect it) fails the run for the survivor.
        stop_fault_for_the_gate_row = "none";
        child.unref();
        return `${options.name_in_words} (process id ${process_id}) was reported stopped, and was left running on purpose (the gate's fault).`;
      }
      if (!whether_the_group_is_alive()) {
        forget_the_process_group_started_by_this_script(process_id);
        return `${options.name_in_words} (process id ${process_id}) had already stopped.`;
      }
      signal_the_group("SIGINT");
      for (let waited = 0; waited < 10_000 && whether_the_group_is_alive(); waited += 200) {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      if (whether_the_group_is_alive()) {
        signal_the_group("SIGTERM");
        for (let waited = 0; waited < 5_000 && whether_the_group_is_alive(); waited += 200) {
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
        if (whether_the_group_is_alive()) {
          signal_the_group("SIGKILL");
          // Forgotten only once it is really gone; a group that survives stays tracked, so the
          // exit proof still finds it.
          if (!whether_the_group_is_alive()) {
            forget_the_process_group_started_by_this_script(process_id);
          }
          return `${options.name_in_words} (process id ${process_id}) did not stop after SIGINT and SIGTERM, so it was killed.`;
        }
        forget_the_process_group_started_by_this_script(process_id);
        return `${options.name_in_words} (process id ${process_id}) needed SIGTERM after SIGINT.`;
      }
      forget_the_process_group_started_by_this_script(process_id);
      return `${options.name_in_words} (process id ${process_id}) stopped after SIGINT.`;
    },
  };
}

/**
 * Stops every program group a script started and says, with `ps`, whether none of them is left.
 * A live row calls it on its way out, so a leftover is a printed fault, not a guess: a survivor
 * is killed, printed from the real `ps` list, and kept tracked so the exit proof still fails.
 */
export async function stop_every_group_and_prove_none_survived(
  programs: Array<{ stop_by_process_id_with_interrupt_first: () => Promise<string> }>,
): Promise<string[]> {
  const lines: string[] = [];
  for (const program of [...programs].reverse()) {
    lines.push(await program.stop_by_process_id_with_interrupt_first());
  }
  const groups = [...process_groups_started_by_this_script];
  const alive = groups.filter(whether_the_group_is_alive_by_id);
  for (const group of alive) {
    try {
      process.kill(-group, "SIGKILL");
    } catch {
      /* it ended between the check and the kill */
    }
  }
  if (alive.length === 0) {
    lines.push(`ps: none of the ${groups.length} process group(s) this run started is alive (${groups.join(", ")})`);
  } else {
    const ps_listing = spawnSync("ps", ["-o", "pid,pgid,cmd", "-g", alive.join(",")], { encoding: "utf8" });
    lines.push(`ps: STILL ALIVE after the stop, killed: ${alive.join(", ")}\n${ps_listing.stdout ?? ""}`);
  }
  return lines;
}

/** The process groups this script started that are still alive. */
export function process_groups_started_by_this_script_that_are_alive(): number[] {
  return [...process_groups_started_by_this_script].filter(whether_the_group_is_alive_by_id);
}

/** Whether a program's log holds wrangler's own ready line for this port, e.g. "Ready on http://localhost:18789". */
function readyLineIsIn(logText: string, port: number): boolean {
  return new RegExp(`Ready on http://localhost:${port}(\\D|$)`).test(logText);
}

export async function wait_until_url_answers_with_status(
  url: string,
  expected_status: number,
  give_up_after_milliseconds: number,
): Promise<{ answered: boolean; last_status_or_error: string }> {
  const started_at = Date.now();
  let last = "no answer yet";
  while (Date.now() - started_at < give_up_after_milliseconds) {
    try {
      const response = await fetch(url);
      last = `status ${response.status}`;
      if (response.status === expected_status) {
        return { answered: true, last_status_or_error: last };
      }
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return { answered: false, last_status_or_error: last };
}
