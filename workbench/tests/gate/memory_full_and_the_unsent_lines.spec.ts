/**
 * T19 and T20 (low_level_spec.md:1416-1417), the two memory rows of piece 10.7.
 *
 * - T19 (DL40, :280): 40 MiB of lines made with no wait. Read the product answer and the stored
 *   rows: the product answers the same as a small run; one `moment_cap_reached` limit line is
 *   stored; after it only call endings are recorded; and after an accepted delivery the cap is
 *   lifted, so one more ordinary line is recorded again.
 * - T20 (WR11, :471): fill the log service's temporary memory through its real receiving
 *   path, then send one more curl. Read old buckets and the page words: old runs stay; the page
 *   says memory is full (screen §3.41, :1622). Then the same memory counted honestly: a fill
 *   across two buckets refuses only when their SUM crosses 64 MiB; a bucket holding line rows,
 *   value pieces and code-record parts refuses the next delivery only when every held byte
 *   counts; the trigger words and part text a bucket keeps are held bytes too; and the bytes
 *   are UTF-8 bytes, not UTF-16 code units. A retry that only repeats held rows is no new line
 *   and is accepted, while a delivery that really adds bytes past the cap is still refused.
 *
 * The real runtime, the real dev log service and the real workbench program are used; no
 * expected answer is read from what the code prints (every one is quoted from the law or
 * computed from what the row itself sent).
 */
import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  bytes_kept_by_ephemeral_bucket,
  read_the_part_of_ephemeral_bucket,
  read_the_trigger_words_of_ephemeral_bucket,
} from "../../dev_log_service/ephemeral_scratch_buffer/append_tier_2_line_rows_to_ephemeral_bucket";
import type {
  DevLogBatchEnvelope,
  DevLogLineRow,
  DevLogPlaceRow,
} from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { flush_dev_log_batch_to_service } from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import {
  watch_one_fetch_handler,
  type RecordingSettingsInTheCopy,
} from "../../dev_log_machinery/dev_log_runtime/watch_a_program_entry";
import { apply_poll_tick_json_to_screen } from "../../whiteboard/apply_poll_tick_json_to_screen";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import { create_empty_whiteboard_client_session } from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import type { PollTickResponseBody } from "../../workbench_program/assemble_poll_tick_response_for_browser";
import { poll_home, type GateEnvForStoryOnHomeRows } from "./story_on_home_rows";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";
import {
  LINES_OF_THE_UNSENT_RUN,
  MOST_TEMPORARY_LINE_BYTES_KEPT,
  a_code_record_part,
  a_line_of_an_old_run,
  a_line_of_exactly_json_bytes,
  a_line_of_multi_byte_characters,
  a_line_of_the_filling_run,
  a_place_row,
  a_value_piece,
  an_envelope_for_a_temporary_run,
  assert_a_delivery_that_really_adds_bytes_is_refused,
  assert_an_old_run_still_holds_its_lines,
  assert_every_call_ending_is_stored,
  assert_one_limit_line_is_stored,
  assert_only_call_endings_after_the_limit,
  assert_the_answer_is_the_small_runs_answer,
  assert_the_bucket_counts_places,
  assert_the_bucket_counts_utf8_bytes,
  assert_the_cap_counts_every_held_byte,
  assert_the_cap_trips_on_utf8_bytes,
  assert_the_cap_lift_is_decided_by_acceptance,
  assert_the_cap_was_lifted_after_an_accepted_delivery,
  assert_the_delivered_lines_stayed_under_the_cap,
  assert_the_memory_filled_across_two_buckets,
  assert_the_new_curl_lines_were_refused,
  assert_the_page_says_memory_is_full,
  assert_the_places_cap,
  assert_the_repeated_piece_is_not_counted_twice,
  assert_the_repeated_piece_while_it_arrives,
  assert_the_retry_that_adds_nothing_is_accepted,
  assert_the_run_made_its_forty_mebibytes_with_no_wait,
  assert_the_temporary_memory_filled,
  assert_the_trigger_words_and_the_part_are_counted,
  given_of_about_mebibytes,
  utf8_bytes_of_json,
  utf8_bytes_of_text,
  type OneDeliveryAttempt,
  type OneFillOfTemporaryMemory,
  type OneWatchedRunForMemory,
} from "./memory_full_and_the_unsent_lines";

const gate_env = env as unknown as GateEnvForStoryOnHomeRows;
const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

/** The recording settings of the gate's watched copy (:163-168; the same as the gate entry's). */
const SETTINGS_FOR_THESE_ROWS: RecordingSettingsInTheCopy = {
  whether_all_moment_kinds_are_recorded: true,
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  known_secret_field_names_for_redaction: ["token"],
  names_that_are_not_secrets: [],
  paths_never_watched: [],
};

const KINDS_OF_ONE_CALL = {
  went_in_kind: "function_went_in",
  came_out_kind: "function_came_out",
} as const;

type EnvForTheseRows = GateEnvForStoryOnHomeRows & {
  whether_scratch_watches_are_allowed?: boolean;
};

function a_request_to_the_log_service(envelope: unknown): Request {
  return new Request("https://dev-log-service.internal/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(envelope),
  });
}

/** One delivery to the real log service, and the answer it gave. */
async function send_one_delivery(envelope: unknown): Promise<{ status: number; words: string }> {
  const answer = await gate_env.DEV_LOG_SERVICE.fetch(a_request_to_the_log_service(envelope));
  return { status: answer.status, words: await answer.text() };
}

/**
 * One delivery that carries no trigger words and no part text: its bucket then holds only what
 * the check is about (line rows, value pieces, a code record or place rows), so an exact byte
 * count is exactly that. The words are the trigger-words check's own subject.
 */
function an_envelope_without_words_or_part(
  ephemeral_watch_key: string,
  delivery_number: number,
  lines: DevLogLineRow[],
  over: Partial<DevLogBatchEnvelope> = {},
): DevLogBatchEnvelope {
  const envelope = an_envelope_for_a_temporary_run(
    ephemeral_watch_key,
    delivery_number,
    lines,
    over,
  );
  return {
    ...envelope,
    part: "",
    recording: { ...envelope.recording, trigger_words_for_temporary_run: "" },
  };
}

/* ---------- the service's own doors, used by both rows ---------- */

type OneTemporaryRunAnswer = {
  lines: Array<Record<string, unknown>>;
  places: DevLogPlaceRow[];
  code_record_of_this_build_is_kept?: boolean;
};

