/**
 * Offline checks on large lines: one line is split so no stored piece holds more than 512 KiB of
 * the line's text, a batch goes out in deliveries of at most 2 MiB, nothing is stored twice and
 * nothing is lost when a delivery is retried, and whoever reads a line gets the whole payload
 * back as one line (or is told in plain words that the line is still arriving).
 *
 * Everything runs through the real chain in one process: the real runtime that records and
 * sends, the real dev log service entry, validator, dedupe ledger (over a real SQLite database),
 * run store (over a real SQLite database with the real table) and scratch bucket, and the real
 * reader the workbench program uses for a poll. Only the Cloudflare door is made up.
 *
 * What is observed, never what the code under test says about itself:
 *  - the byte length of every delivery's body, counted before the service reads it;
 *  - the rows really stored, read back with SQL (tier 1) or from the bucket (tier 2): how many,
 *    their fragment numbers, the UTF-8 bytes of the piece each holds, and the bytes of every
 *    column of the row added up;
 *  - the pieces put back together in fragment order and compared with the original text;
 *  - what the reader returns for the page.
 * The size of a piece is the UTF-8 bytes of the text of the payload (its JSON text) it holds.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_large_line_is_split_into_fragments_sent_in_deliveries_within_the_budget_stored_once_and_read_back_whole.ts
 */
import { DatabaseSync as RealDatabaseSync, type DatabaseSync } from "node:sqlite";

import { append_tier_1_line_rows_to_sqlite } from "../../run_store/append_tier_1_line_rows_to_sqlite";
import { ensure_run_store_sqlite_schema_ready } from "../../run_store/initialize_run_store_sqlite_schema";

import {
  flush_dev_log_batch_to_service,
  run_with_dev_log_batch_buffer,
} from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { with_call_tree_for_recording_scope } from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { record_semantic_dev_log_line } from "../../dev_log_machinery/dev_log_runtime/record_semantic_dev_log_line";
import {
  run_inside_watched_recording_context,
  WatchedRecordingContext,
} from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import { assemble_poll_tick_response_for_browser } from "../../workbench_program/assemble_poll_tick_response_for_browser";
import { split_a_dev_log_batch_into_deliveries_that_each_fit } from "../../dev_log_machinery/dev_log_runtime/split_a_dev_log_batch_into_deliveries_that_each_fit";
import { KEY_OF_THE_PIECE_OF_PAYLOAD_TEXT_IN_A_FRAGMENT } from "../../dev_log_machinery/dev_log_runtime/sizes_one_dev_log_fragment_and_one_delivery_must_stay_within";
import type { DevLogBatchEnvelope, DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { read_ephemeral_bucket_rows_internal } from "../../dev_log_service/ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket";
import {
  read_tier_1_or_tier_2_watch_lines_for_page,
  type OpenWatchTabReadRequest,
} from "../../workbench_program/read_tier_1_or_tier_2_watch_lines_for_page";
import {
  make_the_real_dev_log_service_in_process,
  type RealDevLogServiceInProcess,
} from "./support_for_offline_checks_that_run_the_real_dev_log_service_in_process";
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
  make_a_dev_log_service_that_stores_what_it_is_sent,
} from "./support_for_offline_checks_that_run_instrumented_samples";

const MOST_BYTES_OF_TEXT_IN_ONE_PIECE = 524_288;
const MOST_BYTES_IN_ONE_DELIVERY = 2_097_152;
const MOST_BYTES_IN_ONE_STORED_ROW = 2_097_152 - 1;

type Tier = "tier_1" | "tier_2";
type PayloadToSend = Record<string, unknown>;
type LineToSend = { moment: string; payload: PayloadToSend; where: string };

/* ---------- payloads whose text has an exact size ---------- */

function the_text_of(payload: PayloadToSend): string {
  return JSON.stringify(payload);
}

function bytes_of(text: string): number {
  return Buffer.byteLength(text, "utf8");
}

/** A payload `{"t":"..."}` whose JSON text is exactly `total_bytes` long. The first character is a letter and the rest
 *  are three-byte characters, so a cut at a round number of bytes falls inside a character. */
function a_payload_of_exactly(total_bytes: number): PayloadToSend {
  const bytes_of_the_filler = total_bytes - 8;
  const three_byte_characters = Math.floor((bytes_of_the_filler - 1) / 3);
  const letters_left = bytes_of_the_filler - 1 - three_byte_characters * 3;
  const payload = { t: `a${"€".repeat(three_byte_characters)}${"a".repeat(letters_left)}` };
  if (bytes_of(the_text_of(payload)) !== total_bytes) {
    throw new Error(`The check built a payload of ${bytes_of(the_text_of(payload))} bytes, not ${total_bytes}.`);
  }
  return payload;
}

/** Six pieces of exactly 512 KiB with a four-byte character ending exactly on each of the five cuts. */
function a_payload_of_three_mebibytes_with_a_four_byte_character_ending_on_every_cut(): PayloadToSend {
  let filler = "";
  for (let piece = 0; piece < 6; piece += 1) {
    const bytes_free = MOST_BYTES_OF_TEXT_IN_ONE_PIECE - (piece === 0 ? 6 : 0) - (piece === 5 ? 2 : 0);
    filler += piece === 5 ? "é".repeat(bytes_free / 2) : `${"é".repeat((bytes_free - 4) / 2)}😀`;
  }
  const payload = { t: filler };
  if (bytes_of(the_text_of(payload)) !== 3 * 1024 * 1024) {
    throw new Error(`The check built a payload of ${bytes_of(the_text_of(payload))} bytes, not 3 MiB.`);
  }
  return payload;
}

/* ---------- sending the way a watched recording sends ---------- */

let how_many_recordings_were_made = 0;
function a_new_key(tier: Tier): string {
  how_many_recordings_were_made += 1;
  return `large-lines-check-${tier}-${process.pid}-${Date.now()}-${how_many_recordings_were_made}`;
}

function the_recording_context(tier: Tier, key: string): WatchedRecordingContext {
  if (tier === "tier_1") {
    return WatchedRecordingContext.create({
      which_watched_recording_tier: "tier_1",
      recording_key_for_tier_1: key,
      ephemeral_watch_key_for_tier_2: "",
      thing_name_for_home_row: "Large Lines Check",
      attempt_number_for_thing: 1,
      how_this_run_was_started_when_known: "offline_check",
    });
  }
  return WatchedRecordingContext.create({
    which_watched_recording_tier: "tier_2",
    recording_key_for_tier_1: "",
    ephemeral_watch_key_for_tier_2: key,
    thing_name_for_home_row: "Large Lines Check",
    attempt_number_for_thing: 0,
    how_this_run_was_started_when_known: "offline_check",
  });
}

