import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { take_the_unsent_values_of_this_program } from "../../dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line";
import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import {
  apply_poll_tick_json_to_screen,
  build_map_paint_contents_for_the_run_page,
  read_last_run_slices,
  type PollTickJsonForScreen,
} from "../../whiteboard/apply_poll_tick_json_to_screen";
import { box_face_html_for_a_machine_check } from "../../whiteboard/paint_run_map_from_layout_payload";
import {
  create_empty_whiteboard_client_session,
  open_tier_1_attempt_as_run_tab_on_whiteboard_session,
  snapshot_for_poll_request,
  stored_value_text_held_by_the_page,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import { one_open_tab, poll_the_workbench_program } from "./poll_boxes_and_trigger";
import { every_drawn_card_words } from "./long_value_on_the_page";
import {
  assert_both_answers_went_the_whole_way,
  LONG_ANSWER,
  SHORT_ANSWER,
  type TraceOfBothAnswers,
} from "./came_out_the_whole_way";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * 10.2-came-out-the-whole-way: one watched call answers a short value, another answers a text
 * over 200 characters; both go the whole way through the product to the drawn box and card.
 */
const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

let trace: TraceOfBothAnswers | undefined;

async function follow_both_answers_through_the_product(): Promise<TraceOfBothAnswers> {
  const the_deliveries: DevLogBatchEnvelope[] = [];
  let the_copy_state_text = "";
  let recording_key = "";
  const capturing_env = {
    ...env,
    DEV_LOG_SERVICE: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        if (request.method === "POST") {
          the_copy_state_text = take_the_unsent_values_of_this_program()
            .map((value) => value.text)
            .join("");
          the_deliveries.push((await request.clone().json()) as DevLogBatchEnvelope);
        }
        return env.DEV_LOG_SERVICE.fetch(request);
      },
    },
  };
  await begin_tier_1_watched_recording_for_thing(
    capturing_env as never,
    { thing_name: "10.2-came-out-the-whole-way", how_started: "gate" },
    async (ceremony) => {
      recording_key = ceremony.recording_key;
      try {
        run_call_inside_its_frame(
          { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
          0,
          "answers_a_short_value",
          undefined,
          false,
          () => [],
          () => SHORT_ANSWER,
        );
        run_call_inside_its_frame(
          { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
          0,
          "answers_a_long_text",
          undefined,
          false,
          () => [],
          () => LONG_ANSWER,
        );
      } finally {
        await end_tier_1_watched_recording_with_outcome(capturing_env as never, {
          outcome: "finished",
        });
      }
    },
  );
  // The lines and their texts travel in different deliveries (DL36), and one delivery may carry
  // only one of the two came-out lines: the lines are read from every delivery that carries one,
  // and each is known by what it says, never by its place in one delivery.
  const came_out = the_deliveries.flatMap((delivery) =>
    delivery.lines
      .filter((line) => line.moment === "function_came_out")
      .map((line) => ({ line, program: delivery.program })),
  );
  if (came_out.length === 0) {
    throw new Error("The delivery of the watched calls was never sent.");
  }
  const the_short_answer_in_the_line = String(
    (came_out.find((one) =>
      String((one.line.data as Record<string, unknown>).answer ?? "").includes(SHORT_ANSWER),
    )?.line.data as Record<string, unknown> | undefined)?.answer ?? "",
  );
  const the_long_answer_in_the_line = String(
    (came_out.find((one) =>
      /\{"\$stored_value":\d+\}/.test(String((one.line.data as Record<string, unknown>).answer ?? "")),
    )?.line.data as Record<string, unknown> | undefined)?.answer ?? "",
  );
  const the_mark_number = /\{"\$stored_value":(\d+)\}/.exec(the_long_answer_in_the_line)?.[1];
  const the_program = came_out[0]!.program;
  const the_delivery_text = the_deliveries
    .flatMap((delivery) => delivery.values ?? [])
    .filter((value) => value.program === the_program && String(value.value_number) === the_mark_number)
    .sort((left, right) => left.piece - right.piece)
    .map((value) => value.text)
    .join("");

  const stub = env.RUN_STORE.get(env.RUN_STORE.idFromName(recording_key));
  const store_read = await stub.fetch("https://run-store/read_after_display_number", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      display_number_n: 0,
      value_numbers_the_page_does_not_hold: the_mark_number
        ? [{ program: the_program, value_number: Number(the_mark_number) }]
        : [],
    }),
  });
  const store = (await store_read.json()) as {
    values: Array<{ program: string; value_number: number; piece: number; pieces: number; text: string }>;
  };
  const the_store_text = (store.values ?? [])
    .filter((value) => value.program === the_program && String(value.value_number) === the_mark_number)
    .sort((left, right) => left.piece - right.piece)
    .map((value) => value.text)
    .join("");

  create_empty_whiteboard_client_session();
  open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
  const doc = create_minimal_whiteboard_document();
  const poll_once = async (value_numbers: Array<{ program: string; value_number: number }>) => {
    const poll = await poll_the_workbench_program(env, {
      open_watch_tabs: [one_open_tab(recording_key)],
      ...(value_numbers.length > 0 ? { value_numbers_the_page_does_not_hold: value_numbers } : {}),
    });
    if (poll.status !== 200 || !poll.answer) {
      throw new Error(`The poll of the run failed: ${poll.status}.`);
    }
    const tick = poll.answer as PollTickJsonForScreen;
    apply_poll_tick_json_to_screen(doc, tick);
    return tick;
  };
  await poll_once([]);
  const asked = (snapshot_for_poll_request().value_numbers_the_page_does_not_hold ??
    []) as Array<{ program: string; value_number: number }>;
  const tick = await poll_once(asked);
  const the_poll_text = (tick.value_pieces_for_page ?? [])
    .filter((piece) => piece.program === the_program && String(piece.value_number) === the_mark_number)
    .sort((left, right) => left.piece - right.piece)
    .map((piece) => piece.text)
    .join("");
  const slices = read_last_run_slices();
  const contents =
    slices.strip && slices.map ? build_map_paint_contents_for_the_run_page(slices.strip, slices.map) : null;
  return {
    the_short_answer_in_the_line,
    the_long_answer_in_the_line,
    the_copy_state_text,
    the_delivery_text,
    the_store_text,
    the_poll_text,
    the_page_held_text: the_mark_number
      ? stored_value_text_held_by_the_page(the_program, Number(the_mark_number))
      : undefined,
    the_box_html:
      contents && slices.map
        ? slices.map.layout.boxes
            .map((box) => box_face_html_for_a_machine_check(box, contents, "done"))
            .join("\n")
        : "",
    the_card_blocks_text: every_drawn_card_words(),
  };
}

describe("10.2-came-out-the-whole-way", () => {
  it("a short answer and a long answer both go the whole way, every step by the product", async () => {
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        trace = await follow_both_answers_through_the_product();
      },
      expect_the_row: async () => {
        if (!trace) {
          throw new Error("The trace was never made.");
        }
        assert_both_answers_went_the_whole_way(trace);
      },
    });
  });
});
