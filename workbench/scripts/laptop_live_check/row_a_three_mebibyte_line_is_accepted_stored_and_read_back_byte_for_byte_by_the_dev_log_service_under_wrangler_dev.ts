/**
 * Live row: one line whose payload text is exactly 3 MiB is recorded the way a watched recording
 * records it, flushed with the real sender, delivered by real HTTP to the real dev log service
 * running under wrangler dev, and then read back.
 *
 * Tier 2 is read back through the service's own scratch read. Tier 1 has no read operation on the
 * service, and the workbench program's run store is a different object, so tier 1 is read from the
 * SQLite file that the service's run store object wrote under the private persisted state folder.
 * In both tiers the pieces are put back together here by plain concatenation (not by the code under
 * test) and compared byte for byte with the text that was sent.
 *
 * What it observes: the size in bytes of every delivery body as the sender made it, the answers
 * the service gave, the stored rows (their number, the bytes of each piece, the bytes of every
 * column of each stored row) and the bytes of the joined text.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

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
import { join_the_fragments_of_each_dev_log_line_into_one_line } from "../../workbench_program/join_the_fragments_of_each_dev_log_line_into_one_line";
import type { LiveRowResult } from "./small_helpers_for_live_rows";
import type { PrivateWorld } from "./start_the_private_programs_around_a_temporary_registrar_copy";

const BYTES_IN_THREE_MEBIBYTES = 3 * 1024 * 1024;
const MOST_BYTES_IN_ONE_PIECE = 524_288;
const MOST_BYTES_IN_ONE_DELIVERY = 2_097_152;
const LESS_THAN_THIS_MANY_BYTES_IN_ONE_STORED_ROW = 2_000_000;

type Tier = "tier_1" | "tier_2";

/** `{"t":"..."}` whose JSON text is exactly 3 MiB: letters, two-, three- and four-byte characters in turn, so cuts fall inside characters. */
function the_payload_of_three_mebibytes(): { payload: Record<string, unknown>; text: string } {
  const payload = { t: "aé€😀".repeat((BYTES_IN_THREE_MEBIBYTES - 8) / 10) };
  const text = JSON.stringify(payload);
  if (Buffer.byteLength(text, "utf8") !== BYTES_IN_THREE_MEBIBYTES) {
    throw new Error(`The row built a payload of ${Buffer.byteLength(text, "utf8")} bytes, not 3 MiB.`);
  }
  return { payload, text };
}

function the_recording_context(tier: Tier, key: string): WatchedRecordingContext {
  return WatchedRecordingContext.create({
    which_watched_recording_tier: tier,
    recording_key_for_tier_1: tier === "tier_1" ? key : "",
    ephemeral_watch_key_for_tier_2: tier === "tier_2" ? key : "",
    thing_name_for_home_row: "Large Line Live Row",
    attempt_number_for_thing: tier === "tier_1" ? 1 : 0,
    how_this_run_was_started_when_known: "live_row",
  });
}

type WhatTheSenderSaw = { delivery_body_bytes: number[]; answers: Array<{ status: number; text: string }> };

/** The sender's DEV_LOG_SERVICE binding, made of a real HTTP request to the private dev log service. */
function a_binding_that_posts_to_the_running_service(world: PrivateWorld, seen: WhatTheSenderSaw): { fetch: typeof fetch } {
  return {
    fetch: (async (input: Request) => {
      const body_text = await input.text();
      seen.delivery_body_bytes.push(Buffer.byteLength(body_text, "utf8"));
      const answer = await fetch(`${world.base_urls.dev_log_service}/batch`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: body_text,
      });
      const answer_text = await answer.text();
      seen.answers.push({ status: answer.status, text: answer_text.slice(0, 200) });
      return new Response(answer_text, { status: answer.status, headers: answer.headers });
    }) as typeof fetch,
  };
}

type StoredPieceSeenLive = {
  logical_line_id: string;
  fragment_index: number;
  fragment_count: number;
  display_line_number: number;
  where: string;
  text_in_the_payload_column: string;
  bytes_of_every_column_of_the_row: number;
};

const TEXT_COLUMNS = ["logical_line_id", "run", "call", "called_by", "position", "part", '"where"', "moment", "payload_json"];
const NULLABLE_TEXT_COLUMNS = ["outcome", "changed_json", "full_data_pointer"];