async function read_a_temporary_run_answer(
  ephemeral_watch_key: string,
): Promise<OneTemporaryRunAnswer> {
  const answer = await gate_env.DEV_LOG_SERVICE.fetch(
    a_request_to_the_log_service({
      operation: "scratch_read_lines_after_display_number",
      ephemeral_watch_key,
      after_display_number: 0,
    }),
  );
  if (!answer.ok) {
    throw new Error(
      `Reading the temporary run failed (${answer.status}: ${await answer.text()}).`,
    );
  }
  return (await answer.json()) as OneTemporaryRunAnswer;
}

async function read_a_temporary_run(
  ephemeral_watch_key: string,
): Promise<Array<Record<string, unknown>>> {
  return (await read_a_temporary_run_answer(ephemeral_watch_key)).lines;
}

/** Closing a scratch tab: the product deletes the buffer and stops polling it (WR11). */
async function close_a_temporary_tab(ephemeral_watch_key: string): Promise<void> {
  await gate_env.DEV_LOG_SERVICE.fetch(
    a_request_to_the_log_service({
      operation: "scratch_delete_bucket",
      ephemeral_watch_key,
    }),
  );
}

/* ---------- T19: 40 MiB of lines made with no wait ---------- */

/**
 * One real watched run: the entry wrap opens a temporary recording, the frame helper makes the
 * lines with no wait between them, and the real dev log service stores them.
 * `payload_chunks` is how many 200-character texts each of the 40 calls is given: 1 for the
 * small run, thousands for the 40 MiB run.
 */
async function run_the_watched_program_holding(
  payload_chunks: number,
): Promise<OneWatchedRunForMemory> {
  const deliveries: OneWatchedRunForMemory["deliveries"] = [];
  let ephemeral_watch_key = "";
  let the_product_returned = false;
  const capturing_env: EnvForTheseRows = {
    ...gate_env,
    DEV_LOG_SERVICE: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        const sent_after_the_product_returned = the_product_returned;
        let line_bytes = 0;
        try {
          const body = (await request.clone().json()) as {
            recording?: { ephemeral_watch_key_for_tier_2?: string };
            lines?: Array<Record<string, unknown>>;
          };
          ephemeral_watch_key = String(
            body.recording?.ephemeral_watch_key_for_tier_2 ?? ephemeral_watch_key,
          );
          // The bytes of a delivery are UTF-8 bytes (DL15), the unit both sides count.
          line_bytes = (body.lines ?? []).reduce(
            (total, line) => total + utf8_bytes_of_json(line),
            0,
          );
        } catch {
          // A workbench operation, not a delivery: it carries no lines.
        }
        deliveries.push({ line_bytes, sent_after_the_product_returned });
        return gate_env.DEV_LOG_SERVICE.fetch(request);
      },
    },
    whether_scratch_watches_are_allowed: true,
  };
  const pending: Array<Promise<unknown>> = [];
  const handler = watch_one_fetch_handler(
    async () => {
      const total = run_call_inside_its_frame(
        KINDS_OF_ONE_CALL,
        0,
        "the_call_that_makes_the_unsent_lines",
        undefined,
        false,
        () => [],
        () => {
          let sum = 0;
          for (let call = 0; call < LINES_OF_THE_UNSENT_RUN; call += 1) {
            sum += run_call_inside_its_frame(
              KINDS_OF_ONE_CALL,
              0,
              `a_call_holding_lines_${call}`,
              undefined,
              false,
              () => given_of_about_mebibytes(payload_chunks, call),
              () => call,
            );
          }
          return sum;
        },
      );
      the_product_returned = true;
      return Response.json({
        outcome: "ok",
        calls: LINES_OF_THE_UNSENT_RUN,
        total,
      });
    },
    SETTINGS_FOR_THESE_ROWS,
  );
  const answer = await handler(
    new Request("https://bench.test/the-locked-curl", { method: "POST" }),
    capturing_env as never,
    { waitUntil: (promise: Promise<unknown>) => pending.push(promise) } as never,
  );
  const answer_text = await answer.text();
  await Promise.all(pending);
  return {
    answer: { status: answer.status, text: answer_text },
    ephemeral_watch_key,
    deliveries,
  };
}

/** The given marker of the one ordinary call made after the given-up delivery. */
const MARKER_AFTER_THE_GIVEN_UP_DELIVERY = "recorded_after_the_given_up_delivery";

/** The given marker of the one ordinary call made after the accepted delivery. */
const MARKER_AFTER_THE_ACCEPTED_DELIVERY = "recorded_after_the_accepted_delivery";

type OneLiftedRun = {
  ephemeral_watch_key: string;
  whether_the_send_was_accepted: boolean;
};

/**
 * T19's fourth part: the same real watched run, but after the cap is reached it sends once (the
 * flush the entry's final send uses, DL43's send path) and then makes one more ordinary call.
 * DL40: the cap records only call endings "until a delivery is accepted" - after that accepted
 * delivery the ordinary line must be recorded again.
 */
async function run_the_watched_program_past_the_cap_and_past_a_send(): Promise<OneLiftedRun> {
  let ephemeral_watch_key = "";
  let whether_the_send_was_accepted = false;
  const capturing_env: EnvForTheseRows = {
    ...gate_env,
    DEV_LOG_SERVICE: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        try {
          const body = (await request.clone().json()) as {
            recording?: { ephemeral_watch_key_for_tier_2?: string };
          };
          ephemeral_watch_key = String(
            body.recording?.ephemeral_watch_key_for_tier_2 ?? ephemeral_watch_key,
          );
        } catch {
          // A workbench operation, not a delivery.
        }
        return gate_env.DEV_LOG_SERVICE.fetch(request);
      },
    },
    whether_scratch_watches_are_allowed: true,
  };
  const pending: Array<Promise<unknown>> = [];
  const handler = watch_one_fetch_handler(
    async () => {
      await run_call_inside_its_frame(
        KINDS_OF_ONE_CALL,
        0,
        "the_call_that_makes_the_unsent_lines",
        undefined,
        false,
        () => [],
        async () => {
          for (let call = 0; call < LINES_OF_THE_UNSENT_RUN; call += 1) {
            run_call_inside_its_frame(
              KINDS_OF_ONE_CALL,
              0,
              `a_call_holding_lines_${call}`,
              undefined,
              false,
              () => given_of_about_mebibytes(4800, call),
              () => call,
            );
          }
          // The cap is reached now. This send is the one the entry makes at the end, made
          // here while the recording is still open; its answer decides whether it counted.
          whether_the_send_was_accepted = await flush_dev_log_batch_to_service(
            capturing_env as never,
          );
          // One more ordinary line, after the accepted delivery.
          run_call_inside_its_frame(
            KINDS_OF_ONE_CALL,
            0,
            "a_call_after_the_accepted_delivery",
            undefined,
            false,
            () => [["marker", MARKER_AFTER_THE_ACCEPTED_DELIVERY]],
            () => 0,
          );
        },
      );
      return Response.json({ outcome: "ok" });
    },
    SETTINGS_FOR_THESE_ROWS,
  );
  await handler(
    new Request("https://bench.test/the-locked-curl", { method: "POST" }),
    capturing_env as never,
    { waitUntil: (promise: Promise<unknown>) => pending.push(promise) } as never,
  );
  await Promise.all(pending);
  return { ephemeral_watch_key, whether_the_send_was_accepted };
}