/** Records the lines as a watched recording does, then flushes `how_many_flushes` times; returns each flush's answer. */
async function record_and_flush(
  env: RealDevLogServiceInProcess["env_for_a_sender"],
  tier: Tier,
  key: string,
  lines: LineToSend[],
  how_many_flushes = 1,
): Promise<boolean[]> {
  const answers: boolean[] = [];
  await run_with_dev_log_batch_buffer(() =>
    with_call_tree_for_recording_scope(() =>
      run_inside_watched_recording_context(the_recording_context(tier, key), async () => {
        for (const line of lines) {
          record_semantic_dev_log_line(line.moment, line.payload, line.where);
        }
        for (let flush = 0; flush < how_many_flushes; flush += 1) {
          answers.push(await flush_dev_log_batch_to_service(env));
        }
      }),
    ),
  );
  return answers;
}

/* ---------- reading what the service really stored ---------- */

type StoredPiece = {
  logical_line_id: string;
  fragment_index: number;
  fragment_count: number;
  where: string;
  display_line_number: number;
  text_of_what_is_stored_in_the_payload_column: string;
  bytes_of_every_column_of_the_row: number;
};

const TEXT_COLUMNS_OF_A_TIER_1_ROW = ["logical_line_id", "run", "call", "called_by", "position", "part", '"where"', "moment", "payload_json"];
const NULLABLE_TEXT_COLUMNS_OF_A_TIER_1_ROW = ["outcome", "changed_json", "full_data_pointer"];

function what_tier_1_stored(database: DatabaseSync): StoredPiece[] {
  const every_column_added_up = [
    ...TEXT_COLUMNS_OF_A_TIER_1_ROW.map((column) => `length(CAST(${column} AS BLOB))`),
    ...NULLABLE_TEXT_COLUMNS_OF_A_TIER_1_ROW.map((column) => `COALESCE(length(CAST(${column} AS BLOB)), 0)`),
    "24",
  ].join(" + ");
  const rows = database
    .prepare(
      `SELECT logical_line_id, fragment_index, fragment_count, "where" AS where_field, display_line_number, payload_json,
              ${every_column_added_up} AS bytes_of_the_row
       FROM tier_1_dev_log_lines ORDER BY display_line_number`,
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    logical_line_id: String(row.logical_line_id),
    fragment_index: Number(row.fragment_index),
    fragment_count: Number(row.fragment_count),
    where: String(row.where_field),
    display_line_number: Number(row.display_line_number),
    text_of_what_is_stored_in_the_payload_column: String(row.payload_json),
    bytes_of_every_column_of_the_row: Number(row.bytes_of_the_row),
  }));
}

function what_tier_2_stored(key: string): StoredPiece[] {
  return read_ephemeral_bucket_rows_internal(key).map((row) => ({
    logical_line_id: row.logical_line_id,
    fragment_index: row.fragment_index,
    fragment_count: row.fragment_count,
    where: row.where,
    display_line_number: row.display_line_number,
    text_of_what_is_stored_in_the_payload_column: JSON.stringify(row.payload),
    bytes_of_every_column_of_the_row: bytes_of(JSON.stringify(row)),
  }));
}

function what_was_stored(service: RealDevLogServiceInProcess, tier: Tier, key: string): StoredPiece[] {
  if (tier === "tier_2") {
    return what_tier_2_stored(key);
  }
  let database: DatabaseSync;
  try {
    database = service.run_store_database_of(key);
  } catch {
    // The run store object was never made: nothing was ever stored for this recording.
    return [];
  }
  return what_tier_1_stored(database);
}

/** The text of the line's payload that one stored row holds: the whole text for an unsplit line, the piece for a fragment. */
function the_piece_of_text_in(stored: StoredPiece): string {
  if (stored.fragment_count === 1) {
    return stored.text_of_what_is_stored_in_the_payload_column;
  }
  const wrapper = JSON.parse(stored.text_of_what_is_stored_in_the_payload_column) as Record<string, unknown>;
  const values = Object.values(wrapper);
  return values.length === 1 && typeof values[0] === "string" ? values[0] : `(the payload of fragment ${stored.fragment_index} is not one piece of text)`;
}

function the_page_tab(tier: Tier, key: string, after: number, known: Array<{ logical_line_id: string; fragment_index: number }>): OpenWatchTabReadRequest {
  return tier === "tier_1"
    ? {
        which_watched_recording_tier: "tier_1",
        recording_key_for_tier_1: key,
        display_line_number_after_which_to_read: after,
        client_known_logical_line_fragment_pairs: known,
      }
    : {
        which_watched_recording_tier: "tier_2",
        ephemeral_watch_key_for_tier_2: key,
        display_line_number_after_which_to_read: after,
        client_known_logical_line_fragment_pairs: known,
      };
}

type WhatThePageReaderReturns = Awaited<ReturnType<typeof read_tier_1_or_tier_2_watch_lines_for_page>> & {
  lines_still_arriving?: Array<Record<string, unknown>>;
};

async function read_like_the_page(service: RealDevLogServiceInProcess, tier: Tier, key: string, after = 0, known: Array<{ logical_line_id: string; fragment_index: number }> = []): Promise<WhatThePageReaderReturns> {
  return (await read_tier_1_or_tier_2_watch_lines_for_page(service.env_for_the_reader as never, the_page_tab(tier, key, after, known))) as WhatThePageReaderReturns;
}

function the_payload_text_of_a_read_row(row: Record<string, unknown>): string {
  return JSON.stringify(row.payload ?? (typeof row.payload_json === "string" ? JSON.parse(row.payload_json) : undefined));
}

/* ---------- section 1: one large line, every size, both tiers ---------- */

type SizeCase = {
  label: string;
  payload: PayloadToSend;
  expected_pieces: number | "seven_or_more";
  /** The exact size of each piece in bytes, worked out by hand from where the characters of the text lie. */
  expected_sizes_in_bytes?: number[];
};

function the_size_cases(): SizeCase[] {
  return [
    { label: "a payload of 1 byte of content (the text is 9 bytes)", payload: { t: "a" }, expected_pieces: 1, expected_sizes_in_bytes: [9] },
    { label: "a payload whose text is exactly 512 KiB (524,288 bytes)", payload: a_payload_of_exactly(MOST_BYTES_OF_TEXT_IN_ONE_PIECE), expected_pieces: 1, expected_sizes_in_bytes: [524_288] },
    // The text ends with `"}`, so with one byte over the limit only the closing brace is left for the second piece.
    { label: "a payload whose text is 512 KiB plus one byte", payload: a_payload_of_exactly(MOST_BYTES_OF_TEXT_IN_ONE_PIECE + 1), expected_pieces: 2, expected_sizes_in_bytes: [524_288, 1] },
    // `{"t":"a` is 7 bytes, then three-byte characters start at byte 7 and every 3 bytes after: one covers bytes 524,287 to 524,289, so a cut at 524,288 falls inside it and moves back to 524,287.
    { label: "a payload whose text is 512 KiB plus 12 bytes, a three-byte character on the cut", payload: a_payload_of_exactly(MOST_BYTES_OF_TEXT_IN_ONE_PIECE + 12), expected_pieces: 2, expected_sizes_in_bytes: [524_287, 13] },
    // `{"t":"` is 6 bytes, so 524,282 letters put the byte order mark (U+FEFF, three bytes) exactly where the second piece starts.
    { label: "a payload whose text is 512 KiB plus 9 bytes, a byte order mark starting the second piece", payload: { t: `${"a".repeat(MOST_BYTES_OF_TEXT_IN_ONE_PIECE - 6)}\uFEFFtail` }, expected_pieces: 2, expected_sizes_in_bytes: [524_288, 9] },
    { label: "a payload whose text is 3 MiB, a four-byte character ending exactly on every cut", payload: a_payload_of_three_mebibytes_with_a_four_byte_character_ending_on_every_cut(), expected_pieces: 6, expected_sizes_in_bytes: [524_288, 524_288, 524_288, 524_288, 524_288, 524_288] },
    { label: "a payload whose text is 3 MiB, a three-byte character on the cut", payload: a_payload_of_exactly(3 * 1024 * 1024), expected_pieces: "seven_or_more" },
  ];
}

