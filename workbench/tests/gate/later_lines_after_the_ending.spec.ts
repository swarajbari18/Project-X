/**
 * S8 (low_level_spec.md :1428): the lines that arrive after the ending are not kept, and are
 * counted.
 *
 * Law, low_level_spec.md:
 *  - RS10 (:438): "The run store accepts one `run ended` for each run. The first one stored
 *    stands. A second one is answered "already ended", with the stored outcome, and changes
 *    nothing. After it, later lines are answered 200 with `run_closed: true`, are not kept, and
 *    are counted."
 *  - S8 (:1428): "Deliver 12 lines after the ending | Read stored rows, the count, and the
 *    sender's answer | 0 stored; the count is 12; the sender gets 200 and does not retry | Yes |
 *    They are stored after the ending".
 *  - The stop table (:419): "Lines that arrive later | Not kept. The page says "stopped · 12
 *    later lines were not kept". The program stops recording when it gets `run_closed`. The
 *    product code itself keeps running, because nothing can switch it off."
 *
 * One run is started and stopped, so it holds a kept `run ended: stopped`. Then the still-running
 * program sends 12 more lines through the real dev log service, by the product's own push. The
 * stored rows, the sender's answer (the service's answer to that delivery) and the drawn strip
 * are read back.
 *
 * The broken version is made in memory by the gate's broken-version runner, from the helper's
 * own list: the run store stops returning after it has answered a delivery that came after the
 * ending, so the later lines are stored. This spec reads `wanted` from the binding and runs the
 * row through `run_one_row_with_its_broken_version`, as the other broken-version rows do.
 */
import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import type {
  DevLogBatchEnvelope,
  DevLogLineRow,
} from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted } from "../../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";
import { run_strip_html } from "../../whiteboard/render_run_strip_from_tick_payload";
import { a_line } from "./harness_for_run_store_rows";
import {
  append_lines_to_run_store,
  poll_the_run_tab,
  read_one_attempt_row,
  read_run_store_lines,
  record_an_attempt_row,
  type GateEnvForStoryOnHomeRows,
} from "./story_on_home_rows";
import { press_stop } from "./stopping_a_stuck_story";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";
import {
  assert_later_lines_were_not_kept,
  HOW_MANY_LATER_LINES,
  the_visible_text_of,
  type OneRunWithLaterLines,
  type StoredRowKey,
} from "./the_ending_stands_and_later_lines";

const gate_env = env as unknown as GateEnvForStoryOnHomeRows;

const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

const RECORDING_KEY = "S8-later-lines-after-the-ending";
const THING_NAME = "S8-later-lines-after-the-ending";
const PROGRAM_OF_THE_STILL_RUNNING_PROGRAM = "gate-program-";

/** One stored row by its program and number, which together identify it (RS6). */
function key_of(row: Record<string, unknown>): StoredRowKey {
  return `${String(row.program)}\u0000${Number(row.number)}`;
}

/**
 * The whole row: end one run as stopped, then send 12 lines through the product's push to the
 * real dev log service, reading the service's answer and how many times the delivery was sent.
 */
