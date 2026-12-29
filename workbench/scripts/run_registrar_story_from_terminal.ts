#!/usr/bin/env -S npx --yes tsx
/**
 * Records one registrar story live on Home: `npm run registrar-story`.
 *
 *   npm run registrar-story
 *   npm run registrar-story -- [story id] [--workbench-port N]
 *
 * It mints a terminal start id (UUID version 7, WR10) and sends
 * POST /workbench/run_component_story to the workbench program with
 * { component: "situation_registrar", story_id, terminal_start_id }, then waits for the answer.
 * It prints the answer's thing name, attempt number, outcome and error message, and exits 0
 * only when the outcome is `finished`.
 *
 * Ctrl+C (or closing the window, the hang-up signal) stops the story (WR12, :412): the first
 * signal sends POST /workbench/stop_story_run with this terminal's start id and prints
 * `stopped · attempt <N> · waiting in <function>`, then exits 1. A second signal leaves at once.
 * If the story is stopped from the page instead, the waiting command prints `stopped from the
 * page` and exits 1 (:413).
 *
 * Defaults: the Bloom write story that checks, saves, checks freshness and starts delivery, and
 * the workbench program on port 8787. If the workbench program cannot be reached, it says so,
 * names `npm run workbench-on-laptop`, and exits 1.
 */
import http from "node:http";

import { mint_time_ordered_unique_string } from "../dev_log_machinery/dev_log_runtime/mint_time_ordered_unique_string";

const DEFAULT_STORY_ID = "bloom_write_story_checks_save_freshness_then_starts_delivery";
const DEFAULT_WORKBENCH_PORT = 8787;

function stop_with_exit_code_1_saying(line: string): never {
  console.error(`registrar-story: ${line}`);
  process.exit(1);
}

function read_the_options_or_stop(): { story_id: string; workbench_port: number } {
  const options = { story_id: DEFAULT_STORY_ID, workbench_port: DEFAULT_WORKBENCH_PORT };
  const words = process.argv.slice(2);
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index]!;
    if (word === "--") {
      continue;
    }
    if (word === "--workbench-port") {
      const value = words[index + 1];
      const port = Number(value);
      if (value === undefined || !Number.isInteger(port) || port < 1 || port > 65535) {
        stop_with_exit_code_1_saying(
          `--workbench-port needs a port number from 1 to 65535, and got ${value === undefined ? "nothing" : `"${value}"`}. Nothing was run.`,
        );
      }
      options.workbench_port = port;
      index += 1;
    } else if (word.startsWith("--")) {
      stop_with_exit_code_1_saying(
        `Unknown option "${word}". The options are --workbench-port and, after --, a story id. Nothing was run.`,
      );
    } else {
      options.story_id = word;
    }
  }
  return options;
}

/** The stop route's answer (workbench_program/serve_workbench_program_worker.ts, StopStoryRunAnswer). */
type StopAnswer = {
  stopped?: boolean;
  outcome?: string;
  answer_words?: string;
  attempt_number_for_thing?: number;
  waiting_in_function_name?: string;
  reason_plain_text?: string;
};

type StoryAnswer = {
  thing_name?: string;
  attempt_number_for_thing?: number;
  recording_key?: string;
  outcome?: "finished" | "error" | "running" | "stopped";
  error_message?: string;
};

const options = read_the_options_or_stop();
const terminal_start_id = mint_time_ordered_unique_string();
const address = `http://localhost:${options.workbench_port}/workbench/run_component_story`;

/** Set at the first Ctrl+C: the stop request this command sent prints the stop line itself. */
let whether_this_terminal_sent_the_stop = false;

/**
 * The first Ctrl+C, or the first hang-up from closing the window (:412): send the stop with this
 * terminal's start id, wait for its answer, print the law's line and exit 1. A second signal
 * finds no handler and leaves at once.
 */