async function check_one_large_line_of_each_size(tier: Tier): Promise<void> {
  for (const size_case of the_size_cases()) {
    const service = make_the_real_dev_log_service_in_process();
    const key = a_new_key(tier);
    const original_text = the_text_of(size_case.payload);
    const original_bytes = bytes_of(original_text);
    const [flush_answer] = await record_and_flush(service.env_for_a_sender, tier, key, [{ moment: "changed", payload: size_case.payload, where: "w01" }]);
    const stored = what_was_stored(service, tier, key);
    const pieces_in_order = [...stored].sort((left, right) => left.fragment_index - right.fragment_index);
    const texts = pieces_in_order.map(the_piece_of_text_in);
    const piece_sizes = texts.map(bytes_of);
    const label = `[${tier}] ${size_case.label}`;

    expect_that(
      `${label}: the send is accepted`,
      flush_answer === true,
      `flush answered ${String(flush_answer)}`,
    );
    const expected_ok =
      size_case.expected_pieces === "seven_or_more" ? stored.length >= 7 : stored.length === size_case.expected_pieces;
    expect_that(
      `${label}: stored as ${size_case.expected_pieces === "seven_or_more" ? "seven or more" : size_case.expected_pieces} row(s), numbered 0 to n-1, each saying n`,
      expected_ok &&
        pieces_in_order.every((piece, index) => piece.fragment_index === index && piece.fragment_count === stored.length) &&
        new Set(stored.map((piece) => piece.logical_line_id)).size === 1,
      `${stored.length} row(s) stored; fragment numbers ${pieces_in_order.map((piece) => `${piece.fragment_index}/${piece.fragment_count}`).join(" ")}`,
    );
    expect_that(
      `${label}: no stored piece holds more than 512 KiB of the text, and the pieces add up to the whole text`,
      piece_sizes.every((size) => size <= MOST_BYTES_OF_TEXT_IN_ONE_PIECE) && piece_sizes.reduce((sum, size) => sum + size, 0) === original_bytes,
      `piece sizes in bytes ${piece_sizes.join(", ")}; the text is ${original_bytes} bytes`,
    );
    expect_that(
      `${label}: the stored pieces, put together in fragment order, are the original text exactly (no character was cut)`,
      texts.join("") === original_text && texts.every((text) => !text.includes("\uFFFD")),
      `joined text is ${bytes_of(texts.join(""))} bytes; original is ${original_bytes} bytes`,
    );
    if (size_case.expected_sizes_in_bytes) {
      expect_that(
        `${label}: the pieces are exactly ${size_case.expected_sizes_in_bytes.join(", ")} bytes`,
        JSON.stringify(piece_sizes) === JSON.stringify(size_case.expected_sizes_in_bytes),
        `piece sizes ${piece_sizes.join(", ")}`,
      );
    } else {
      expect_that(
        `${label}: each piece but the last is as full as a whole character allows (within 3 bytes of 512 KiB), and some cut had to move back`,
        piece_sizes.slice(0, -1).every((size) => size > MOST_BYTES_OF_TEXT_IN_ONE_PIECE - 4) && piece_sizes.slice(0, -1).some((size) => size < MOST_BYTES_OF_TEXT_IN_ONE_PIECE),
        `piece sizes ${piece_sizes.join(", ")}`,
      );
    }
    const biggest_row = Math.max(0, ...stored.map((piece) => piece.bytes_of_every_column_of_the_row));
    expect_that(
      `${label}: no stored row, every column added up, reaches 2 MB`,
      stored.length > 0 && biggest_row <= MOST_BYTES_IN_ONE_STORED_ROW,
      `the biggest stored row is ${biggest_row} bytes (the limit is ${MOST_BYTES_IN_ONE_STORED_ROW + 1})`,
    );
    const read = await read_like_the_page(service, tier, key);
    expect_that(
      `${label}: the page reader gives back one line whose payload is the original, byte for byte`,
      read.new_dev_log_lines.length === 1 && the_payload_text_of_a_read_row(read.new_dev_log_lines[0]!) === original_text,
      `the reader gave ${read.new_dev_log_lines.length} line(s); first payload text is ${read.new_dev_log_lines[0] ? bytes_of(the_payload_text_of_a_read_row(read.new_dev_log_lines[0])) : "missing"} bytes`,
    );
  }
}

/* ---------- section 2: a batch above 2 MiB goes out in deliveries ---------- */

async function check_a_batch_above_two_mebibytes(tier: Tier): Promise<void> {
  const service = make_the_real_dev_log_service_in_process();
  const key = a_new_key(tier);
  const big = a_payload_of_three_mebibytes_with_a_four_byte_character_ending_on_every_cut();
  const lines: LineToSend[] = [
    { moment: "changed", payload: big, where: "w01" },
    ...["w02", "w03", "w04", "w05"].map((where) => ({ moment: "changed", payload: a_payload_of_exactly(500 * 1024), where })),
    { moment: "changed", payload: a_payload_of_exactly(700 * 1024), where: "w06" },
  ];
  const total_bytes_sent_in_text = lines.reduce((sum, line) => sum + bytes_of(the_text_of(line.payload)), 0);
  const [flush_answer] = await record_and_flush(service.env_for_a_sender, tier, key, lines);
  const stored = what_was_stored(service, tier, key);
  const label = `[${tier}] a batch of ${(total_bytes_sent_in_text / 1024 / 1024).toFixed(1)} MiB of text`;
  const sizes = service.deliveries_seen.map((delivery) => delivery.bytes_of_the_body);
  expect_that(
    `${label}: every delivery body is at most 2 MiB (2,097,152 bytes), counted as the service received it`,
    sizes.length > 0 && sizes.every((size) => size <= MOST_BYTES_IN_ONE_DELIVERY),
    `delivery body sizes in bytes: ${sizes.join(", ")}`,
  );
  expect_that(`${label}: it went out as several deliveries`, sizes.length > 1, `${sizes.length} delivery(ies)`);
  const order_sent = service.deliveries_seen.flatMap((delivery) => delivery.lines.map((line) => `${line.where}#${line.fragment_index}`));
  const order_wanted = [
    ...[0, 1, 2, 3, 4, 5].map((index) => `w01#${index}`),
    ...["w02", "w03", "w04", "w05"].map((where) => `${where}#0`),
    "w06#0",
    "w06#1",
  ];
  expect_that(
    `${label}: the deliveries carry the lines in the order they were recorded, each piece once`,
    JSON.stringify(order_sent) === JSON.stringify(order_wanted),
    `sent: ${order_sent.join(" ")}`,
  );
  expect_that(`${label}: the send is accepted`, flush_answer === true, `flush answered ${String(flush_answer)}`);
  const stored_order = stored.map((piece) => `${piece.where}#${piece.fragment_index}`);
  expect_that(
    `${label}: every piece is stored once, in the order they were recorded, numbered 1 to ${order_wanted.length}`,
    JSON.stringify(stored_order) === JSON.stringify(order_wanted) && stored.every((piece, index) => piece.display_line_number === index + 1),
    `stored: ${stored_order.join(" ")}`,
  );
}

