#!/usr/bin/env node
/**
 * Starts the two programs the workbench needs on this laptop, in the order the workbench needs
 * them: the dev log service first (the workbench program reaches it by name), then the workbench
 * program. Prints both addresses when both answer. Ctrl+C stops both.
 *
 *   npm run workbench-on-laptop -- [--workbench-port N] [--log-service-port N] [--persist-to FOLDER]
 *
 * Defaults: workbench program on 8787, dev log service on 8788, and no --persist-to (wrangler
 * keeps its own default folder).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const workbench_folder = path.resolve(here, "..");
const wrangler_script = path.resolve(here, "../../node_modules/wrangler/bin/wrangler.js");

const SECONDS_TO_WAIT_FOR_EACH_PROGRAM_TO_ANSWER = 60;
const SECONDS_TO_WAIT_FOR_PROGRAMS_TO_STOP_AFTER_INTERRUPT = 10;

function say(line) {
  console.log(`workbench-on-laptop: ${line}`);
}

function stop_with_exit_code_1_saying(line) {
  console.error(`workbench-on-laptop: ${line}`);
  process.exit(1);
}

function read_the_options_or_stop() {
  const options = { workbench_port: 8787, log_service_port: 8788, persist_to: null };
  const words = process.argv.slice(2);
  for (let index = 0; index < words.length; index += 1) {
    const name = words[index];
    const value = words[index + 1];
    if (name === "--workbench-port" || name === "--log-service-port") {
      const port = Number(value);
      if (value === undefined || !Number.isInteger(port) || port < 1 || port > 65535) {
        stop_with_exit_code_1_saying(`${name} needs a port number from 1 to 65535, and got ${value === undefined ? "nothing" : `"${value}"`}. Nothing was started.`);
      }
      if (name === "--workbench-port") {
        options.workbench_port = port;
      } else {
        options.log_service_port = port;
      }
      index += 1;
    } else if (name === "--persist-to") {
      if (value === undefined || value.startsWith("--")) {
        stop_with_exit_code_1_saying("--persist-to needs a folder. Nothing was started.");
      }
      options.persist_to = path.resolve(process.cwd(), value);
      index += 1;
    } else {
      stop_with_exit_code_1_saying(`Unknown option "${name}". The options are --workbench-port, --log-service-port and --persist-to. Nothing was started.`);
    }
  }
  if (options.workbench_port === options.log_service_port) {
    stop_with_exit_code_1_saying(`The workbench program and the dev log service were both given port ${options.workbench_port}. Nothing was started.`);
  }
  return options;
}

/** True when something already accepts connections on the port, on either loopback address. */
function whether_something_already_answers_on_port(port) {
  const tries = ["127.0.0.1", "::1"].map(
    (host) =>
      new Promise((resolve) => {
        const socket = net.connect({ port, host });
        socket.setTimeout(1500);
        socket.once("connect", () => {
          socket.destroy();
          resolve(true);
        });
        socket.once("timeout", () => {
          socket.destroy();
          resolve(false);
        });
        socket.once("error", () => resolve(false));
      }),
  );
  return Promise.all(tries).then((answers) => answers.some(Boolean));
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Each program's storage folder. With --persist-to FOLDER each program gets its own subfolder
 * (FOLDER/dev_log_service and FOLDER/workbench_program): the emulator keeps its own databases
 * under fixed names inside a persist folder, so two programs on one folder open the same files.
 * With no option, wrangler's default folder beside each program's own wrangler.toml is used.
 */
function persist_folder_for(program_kind, persist_to) {
  if (persist_to === null) {
    return null;
  }
  return path.join(persist_to, program_kind);
}

/** One wrangler dev program: its output is shown with its name in front, and its last lines are kept for the failure message. */
function start_one_program(program) {
  const arguments_for_wrangler = [
    wrangler_script,
    "dev",
    "--config",
    program.config_file,
    "--port",
    String(program.port),
    "--inspector-port",
    "0",
    "--show-interactive-dev-session=false",
  ];
  if (program.persist_to !== null) {
    arguments_for_wrangler.push("--persist-to", program.persist_to);
  }
  const child = spawn(process.execPath, arguments_for_wrangler, {
    cwd: program.working_folder,
    env: { ...process.env, NO_COLOR: "1" },
    stdio: ["ignore", "pipe", "pipe"],
    /* Its own process group, so this launcher can stop wrangler and the workerd processes under it together. */
    detached: true,
  });
  const state = {
    name_in_words: program.name_in_words,
    child,
    ended: false,
    end_description: "",
    last_lines: [],
    when_all_its_output_has_been_read: [],
  };
  const remember_and_show_line = (line) => {
    state.last_lines.push(line);
    if (state.last_lines.length > 15) {
      state.last_lines.shift();
    }
    console.log(`[${program.short_label}] ${line}`);
  };
  const remember_and_show = (chunk_stream) => {
    let unfinished = "";
    chunk_stream.on("data", (chunk) => {
      const lines = (unfinished + chunk.toString()).split("\n");
      unfinished = lines.pop() ?? "";
      lines.forEach(remember_and_show_line);
    });
    chunk_stream.on("end", () => {
      if (unfinished !== "") {
        remember_and_show_line(unfinished);
        unfinished = "";
      }
    });
  };
  remember_and_show(child.stdout);
  remember_and_show(child.stderr);
  child.on("error", (error) => {
    state.ended = true;
    state.end_description = `it could not be started: ${error.message}`;
    state.when_all_its_output_has_been_read.forEach((tell) => tell());
  });
  child.on("exit", (code, signal) => {
    state.ended = true;
    state.end_description = signal ? `it was ended by ${signal}` : `it exited with code ${code}`;
    /* A helper process of the program can keep the output pipes open after the program itself is gone, and then "close" never comes. So the report is made at most 2 seconds after the exit. */
    setTimeout(() => state.when_all_its_output_has_been_read.forEach((tell) => tell()), 2_000);
  });
  /* "close" comes after the output has been read to its end, so the last words of the program are in last_lines by then. */
  child.on("close", () => {
    state.when_all_its_output_has_been_read.forEach((tell) => tell());
  });
  return state;
}

/** True while any process of the program's own process group is alive: wrangler, and the workerd processes it started. */
function whether_the_program_still_has_processes(state) {
  try {
    process.kill(-state.child.pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

function send_signal_to_the_whole_program(state, signal) {
  try {
    process.kill(-state.child.pid, signal);
  } catch {
    /* nothing of it is left */
  }
}

async function wait_while_programs_still_have_processes(states, milliseconds) {
  for (let waited = 0; waited < milliseconds && states.some(whether_the_program_still_has_processes); waited += 200) {
    await sleep(200);
  }
}

/**
 * Each program runs in its own process group, so one signal reaches wrangler and the workerd processes
 * it started. That also clears what a program leaves behind when wrangler itself was killed.
 */
async function stop_programs_interrupt_first_then_terminate(states) {
  for (const state of states) {
    send_signal_to_the_whole_program(state, "SIGINT");
  }
  await wait_while_programs_still_have_processes(states, SECONDS_TO_WAIT_FOR_PROGRAMS_TO_STOP_AFTER_INTERRUPT * 1000);
  const left = states.filter(whether_the_program_still_has_processes);
  for (const state of left) {
    say(`${state.name_in_words} did not stop within ${SECONDS_TO_WAIT_FOR_PROGRAMS_TO_STOP_AFTER_INTERRUPT} seconds of the interrupt, so it is being terminated.`);
    send_signal_to_the_whole_program(state, "SIGTERM");
  }
  await wait_while_programs_still_have_processes(left, 5_000);
  for (const state of left.filter(whether_the_program_still_has_processes)) {
    say(`${state.name_in_words} did not stop when terminated, so it is being killed.`);
    send_signal_to_the_whole_program(state, "SIGKILL");
  }
}

/** Resolves "answered" when the address answers with the status, "ended" when the program died first, "no_answer" at the time limit. */
async function wait_until_address_answers_or_program_ends(url, expected_status, state) {
  const deadline = Date.now() + SECONDS_TO_WAIT_FOR_EACH_PROGRAM_TO_ANSWER * 1000;
  while (Date.now() < deadline) {
    if (state.ended) {
      return "ended";
    }
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(Math.max(1, Math.min(2_000, deadline - Date.now()))) });
      if (response.status === expected_status) {
        return "answered";
      }
    } catch {
      /* not up yet */
    }
    await sleep(Math.max(1, Math.min(500, deadline - Date.now())));
  }
  return state.ended ? "ended" : "no_answer";
}

const options = read_the_options_or_stop();

if (!fs.existsSync(wrangler_script)) {
  stop_with_exit_code_1_saying(`The wrangler script is not installed where this project keeps it: ${wrangler_script}. Run npm install first. Nothing was started.`);
}

const ports_taken = [];
for (const [name_in_words, port] of [
  ["the dev log service", options.log_service_port],
  ["the workbench program", options.workbench_port],
]) {
  if (await whether_something_already_answers_on_port(port)) {
    ports_taken.push(`Port ${port} is already in use, so ${name_in_words} cannot start on it.`);
  }
}
if (ports_taken.length > 0) {
  stop_with_exit_code_1_saying(`${ports_taken.join(" ")} Nothing was started. Stop what holds the port, or choose another with --workbench-port / --log-service-port.`);
}

const log_service = {
  name_in_words: "the dev log service",
  short_label: "log service",
  config_file: path.join(workbench_folder, "dev_log_service", "wrangler.toml"),
  working_folder: workbench_folder,
  port: options.log_service_port,
  persist_to: persist_folder_for("dev_log_service", options.persist_to),
};
const workbench_program = {
  name_in_words: "the workbench program",
  short_label: "workbench",
  config_file: path.join(workbench_folder, "workbench_program", "wrangler.toml"),
  working_folder: workbench_folder,
  port: options.workbench_port,
  persist_to: persist_folder_for("workbench_program", options.persist_to),
};

const running = [];
let whether_person_asked_to_stop = false;
let whether_shutting_down = false;

async function stop_everything_and_exit(exit_code, line_to_say) {
  if (whether_shutting_down) {
    return;
  }
  whether_shutting_down = true;
  if (line_to_say) {
    console.error(`workbench-on-laptop: ${line_to_say}`);
  }
  await stop_programs_interrupt_first_then_terminate(running);
  process.exit(exit_code);
}

/* The programs are in their own process groups, so a terminal's Ctrl+C or hang-up does not reach them. Each of these asks this launcher to stop them. */
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    whether_person_asked_to_stop = true;
    say(`Stopping the programs (${signal}).`);
    void stop_everything_and_exit(0, null);
  });
}