async function stop_the_story_from_the_terminal(): Promise<void> {
  whether_this_terminal_sent_the_stop = true;
  const stop_address = `http://localhost:${options.workbench_port}/workbench/stop_story_run`;
  let stop_response: Response;
  try {
    stop_response = await fetch(stop_address, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ terminal_start_id }),
    });
  } catch (error) {
    stop_with_exit_code_1_saying(
      `Could not stop: the workbench program could not be reached at ${stop_address} (${error instanceof Error ? error.message : String(error)}). Start it with npm run workbench-on-laptop.`,
    );
  }
  const answer_text = await stop_response.text();
  let answer: StopAnswer;
  try {
    answer = JSON.parse(answer_text) as StopAnswer;
  } catch {
    answer = {};
  }
  if (answer.attempt_number_for_thing === undefined) {
    stop_with_exit_code_1_saying(
      `Could not stop: ${answer.reason_plain_text ?? `the workbench program answered HTTP ${stop_response.status}: ${answer_text.slice(0, 300)}`}`,
    );
  }
  if (answer.outcome === "stopped") {
    console.log(
      `stopped · attempt ${answer.attempt_number_for_thing} · waiting in ${answer.waiting_in_function_name ?? "(no open call)"}`,
    );
  } else {
    // The first ending stored wins: the terminal prints the stored outcome, never its own guess (:414).
    console.log(
      `attempt ${answer.attempt_number_for_thing} · ${answer.answer_words ?? `already ended: ${answer.outcome ?? "unknown"}`}`,
    );
  }
  process.exit(1);
}

function on_the_first_signal(): void {
  // A second Ctrl+C (or a second hang-up) must leave at once: with no handler, the signal's
  // own action ends the process.
  process.removeListener("SIGINT", on_the_first_signal);
  process.removeListener("SIGHUP", on_the_first_signal);
  void stop_the_story_from_the_terminal();
}

process.once("SIGINT", on_the_first_signal);
process.once("SIGHUP", on_the_first_signal);

/**
 * Sends the start request and reads its whole answer over node:http. fetch has a default headers
 * timeout of five minutes, which would kill a story that waits longer than that (S10 leaves a
 * stuck story for ten real minutes); node:http has no request timeout, and no clock stops a story
 * (DL18). The stop request stays on fetch: it answers at once.
 */
function send_the_start_request_and_read_the_answer(
  address_text: string,
  body_text: string,
): Promise<{ status: number; ok: boolean; answer_text: string }> {
  const address_parts = new URL(address_text);
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        hostname: address_parts.hostname,
        port: address_parts.port,
        path: `${address_parts.pathname}${address_parts.search}`,
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(body_text),
        },
      },
      (start_response) => {
        const chunks: Buffer[] = [];
        start_response.on("data", (chunk: Buffer) => chunks.push(chunk));
        start_response.on("end", () => {
          const status = start_response.statusCode ?? 0;
          resolve({
            status,
            ok: status >= 200 && status < 300,
            answer_text: Buffer.concat(chunks).toString("utf8"),
          });
        });
        start_response.on("error", reject);
      },
    );
    // No request.setTimeout: the story may wait as long as it runs.
    request.on("error", reject);
    request.end(body_text);
  });
}

let start_answer: { status: number; ok: boolean; answer_text: string };
try {
  start_answer = await send_the_start_request_and_read_the_answer(
    address,
    JSON.stringify({
      component: "situation_registrar",
      story_id: options.story_id,
      terminal_start_id,
    }),
  );
} catch (error) {
  stop_with_exit_code_1_saying(
    `The workbench program could not be reached at ${address} (${error instanceof Error ? error.message : String(error)}). Start it with npm run workbench-on-laptop.`,
  );
}

const answer_text = start_answer.answer_text;
let answer: StoryAnswer;
try {
  answer = JSON.parse(answer_text) as StoryAnswer;
} catch {
  stop_with_exit_code_1_saying(
    `The workbench program answered at ${address} with HTTP ${start_answer.status} and text that is not JSON: ${answer_text.slice(0, 300)}`,
  );
}

if (whether_this_terminal_sent_the_stop) {
  // The stop request prints the law's line and exits; this answer changes nothing.
} else if (answer.outcome === "stopped") {
  // The page stopped the story this terminal waited on (WR12, :413).
  console.log("stopped from the page");
  process.exit(1);
} else {
  console.log(`story: ${options.story_id}`);
  console.log(`terminal start id: ${terminal_start_id}`);
  console.log(`thing: ${answer.thing_name ?? "(none: the story did not run)"}`);
  console.log(`attempt: ${answer.attempt_number_for_thing ?? "(none)"}`);
  console.log(`outcome: ${answer.outcome ?? "(none)"}`);
  if (answer.error_message !== undefined) {
    console.log(`error: ${answer.error_message}`);
  }
  if (!start_answer.ok && answer.outcome === undefined) {
    stop_with_exit_code_1_saying(
      `The workbench program answered at ${address} with HTTP ${start_answer.status}: ${answer_text.slice(0, 300)}`,
    );
  }
  process.exit(answer.outcome === "finished" ? 0 : 1);
}