/* ---------- section 3: a retry stores nothing twice and loses nothing ---------- */

const two_lines_one_of_them_split = (): LineToSend[] => [
  { moment: "changed", payload: { t: "small" }, where: "w01" },
  { moment: "changed", payload: a_payload_of_exactly(600 * 1024), where: "w02" },
];
const the_places_wanted_after_two_lines = ["w01#0", "w02#0", "w02#1"];

async function check_retries(tier: Tier): Promise<void> {
  const cases: Array<{ words: string; make: () => Parameters<typeof make_the_real_dev_log_service_in_process>[0]; only_tier_1?: boolean }> = [
    {
      words: "the first delivery is lost on the way and the retry is delivered",
      make: () => ({ what_happens_to_delivery_number: (n) => (n === 1 ? "refused_before_the_service_sees_it" : "reaches_the_service") }),
    },
    {
      words: "the first delivery is stored but its reply is lost, so the retry sends the same pieces again",
      make: () => ({ what_happens_to_delivery_number: (n) => (n === 1 ? "stored_then_the_reply_is_lost" : "reaches_the_service") }),
    },
    {
      words: "the run store refuses the first append, then the retry arrives",
      make: () => ({ refuse_the_run_store_append_with_number: (n) => n === 1 }),
      only_tier_1: true,
    },
  ];
  for (const retry_case of cases) {
    if (retry_case.only_tier_1 && tier !== "tier_1") {
      continue;
    }
    const service = make_the_real_dev_log_service_in_process(retry_case.make());
    const key = a_new_key(tier);
    const [flush_answer] = await record_and_flush(service.env_for_a_sender, tier, key, two_lines_one_of_them_split());
    const stored = what_was_stored(service, tier, key);
    const places = stored.map((piece) => `${piece.where}#${piece.fragment_index}`);
    expect_that(
      `[${tier}] ${retry_case.words}: every piece is stored exactly once and none is missing`,
      JSON.stringify(places) === JSON.stringify(the_places_wanted_after_two_lines) && flush_answer === true,
      `stored: ${places.join(" ") || "nothing"}; the send answered ${String(flush_answer)}; deliveries tried: ${service.deliveries_seen.length}`,
    );
  }

  // A later delivery fails twice: what was accepted is not sent again, and what was not is sent on the next flush.
  const lines: LineToSend[] = [
    { moment: "changed", payload: a_payload_of_exactly(900 * 1024), where: "w01" },
    { moment: "changed", payload: a_payload_of_exactly(900 * 1024), where: "w02" },
    { moment: "changed", payload: a_payload_of_exactly(900 * 1024), where: "w03" },
  ];
  const service = make_the_real_dev_log_service_in_process({
    what_happens_to_delivery_number: (n) => (n === 2 || n === 3 ? "refused_before_the_service_sees_it" : "reaches_the_service"),
  });
  const key = a_new_key(tier);
  const answers = await record_and_flush(service.env_for_a_sender, tier, key, lines, 2);
  const stored = what_was_stored(service, tier, key);
  const places = stored.map((piece) => `${piece.where}#${piece.fragment_index}`);
  const first_delivery_places = new Set(service.deliveries_seen[0]?.lines.map((line) => `${line.where}#${line.fragment_index}`) ?? []);
  const sent_again_after_the_failure = service.deliveries_seen.slice(3).flatMap((delivery) => delivery.lines.map((line) => `${line.where}#${line.fragment_index}`));
  expect_that(
    `[${tier}] a later delivery fails on both tries: the first flush says so, the pieces already accepted are not sent again, and the next flush sends the rest`,
    answers[0] === false &&
      answers[1] === true &&
      sent_again_after_the_failure.length > 0 &&
      sent_again_after_the_failure.every((place) => !first_delivery_places.has(place)) &&
      places.length === 6 &&
      new Set(places).size === 6,
    `flush answers ${answers.join(", ")}; first delivery held ${[...first_delivery_places].join(" ")}; sent after the failure ${sent_again_after_the_failure.join(" ")}; stored ${places.join(" ")}`,
  );
}

/* ---------- section 4: pieces that arrive in any order, in any delivery, still make one line ---------- */

function an_envelope(tier: Tier, key: string, lines: DevLogLineRow[], sequence: number): Record<string, unknown> {
  const context = the_recording_context(tier, key);
  return {
    recording_context_snapshot: context.toSnapshot(),
    lines,
    batch_sequence_in_request: sequence,
    ...(tier === "tier_2" ? { ephemeral_watch_key: key } : {}),
  };
}

async function deliver_by_hand(service: RealDevLogServiceInProcess, tier: Tier, key: string, lines: DevLogLineRow[], sequence: number): Promise<number> {
  try {
    const answer = await service.env_for_a_sender.DEV_LOG_SERVICE.fetch(
      new Request("https://dev-log-service.internal/batch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(an_envelope(tier, key, lines, sequence)),
      }),
    );
    return answer.status;
  } catch {
    // A service that throws while storing answers 500 on the platform.
    return 500;
  }
}

/** The three lines of the story, each as the pieces the sender made for them. */
async function the_pieces_the_sender_makes_for_three_lines(tier: Tier, key: string): Promise<DevLogLineRow[]> {
  const catcher = make_a_dev_log_service_that_stores_what_it_is_sent();
  await record_and_flush(catcher.env as never, tier, key, [
    { moment: "changed", payload: { t: "line before" }, where: "w01" },
    { moment: "changed", payload: a_payload_of_three_mebibytes_with_a_four_byte_character_ending_on_every_cut(), where: "w02" },
    { moment: "changed", payload: { t: "line after" }, where: "w03" },
  ]);
  return catcher.lines_in_arrival_order;
}