async function deliver_twelve_later_lines_after_the_ending(): Promise<OneRunWithLaterLines> {
  await record_an_attempt_row(gate_env, {
    thing_name: THING_NAME,
    recording_key: RECORDING_KEY,
    started_at: "2026-12-22T00:20:00.000Z",
  });
  const attempt = await read_one_attempt_row(gate_env, RECORDING_KEY);
  if (!attempt) {
    throw new Error(`S8: the attempt row of ${RECORDING_KEY} was not recorded.`);
  }
  const seeded = await append_lines_to_run_store(gate_env, RECORDING_KEY, [
    a_line({ number: 1, moment: "function_went_in", call: "1", called_by: "0", position: "0" }),
  ]);
  if (!seeded.ok) {
    throw new Error(`S8: seeding the open call failed (${seeded.status}: ${await seeded.text()}).`);
  }
  const stop = await press_stop(gate_env, { recording_key: RECORDING_KEY });
  const stop_answer = stop.ok
    ? ((await stop.json()) as { stopped?: boolean; outcome?: string })
    : {};
  if (!stop.ok || stop_answer.stopped !== true) {
    throw new Error(
      `S8: the run must be ended as stopped before the later lines are delivered; the stop answered ${stop.status}: ${JSON.stringify(stop_answer)}.`,
    );
  }

  const stored_before = (await read_run_store_lines(gate_env, RECORDING_KEY)).map(key_of);
  const twelve_lines: DevLogLineRow[] = Array.from(
    { length: HOW_MANY_LATER_LINES },
    (_, index) =>
      a_line({
        number: 2 + index,
        moment: "changed",
        call: "1",
        called_by: "0",
        position: String(index + 1),
        data: { field_name_in_product_words: `later line ${index + 1}` },
      }),
  );
  const envelope: DevLogBatchEnvelope = {
    wire_version: 2,
    recording: {
      which_watched_recording_tier: "tier_1",
      recording_key_for_tier_1: RECORDING_KEY,
      ephemeral_watch_key_for_tier_2: "",
      thing_name_for_home_row: THING_NAME,
      attempt_number_for_thing: attempt.attempt_number_for_thing,
      how_this_run_was_started_when_known: "from the workbench",
      trigger_words_for_temporary_run: "",
    },
    build: "",
    part: "",
    program: PROGRAM_OF_THE_STILL_RUNNING_PROGRAM,
    places: [],
    hangs_under: { call: "0", position: 0 },
    delivery_number: 0,
    lines: twelve_lines,
    values: [],
    last: { lines_made: 1 + HOW_MANY_LATER_LINES },
  };

  const keys_of_the_twelve = new Set(twelve_lines.map((line) => key_of(line)));
  let times_sent = 0;
  let sender_status = 0;
  let sender_answer: Record<string, unknown> = {};
  const env_with_a_watching_sender = {
    ...gate_env,
    DEV_LOG_SERVICE: {
      fetch: (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        let whether_this_delivery_carries_my_lines = false;
        if (request.method === "POST") {
          try {
            const body = (await request.clone().json()) as {
              lines?: Array<{ program?: string; number?: number }>;
            };
            const keys = (body.lines ?? []).map(
              (line) => `${String(line.program ?? "")}\u0000${Number(line.number ?? 0)}`,
            );
            whether_this_delivery_carries_my_lines =
              keys.length > 0 && keys.every((key) => keys_of_the_twelve.has(key));
          } catch {
            // A workbench operation, not a delivery: it carries no lines.
          }
        }
        if (whether_this_delivery_carries_my_lines) {
          times_sent += 1;
        }
        const answer = await gate_env.DEV_LOG_SERVICE.fetch(request);
        if (whether_this_delivery_carries_my_lines && sender_status === 0) {
          sender_status = answer.status;
          try {
            sender_answer = (await answer.clone().json()) as Record<string, unknown>;
          } catch {
            sender_answer = {};
          }
        }
        return answer;
      }) as typeof fetch,
    },
  };
  const pushed = await push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted(
    env_with_a_watching_sender,
    envelope,
  );

  const stored_after = (await read_run_store_lines(gate_env, RECORDING_KEY)).map(key_of);
  const strip = (await poll_the_run_tab(gate_env, RECORDING_KEY)).run_strip_screen_slice;
  const strip_html = strip ? run_strip_html(strip, "") : "";
  return {
    recording_key: RECORDING_KEY,
    stored_before,
    stored_after,
    the_twelve_lines: twelve_lines.map((line) => key_of(line)),
    times_sent,
    sender_status,
    sender_answer: {
      run_closed: sender_answer.run_closed === true,
      later_lines_not_kept:
        typeof sender_answer.later_lines_not_kept === "number"
          ? sender_answer.later_lines_not_kept
          : null,
    },
    accepted_line_numbers: pushed.lines_that_were_accepted.map((line) => line.number),
    given_up_line_numbers: pushed.lines_that_were_given_up.map((line) => line.number),
    strip_text: the_visible_text_of(strip_html),
  };
}

describe("later lines after the ending", () => {
  it("S8: twelve lines delivered after the ending are not stored, the sender's answer counts them, and the page says so", async () => {
    let run: OneRunWithLaterLines | undefined;
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        run = await deliver_twelve_later_lines_after_the_ending();
      },
      expect_the_row: async () => {
        assert_later_lines_were_not_kept(run!);
      },
    });
  });
});