type OneGivenUpRun = {
  ephemeral_watch_key: string;
  whether_the_given_up_send_was_accepted: boolean;
  refused_attempts: number;
  whether_the_accepted_send_was_accepted: boolean;
};

/**
 * T19's fifth part: a real watched run that reaches the cap, then has one send given up by the
 * service (every delivery of it fails twice), then makes one ordinary call; then the next send
 * is accepted by the real service, and one more ordinary call is made.
 *
 * DL40: the cap records only call endings "until a delivery is accepted". A given-up delivery is
 * dropped, not accepted (DL39), even though its lines leave the buffer and free their bytes; so
 * the ordinary line after it must not be recorded, and the one after the accepted delivery must.
 */
async function run_the_watched_program_past_the_cap_and_past_a_given_up_send(): Promise<OneGivenUpRun> {
  let ephemeral_watch_key = "";
  let whether_the_given_up_send_was_accepted = true;
  let refused_attempts = 0;
  let whether_the_accepted_send_was_accepted = false;
  // The service refuses every delivery of the first send after the cap, so that whole send is
  // given up; after it the real service answers again.
  let whether_the_service_must_refuse = true;
  const capturing_env: EnvForTheseRows = {
    ...gate_env,
    DEV_LOG_SERVICE: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        try {
          const body = (await request.clone().json()) as {
            recording?: { ephemeral_watch_key_for_tier_2?: string };
          };
          ephemeral_watch_key = String(
            body.recording?.ephemeral_watch_key_for_tier_2 ?? ephemeral_watch_key,
          );
        } catch {
          // A workbench operation, not a delivery.
        }
        if (whether_the_service_must_refuse && request.method === "POST") {
          refused_attempts += 1;
          return new Response("the log service cannot take this delivery", { status: 500 });
        }
        return gate_env.DEV_LOG_SERVICE.fetch(request);
      },
    },
    whether_scratch_watches_are_allowed: true,
  };
  const pending: Array<Promise<unknown>> = [];
  const handler = watch_one_fetch_handler(
    async () => {
      await run_call_inside_its_frame(
        KINDS_OF_ONE_CALL,
        0,
        "the_call_that_makes_the_unsent_lines",
        undefined,
        false,
        () => [],
        async () => {
          for (let call = 0; call < LINES_OF_THE_UNSENT_RUN; call += 1) {
            run_call_inside_its_frame(
              KINDS_OF_ONE_CALL,
              0,
              `a_call_holding_lines_${call}`,
              undefined,
              false,
              () => given_of_about_mebibytes(4800, call),
              () => call,
            );
          }
          // The cap is reached now. This send is given up: every one of its deliveries fails
          // twice, so its lines are dropped and their bytes leave the buffer.
          whether_the_given_up_send_was_accepted = await flush_dev_log_batch_to_service(
            capturing_env as never,
          );
          whether_the_service_must_refuse = false;
          // One ordinary line after the given-up delivery. The law records only call endings
          // until a delivery is ACCEPTED, and this one was not.
          run_call_inside_its_frame(
            KINDS_OF_ONE_CALL,
            0,
            "a_call_after_the_given_up_delivery",
            undefined,
            false,
            () => [["marker", MARKER_AFTER_THE_GIVEN_UP_DELIVERY]],
            () => 0,
          );
          // A call ending: always recorded, so the next send has something to deliver even
          // when the ordinary line above was refused.
          run_call_inside_its_frame(
            KINDS_OF_ONE_CALL,
            0,
            "a_call_that_ends_after_the_given_up_delivery",
            undefined,
            false,
            () => [],
            () => 0,
          );
          // This send is accepted by the real service: the delivery DL40 waits for.
          whether_the_accepted_send_was_accepted = await flush_dev_log_batch_to_service(
            capturing_env as never,
          );
          // One more ordinary line, after the accepted delivery.
          run_call_inside_its_frame(
            KINDS_OF_ONE_CALL,
            0,
            "a_call_after_the_accepted_delivery",
            undefined,
            false,
            () => [["marker", MARKER_AFTER_THE_ACCEPTED_DELIVERY]],
            () => 0,
          );
        },
      );
      return Response.json({ outcome: "ok" });
    },
    SETTINGS_FOR_THESE_ROWS,
  );
  await handler(
    new Request("https://bench.test/the-locked-curl", { method: "POST" }),
    capturing_env as never,
    { waitUntil: (promise: Promise<unknown>) => pending.push(promise) } as never,
  );
  await Promise.all(pending);
  return {
    ephemeral_watch_key,
    whether_the_given_up_send_was_accepted,
    refused_attempts,
    whether_the_accepted_send_was_accepted,
  };
}

/* ---------- T20: fill temporary memory, then send a curl ---------- */

/** The most deliveries the fill tries: the law's 64 MiB is 64 of them, one MiB each. */
const MOST_FILL_DELIVERIES = 80;

/**
 * Fills temporary memory through the real receiving path, one delivery at a time, spread over
 * the given temporary runs in turn: with two keys no single bucket fills the cap alone, because
 * WR11's 64 MiB is one pool for the whole service.
 */