function read_tier_1_rows_from_the_run_store_files_the_service_wrote(world: PrivateWorld): StoredPieceSeenLive[] {
  const folder = path.join(world.persist_to_folder_absolute, "v3/do/workbench-dev-log-service-Tier1RunStoreDurableObject");
  const files = fs.existsSync(folder) ? fs.readdirSync(folder).filter((name) => name.endsWith(".sqlite") && name !== "metadata.sqlite") : [];
  const pieces: StoredPieceSeenLive[] = [];
  for (const file of files) {
    const database = new DatabaseSync(path.join(folder, file), { readOnly: true });
    try {
      const every_column_added_up = [
        ...TEXT_COLUMNS.map((column) => `length(CAST(${column} AS BLOB))`),
        ...NULLABLE_TEXT_COLUMNS.map((column) => `COALESCE(length(CAST(${column} AS BLOB)), 0)`),
        "24",
      ].join(" + ");
      const rows = database
        .prepare(
          `SELECT logical_line_id, fragment_index, fragment_count, display_line_number, "where" AS where_field, payload_json, ${every_column_added_up} AS bytes_of_the_row
           FROM tier_1_dev_log_lines ORDER BY display_line_number`,
        )
        .all() as Array<Record<string, unknown>>;
      for (const row of rows) {
        pieces.push({
          logical_line_id: String(row.logical_line_id),
          fragment_index: Number(row.fragment_index),
          fragment_count: Number(row.fragment_count),
          display_line_number: Number(row.display_line_number),
          where: String(row.where_field),
          text_in_the_payload_column: String(row.payload_json),
          bytes_of_every_column_of_the_row: Number(row.bytes_of_the_row),
        });
      }
    } catch {
      // A file that is not a run store of lines (no such table) holds nothing for this row.
    } finally {
      database.close();
    }
  }
  return pieces;
}

async function read_tier_2_rows_through_the_service(world: PrivateWorld, key: string): Promise<StoredPieceSeenLive[]> {
  const answer = await fetch(`${world.base_urls.dev_log_service}/read`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ operation: "scratch_read_lines_after_display_number", ephemeral_watch_key: key, after_display_number: 0 }),
  });
  const body = (await answer.json()) as { lines?: Array<Record<string, unknown>> };
  return (body.lines ?? []).map((row) => ({
    logical_line_id: String(row.logical_line_id),
    fragment_index: Number(row.fragment_index),
    fragment_count: Number(row.fragment_count),
    display_line_number: Number(row.display_line_number),
    where: String(row.where),
    text_in_the_payload_column: JSON.stringify(row.payload),
    bytes_of_every_column_of_the_row: Buffer.byteLength(JSON.stringify(row), "utf8"),
  }));
}

function the_piece_of_text_in(stored: StoredPieceSeenLive): string {
  if (stored.fragment_count === 1) {
    return stored.text_in_the_payload_column;
  }
  const values = Object.values(JSON.parse(stored.text_in_the_payload_column) as Record<string, unknown>);
  return values.length === 1 && typeof values[0] === "string" ? values[0] : "(not one piece of text)";
}

