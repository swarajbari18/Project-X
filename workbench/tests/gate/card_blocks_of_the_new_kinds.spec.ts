import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { remember_the_places_and_build_of_this_program } from "../../dev_log_machinery/dev_log_runtime/make_one_line";
import { remember_the_code_record_of_this_program } from "../../dev_log_machinery/dev_log_runtime/keep_the_code_record_of_this_program";
import {
  create_empty_whiteboard_client_session,
  open_tier_1_attempt_as_run_tab_on_whiteboard_session,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import {
  apply_poll_tick_json_to_screen,
  type PollTickJsonForScreen,
} from "../../whiteboard/apply_poll_tick_json_to_screen";
import { card_html_the_page_paints_for_every_box } from "./a_page_stand_in_for_the_map_painters";
import { one_open_tab, poll_the_workbench_program } from "./poll_boxes_and_trigger";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";
import {
  assert_the_card_blocks_and_bands_of_the_new_kinds,
  THE_BUILD,
  THE_CALL_PLACE,
  THE_DECLARATION_KEY,
  THE_FIELD_NAME,
  THE_FIELD_NEW_VALUE,
  THE_FIELD_OBJECT_FOR_THE_WRITE,
  THE_FIELD_PLACE,
  THE_FILE,
  THE_FIRST_LINE,
  THE_FUNCTION,
  THE_GETTER_ANSWER,
  THE_GETTER_PLACE,
  THE_GETTER_RECEIVER,
  THE_LAST_LINE,
  THE_LOCAL_FIRST_VALUE,
  THE_LOCAL_PLACE,
  THE_LOCAL_SECOND_VALUE,
  THE_LOCAL_WRITE_PLACE,
  THE_PART,
  THE_PLACES_OF_THIS_ROWS_BUILD,
  THE_SETTER_GIVEN,
  THE_SETTER_PLACE,
  THE_SETTER_RECEIVER,
  the_stored_file_text,
} from "./card_blocks_of_the_new_kinds";

/**
 * 10.5-card-blocks-of-the-new-kinds, on the real path: the starter opens a tier 1 recording, one
 * watched call makes a getter read, a setter write, a field change and two writes of one local
 * through the runtime's own helpers, the real dev log service stores the lines and the build's
 * code record, the real workbench program answers a poll with the card of that call shown, and
 * the page's own painter draws the card.
 */
const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

let card_html = "";

async function follow_the_new_kinds_to_the_card(): Promise<void> {
  // The build's place table and code record, as the build step hands them to the copy.
  const places = THE_PLACES_OF_THIS_ROWS_BUILD();
  remember_the_places_and_build_of_this_program(places, THE_BUILD, THE_PART);
  remember_the_code_record_of_this_program({
    build: THE_BUILD,
    file_texts: [{ build: THE_BUILD, file: THE_FILE, text: the_stored_file_text() }],
    functions: [
      {
        build: THE_BUILD,
        file: THE_FILE,
        function_name: THE_FUNCTION,
        class_name: "",
        start_line: THE_FIRST_LINE,
        end_line: THE_LAST_LINE,
      },
    ],
    places,
  });

  let recording_key = "";
  await begin_tier_1_watched_recording_for_thing(
    env as never,
    { thing_name: "10.5-card-blocks-of-the-new-kinds", how_started: "gate" },
    async (ceremony) => {
      recording_key = ceremony.recording_key;
      try {
        // One watched call. Each moment is made by the helper the marked code calls, at its
        // own place, so the line carries the kind and the data the law gives it.
        run_call_inside_its_frame(
          { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
          THE_CALL_PLACE,
          THE_FUNCTION,
          undefined,
          false,
          () => [],
          () => {
            run_call_inside_its_frame.note_a_getter_read(
              THE_GETTER_PLACE,
              THE_GETTER_RECEIVER,
              () => THE_GETTER_ANSWER,
            );
            run_call_inside_its_frame.note_a_setter_write(
              THE_SETTER_PLACE,
              THE_SETTER_RECEIVER,
              THE_SETTER_GIVEN,
              () => undefined,
            );
            run_call_inside_its_frame.note_a_field_write(
              THE_FIELD_PLACE,
              THE_FIELD_OBJECT_FOR_THE_WRITE,
              THE_FIELD_NAME,
              true,
              false,
              (object: Record<string, unknown>, field: string) =>
                (object[field] = THE_FIELD_NEW_VALUE),
            );
            let shown = run_call_inside_its_frame.note_a_declared_local(
              THE_LOCAL_PLACE,
              THE_DECLARATION_KEY,
              "shown",
              THE_FUNCTION,
              THE_LOCAL_FIRST_VALUE,
            );
            run_call_inside_its_frame.note_a_local_write(
              THE_LOCAL_WRITE_PLACE,
              THE_DECLARATION_KEY,
              "shown",
              THE_FUNCTION,
              () => (shown = THE_LOCAL_SECOND_VALUE),
              () => shown,
            );
            return "done";
          },
        );
      } finally {
        await end_tier_1_watched_recording_with_outcome(env as never, { outcome: "finished" });
      }
    },
  );

  create_empty_whiteboard_client_session();
  open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
  const doc = create_minimal_whiteboard_document();
  const first_poll = await poll_the_workbench_program(env, {
    open_watch_tabs: [one_open_tab(recording_key)],
  });
  const box_id = first_poll.answer?.run_map_layout_slice?.layout.boxes[0]?.box_id ?? "";
  if (!box_id) {
    throw new Error("The first poll drew no box, so no card can be shown.");
  }
  const poll = await poll_the_workbench_program(env, {
    open_watch_tabs: [one_open_tab(recording_key)],
    call_id_whose_card_is_shown: box_id,
  });
  if (poll.status !== 200 || !poll.answer) {
    throw new Error(`The poll with the card of ${box_id} shown failed: ${poll.status}.`);
  }
  apply_poll_tick_json_to_screen(doc, poll.answer as PollTickJsonForScreen);
  card_html = card_html_the_page_paints_for_every_box().find((one) => one.box_id === box_id)?.card_html ?? "";
  // The card must have its code block before any band can be judged: a run with no code record
  // says so in words, and the bands' joint would then blame the wrong thing.
  if (!/<span class="code-line/.test(card_html)) {
    throw new Error(
      `The card of ${box_id} drew no code block, so its bands cannot be read: ${JSON.stringify(card_html.slice(0, 240))}.`,
    );
  }
}

describe("10.5-card-blocks-of-the-new-kinds", () => {
  it("the card of one watched call draws one block for each new kind, headed by its words, and one band on each moment's place line", async () => {
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        await follow_the_new_kinds_to_the_card();
      },
      expect_the_row: async () => {
        assert_the_card_blocks_and_bands_of_the_new_kinds({ card_html });
      },
    });
  });
});