async function fill_the_temporary_memory(
  filling_keys: readonly string[],
): Promise<OneFillOfTemporaryMemory> {
  const accepted_by_bucket = new Map<string, number>(
    filling_keys.map((key) => [key, 0] as [string, number]),
  );
  let accepted_line_bytes = 0;
  let accepted_deliveries = 0;
  const the_tally = (): OneFillOfTemporaryMemory["accepted_line_bytes_by_bucket"] =>
    [...accepted_by_bucket.entries()].map(([ephemeral_watch_key, bytes]) => ({
      ephemeral_watch_key,
      bytes,
    }));
  for (let delivery = 0; delivery < MOST_FILL_DELIVERIES; delivery += 1) {
    const filling_key = filling_keys[delivery % filling_keys.length]!;
    const line = a_line_of_the_filling_run(delivery + 1);
    const answer = await send_one_delivery(
      an_envelope_for_a_temporary_run(filling_key, delivery, [line]),
    );
    if (answer.status < 200 || answer.status >= 300) {
      return {
        refused: true,
        accepted_line_bytes,
        accepted_deliveries,
        accepted_line_bytes_by_bucket: the_tally(),
        refusal_status: answer.status,
        refusal_words: answer.words,
      };
    }
    const line_bytes = utf8_bytes_of_json(line);
    accepted_by_bucket.set(filling_key, (accepted_by_bucket.get(filling_key) ?? 0) + line_bytes);
    accepted_line_bytes += line_bytes;
    accepted_deliveries += 1;
  }
  return {
    refused: false,
    accepted_line_bytes,
    accepted_deliveries,
    accepted_line_bytes_by_bucket: the_tally(),
    refusal_status: 0,
    refusal_words: "",
  };
}

/**
 * One more curl: a real fetch through the watched entry. Its lines are sent to the real service
 * after the product returns; every answer the service gives them is kept.
 */
async function send_one_more_curl(): Promise<OneDeliveryAttempt[]> {
  const attempts: OneDeliveryAttempt[] = [];
  let the_curl_is_sending = false;
  const capturing_env: EnvForTheseRows = {
    ...gate_env,
    DEV_LOG_SERVICE: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        const answer = await gate_env.DEV_LOG_SERVICE.fetch(request);
        if (the_curl_is_sending && request.method === "POST") {
          attempts.push({ status: answer.status, words: await answer.clone().text() });
        }
        return answer;
      },
    },
    whether_scratch_watches_are_allowed: true,
  };
  const pending: Array<Promise<unknown>> = [];
  const handler = watch_one_fetch_handler(
    async () => {
      run_call_inside_its_frame(
        KINDS_OF_ONE_CALL,
        0,
        "handle_the_write",
        undefined,
        false,
        () => [["flower", "rose"]],
        () => undefined,
      );
      return new Response("ok");
    },
    SETTINGS_FOR_THESE_ROWS,
  );
  the_curl_is_sending = true;
  try {
    await handler(
      new Request("https://bench.test/situation/accept_write", { method: "POST" }),
      capturing_env as never,
      { waitUntil: (promise: Promise<unknown>) => pending.push(promise) } as never,
    );
    await Promise.all(pending);
  } finally {
    the_curl_is_sending = false;
  }
  return attempts;
}

/** The words the page shows after it applied this poll answer, read from the page itself. */
function the_pages_words_after(tick: PollTickResponseBody): string {
  create_empty_whiteboard_client_session();
  const document_stand_in = create_minimal_whiteboard_document();
  apply_poll_tick_json_to_screen(document_stand_in, tick as never);
  const reachability = document_stand_in.getElementById("whiteboard-reachability");
  const strip = document_stand_in.getElementById("whiteboard-run-strip");
  return [reachability?.textContent ?? "", strip?.textContent ?? ""]
    .filter((words) => words)
    .join(" ");
}

/* ---------- T20: the cap counts every byte held ---------- */

/**
 * Fills ONE bucket with line rows, then value pieces, then code-record parts, then sends one
 * more delivery of lines. The last delivery fits if only line rows are counted, and does not
 * fit if value pieces and code-record parts are counted too: if it is accepted, the service
 * counts only lines.
 */
async function check_the_mixed_bucket_cap(): Promise<void> {
  const key = "T20-the-mixed-bucket";
  try {
    // Small fill lines, so the tally stops close to its target: the last delivery's verdict must
    // be decided by whether values and code records count, with room on both sides of the cap.
    const LINE_BYTES_TO_FILL = 60 * 1024 * 1024;
    const TEXT_BYTES_OF_ONE_PIECE = 500 * 1024;
    const BYTES_OF_THE_LAST_DELIVERY = 1536 * 1024;
    let line_bytes = 0;
    let delivery = 0;
    const send_a_fill_line = async (bytes: number): Promise<void> => {
      const line = a_line_of_exactly_json_bytes(delivery + 1, bytes);
      const answer = await send_one_delivery(
        an_envelope_for_a_temporary_run(key, delivery, [line]),
      );
      if (answer.status < 200 || answer.status >= 300) {
        throw new Error(
          `The mixed-bucket cap: the fill of line rows was refused after ${line_bytes} bytes (${answer.status}: ${answer.words}), before any value piece or code-record part was sent, so nothing about counting them is proved.`,
        );
      }
      line_bytes += utf8_bytes_of_json(line);
      delivery += 1;
    };
    // Big lines first, then small ones: the tally ends within 256 KiB of its target, so both the
    // line-only total and the everything-held total stay clear of 64 MiB.
    while (line_bytes < LINE_BYTES_TO_FILL - 2 * 1024 * 1024) {
      await send_a_fill_line(1024 * 1024);
    }
    while (line_bytes < LINE_BYTES_TO_FILL) {
      await send_a_fill_line(256 * 1024);
    }
    const value_pieces = [0, 1].map((piece) =>
      a_value_piece({
        program: "gate-program-",
        value_number: 1,
        piece,
        pieces: 2,
        text: "v".repeat(TEXT_BYTES_OF_ONE_PIECE),
      }),
    );
    const value_answer = await send_one_delivery(
      an_envelope_for_a_temporary_run(key, delivery, [], { values: value_pieces }),
    );
    delivery += 1;
    if (value_answer.status < 200 || value_answer.status >= 300) {
      throw new Error(
        `The mixed-bucket cap: the value pieces were refused (${value_answer.status}: ${value_answer.words}) although only ${line_bytes} bytes of line rows were held; the check cannot go on.`,
      );
    }
    const code_record_parts = [0, 1, 2, 3].map((piece) =>
      a_code_record_part({
        build: "gate-build",
        file: "gate-file.ts",
        file_text: "c".repeat(TEXT_BYTES_OF_ONE_PIECE),
        file_text_piece: piece,
        file_text_pieces: 4,
      }),
    );
    for (const code_record of code_record_parts) {
      const record_answer = await send_one_delivery(
        an_envelope_for_a_temporary_run(key, delivery, [], { code_record }),
      );
      delivery += 1;
      if (record_answer.status < 200 || record_answer.status >= 300) {
        throw new Error(
          `The mixed-bucket cap: a code-record part was refused (${record_answer.status}: ${record_answer.words}) although only ${line_bytes} bytes of line rows were held; the check cannot go on.`,
        );
      }
    }
    const last_line = a_line_of_exactly_json_bytes(9999, BYTES_OF_THE_LAST_DELIVERY);
    const last_answer = await send_one_delivery(
      an_envelope_for_a_temporary_run(key, delivery, [last_line]),
    );
    assert_the_cap_counts_every_held_byte({
      line_bytes,
      value_bytes: value_pieces.reduce((total, piece) => total + utf8_bytes_of_json(piece), 0),
      code_record_bytes: code_record_parts.reduce(
        (total, part) => total + utf8_bytes_of_json(part),
        0,
      ),
      last_delivery_bytes: utf8_bytes_of_json(last_line),
      the_answer: last_answer,
    });
  } finally {
    // The bucket is closed first: its memory is freed and the memory-full state cleared, so the
    // next check starts from an empty service.
    await close_a_temporary_tab(key);
  }
}