async function check_pieces_arriving_in_any_order(tier: Tier): Promise<void> {
  const original_big_text = the_text_of(a_payload_of_three_mebibytes_with_a_four_byte_character_ending_on_every_cut());
  const orders: Array<{ words: string; deliveries: (pieces: DevLogLineRow[], before: DevLogLineRow, after: DevLogLineRow) => DevLogLineRow[][] }> = [
    {
      words: "the pieces arrive last to first, one delivery each",
      deliveries: (pieces, before, after) => [[before, after], ...[...pieces].reverse().map((piece) => [piece])],
    },
    {
      words: "the pieces arrive shuffled across deliveries, two to a delivery",
      deliveries: (pieces, before, after) => [[after], [pieces[3]!, pieces[0]!], [before, pieces[5]!], [pieces[1]!, pieces[4]!], [pieces[2]!]],
    },
  ];
  for (const order of orders) {
    const key = a_new_key(tier);
    const service = make_the_real_dev_log_service_in_process();
    const made = await the_pieces_the_sender_makes_for_three_lines(tier, key);
    const pieces = made.filter((row) => row.where === "w02").sort((left, right) => left.fragment_index - right.fragment_index);
    const before = made.find((row) => row.where === "w01")!;
    const after = made.find((row) => row.where === "w03")!;
    const label = `[${tier}] ${order.words}`;
    expect_that(`${label}: the sender made six pieces of the 3 MiB line`, pieces.length === 6, `the sender made ${pieces.length} piece(s)`);
    if (pieces.length !== 6) {
      continue;
    }
    const statuses: number[] = [];
    let sequence = 0;
    const deliveries = order.deliveries(pieces, before, after);
    for (const delivery of deliveries) {
      statuses.push(await deliver_by_hand(service, tier, key, delivery, sequence++));
    }
    expect_that(`${label}: every delivery is accepted`, statuses.every((status) => status === 200), `statuses ${statuses.join(", ")}`);
    const stored = what_was_stored(service, tier, key);
    const places = stored.map((piece) => `${piece.where}#${piece.fragment_index}`);
    const places_wanted = ["w01#0", ...[0, 1, 2, 3, 4, 5].map((index) => `w02#${index}`), "w03#0"];
    expect_that(
      `${label}: stored side by side in fragment order, numbered 1 to 8`,
      JSON.stringify(places) === JSON.stringify(places_wanted) && stored.every((piece, index) => piece.display_line_number === index + 1),
      `stored ${places.join(" ")}; numbers ${stored.map((piece) => piece.display_line_number).join(" ")}`,
    );
    const whole = await read_like_the_page(service, tier, key);
    const whole_ids = whole.new_dev_log_lines.map((row) => String(row.where));
    const the_big_line = whole.new_dev_log_lines.find((row) => row.where === "w02");
    expect_that(
      `${label}: the whole record reads as three lines, the big one with its payload back byte for byte`,
      whole.new_dev_log_lines.length === 3 && the_big_line !== undefined && the_payload_text_of_a_read_row(the_big_line) === original_big_text,
      `lines read: ${whole_ids.join(" ")}`,
    );
  }
}

/* ---------- section 5: a line that has not fully arrived is not shown as whole ---------- */

async function check_a_line_that_is_still_arriving(tier: Tier): Promise<void> {
  const key = a_new_key(tier);
  const service = make_the_real_dev_log_service_in_process();
  const made = await the_pieces_the_sender_makes_for_three_lines(tier, key);
  const pieces = made.filter((row) => row.where === "w02").sort((left, right) => left.fragment_index - right.fragment_index);
  const before = made.find((row) => row.where === "w01")!;
  const after = made.find((row) => row.where === "w03")!;
  const label = `[${tier}] a line with only three of its six pieces stored`;
  expect_that(`${label}: the sender made six pieces`, pieces.length === 6, `the sender made ${pieces.length} piece(s)`);
  if (pieces.length !== 6) {
    return;
  }
  const original_big_text = the_text_of(a_payload_of_three_mebibytes_with_a_four_byte_character_ending_on_every_cut());
  await deliver_by_hand(service, tier, key, [before], 0);
  let page_after = 0;
  const known: Array<{ logical_line_id: string; fragment_index: number }> = [];
  const take = (result: WhatThePageReaderReturns) => {
    if (result.highest_display_line_number_in_batch !== undefined) {
      page_after = result.highest_display_line_number_in_batch;
    }
    known.push(...result.new_dev_log_lines.map((row) => ({ logical_line_id: row.logical_line_id, fragment_index: row.fragment_index })));
  };
  take(await read_like_the_page(service, tier, key, page_after, known));
  await deliver_by_hand(service, tier, key, pieces.slice(0, 3), 1);

  const the_page_poll = await read_like_the_page(service, tier, key, page_after, known);
  const whole_while_partial = await read_like_the_page(service, tier, key);
  const words_rows = whole_while_partial.lines_still_arriving ?? [];
  const words = words_rows.map((row) => JSON.stringify(row.payload ?? {}));
  expect_that(
    `${label}: the poll does not return the line, and the cursor does not move past it`,
    !the_page_poll.new_dev_log_lines.some((row) => row.where === "w02") && (the_page_poll.highest_display_line_number_in_batch ?? page_after) <= page_after,
    `poll gave ${the_page_poll.new_dev_log_lines.map((row) => `${row.where}#${row.fragment_index}`).join(" ") || "no lines"}; highest ${String(the_page_poll.highest_display_line_number_in_batch)}; the page was after ${page_after}`,
  );
  expect_that(
    `${label}: the whole record holds no broken data posing as the line: no row of it carries half the payload`,
    !whole_while_partial.new_dev_log_lines.some((row) => row.where === "w02"),
    `lines in the whole record: ${whole_while_partial.new_dev_log_lines.map((row) => String(row.where)).join(" ")}`,
  );
  expect_that(
    `${label}: the reader says in plain words that the line is still arriving, with how many pieces are stored`,
    words.length === 1 && words[0]!.includes("still arriving") && words[0]!.includes("3 of its 6 pieces"),
    `the words rows: ${words.join(" | ") || "none"}`,
  );
  await deliver_by_hand(service, tier, key, [...pieces.slice(3), after], 2);
  const the_page_poll_after = await read_like_the_page(service, tier, key, page_after, known);
  const big = the_page_poll_after.new_dev_log_lines.find((row) => row.where === "w02");
  expect_that(
    `${label}: once the other pieces are stored, the poll returns the line once, whole`,
    the_page_poll_after.new_dev_log_lines.filter((row) => row.where === "w02").length === 1 && big !== undefined && the_payload_text_of_a_read_row(big) === original_big_text,
    `poll gave ${the_page_poll_after.new_dev_log_lines.map((row) => `${String(row.where)}#${row.fragment_index}`).join(" ") || "no lines"}`,
  );
  take(the_page_poll_after);
  const the_poll_after_that = await read_like_the_page(service, tier, key, page_after, known);
  expect_that(
    `${label}: and the poll after that returns nothing new, with no words row left`,
    the_poll_after_that.new_dev_log_lines.length === 0 && (the_poll_after_that.lines_still_arriving ?? []).length === 0,
    `poll gave ${the_poll_after_that.new_dev_log_lines.length} line(s) and ${(the_poll_after_that.lines_still_arriving ?? []).length} words row(s)`,
  );
}

/* ---------- section 6: the door refuses pieces that contradict each other ---------- */

function a_piece(where: string, logical_line_id: string, fragment_index: number, fragment_count: number, key: string): DevLogLineRow {
  return {
    run: key,
    call: "0",
    called_by: "0",
    position: "0",
    part: "",
    where,
    moment: "changed",
    logical_line_id,
    fragment_index,
    fragment_count,
    payload: { t: "x" },
  };
}

