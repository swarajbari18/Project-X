import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { copy_a_value_for_a_line } from "../../dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line";
import { make_the_data_of_a_function_that_came_out } from "../../dev_log_machinery/moment_kinds/function_came_out/make_this_line";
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
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import { one_open_tab, poll_the_workbench_program } from "./poll_boxes_and_trigger";
import { every_drawn_card_words } from "./long_value_on_the_page";
import {
  assert_the_one_error_went_the_whole_way,
  THE_MESSAGE,
  type TraceOfOneError,
} from "./error_the_whole_way";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * 10.2-error-the-whole-way: one really marked call ends by an error. A watched function throws
 * a SyntaxError with its message (MK5's case, for a watched function). The error's name and
 * message are followed through the copy, the delivery, the store, the poll answer and the
 * page's state to the words of the drawn card and the drawn box, every step by the product.
 *
 * The law lines this row reads:
 * - Table 1.4, function_came_out: "`answer` (settled value) or `left_by_error`".
 * - The value text rule: an error is `Name: message{fields}`.
 * - Screen §9 point 1: "A call that ended with an error shows the word "error" and the error's
 *   message, where its answer would be."
 * - Screen §11 point 9: the card's "CAME OUT" block shows the whole of its data.
 *
 * The card is read from its blocks: the card's HTML is drawn only inside a pinned card, which
 * needs a parsed browser document, and the Vitest stand-in document has no HTML parser.
 */
const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

let trace: TraceOfOneError | undefined;

async function follow_the_one_error_through_the_product(): Promise<TraceOfOneError> {
  const the_error = new SyntaxError(THE_MESSAGE);
  const the_error_as_copied = copy_a_value_for_a_line(the_error, "left_by_error");
  const the_line_copy = String(
    make_the_data_of_a_function_that_came_out({
      settled_with: { left_by_error: the_error },
      whether_it_is_a_method: false,
      receiver: undefined,
    }).left_by_error ?? "",
  );

  const deliveries: DevLogBatchEnvelope[] = [];
  let recording_key = "";
  const capturing_env = {
    ...env,
    DEV_LOG_SERVICE: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        if (request.method === "POST") {
          deliveries.push((await request.clone().json()) as DevLogBatchEnvelope);
        }
        return env.DEV_LOG_SERVICE.fetch(request);
      },
    },
  };
  await begin_tier_1_watched_recording_for_thing(
    capturing_env as never,
    { thing_name: "10.2-error-the-whole-way", how_started: "gate" },
    async (ceremony) => {
      recording_key = ceremony.recording_key;
      try {
        run_call_inside_its_frame(
          { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
          0,
          "the_call_that_throws",
          undefined,
          false,
          () => [],
          () => {
            throw the_error;
          },
        );
      } catch {
        // The product's error is the row's data; the watched call ends by it.
      } finally {
        await end_tier_1_watched_recording_with_outcome(capturing_env as never, {
          outcome: "finished",
        });
      }
    },
  );
  const delivery = deliveries.find((one) =>
    one.lines.some((line) => line.moment === "function_came_out"),
  );
  const came_out = delivery?.lines.find((line) => line.moment === "function_came_out");
  const the_line_left_by_error = String(
    (came_out?.data as Record<string, unknown> | undefined)?.left_by_error ?? "",
  );

  const stub = env.RUN_STORE.get(env.RUN_STORE.idFromName(recording_key));
  const store_read = await stub.fetch("https://run-store/read_after_display_number", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ display_number_n: 0, value_numbers_the_page_does_not_hold: [] }),
  });
  const store = (await store_read.json()) as {
    lines: Array<{ moment: string; data: Record<string, unknown> }>;
  };
  const the_store_left_by_error = String(
    store.lines.find((line) => line.moment === "function_came_out")?.data.left_by_error ?? "",
  );

  const poll = await poll_the_workbench_program(env, {
    open_watch_tabs: [one_open_tab(recording_key)],
  });
  if (poll.status !== 200 || !poll.answer) {
    throw new Error(`The poll of the run failed: ${poll.status}.`);
  }
  const tick = poll.answer as PollTickJsonForScreen;
  const polled = (tick.per_tab_new_watch_lines?.[recording_key]?.new_dev_log_lines ?? []).find(
    (line) => line.moment === "function_came_out",
  );
  const the_poll_left_by_error = String(
    (polled?.data as Record<string, unknown> | undefined)?.left_by_error ?? "",
  );

  create_empty_whiteboard_client_session();
  open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
  apply_poll_tick_json_to_screen(create_minimal_whiteboard_document(), tick);
  const slices = read_last_run_slices();
  // A missing slice is the joint's failure to name, not a preparation error: the row records it.
  const box = slices.map?.layout.boxes[0];
  const contents =
    slices.strip && slices.map
      ? build_map_paint_contents_for_the_run_page(slices.strip, slices.map)
      : null;
  return {
    the_error_as_copied,
    the_line_copy,
    the_line_left_by_error,
    the_delivery_holds_the_line: came_out !== undefined,
    the_store_left_by_error,
    the_poll_left_by_error,
    the_page_box_ending_text: box?.ending
      ? box.ending.kind === "never_came_out"
        ? "never came out"
        : box.ending.text
      : "",
    the_box_html:
      box && contents ? box_face_html_for_a_machine_check(box, contents, "done") : "",
    the_card_blocks_text: every_drawn_card_words(),
  };
}

describe("10.2-error-the-whole-way", () => {
  it("one error's name and message go from the line to the card, every step by the product", async () => {
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        trace = await follow_the_one_error_through_the_product();
      },
      expect_the_row: async () => {
        if (!trace) {
          throw new Error("The trace was never made.");
        }
        assert_the_one_error_went_the_whole_way(trace);
      },
    });
  });
});