/** One non-ASCII line: the bucket's kept-bytes count must be its UTF-8 bytes. */
async function check_the_bucket_counts_utf8_bytes(): Promise<void> {
  const key = "T20-the-utf8-count";
  try {
    const line = a_line_of_multi_byte_characters(1, 100_000);
    const answer = await send_one_delivery(an_envelope_without_words_or_part(key, 0, [line]));
    if (answer.status < 200 || answer.status >= 300) {
      throw new Error(
        `The UTF-8 bytes: the non-ASCII line was refused (${answer.status}: ${answer.words}); the count cannot be read.`,
      );
    }
    assert_the_bucket_counts_utf8_bytes({
      the_line: line,
      bytes_the_bucket_kept: bytes_kept_by_ephemeral_bucket(key),
    });
  } finally {
    await close_a_temporary_tab(key);
  }
}

/**
 * Fills a bucket with ASCII lines to 256 KiB (or less) of the 64 MiB, then sends a non-ASCII
 * line whose UTF-16 length fits the room left and whose UTF-8 length does not: it must be
 * refused. ASCII text is the same length in UTF-8 and UTF-16, so the fill is exact either way.
 */
async function check_the_cap_trips_on_utf8_bytes(): Promise<void> {
  const key = "T20-the-utf8-cap";
  try {
    const ROOM_TO_LEAVE = 256 * 1024;
    let held = 0;
    let delivery = 0;
    const send_a_fill_line = async (bytes: number): Promise<void> => {
      const line = a_line_of_exactly_json_bytes(delivery + 1, bytes);
      const answer = await send_one_delivery(
        an_envelope_for_a_temporary_run(key, delivery, [line]),
      );
      if (answer.status < 200 || answer.status >= 300) {
        throw new Error(
          `The UTF-8 cap: the ASCII fill was refused after ${held} bytes (${answer.status}: ${answer.words}), before the non-ASCII line; nothing about UTF-8 is proved.`,
        );
      }
      held += utf8_bytes_of_json(line);
      delivery += 1;
    };
    // Big lines first, then small ones: the room left ends between 256 and 512 KiB.
    while (held + 1024 * 1024 <= MOST_TEMPORARY_LINE_BYTES_KEPT - 2 * 1024 * 1024) {
      await send_a_fill_line(1024 * 1024);
    }
    while (held + 256 * 1024 <= MOST_TEMPORARY_LINE_BYTES_KEPT - ROOM_TO_LEAVE) {
      await send_a_fill_line(256 * 1024);
    }
    const room_left = MOST_TEMPORARY_LINE_BYTES_KEPT - held;
    const overhead = JSON.stringify(a_line_of_multi_byte_characters(delivery + 1, 0)).length;
    const how_many_characters = Math.floor((room_left - overhead) * 0.75);
    const non_ascii_line = a_line_of_multi_byte_characters(delivery + 1, how_many_characters);
    const answer = await send_one_delivery(
      an_envelope_for_a_temporary_run(key, delivery, [non_ascii_line]),
    );
    assert_the_cap_trips_on_utf8_bytes({
      bytes_held_before: held,
      room_left,
      the_non_ascii_line: non_ascii_line,
      the_answer: answer,
    });
  } finally {
    await close_a_temporary_tab(key);
  }
}

/* ---------- T20: the places and the repeated code-record piece ---------- */

/** The most deliveries one fill makes before it gives up: 64 MiB is 64 of one MiB. */
const MOST_FILL_DELIVERIES_OF_ONE_BUCKET = 80;

/**
 * Fills ONE bucket with line rows until `target_bytes` of them are held, and returns what was
 * accepted. Every line is an exact number of UTF-8 bytes, so the tally is exact; the service
 * counts them all, so the bucket really holds `target_bytes` of lines.
 */
async function fill_one_bucket_with_line_rows(
  key: string,
  target_bytes: number,
): Promise<{ held_bytes: number; deliveries: number }> {
  let held_bytes = 0;
  let deliveries = 0;
  const send_one_fill_line = async (line_bytes: number): Promise<void> => {
    const line = a_line_of_exactly_json_bytes(deliveries + 1, line_bytes);
    const answer = await send_one_delivery(
      an_envelope_for_a_temporary_run(key, deliveries, [line]),
    );
    if (answer.status < 200 || answer.status >= 300) {
      throw new Error(
        `Filling one bucket was refused after ${held_bytes} bytes (${answer.status}: ${answer.words}); nothing about the bytes of places can be read.`,
      );
    }
    held_bytes += utf8_bytes_of_json(line);
    deliveries += 1;
  };
  while (
    deliveries < MOST_FILL_DELIVERIES_OF_ONE_BUCKET &&
    held_bytes + 1024 * 1024 <= target_bytes
  ) {
    await send_one_fill_line(1024 * 1024);
  }
  while (
    deliveries < MOST_FILL_DELIVERIES_OF_ONE_BUCKET &&
    held_bytes + 256 * 1024 <= target_bytes
  ) {
    await send_one_fill_line(256 * 1024);
  }
  return { held_bytes, deliveries };
}

/**
 * One delivery carrying place rows beside lines, a value piece and a code record: the bucket
 * keeps the places (readable back) and its count is the UTF-8 total of everything it holds,
 * places included.
 */
