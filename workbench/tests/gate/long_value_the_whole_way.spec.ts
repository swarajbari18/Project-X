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
import { make_the_whiteboard_layout_css } from "../../whiteboard/whiteboard_static_shell_bytes";
import { one_open_tab, poll_the_workbench_program } from "./poll_boxes_and_trigger";
import {
  create_empty_whiteboard_client_session,
  open_tier_1_attempt_as_run_tab_on_whiteboard_session,
  snapshot_for_poll_request,
  stored_value_text_held_by_the_page,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import {
  assert_the_one_text_went_the_whole_way,
  the_long_text_of_this_row,
  type TraceOfOneText,
} from "./long_value_the_whole_way";
import { every_drawn_card_words } from "./long_value_on_the_page";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * 10.2-long-value-the-whole-way, on the real path: the starters open a tier 1 recording, the
 * frame helper copies a long given text, the real dev log service stores the delivery in the
 * real run store, the real workbench program answers a poll, and the page's own state and
 * painters carry the answer to the card and the box.
 */
const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

let trace: TraceOfOneText | undefined;

async function follow_the_one_text_through_the_product(): Promise<TraceOfOneText> {
  const the_text = the_long_text_of_this_row();
  const the_deliveries: DevLogBatchEnvelope[] = [];
  // The copy's own state, read at the moment of the push, before the service answers.
  let the_copy_state_values: Array<{ value_number: number; text: string }> = [];
  let recording_key = "";
  const capturing_env = {
    ...env,
    DEV_LOG_SERVICE: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        if (request.method === "POST") {
          the_copy_state_values = take_the_unsent_values_of_this_program();
          the_deliveries.push((await request.clone().json()) as DevLogBatchEnvelope);
        }
        return env.DEV_LOG_SERVICE.fetch(request);
      },
    },
  };
  await begin_tier_1_watched_recording_for_thing(
    capturing_env as never,
    { thing_name: "10.2-long-value-the-whole-way", how_started: "gate" },
    async (ceremony) => {
      recording_key = ceremony.recording_key;
      try {
        run_call_inside_its_frame(
          { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
          0,
          "the_call_given_a_long_text",
          undefined,
          false,
          () => [["flower", the_text]],
          () => "the answer",
        );
      } finally {
        await end_tier_1_watched_recording_with_outcome(capturing_env as never, {
          outcome: "finished",
        });
      }
    },
  );

  // The line and its text travel in different deliveries (DL36: the line is sent only after
  // every delivery carrying its text is settled), so the line is read from the delivery that
  // carries the line, and the values from every delivery that carries them.
  const the_delivery = the_deliveries.find((delivery) =>
    delivery.lines.some((line) => line.moment === "function_went_in"),
  );
  if (!the_delivery) {
    throw new Error("The delivery of the watched call was never sent.");
  }
  const the_went_in_line = the_delivery.lines.find((line) => line.moment === "function_went_in")!;
  const the_line_given = String((the_went_in_line.data as Record<string, unknown>).given ?? "");
  const the_mark_number = /\{"\$stored_value":(\d+)\}/.exec(the_line_given)?.[1];
  const the_program = the_delivery.program;
  const the_delivery_values = the_deliveries
    .flatMap((delivery) => delivery.values ?? [])
    .filter((value) => value.program === the_program && String(value.value_number) === the_mark_number)
    .sort((left, right) => left.piece - right.piece);

  const stub = env.RUN_STORE.get(env.RUN_STORE.idFromName(recording_key));
  const store_answer = await stub.fetch("https://run-store/read_after_display_number", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      display_number_n: 0,
      value_numbers_the_page_does_not_hold: the_mark_number
        ? [{ program: the_program, value_number: Number(the_mark_number) }]
        : [],
    }),
  });
  const store_body = (await store_answer.json()) as {
    values: Array<{ program: string; value_number: number; piece: number; pieces: number; text: string }>;
  };
  const the_store_pieces = (store_body.values ?? [])
    .filter((value) => value.program === the_program && String(value.value_number) === the_mark_number)
    .sort((left, right) => left.piece - right.piece)
    .map((value) => value.text);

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

  // First poll: the page draws the lines and remembers the mark. Its own request asks for the
  // value it draws and does not hold; the row sends that request, not one of its own.
  await poll_once([]);
  const asked = (snapshot_for_poll_request().value_numbers_the_page_does_not_hold ??
    []) as Array<{ program: string; value_number: number }>;

  const tick = await poll_once(asked);
  const the_poll_pieces = (tick.value_pieces_for_page ?? [])
    .filter((piece) => piece.program === the_program && String(piece.value_number) === the_mark_number)
    .sort((left, right) => left.piece - right.piece)
    .map((piece) => piece.text);
  const the_page_held_text = the_mark_number
    ? stored_value_text_held_by_the_page(the_program, Number(the_mark_number))
    : undefined;

  const slices = read_last_run_slices();
  const map = slices.map;
  const box = map?.layout.boxes[0];
  const contents =
    slices.strip && map ? build_map_paint_contents_for_the_run_page(slices.strip, map) : null;
  return {
    the_text,
    the_line_given,
    the_mark_number: the_mark_number ? Number(the_mark_number) : null,
    the_copy_state_values,
    the_delivery_values: the_delivery_values.map((value) => ({
      value_number: value.value_number,
      piece: value.piece,
      pieces: value.pieces,
      text: value.text,
    })),
    the_store_pieces,
    the_poll_pieces,
    the_page_held_text,
    the_card_blocks_text: every_drawn_card_words(),
    the_box_html:
      box && contents ? box_face_html_for_a_machine_check(box, contents, "done") : "",
    the_box_cut_css: make_the_whiteboard_layout_css(),
  };
}

describe("10.2-long-value-the-whole-way", () => {
  it("one text goes from the mark to the card, every step by the product", async () => {
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        trace = await follow_the_one_text_through_the_product();
      },
      expect_the_row: async () => {
        if (!trace) {
          throw new Error("The trace was never made.");
        }
        assert_the_one_text_went_the_whole_way(trace);
      },
    });
  });
});
