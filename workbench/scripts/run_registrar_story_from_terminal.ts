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
 * Defaults: the Bloom write story that checks, saves, checks freshness and starts delivery, and
 * the workbench program on port 8787. If the workbench program cannot be reached, it says so,
 * names `npm run workbench-on-laptop`, and exits 1.
 */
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

type StoryAnswer = {
  thing_name?: string;
  attempt_number_for_thing?: number;
  recording_key?: string;
  outcome?: "finished" | "error" | "running";
  error_message?: string;
};

const options = read_the_options_or_stop();
const terminal_start_id = mint_time_ordered_unique_string();
const address = `http://localhost:${options.workbench_port}/workbench/run_component_story`;

let response: Response;
try {
  response = await fetch(address, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      component: "situation_registrar",
      story_id: options.story_id,
      terminal_start_id,
    }),
  });
} catch (error) {
  stop_with_exit_code_1_saying(
    `The workbench program could not be reached at ${address} (${error instanceof Error ? error.message : String(error)}). Start it with npm run workbench-on-laptop.`,
  );
}

const answer_text = await response.text();
let answer: StoryAnswer;
try {
  answer = JSON.parse(answer_text) as StoryAnswer;
} catch {
  stop_with_exit_code_1_saying(
    `The workbench program answered at ${address} with HTTP ${response.status} and text that is not JSON: ${answer_text.slice(0, 300)}`,
  );
}

console.log(`story: ${options.story_id}`);
console.log(`terminal start id: ${terminal_start_id}`);
console.log(`thing: ${answer.thing_name ?? "(none: the story did not run)"}`);
console.log(`attempt: ${answer.attempt_number_for_thing ?? "(none)"}`);
console.log(`outcome: ${answer.outcome ?? "(none)"}`);
if (answer.error_message !== undefined) {
  console.log(`error: ${answer.error_message}`);
}
if (!response.ok && answer.outcome === undefined) {
  stop_with_exit_code_1_saying(
    `The workbench program answered at ${address} with HTTP ${response.status}: ${answer_text.slice(0, 300)}`,
  );
}
process.exit(answer.outcome === "finished" ? 0 : 1);