async function check_the_places_are_counted(): Promise<void> {
  const key = "T20-the-places-count";
  try {
    const lines = [
      a_line_of_an_old_run(1, "the first line of the places delivery"),
      a_line_of_an_old_run(2, "the second line of the places delivery"),
    ];
    const values = [
      a_value_piece({
        program: "gate-program-",
        value_number: 1,
        piece: 0,
        pieces: 1,
        text: "a value text kept beside the lines",
      }),
    ];
    const code_record = a_code_record_part({
      build: "gate-build",
      file: "workbench/tests/gate/a_file_whose_text_is_kept_once.ts",
      file_text: "the text of one file in the code record, kept once. ".repeat(8),
      file_text_piece: 0,
      file_text_pieces: 1,
    });
    const places = [1, 2, 3].map((place_number) => a_place_row(place_number));
    const answer = await send_one_delivery(
      an_envelope_without_words_or_part(key, 0, lines, { values, code_record, places }),
    );
    if (answer.status < 200 || answer.status >= 300) {
      throw new Error(
        `The places counted: the delivery was refused (${answer.status}: ${answer.words}); the count cannot be read.`,
      );
    }
    const read_back = await read_a_temporary_run_answer(key);
    assert_the_bucket_counts_places({
      line_bytes: lines.reduce((total, line) => total + utf8_bytes_of_json(line), 0),
      value_bytes: values.reduce((total, piece) => total + utf8_bytes_of_json(piece), 0),
      code_record_text_bytes: utf8_bytes_of_text(code_record.file_text),
      place_bytes: places.reduce((total, place) => total + utf8_bytes_of_json(place), 0),
      bytes_the_bucket_kept: bytes_kept_by_ephemeral_bucket(key),
      the_places_sent: places,
      places_read_back: read_back.places,
    });
  } finally {
    await close_a_temporary_tab(key);
  }
}

/**
 * Fills ONE bucket to half a MiB under the 64 MiB cap with line rows, then sends a delivery whose
 * places do not fit in the room left: it must be refused. An accepted answer means the incoming
 * places are not counted against the cap.
 */
async function check_the_places_cap(): Promise<void> {
  const key = "T20-the-places-cap";
  try {
    const fill = await fill_one_bucket_with_line_rows(
      key,
      MOST_TEMPORARY_LINE_BYTES_KEPT - 512 * 1024,
    );
    const places = [1, 2, 3, 4].map((place_number) =>
      a_place_row(place_number, {
        source_text_of_the_test: "the source text of a long place: ".repeat(9000),
      }),
    );
    const last_line = a_line_of_an_old_run(
      999,
      "the line of the delivery whose places do not fit",
    );
    const answer = await send_one_delivery(
      an_envelope_for_a_temporary_run(key, fill.deliveries, [last_line], { places }),
    );
    assert_the_places_cap({
      bytes_held_before: fill.held_bytes,
      room_left: MOST_TEMPORARY_LINE_BYTES_KEPT - fill.held_bytes,
      line_bytes_of_the_last_delivery: utf8_bytes_of_json(last_line),
      place_bytes_of_the_last_delivery: places.reduce(
        (total, place) => total + utf8_bytes_of_json(place),
        0,
      ),
      the_answer: answer,
    });
  } finally {
    await close_a_temporary_tab(key);
  }
}

/**
 * One multi-piece code-record text, sent piece by piece with a piece repeated twice: once while
 * the text is still arriving, and once after every piece was there. The bucket counts what it
 * holds, so a repeated piece never adds bytes, and the text is still held whole.
 */
async function check_the_code_record_repeated_piece(): Promise<void> {
  const key = "T20-the-code-record-repeated-piece";
  const build = "gate-build";
  const file = "workbench/tests/gate/the_file_whose_text_comes_in_pieces.ts";
  const first_piece = "the first piece of the file text. ".repeat(4000);
  const second_piece = "the second piece of the file text. ".repeat(4000);
  try {
    let delivery = 0;
    const send_a_piece = async (piece: number, text: string): Promise<void> => {
      const answer = await send_one_delivery(
        an_envelope_without_words_or_part(key, delivery, [], {
          code_record: a_code_record_part({
            build,
            file,
            file_text: text,
            file_text_piece: piece,
            file_text_pieces: 2,
          }),
        }),
      );
      delivery += 1;
      if (answer.status < 200 || answer.status >= 300) {
        throw new Error(
          `Sending a piece of a code-record text was refused (${answer.status}: ${answer.words}); the count cannot be read.`,
        );
      }
    };
    await send_a_piece(0, first_piece);
    const bytes_before_the_repeat = bytes_kept_by_ephemeral_bucket(key);
    await send_a_piece(0, first_piece);
    assert_the_repeated_piece_while_it_arrives({
      bytes_before_the_repeat,
      bytes_after_the_repeat: bytes_kept_by_ephemeral_bucket(key),
      piece_bytes: utf8_bytes_of_text(first_piece),
    });
    await send_a_piece(1, second_piece);
    const bytes_when_the_text_was_complete = bytes_kept_by_ephemeral_bucket(key);
    await send_a_piece(0, first_piece);
    assert_the_repeated_piece_is_not_counted_twice({
      bytes_when_the_text_was_complete,
      bytes_after_the_repeat: bytes_kept_by_ephemeral_bucket(key),
      text_bytes: utf8_bytes_of_text(first_piece) + utf8_bytes_of_text(second_piece),
      whether_the_bucket_still_keeps_the_text:
        (await read_a_temporary_run_answer(key)).code_record_of_this_build_is_kept === true,
    });
  } finally {
    await close_a_temporary_tab(key);
  }
}

/* ---------- T20: the trigger words and the part text are held bytes too ---------- */

/**
 * One delivery carrying the words a temporary run is opened by. The trigger words and the part
 * text are kept in the bucket (they are read back from it), so WR11's 64 MiB counts them beside
 * the lines; today they are kept but not counted.
 */
async function check_the_trigger_words_and_the_part_are_counted(): Promise<void> {
  const key = "T20-the-trigger-words-and-part";
  const trigger_words = "POST /situation/accept_write";
  const part = "Gate";
  try {
    const line = a_line_of_an_old_run(1, "the line sent beside the trigger words");
    const envelope = an_envelope_for_a_temporary_run(key, 0, [line]);
    const answer = await send_one_delivery({
      ...envelope,
      part,
      recording: { ...envelope.recording, trigger_words_for_temporary_run: trigger_words },
    });
    if (answer.status < 200 || answer.status >= 300) {
      throw new Error(
        `The trigger words: the delivery carrying them was refused (${answer.status}: ${answer.words}); the count cannot be read.`,
      );
    }
    assert_the_trigger_words_and_the_part_are_counted({
      line_bytes: utf8_bytes_of_json(line),
      trigger_words_sent: trigger_words,
      part_sent: part,
      trigger_words_read_back: read_the_trigger_words_of_ephemeral_bucket(key),
      part_read_back: read_the_part_of_ephemeral_bucket(key),
      bytes_the_bucket_kept: bytes_kept_by_ephemeral_bucket(key),
    });
  } finally {
    await close_a_temporary_tab(key);
  }
}

