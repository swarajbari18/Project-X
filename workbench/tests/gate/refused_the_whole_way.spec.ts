import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import {
  run_an_outside_call_inside_its_frame,
  run_call_inside_its_frame,
} from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { make_the_data_of_an_outside_call_that_came_out } from "../../dev_log_machinery/moment_kinds/outside_call_came_out/make_this_line";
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
import {
  card_html_the_page_paints_for_every_box,
} from "./a_page_stand_in_for_the_map_painters";
import {
  assert_the_one_refusal_went_the_whole_way,
  refused_block_words_of_the_card_html,
  refused_line_words_of_the_box_html,
  THE_REFUSAL_REASON,
  type TraceOfOneRefusal,
} from "./refused_the_whole_way";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * 10.5-refused-the-whole-way: one watched save calls an unwatched storage and passes its
 * refusing answer on. The refusal kind is followed through the refused mark, the copy, the
 * delivery, the store, the poll answer and the page's state to the words of the drawn card and
 * the drawn box, every step by the product.
 *
 * The answer line that first refuses is the outside call's. The box is read as the page paints
 * it; the card is read from the HTML its own card painter writes.
 */
const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

const THE_REFUSAL = { ok: false, outcome: "refused", reason_kind: THE_REFUSAL_REASON };

let trace: TraceOfOneRefusal | undefined;

async function follow_the_one_refusal_through_the_product(): Promise<TraceOfOneRefusal> {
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
    { thing_name: "10.5-refused-the-whole-way", how_started: "gate" },
    async (ceremony) => {
      recording_key = ceremony.recording_key;
      const storage = { update: () => THE_REFUSAL };
      try {
        run_call_inside_its_frame(
          { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
          0,
          "save_order",
          undefined,
          false,
          () => [],
          () =>
            run_an_outside_call_inside_its_frame(
              0,
              "storage.update",
              storage,
              [],
              () => storage.update(),
            ),
        );
      } finally {
        await end_tier_1_watched_recording_with_outcome(capturing_env as never, {
          outcome: "finished",
        });
      }
    },
  );
  const answer_line = deliveries
    .flatMap((delivery) => delivery.lines)
    .find((line) => line.moment === "outside_call_came_out");
  // The first three joints read the line the product makes for this answer, not the delivered
  // one: the delivery's own fault must fail at the delivery joint, not hide behind an earlier
  // one. This is the product's own moment-kind function, given the same answer.
  const the_made_line = make_the_data_of_an_outside_call_that_came_out({
    settled_with: { answer: THE_REFUSAL },
  });

  const stub = env.RUN_STORE.get(env.RUN_STORE.idFromName(recording_key));
  const store_read = await stub.fetch("https://run-store/read_after_display_number", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ display_number_n: 0, value_numbers_the_page_does_not_hold: [] }),
  });
  const store = (await store_read.json()) as {
    lines: Array<{ moment: string; call: string; data: Record<string, unknown> }>;
  };
  const stored_line = store.lines.find((line) => line.moment === "outside_call_came_out");

  create_empty_whiteboard_client_session();
  open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
  const poll = await poll_the_workbench_program(env, {
    open_watch_tabs: [one_open_tab(recording_key)],
  });
  if (poll.status !== 200 || !poll.answer) {
    throw new Error(`The poll of the run failed: ${poll.status}.`);
  }
  const tick = poll.answer as PollTickJsonForScreen;
  const polled_line = (
    tick.per_tab_new_watch_lines?.[recording_key]?.new_dev_log_lines ?? []
  ).find((line) => line.moment === "outside_call_came_out");
  apply_poll_tick_json_to_screen(create_minimal_whiteboard_document(), tick);
  const slices = read_last_run_slices();
  const box = slices.map?.layout.boxes.find((candidate) =>
    candidate.member_call_ids.includes(String(answer_line?.call ?? "")),
  );
  const contents =
    slices.strip && slices.map
      ? build_map_paint_contents_for_the_run_page(slices.strip, slices.map)
      : null;
  const box_html = box && contents ? box_face_html_for_a_machine_check(box, contents, "done") : "";
  const card_html =
    card_html_the_page_paints_for_every_box().find((one) => one.box_id === box?.box_id)?.card_html ?? "";
  return {
    the_refused_mark: the_made_line.refused,
    the_refusal_kind: the_made_line.refused,
    the_answer_as_copied: String(the_made_line.answer ?? ""),
    the_delivery_holds_the_line: answer_line !== undefined,
    the_store_refused: stored_line?.data.refused,
    the_poll_refused: (polled_line?.data as Record<string, unknown> | undefined)?.refused,
    the_page_box_whether_refused: box?.whether_refused ?? false,
    the_box_refused_line: refused_line_words_of_the_box_html(box_html),
    the_card_refused_block: refused_block_words_of_the_card_html(card_html),
  };
}

describe("10.5-refused-the-whole-way", () => {
  it("one refusal's kind goes from the line to the card, every step by the product", async () => {
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        trace = await follow_the_one_refusal_through_the_product();
      },
      expect_the_row: async () => {
        if (!trace) {
          throw new Error("The trace was never made.");
        }
        assert_the_one_refusal_went_the_whole_way(trace);
      },
    });
  });
});