async function check_the_door_on_fragment_numbers(): Promise<void> {
  const tier: Tier = "tier_1";
  const cases: Array<{ words: string; lines: (key: string) => DevLogLineRow[]; accepted: boolean }> = [
    { words: "two pieces numbered 0 and 1 of a line of 2", lines: (key) => [a_piece("w01", "id-ok", 0, 2, key), a_piece("w01", "id-ok", 1, 2, key)], accepted: true },
    { words: "the same piece twice in one delivery", lines: (key) => [a_piece("w01", "id-twice", 0, 2, key), a_piece("w01", "id-twice", 0, 2, key)], accepted: false },
    { words: "a piece numbered 2 in a line of 2", lines: (key) => [a_piece("w01", "id-over", 2, 2, key)], accepted: false },
    { words: "a piece numbered -1", lines: (key) => [a_piece("w01", "id-negative", -1, 2, key)], accepted: false },
    { words: "a line of 0 pieces", lines: (key) => [a_piece("w01", "id-zero", 0, 0, key)], accepted: false },
    { words: "two pieces of one line that disagree on how many pieces there are", lines: (key) => [a_piece("w01", "id-disagree", 0, 2, key), a_piece("w01", "id-disagree", 1, 3, key)], accepted: false },
  ];
  for (const door_case of cases) {
    const service = make_the_real_dev_log_service_in_process();
    const key = a_new_key(tier);
    const status = await deliver_by_hand(service, tier, key, door_case.lines(key), 0);
    let rows_stored = 0;
    try {
      rows_stored = what_tier_1_stored(service.run_store_database_of(key)).length;
    } catch {
      rows_stored = 0;
    }
    const wanted_status_ok = door_case.accepted ? status === 200 : status === 400;
    expect_that(
      `The door ${door_case.accepted ? "accepts" : "refuses"} ${door_case.words}${door_case.accepted ? "" : " and stores nothing"}`,
      wanted_status_ok && (door_case.accepted ? rows_stored === 2 : rows_stored === 0),
      `answer ${status}; rows stored ${rows_stored}`,
    );
  }
}

/* ---------- section 7: two sends of one fragment that overlap in time store it once ---------- */

async function check_the_scratch_bucket_keeps_a_fragment_once(): Promise<void> {
  // Two sends of the same fragment can both pass the ledger before either is recorded, so the
  // bucket is handed the same fragment twice; it must hold it once.
  const key = a_new_key("tier_2");
  const piece = a_piece("w01", "id-handed-twice", 0, 2, "");
  const other_piece = a_piece("w01", "id-handed-twice", 1, 2, "");
  const { append_tier_2_line_rows_to_ephemeral_bucket } = await import("../../dev_log_service/ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket");
  const first = append_tier_2_line_rows_to_ephemeral_bucket(key, [piece, other_piece]);
  const second = append_tier_2_line_rows_to_ephemeral_bucket(key, [{ ...piece }]);
  const held = read_ephemeral_bucket_rows_internal(key).map((row) => `${row.where}#${row.fragment_index}@${row.display_line_number}`);
  expect_that(
    "The scratch bucket keeps a fragment once when it is handed the same fragment again, and says it stored none new",
    held.length === 2 && held[0] === "w01#0@1" && held[1] === "w01#1@2" && first === 2 && second === 0,
    `held ${held.join(" ")}; stored ${first} then ${second} new`,
  );
}

/* ---------- section 8: a joined line keeps the outcome, the changed value and the pointer its payload carries ---------- */

async function check_the_columns_beside_a_joined_payload(tier: Tier): Promise<void> {
  const service = make_the_real_dev_log_service_in_process();
  const key = a_new_key(tier);
  const payload = { outcome: "finished", changed: { x: 1 }, full_data_pointer: "where-the-full-data-is", ...a_payload_of_exactly(600 * 1024) };
  await record_and_flush(service.env_for_a_sender, tier, key, [{ moment: "changed", payload, where: "w01" }]);
  const read = await read_like_the_page(service, tier, key);
  const line = read.new_dev_log_lines[0];
  expect_that(
    `[${tier}] a joined line carries the outcome, the changed value as JSON text and the pointer that its payload holds`,
    read.new_dev_log_lines.length === 1 && line?.outcome === "finished" && line?.changed_json === '{"x":1}' && line?.full_data_pointer === "where-the-full-data-is",
    `outcome ${String(line?.outcome)}; changed_json ${String(line?.changed_json)}; pointer ${String(line?.full_data_pointer)}`,
  );
}

/* ---------- section 9: a delivery whose sequence number gains a digit still fits ---------- */

async function check_a_delivery_whose_sequence_number_gains_a_digit_still_fits(): Promise<void> {
  const key = a_new_key("tier_2");
  const bytes_of = (value: unknown) => Buffer.byteLength(JSON.stringify(value), "utf8");
  const a_line_of_bytes = (where: string, id: string, wanted_bytes: number): DevLogLineRow => {
    const empty = { ...a_piece(where, id, 0, 1, key), payload: { t: "" } };
    return { ...empty, payload: { t: "a".repeat(wanted_bytes - bytes_of(empty)) } };
  };
  const envelope = an_envelope("tier_2", key, [], 9) as unknown as DevLogBatchEnvelope;
  const bytes_of_the_envelope_with_sequence_9 = bytes_of({ ...envelope, lines: [] });
  const first = a_line_of_bytes("w01", "id-first", 1_200_000);
  const second = a_line_of_bytes("w02", "id-second", 1_200_000);
  // The second delivery (sequence number 10) is packed to exactly the budget as measured with sequence number 9.
  const third = a_line_of_bytes("w03", "id-third", MOST_BYTES_IN_ONE_DELIVERY - bytes_of_the_envelope_with_sequence_9 - 1_200_000 - 1);
  const deliveries = split_a_dev_log_batch_into_deliveries_that_each_fit({ ...envelope, lines: [first, second, third] });
  const sizes = deliveries.map((delivery) => bytes_of(delivery));
  const lines_in_order = deliveries.flatMap((delivery) => delivery.lines.map((line) => line.where));
  expect_that(
    "A delivery whose sequence number gains a digit (9 to 10) is still at most 2 MiB, counted as the JSON text it is sent as",
    sizes.length >= 2 && sizes.every((size) => size <= MOST_BYTES_IN_ONE_DELIVERY),
    `delivery sizes ${sizes.join(", ")}; sequence numbers ${deliveries.map((delivery) => delivery.batch_sequence_in_request).join(", ")}; most allowed ${MOST_BYTES_IN_ONE_DELIVERY}`,
  );
  expect_that(
    "The same batch still goes out in order, each line once",
    lines_in_order.join(",") === "w01,w02,w03",
    `lines in order ${lines_in_order.join(",")}`,
  );
}

/* ---------- section 10: a line stored between the two reads of one poll is not skipped ---------- */