/* ---------- T20: a retry that adds nothing ---------- */

/**
 * Fills ONE bucket with line rows to exactly `target_bytes` (or as close under it as a line
 * allows), one delivery a line, every line an exact number of UTF-8 bytes: the service counts
 * them all, so the bucket really holds that many line bytes.
 */
async function fill_one_bucket_to_exact_line_bytes(
  key: string,
  target_bytes: number,
): Promise<number> {
  let held_bytes = 0;
  let delivery = 0;
  const send_one_fill_line = async (line_bytes: number): Promise<void> => {
    const line = a_line_of_exactly_json_bytes(delivery + 1, line_bytes);
    const answer = await send_one_delivery(
      an_envelope_for_a_temporary_run(key, delivery, [line]),
    );
    if (answer.status < 200 || answer.status >= 300) {
      throw new Error(
        `The retry that adds nothing: the fill was refused after ${held_bytes} bytes (${answer.status}: ${answer.words}); nothing about a retry can be read.`,
      );
    }
    held_bytes += utf8_bytes_of_json(line);
    delivery += 1;
  };
  while (held_bytes + 1024 * 1024 <= target_bytes) {
    await send_one_fill_line(1024 * 1024);
  }
  if (target_bytes - held_bytes >= 1024) {
    await send_one_fill_line(target_bytes - held_bytes);
  }
  return held_bytes;
}

/**
 * The retry that adds nothing is accepted, and a delivery that really adds bytes past the cap
 * is still refused. One bucket is filled to just under WR11's 64 MiB; one delivery of a line, a
 * value piece and a code-record part is accepted; the SAME delivery is sent again, and every
 * row of it is already held, so it adds no byte: it must be accepted with the count unchanged.
 * Then one delivery of new lines over the room left must still be refused.
 */
async function check_the_retry_that_adds_nothing(): Promise<void> {
  const key = "T20-the-retry-that-adds-nothing";
  try {
    const ROOM_TO_LEAVE = 160 * 1024;
    const held_by_the_fill = await fill_one_bucket_to_exact_line_bytes(
      key,
      MOST_TEMPORARY_LINE_BYTES_KEPT - ROOM_TO_LEAVE,
    );
    const line = a_line_of_exactly_json_bytes(9001, 96 * 1024);
    const value = a_value_piece({
      program: "gate-program-",
      value_number: 1,
      piece: 0,
      pieces: 2,
      text: "v".repeat(2048),
    });
    const code_record = a_code_record_part({
      build: "gate-build",
      file: "workbench/tests/gate/the_file_kept_once.ts",
      file_text: "the text of the file kept once. ".repeat(64),
      file_text_piece: 0,
      file_text_pieces: 1,
    });
    const delivery = an_envelope_for_a_temporary_run(key, 900, [line], {
      values: [value],
      code_record,
    });
    const first_answer = await send_one_delivery(delivery);
    if (first_answer.status < 200 || first_answer.status >= 300) {
      throw new Error(
        `The retry that adds nothing: this check is blind as written - the delivery to repeat was refused on its first send (${first_answer.status}: ${first_answer.words}), after ${held_by_the_fill} bytes of fill and with ${ROOM_TO_LEAVE} bytes left.`,
      );
    }
    const bytes_before_the_retry = bytes_kept_by_ephemeral_bucket(key);
    const retry_answer = await send_one_delivery(delivery);
    assert_the_retry_that_adds_nothing_is_accepted({
      bytes_before_the_retry,
      bytes_after_the_retry: bytes_kept_by_ephemeral_bucket(key),
      the_answer: retry_answer,
    });
    const room_left = MOST_TEMPORARY_LINE_BYTES_KEPT - bytes_kept_by_ephemeral_bucket(key);
    const line_that_does_not_fit = a_line_of_exactly_json_bytes(9002, room_left + 64 * 1024);
    const over_answer = await send_one_delivery(
      an_envelope_for_a_temporary_run(key, 901, [line_that_does_not_fit]),
    );
    assert_a_delivery_that_really_adds_bytes_is_refused({
      room_left_before: room_left,
      bytes_of_the_new_delivery: utf8_bytes_of_json(line_that_does_not_fit),
      the_answer: over_answer,
    });
  } finally {
    await close_a_temporary_tab(key);
  }
}

/**
 * The cross-bucket sum: two temporary runs are filled alternately, so each stays under 64 MiB
 * while together they cross it: the next delivery must be refused. Its buckets are its own, and
 * are closed here, never reused (a closed key is refused for good by the service).
 */
async function check_the_memory_filled_across_two_buckets(): Promise<void> {
  const keys = ["T20-the-two-bucket-fill-A", "T20-the-two-bucket-fill-B"];
  try {
    const fill = await fill_the_temporary_memory(keys);
    assert_the_memory_filled_across_two_buckets(fill);
  } finally {
    for (const key of keys) {
      await close_a_temporary_tab(key);
    }
  }
}

/**
 * Runs the independent checks one after another even when one fails, and reports every failure
 * with its own words at the end: each check is its own proof, so a red one never hides another.
 * A TypeError is re-thrown raw: it is a fault of the code, never a row's own words.
 */
