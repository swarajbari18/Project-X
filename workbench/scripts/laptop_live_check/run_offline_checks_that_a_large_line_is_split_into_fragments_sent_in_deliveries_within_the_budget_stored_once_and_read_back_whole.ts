/**
 * DL15: a value's text is cut into pieces of at most 512 KiB, never inside a character; one
 * delivery is at most 2 MiB; nothing is refused or lost for its size.
 *
 * A watched function is given a 3 MiB text. The real runtime copies it, the real push splits the
 * batch into deliveries, and the real dev log service stores them in a real run store over a real
 * SQLite database. Every delivery is measured; the stored line is read back and its value pieces
 * must join to the text byte for byte.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_large_line_is_split_into_fragments_sent_in_deliveries_within_the_budget_stored_once_and_read_back_whole.ts
 */
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  load_sample_unwatched_and_watched,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import { make_the_real_dev_log_service_in_process } from "./support_for_offline_checks_that_run_the_real_dev_log_service_in_process";
import {
  flush_dev_log_batch_to_service,
  run_with_dev_log_batch_buffer,
} from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { with_call_tree_for_recording_scope } from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import {
  run_inside_watched_recording_context,
  WatchedRecordingContext,
} from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import { MOST_UTF8_BYTES_IN_THE_BODY_OF_ONE_DELIVERY } from "../../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";

const SOURCE = `
export function echo(text: string): string {
  return text;
}
`;

function a_three_megabyte_text(): string {
  const piece = "rose-é-🌹-";
  return piece.repeat(Math.ceil((3 * 1024 * 1024) / piece.length));
}

async function main(): Promise<void> {
  const sample = await load_sample_unwatched_and_watched<Record<string, any>>("large_line_sample", SOURCE);
  const text = a_three_megabyte_text();
  const service = make_the_real_dev_log_service_in_process();
  const recordingKey = "recording-key-for-the-large-line";
  const context = WatchedRecordingContext.create({
    which_watched_recording_tier: "tier_1",
    recording_key_for_tier_1: recordingKey,
    ephemeral_watch_key_for_tier_2: "",
    thing_name_for_home_row: "offline check story",
    attempt_number_for_thing: 1,
    how_this_run_was_started_when_known: "from_a_terminal",
    trigger_words_for_temporary_run: "",
  });
  let answer = "";
  await run_with_dev_log_batch_buffer(() =>
    with_call_tree_for_recording_scope(() =>
      run_inside_watched_recording_context(context, async () => {
        try {
          answer = sample.watched.echo(text);
        } finally {
          await flush_dev_log_batch_to_service(service.env_for_a_sender);
        }
      }),
    ),
  );

  expect_that(
    "The product's answer is the text it was given",
    answer === text,
    `answer holds ${answer.length} characters of ${text.length}`,
  );

  const overBudget = service.deliveries_seen.filter(
    (delivery) => delivery.bytes_of_the_body > MOST_UTF8_BYTES_IN_THE_BODY_OF_ONE_DELIVERY,
  );
  expect_that(
    "No delivery is over 2 MiB, the first one included",
    overBudget.length === 0,
    overBudget.map((delivery) => `${delivery.bytes_of_the_body} bytes`).join(", "),
  );
  expect_that(
    "A 3 MiB line takes several deliveries",
    service.deliveries_seen.length > 1,
    `${service.deliveries_seen.length} delivery(ies)`,
  );

  const database = service.run_store_database_of(recordingKey);
  const storedLines = database.prepare("SELECT number, moment, data_json FROM lines ORDER BY number").all() as Array<{
    number: number;
    moment: string;
    data_json: string;
  }>;
  expect_that(
    "Each line is stored once, though its deliveries repeated it",
    new Set(storedLines.map((line) => line.number)).size === storedLines.length && storedLines.length > 0,
    `${storedLines.length} line(s): ${storedLines.map((line) => line.number).join(",")}`,
  );
  const wentIn = storedLines.find((line) => line.moment === "function_went_in");
  const dataText = String(wentIn?.data_json ?? "");
  const given = String((JSON.parse(dataText || "{}") as Record<string, unknown>).given ?? "");
  const mark = /\{"\$stored_value":(\d+)\}/.exec(given);
  expect_that(
    "The line holds a stored value mark, not the text",
    mark !== null && !given.includes("rose-é"),
    `given starts ${given.slice(0, 60)}`,
  );
  const pieces = database
    .prepare("SELECT piece, text FROM line_values WHERE value_number = ? ORDER BY piece")
    .all(Number(mark?.[1] ?? 0)) as Array<{ piece: number; text: string }>;
  const joined = pieces.map((piece) => piece.text).join("");
  expect_that(
    "Every piece is stored and they join to the text byte for byte",
    joined === text,
    `${joined.length} characters of ${text.length}`,
  );
  expect_that(
    "The biggest piece is at most 512 KiB",
    Math.max(...pieces.map((piece) => new TextEncoder().encode(piece.text).length)) <= 524_288,
    `biggest ${Math.max(...pieces.map((piece) => new TextEncoder().encode(piece.text).length))}`,
  );

  finish_the_check_and_set_the_exit_code();
}

await main();