/** A reader's env whose first read of stored lines is followed by `what_happens_next`, so the second read sees a later store. */
function a_reader_env_that_runs_something_after_its_first_read(service: RealDevLogServiceInProcess, what_happens_next: () => Promise<void>): RealDevLogServiceInProcess["env_for_the_reader"] {
  const base = service.env_for_the_reader;
  let reads = 0;
  const after_a_read = async (answer: Response): Promise<Response> => {
    reads += 1;
    if (reads === 1) {
      await what_happens_next();
    }
    return answer;
  };
  const run_store = base.RUN_STORE as { idFromName: (name: string) => unknown; get: (id: unknown) => { fetch: typeof fetch } };
  return {
    ...base,
    RUN_STORE: {
      idFromName: run_store.idFromName,
      get: (id: unknown) => ({
        fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
          const answer = await run_store.get(id).fetch(input, init);
          return String(input instanceof Request ? input.url : input).endsWith("/read_after_display_number") ? after_a_read(answer) : answer;
        },
      }),
    },
    DEV_LOG_SERVICE: {
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        const is_a_read = (await request.clone().text()).includes("scratch_read_lines_after_display_number");
        const answer = await base.DEV_LOG_SERVICE.fetch(request);
        return is_a_read ? after_a_read(answer) : answer;
      }) as typeof fetch,
    },
  };
}

async function check_a_line_stored_between_the_two_reads_of_one_poll_is_not_skipped(tier: Tier): Promise<void> {
  const service = make_the_real_dev_log_service_in_process();
  const key = a_new_key(tier);
  const whole_text = JSON.stringify({ a: "hello" });
  const pieces_of_text = [whole_text.slice(0, 4), whole_text.slice(4, 8), whole_text.slice(8)];
  const run_field = tier === "tier_1" ? key : "";
  const cut_line = pieces_of_text.map((piece, index) => ({ ...a_piece("w02", "id-cut", index, 3, run_field), payload: { [KEY_OF_THE_PIECE_OF_PAYLOAD_TEXT_IN_A_FRAGMENT]: piece } }));
  const statuses = [await deliver_by_hand(service, tier, key, [a_piece("w00", "id-first", 0, 1, run_field)], 0), await deliver_by_hand(service, tier, key, cut_line, 1)];
  // The page has read line number 1. While its poll reads, a line that belongs before the cut line is stored.
  const env = a_reader_env_that_runs_something_after_its_first_read(service, async () => {
    statuses.push(await deliver_by_hand(service, tier, key, [a_piece("w01", "id-between", 0, 1, run_field)], 2));
  });
  const poll = await read_tier_1_or_tier_2_watch_lines_for_page(env as never, the_page_tab(tier, key, 1, [{ logical_line_id: "id-first", fragment_index: 0 }]));
  const stored = what_was_stored(service, tier, key).map((piece) => `${piece.where}#${piece.fragment_index}@${piece.display_line_number}`);
  const wheres = poll.new_dev_log_lines.map((row) => `${String(row.where)}@${String(row.display_line_number)}`);
  const the_cut_line = poll.new_dev_log_lines.find((row) => row.where === "w02");
  expect_that(
    `[${tier}] a line stored between the two reads of one poll: it was stored below the cut line and moved it up (the check made that happen)`,
    stored.join(" ") === "w00#0@1 w01#0@2 w02#0@3 w02#1@4 w02#2@5",
    `stored ${stored.join(" ")}; the three deliveries were answered ${statuses.join(", ")}`,
  );
  expect_that(
    `[${tier}] a line stored between the two reads of one poll: the poll returns it, the cut line whole, and the cursor stops at the highest of what it returned`,
    wheres.join(" ") === "w01@2 w02@5" && the_cut_line !== undefined && the_payload_text_of_a_read_row(the_cut_line) === whole_text && poll.highest_display_line_number_in_batch === 5,
    `poll gave ${wheres.join(" ") || "no lines"}; highest ${String(poll.highest_display_line_number_in_batch)}`,
  );
}

/* ---------- section 11: the poll answer carries the words for a line that has not fully arrived ---------- */

async function check_the_poll_answer_says_in_words_that_a_line_is_still_arriving(tier: Tier): Promise<void> {
  const service = make_the_real_dev_log_service_in_process();
  const key = a_new_key(tier);
  const run_field = tier === "tier_1" ? key : "";
  const whole_text = JSON.stringify({ a: "hello" });
  const pieces_of_text = [whole_text.slice(0, 4), whole_text.slice(4, 8), whole_text.slice(8)];
  const cut_line = pieces_of_text.map((piece, index) => ({ ...a_piece("w02", "id-cut", index, 3, run_field), payload: { [KEY_OF_THE_PIECE_OF_PAYLOAD_TEXT_IN_A_FRAGMENT]: piece } }));
  const poll_body = {
    poll_client_request_version: 1 as const,
    which_screen_is_visible: "run_tab",
    whether_home_rows_are_frozen: false,
    open_watch_tabs: [the_page_tab(tier, key, 0, [])],
  };
  const statuses = [await deliver_by_hand(service, tier, key, [a_piece("w01", "id-before", 0, 1, run_field), ...cut_line.slice(0, 2)], 0)];
  const while_partial = (await assemble_poll_tick_response_for_browser(service.env_for_the_reader as never, poll_body)).per_tab_new_watch_lines[key];
  const words = (while_partial?.lines_still_arriving ?? []).map((row) => JSON.stringify(row.payload ?? {}));
  expect_that(
    `[${tier}] the poll answer for a line with two of its three pieces stored: says in plain words that it is still arriving, and does not hand the line over as a line`,
    words.length === 1 && words[0]!.includes("still arriving") && words[0]!.includes("2 of its 3 pieces") && !(while_partial?.new_dev_log_lines ?? []).some((row) => row.where === "w02"),
    `delivery answered ${statuses.join(", ")}; the words rows: ${words.join(" | ") || "none"}; lines: ${(while_partial?.new_dev_log_lines ?? []).map((row) => String(row.where)).join(" ")}`,
  );
  statuses.push(await deliver_by_hand(service, tier, key, [cut_line[2]!], 1));
  const when_whole = (await assemble_poll_tick_response_for_browser(service.env_for_the_reader as never, poll_body)).per_tab_new_watch_lines[key];
  const the_line = (when_whole?.new_dev_log_lines ?? []).find((row) => row.where === "w02");
  expect_that(
    `[${tier}] the poll answer once the third piece is stored: the line comes whole and no words row is left`,
    the_line !== undefined && the_payload_text_of_a_read_row(the_line) === whole_text && when_whole?.lines_still_arriving === undefined,
    `lines: ${(when_whole?.new_dev_log_lines ?? []).map((row) => String(row.where)).join(" ")}; words rows: ${String(when_whole?.lines_still_arriving?.length)}`,
  );
}

/* ---------- section 12: a line that has not fully arrived is not drawn as a step on the map ---------- */