async function run_one_tier(world: PrivateWorld, tier: Tier): Promise<LiveRowResult> {
  const { payload, text } = the_payload_of_three_mebibytes();
  const key = `live-large-line-${tier}-${process.pid}-${Date.now()}`;
  const seen: WhatTheSenderSaw = { delivery_body_bytes: [], answers: [] };
  const binding = a_binding_that_posts_to_the_running_service(world, seen);
  const flush_answers: boolean[] = [];
  await run_with_dev_log_batch_buffer(() =>
    with_call_tree_for_recording_scope(() =>
      run_inside_watched_recording_context(the_recording_context(tier, key), async () => {
        record_semantic_dev_log_line("note", { t: "a small line before" }, "live_row.before");
        record_semantic_dev_log_line("note", payload, "live_row.three_mebibytes");
        record_semantic_dev_log_line("note", { t: "a small line after" }, "live_row.after");
        flush_answers.push(await flush_dev_log_batch_to_service({ DEV_LOG_SERVICE: binding }));
      }),
    ),
  );

  const stored =
    tier === "tier_2" ? await read_tier_2_rows_through_the_service(world, key) : read_tier_1_rows_from_the_run_store_files_the_service_wrote(world);
  const the_big_line_pieces = stored.filter((piece) => piece.where === "live_row.three_mebibytes").sort((a, b) => a.fragment_index - b.fragment_index);
  const joined_text = the_big_line_pieces.map(the_piece_of_text_in).join("");
  const joined_equals_sent = Buffer.from(joined_text, "utf8").equals(Buffer.from(text, "utf8"));
  const bytes_of_each_piece = the_big_line_pieces.map((piece) => Buffer.byteLength(the_piece_of_text_in(piece), "utf8"));
  const biggest_row = Math.max(0, ...stored.map((piece) => piece.bytes_of_every_column_of_the_row));
  const small_lines_stored = stored.filter((piece) => piece.where.startsWith("live_row.") && piece.where !== "live_row.three_mebibytes").map((piece) => piece.where).sort();
  const reader_view =
    tier === "tier_2"
      ? join_the_fragments_of_each_dev_log_line_into_one_line(stored.map((piece) => ({ ...piece, payload: JSON.parse(piece.text_in_the_payload_column) })))
      : null;
  const reader_joined_equals_sent =
    reader_view === null
      ? null
      : reader_view.whole_lines.some((line) => (line as Record<string, unknown>).where === "live_row.three_mebibytes" && JSON.stringify((line as Record<string, unknown>).payload) === text);

  const passed =
    flush_answers.length === 1 &&
    flush_answers[0] === true &&
    seen.answers.length > 0 &&
    seen.answers.every((answer) => answer.status >= 200 && answer.status < 300) &&
    seen.delivery_body_bytes.every((bytes) => bytes <= MOST_BYTES_IN_ONE_DELIVERY) &&
    the_big_line_pieces.length >= 7 &&
    the_big_line_pieces.every((piece, index) => piece.fragment_index === index && piece.fragment_count === the_big_line_pieces.length) &&
    bytes_of_each_piece.every((bytes) => bytes <= MOST_BYTES_IN_ONE_PIECE) &&
    biggest_row < LESS_THAN_THIS_MANY_BYTES_IN_ONE_STORED_ROW &&
    joined_equals_sent &&
    small_lines_stored.join(",") === "live_row.after,live_row.before" &&
    (reader_joined_equals_sent === null || reader_joined_equals_sent === true);

  return {
    row_in_words: `[${tier}] a line whose payload text is exactly 3 MiB is accepted by the dev log service under wrangler dev, stored in pieces of at most 512 KiB, and read back byte for byte`,
    passed,
    seen_lines: [
      `payload text sent: ${Buffer.byteLength(text, "utf8")} bytes`,
      `flush answered: ${flush_answers.join(", ")}; deliveries seen by the service: ${seen.delivery_body_bytes.length}; body bytes of each: ${seen.delivery_body_bytes.join(", ")} (most allowed ${MOST_BYTES_IN_ONE_DELIVERY})`,
      `the service's answers: ${seen.answers.map((answer) => `${answer.status} ${answer.text}`).join(" | ")}`,
      `rows stored for the big line: ${the_big_line_pieces.length}; bytes of each piece: ${bytes_of_each_piece.join(", ")} (most allowed ${MOST_BYTES_IN_ONE_PIECE})`,
      `the biggest stored row, every column added up: ${biggest_row} bytes (must stay under ${LESS_THAN_THIS_MANY_BYTES_IN_ONE_STORED_ROW}); the other lines stored: ${small_lines_stored.join(", ")}`,
      `the pieces joined by plain concatenation: ${Buffer.byteLength(joined_text, "utf8")} bytes, byte for byte equal to what was sent: ${joined_equals_sent}`,
      ...(reader_joined_equals_sent === null ? [] : [`the page reader's join of the same rows gives one line equal to what was sent: ${reader_joined_equals_sent}`]),
    ],
    how_it_was_read:
      tier === "tier_2"
        ? "through the dev log service's own scratch read under wrangler dev"
        : "from the SQLite file the dev log service's run store object wrote under the private persisted state folder (the service has no tier 1 read, and the workbench program's run store is a different object)",
  };
}

export async function run_row_a_three_mebibyte_line_is_accepted_stored_and_read_back_byte_for_byte_by_the_dev_log_service_under_wrangler_dev(
  world: PrivateWorld,
): Promise<LiveRowResult[]> {
  return [await run_one_tier(world, "tier_2"), await run_one_tier(world, "tier_1")];
}