async function run_each_check_and_report_every_failure(
  checks: ReadonlyArray<() => Promise<void>>,
): Promise<void> {
  const failures: string[] = [];
  for (const check of checks) {
    try {
      await check();
    } catch (error) {
      if (error instanceof TypeError) {
        throw error;
      }
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (failures.length > 0) {
    throw new Error(failures.join("\n\n"));
  }
}

describe("temporary memory full and the unsent lines", () => {
  it("T19: 40 MiB of lines made with no wait answers the same, stores one limit line, and the cap lifts after an accepted delivery", async () => {
    // The law's Given: 40 MiB of lines, made by 40 calls each given 4800 texts of 200
    // characters; the small run is the same program with one text a call, for the answer.
    const CHUNKS_OF_THE_SMALL_RUN = 1;
    const CHUNKS_OF_THE_FORTY_MEBIBYTES_RUN = 4800;
    let small_run: OneWatchedRunForMemory | undefined;
    let big_run: OneWatchedRunForMemory | undefined;
    let stored_lines: Array<Record<string, unknown>> = [];
    let lifted_run: OneLiftedRun | undefined;
    let lifted_stored_lines: Array<Record<string, unknown>> = [];
    let given_up_run: OneGivenUpRun | undefined;
    let given_up_stored_lines: Array<Record<string, unknown>> = [];
    try {
      await run_one_row_with_its_broken_version(wanted, {
        prepare: async () => {
          small_run = await run_the_watched_program_holding(CHUNKS_OF_THE_SMALL_RUN);
          big_run = await run_the_watched_program_holding(CHUNKS_OF_THE_FORTY_MEBIBYTES_RUN);
          stored_lines = await read_a_temporary_run(big_run.ephemeral_watch_key);
          // The big run's bucket is read: closing its tab frees its lines (WR11), so the lift
          // run below starts with the service's memory empty.
          await close_a_temporary_tab(big_run.ephemeral_watch_key);
          await close_a_temporary_tab(small_run.ephemeral_watch_key);
          lifted_run = await run_the_watched_program_past_the_cap_and_past_a_send();
          lifted_stored_lines = await read_a_temporary_run(lifted_run.ephemeral_watch_key);
          await close_a_temporary_tab(lifted_run.ephemeral_watch_key);
          given_up_run = await run_the_watched_program_past_the_cap_and_past_a_given_up_send();
          given_up_stored_lines = await read_a_temporary_run(given_up_run.ephemeral_watch_key);
        },
        expect_the_row: async () => {
          assert_the_run_made_its_forty_mebibytes_with_no_wait(
            big_run!,
            CHUNKS_OF_THE_FORTY_MEBIBYTES_RUN,
          );
          assert_the_answer_is_the_small_runs_answer(small_run!, big_run!);
          assert_one_limit_line_is_stored(stored_lines);
          assert_only_call_endings_after_the_limit(stored_lines);
          assert_every_call_ending_is_stored(stored_lines);
          assert_the_delivered_lines_stayed_under_the_cap(
            big_run!,
            CHUNKS_OF_THE_FORTY_MEBIBYTES_RUN,
          );
          assert_the_cap_was_lifted_after_an_accepted_delivery({
            whether_the_send_was_accepted: lifted_run!.whether_the_send_was_accepted,
            the_marker: MARKER_AFTER_THE_ACCEPTED_DELIVERY,
            stored_lines: lifted_stored_lines,
          });
          assert_the_cap_lift_is_decided_by_acceptance({
            whether_the_given_up_send_was_accepted:
              given_up_run!.whether_the_given_up_send_was_accepted,
            refused_attempts: given_up_run!.refused_attempts,
            whether_the_accepted_send_was_accepted:
              given_up_run!.whether_the_accepted_send_was_accepted,
            the_marker_after_the_given_up: MARKER_AFTER_THE_GIVEN_UP_DELIVERY,
            the_marker_after_acceptance: MARKER_AFTER_THE_ACCEPTED_DELIVERY,
            stored_lines: given_up_stored_lines,
          });
        },
      });
    } finally {
      for (const key of [
        small_run?.ephemeral_watch_key,
        big_run?.ephemeral_watch_key,
        lifted_run?.ephemeral_watch_key,
        given_up_run?.ephemeral_watch_key,
      ]) {
        if (key) {
          await close_a_temporary_tab(key);
        }
      }
    }
  }, 45_000);

  it("T20: filling temporary memory keeps old runs, the page says memory is full, and the cap counts every held byte as UTF-8", async () => {
    const old_runs = [
      { key: "T20-an-old-run-A", the_text_of_its_line: "the first line of old run A" },
      { key: "T20-an-old-run-B", the_text_of_its_line: "the first line of old run B" },
    ];
    const filling_run = "T20-the-filling-run";
    // Closed before the later checks, so their memory is free and the memory-full state cleared.
    // Never a key a later check sends to again: a closed key is refused for good by the service.
    const buckets_of_the_fill = [...old_runs.map((old_run) => old_run.key), filling_run];
    let fill: OneFillOfTemporaryMemory | undefined;
    let curl_attempts: OneDeliveryAttempt[] = [];
    let the_pages_words = "";
    try {
      await run_one_row_with_its_broken_version(wanted, {
        prepare: async () => {
          for (const old_run of old_runs) {
            const answer = await send_one_delivery(
              an_envelope_for_a_temporary_run(old_run.key, 0, [
                a_line_of_an_old_run(1, old_run.the_text_of_its_line),
              ]),
            );
            if (answer.status < 200 || answer.status >= 300) {
              throw new Error(
                `Preparing the old run ${old_run.key} failed (${answer.status}: ${answer.words}).`,
              );
            }
          }
          fill = await fill_the_temporary_memory([filling_run]);
          curl_attempts = await send_one_more_curl();
          the_pages_words = the_pages_words_after(await poll_home(gate_env));
        },
        expect_the_row: async () => {
          assert_the_temporary_memory_filled(fill!);
          for (const old_run of old_runs) {
            assert_an_old_run_still_holds_its_lines({
              old_run_name: old_run.key,
              the_text_of_its_line: old_run.the_text_of_its_line,
              lines_read_back: await read_a_temporary_run(old_run.key),
            });
          }
          assert_the_new_curl_lines_were_refused(curl_attempts);
          assert_the_page_says_memory_is_full(the_pages_words);
          // Memory is full: every bucket is closed first, which frees it and clears the
          // memory-full state, so the checks below start from an empty service.
          for (const key of buckets_of_the_fill) {
            await close_a_temporary_tab(key);
          }
          await run_each_check_and_report_every_failure([
            // The trigger words come first: every exact byte count below is read on a bucket
            // that holds none, so the words' counting is proved by its own check alone.
            check_the_trigger_words_and_the_part_are_counted,
            check_the_memory_filled_across_two_buckets,
            check_the_mixed_bucket_cap,
            check_the_bucket_counts_utf8_bytes,
            check_the_cap_trips_on_utf8_bytes,
            check_the_code_record_repeated_piece,
            check_the_places_are_counted,
            check_the_places_cap,
            check_the_retry_that_adds_nothing,
          ]);
        },
      });
    } finally {
      for (const key of buckets_of_the_fill) {
        await close_a_temporary_tab(key);
      }
    }
  }, 60_000);
});