/** What the run strip counts as steps, for a recording whose last line ("came out" or "changed") has only two of its three pieces. */
async function check_a_line_that_has_not_fully_arrived_is_not_counted_as_a_step_of_the_run(which_moment_is_cut: "function_came_out" | "changed"): Promise<void> {
  const service = make_the_real_dev_log_service_in_process();
  const key = a_new_key("tier_1");
  const whole_text = JSON.stringify({ a: "hello" });
  const pieces_of_text = [whole_text.slice(0, 4), whole_text.slice(4, 8), whole_text.slice(8)];
  const went_in = { ...a_piece("w01", "id-went-in", 0, 1, key), call: "1", moment: "function_went_in" };
  const cut_line = pieces_of_text.map((piece, index) => ({
    ...a_piece("w02", "id-cut", index, 3, key),
    call: "1",
    moment: which_moment_is_cut,
    payload: { [KEY_OF_THE_PIECE_OF_PAYLOAD_TEXT_IN_A_FRAGMENT]: piece },
  }));
  const poll_body = {
    poll_client_request_version: 1 as const,
    which_screen_is_visible: "run_tab",
    whether_home_rows_are_frozen: false,
    open_watch_tabs: [the_page_tab("tier_1", key, 0, [])],
  };
  const statuses = [await deliver_by_hand(service, "tier_1", key, [went_in, ...cut_line.slice(0, 2)], 0)];
  const while_partial = await assemble_poll_tick_response_for_browser(service.env_for_the_reader as never, poll_body);
  const stored_while_partial = what_was_stored(service, "tier_1", key).length;
  expect_that(
    `the run strip with the last ${which_moment_is_cut} line two pieces of three stored: it counts one step (the call going in), not a step made of half a payload`,
    stored_while_partial === 3 && while_partial.run_strip_screen_slice?.total_walk_step_count === 1,
    `delivery answered ${statuses.join(", ")}; stored pieces ${stored_while_partial}; steps counted ${String(while_partial.run_strip_screen_slice?.total_walk_step_count)}`,
  );
  statuses.push(await deliver_by_hand(service, "tier_1", key, [cut_line[2]!], 1));
  const when_whole = await assemble_poll_tick_response_for_browser(service.env_for_the_reader as never, poll_body);
  expect_that(
    `the run strip once the third piece is stored: it counts two steps`,
    when_whole.run_strip_screen_slice?.total_walk_step_count === 2,
    `delivery answered ${statuses.join(", ")}; steps counted ${String(when_whole.run_strip_screen_slice?.total_walk_step_count)}`,
  );
}

/* ---------- section 13: storing a line does not read the stored payloads back ---------- */

/** A real SQLite run store that counts the bytes every SELECT hands back (the text of every column of every row it returned). */
function make_a_real_run_store_that_counts_the_bytes_its_selects_return() {
  const database = new RealDatabaseSync(":memory:");
  const counted = { bytes_returned_by_selects: 0 };
  const sql = {
    exec(query: string, ...params: unknown[]) {
      const statement = database.prepare(query);
      if (query.trim().toUpperCase().startsWith("SELECT")) {
        const rows = statement.all(...(params as never[])) as Array<Record<string, unknown>>;
        for (const row of rows) {
          for (const value of Object.values(row)) {
            counted.bytes_returned_by_selects += Buffer.byteLength(String(value ?? ""), "utf8");
          }
        }
        return { toArray: () => rows };
      }
      statement.run(...(params as never[]));
      return { toArray: () => [] as Array<Record<string, unknown>> };
    },
  };
  const storage = {
    transactionSync(work: () => void) {
      database.exec("BEGIN");
      try {
        work();
        database.exec("COMMIT");
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  };
  ensure_run_store_sqlite_schema_ready(sql);
  return { database, sql, storage, counted };
}

function check_storing_a_line_does_not_read_the_stored_payloads_back(): void {
  const store = make_a_real_run_store_that_counts_the_bytes_its_selects_return();
  const key = "a_recording";
  const fragments = Array.from({ length: 6 }, (_, index) => ({
    ...a_piece("w01", "id-big", index, 6, key),
    payload: { [KEY_OF_THE_PIECE_OF_PAYLOAD_TEXT_IN_A_FRAGMENT]: "x".repeat(524_288) },
  }));
  append_tier_1_line_rows_to_sqlite(store.sql, store.storage, key, fragments);
  const stored_payload_bytes = (store.database.prepare("SELECT SUM(LENGTH(CAST(payload_json AS BLOB))) AS total FROM tier_1_dev_log_lines").get() as { total: number }).total;
  store.counted.bytes_returned_by_selects = 0;
  const answer = append_tier_1_line_rows_to_sqlite(store.sql, store.storage, key, [a_piece("w02", "id-small", 0, 1, key)]);
  const bytes_read_to_store_one_small_line = store.counted.bytes_returned_by_selects;
  const numbers = (store.database.prepare("SELECT logical_line_id, fragment_index, display_line_number FROM tier_1_dev_log_lines ORDER BY display_line_number").all() as Array<{ logical_line_id: string; fragment_index: number; display_line_number: number }>).map((row) => `${row.logical_line_id}#${row.fragment_index}@${row.display_line_number}`);
  expect_that(
    "Storing one small line after a stored 3 MiB line: the line is stored once and numbered after the six pieces",
    answer.newly_stored_count === 1 && stored_payload_bytes > 3_000_000 && numbers.join(" ") === "id-big#0@1 id-big#1@2 id-big#2@3 id-big#3@4 id-big#4@5 id-big#5@6 id-small#0@7",
    `newly stored ${answer.newly_stored_count}; payload bytes held ${stored_payload_bytes}; ${numbers.join(" ")}`,
  );
  expect_that(
    "Storing one small line after a stored 3 MiB line: the store hands back less than 64 KiB in answer to everything the append asked it (the stored payloads are not read back)",
    bytes_read_to_store_one_small_line < 65_536,
    `bytes the store handed back while storing the small line: ${bytes_read_to_store_one_small_line}; payload bytes held: ${stored_payload_bytes}`,
  );
}

/* ---------- run ---------- */

async function main() {
  for (const tier of ["tier_1", "tier_2"] as const) {
    await check_one_large_line_of_each_size(tier);
    await check_a_batch_above_two_mebibytes(tier);
    await check_retries(tier);
    await check_pieces_arriving_in_any_order(tier);
    await check_a_line_that_is_still_arriving(tier);
    await check_the_columns_beside_a_joined_payload(tier);
    await check_a_line_stored_between_the_two_reads_of_one_poll_is_not_skipped(tier);
    await check_the_poll_answer_says_in_words_that_a_line_is_still_arriving(tier);
  }
  await check_a_line_that_has_not_fully_arrived_is_not_counted_as_a_step_of_the_run("function_came_out");
  await check_a_line_that_has_not_fully_arrived_is_not_counted_as_a_step_of_the_run("changed");
  check_storing_a_line_does_not_read_the_stored_payloads_back();
  await check_a_delivery_whose_sequence_number_gains_a_digit_still_fits();
  await check_the_door_on_fragment_numbers();
  await check_the_scratch_bucket_keeps_a_fragment_once();
  finish_the_check_and_set_the_exit_code();
}

await main();