/* Whatever way this launcher ends (a crash, process.exit), no program of it is left running. After a clean stop nothing is left and this does nothing. */
process.on("exit", () => {
  for (const state of running) {
    send_signal_to_the_whole_program(state, "SIGKILL");
  }
});

function describe_why_a_program_stopped(state) {
  const last = state.last_lines.filter((line) => line.trim() !== "").slice(-6).join("\n");
  return `${state.end_description}.${last ? ` Its last output:\n${last}` : ""}`;
}

/**
 * A program ended while nobody asked to stop, and everything it wrote has been read:
 * say which program and why, stop the one still running, exit 1.
 */
function stop_everything_because_a_program_ended(state) {
  if (whether_shutting_down || whether_person_asked_to_stop) {
    return;
  }
  const still_running = running.filter((other) => other !== state && !other.ended);
  const what_happens_to_the_others =
    still_running.length === 0
      ? "There is no other program running."
      : `Stopping ${still_running.map((other) => other.name_in_words).join(" and ")} too.`;
  const capital_name = state.name_in_words.replace(/^the /, "The ");
  void stop_everything_and_exit(1, `${capital_name} stopped: ${describe_why_a_program_stopped(state)}\nworkbench-on-laptop: ${what_happens_to_the_others}`);
}

function start_and_watch_one_program(program) {
  const state = start_one_program(program);
  running.push(state);
  state.when_all_its_output_has_been_read.push(() => stop_everything_because_a_program_ended(state));
  return state;
}

