import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import {
  apply_poll_tick_json_to_screen,
  type PollTickJsonForScreen,
} from "../../whiteboard/apply_poll_tick_json_to_screen";
import {
  create_empty_whiteboard_client_session,
  open_tier_1_attempt_as_run_tab_on_whiteboard_session,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import { one_open_tab, poll_the_workbench_program } from "./poll_boxes_and_trigger";
import {
  drawn_boxes_with_their_programs,
} from "./long_value_on_the_page";
import { words_of_the_pages_html } from "./a_page_stand_in_for_the_map_painters";
import {
  assert_an_empty_change_entry_is_refused,
  type TraceOfOneEmptyEntry,
} from "./empty_change_entry_refused";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * 10.5-empty-change-entry-refused: one watched save answers `changes_saved` with one entry that
 * has neither `old` nor `new`. The line the run store keeps must hold the refused mark with the
 * law's reason kind, and the drawn box must say the law's words for the owner.
 *
 * The watched call is run by the product's own frame helper inside a real tier-1 recording (the
 * Workers pool cannot run the mark step; the mark of a change is made by the runtime, which is
 * what is read here). Then the poll, the page's state and the box are all the product's.
 */
const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

let trace: TraceOfOneEmptyEntry | undefined;

async function follow_the_empty_entry_through_the_product(): Promise<TraceOfOneEmptyEntry> {
  let recording_key = "";
  await begin_tier_1_watched_recording_for_thing(
    env as never,
    { thing_name: "10.5-empty-change-entry-refused", how_started: "gate" },
    async (ceremony) => {
      recording_key = ceremony.recording_key;
      try {
        run_call_inside_its_frame(
          { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
          0,
          "save_order",
          undefined,
          false,
          () => [],
          () => ({
            ok: true,
            changes_saved: [{ table: "orders", row: "1", field: "status" }],
          }),
        );
      } finally {
        await end_tier_1_watched_recording_with_outcome(env as never, {
          outcome: "finished",
        });
      }
    },
  );
  const stub = env.RUN_STORE.get(env.RUN_STORE.idFromName(recording_key));
  const store_read = await stub.fetch("https://run-store/read_after_display_number", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ display_number_n: 0, value_numbers_the_page_does_not_hold: [] }),
  });
  const store = (await store_read.json()) as {
    lines: Array<{ moment: string; call: string; data: Record<string, unknown> }>;
  };
  const stored_line = store.lines.find((line) => line.moment === "function_came_out");

  create_empty_whiteboard_client_session();
  open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
  const poll = await poll_the_workbench_program(env, {
    open_watch_tabs: [one_open_tab(recording_key)],
  });
  if (poll.status !== 200 || !poll.answer) {
    throw new Error(`The poll of the run failed: ${poll.status}.`);
  }
  apply_poll_tick_json_to_screen(
    create_minimal_whiteboard_document(),
    poll.answer as PollTickJsonForScreen,
  );
  return {
    the_stored_mark_reason: stored_line?.data.refused,
    the_drawn_box_words: words_of_the_pages_html(
      drawn_boxes_with_their_programs()
        .map((one) => one.box_html)
        .join("\n"),
    ),
  };
}

describe("10.5-empty-change-entry-refused", () => {
  it("an entry with neither old nor new is a refused mark, and the box says so in the law's words", async () => {
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        trace = await follow_the_empty_entry_through_the_product();
      },
      expect_the_row: async () => {
        if (!trace) {
          throw new Error("The trace was never made.");
        }
        assert_an_empty_change_entry_is_refused(trace);
      },
    });
  });
});