/** The main flow stays here when the program ended or the person pressed Ctrl+C; the handlers above finish the exit. */
async function wait_here_for_the_exit_that_is_already_under_way() {
  await new Promise(() => {});
}

say(`Starting the dev log service on port ${log_service.port}.`);
const log_service_state = start_and_watch_one_program(log_service);

const log_service_result = await wait_until_address_answers_or_program_ends(`http://localhost:${log_service.port}/health`, 200, log_service_state);
if (whether_shutting_down || log_service_result === "ended") {
  await wait_here_for_the_exit_that_is_already_under_way();
}
if (log_service_result === "no_answer") {
  await stop_everything_and_exit(1, `The dev log service did not answer GET /health with 200 within ${SECONDS_TO_WAIT_FOR_EACH_PROGRAM_TO_ANSWER} seconds. Stopping it. Its last output:\n${log_service_state.last_lines.slice(-6).join("\n")}`);
}

say(`Starting the workbench program on port ${workbench_program.port}.`);
const workbench_state = start_and_watch_one_program(workbench_program);

const workbench_result = await wait_until_address_answers_or_program_ends(`http://localhost:${workbench_program.port}/`, 200, workbench_state);
if (whether_shutting_down || workbench_result === "ended" || workbench_state.ended || log_service_state.ended) {
  await wait_here_for_the_exit_that_is_already_under_way();
}
if (workbench_result === "no_answer") {
  await stop_everything_and_exit(1, `The workbench program did not answer GET / with 200 within ${SECONDS_TO_WAIT_FOR_EACH_PROGRAM_TO_ANSWER} seconds. Stopping both programs. Its last output:\n${workbench_state.last_lines.slice(-6).join("\n")}`);
}

say("Both programs are ready.");
say(`Workbench program: http://localhost:${workbench_program.port}`);
say(`Dev log service:   http://localhost:${log_service.port}`);
say("Press Ctrl+C to stop both.");
