import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { program_prefix_of_this_isolate } from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import {
  apply_poll_tick_json_to_screen,
  type PollTickJsonForScreen,
} from "../../whiteboard/apply_poll_tick_json_to_screen";
import {
  create_empty_whiteboard_client_session,
  open_tier_1_attempt_as_run_tab_on_whiteboard_session,
  snapshot_for_poll_request,
  stored_value_text_held_by_the_page,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import { one_open_tab, poll_the_workbench_program } from "./poll_boxes_and_trigger";
import {
  a_delivery,
  a_line,
  append_a_delivery,
  record_a_marked_attempt_row,
} from "./harness_for_run_store_rows";
import {
  assert_a_text_with_one_piece_missing_is_not_shown_as_whole,
  assert_the_box_and_card_say_the_text_was_not_saved,
  assert_the_later_lines_are_stored,
  assert_the_line_that_points_to_the_text_is_stored,
  assert_the_page_then_shows_the_text,
  assert_the_page_waits_with_waiting_words,
} from "./text_given_up";
import {
  every_drawn_card_words,
  every_drawn_box_html,
} from "./long_value_on_the_page";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * 10.2-text-given-up: the service refuses twice the delivery that carries a text; the line is
 * stored, the later lines are stored, and box and card say the text was not saved. A second
 * case waits with "…" and then shows the text. A third case has one piece of several given up.
 * Every case runs through the broken-version helper, so each fault the row names can be proved
 * once the code it waits for exists.
 */
const LONG_TEXT =
  "a long text whose delivery will be given up after its second try, over two hundred characters, so the copy keeps it apart from its line and the page has to look it up by the program that wrote it and by its number, never by number alone, and every piece of it is different from the next.";

const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

async function poll_and_apply(
  recording_key: string,
  value_numbers: Array<{ program: string; value_number: number }>,
): Promise<void> {
  const poll = await poll_the_workbench_program(env, {
    open_watch_tabs: [one_open_tab(recording_key)],
    ...(value_numbers.length > 0 ? { value_numbers_the_page_does_not_hold: value_numbers } : {}),
  });
  if (poll.status !== 200 || !poll.answer) {
    throw new Error(`The poll failed: ${poll.status}.`);
  }
  apply_poll_tick_json_to_screen(
    create_minimal_whiteboard_document(),
    poll.answer as PollTickJsonForScreen,
  );
}

describe("10.2-text-given-up", () => {
  it("the delivery with a text is refused twice: the line and the later lines are stored, and the page says the text was not saved", async () => {
    let refusal_count = 0;
    let recording_key = "";
    let stored_texts: string[] = [];
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        const capturing_env = {
          ...env,
          DEV_LOG_SERVICE: {
            fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
              const request = input instanceof Request ? input : new Request(String(input), init);
              if (request.method === "POST") {
                const delivery = (await request.clone().json()) as DevLogBatchEnvelope;
                const whether_this_delivery_carries_the_text = (delivery.values ?? []).some((value) =>
                  value.text.includes("whose delivery will be given up"),
                );
                if (whether_this_delivery_carries_the_text && refusal_count < 2) {
                  refusal_count += 1;
                  return new Response("refused on purpose", { status: 503 });
                }
              }
              return env.DEV_LOG_SERVICE.fetch(request);
            },
          },
        };
        await begin_tier_1_watched_recording_for_thing(
          capturing_env as never,
          { thing_name: "10.2-text-given-up", how_started: "gate" },
          async (ceremony) => {
            recording_key = ceremony.recording_key;
            try {
              for (const which of [1, 2]) {
                run_call_inside_its_frame(
                  { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
                  0,
                  `the_call_${which}`,
                  undefined,
                  false,
                  () => [["flower", `${which}: ${LONG_TEXT}`]],
                  () => "the answer",
                );
              }
            } finally {
              await end_tier_1_watched_recording_with_outcome(capturing_env as never, {
                outcome: "finished",
              });
            }
          },
        );
        if (refusal_count !== 2) {
          throw new Error(`The delivery carrying the text must be refused twice; it was refused ${refusal_count} time(s).`);
        }
        const stub = env.RUN_STORE.get(env.RUN_STORE.idFromName(recording_key));
        const read = await stub.fetch("https://run-store/read_after_display_number", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ display_number_n: 0, value_numbers_the_page_does_not_hold: [] }),
        });
        const stored = (await read.json()) as { lines: Array<{ data: Record<string, unknown> }> };
        stored_texts = stored.lines.map((line) => String(line.data.given ?? ""));
        create_empty_whiteboard_client_session();
        open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
        await poll_and_apply(recording_key, []);
        const asked = (snapshot_for_poll_request().value_numbers_the_page_does_not_hold ?? []) as Array<{
          program: string;
          value_number: number;
        }>;
        // The page's own ask list is sent; the answer holds no whole text for the given-up value.
        await poll_and_apply(recording_key, asked);
      },
      expect_the_row: async () => {
        assert_the_line_that_points_to_the_text_is_stored(stored_texts);
        assert_the_later_lines_are_stored(stored_texts, '"$stored_value":2');
        assert_the_box_and_card_say_the_text_was_not_saved({
          box: every_drawn_box_html(),
          card: every_drawn_card_words(),
        });
      },
    });
  });

  it("the answer that carries the text is slow: the page says … until it has come, then shows the text", async () => {
    let while_waiting = { box: "", card: "" };
    let while_the_answer_is_on_its_way = { box: "", card: "" };
    let after_the_answer = { box: "", card: "" };
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        let recording_key = "";
        const capturing_env = {
          ...env,
          DEV_LOG_SERVICE: {
            fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
              const request = input instanceof Request ? input : new Request(String(input), init);
              return env.DEV_LOG_SERVICE.fetch(request);
            },
          },
        };
        await begin_tier_1_watched_recording_for_thing(
          capturing_env as never,
          { thing_name: "10.2-text-given-up slow answer", how_started: "gate" },
          async (ceremony) => {
            recording_key = ceremony.recording_key;
            try {
              run_call_inside_its_frame(
                { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
                0,
                "the_call_given_a_long_text",
                undefined,
                false,
                () => [["flower", LONG_TEXT]],
                () => "the answer",
              );
            } finally {
              await end_tier_1_watched_recording_with_outcome(capturing_env as never, {
                outcome: "finished",
              });
            }
          },
        );
        create_empty_whiteboard_client_session();
        open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
        await poll_and_apply(recording_key, []);
        while_waiting = { box: every_drawn_box_html(), card: every_drawn_card_words() };
        const asked = (snapshot_for_poll_request().value_numbers_the_page_does_not_hold ?? []) as Array<{
          program: string;
          value_number: number;
        }>;
        if (asked.length === 0) {
          throw new Error("The page did not ask for the text it draws and does not hold.");
        }
        // The answer that carries the text is really held: the run store's read of it waits
        // until this check lets it go, and the page is read while it is still on its way.
        let release_the_answer: () => void = () => {};
        const the_answer_is_held = new Promise<void>((resolve) => {
          release_the_answer = resolve;
        });
        let the_read_was_held = false;
        const slow_env = {
          ...env,
          RUN_STORE: {
            idFromName: (name: string) => env.RUN_STORE.idFromName(name),
            get: (id: Parameters<typeof env.RUN_STORE.get>[0]) => {
              const stub = env.RUN_STORE.get(id);
              return {
                fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
                  const body = init?.body !== undefined ? String(init.body) : "";
                  if (!the_read_was_held && body.includes('"value_numbers_the_page_does_not_hold":[{')) {
                    the_read_was_held = true;
                    await the_answer_is_held;
                  }
                  return stub.fetch(input, init);
                },
              };
            },
          },
        };
        const the_poll_that_carries_the_text = poll_the_workbench_program(slow_env as never, {
          open_watch_tabs: [one_open_tab(recording_key)],
          value_numbers_the_page_does_not_hold: asked,
        });
        for (let turns = 0; turns < 50 && !the_read_was_held; turns += 1) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        if (!the_read_was_held) {
          release_the_answer();
          await the_poll_that_carries_the_text;
          throw new Error("The answer that carries the text was never read, so it was never held.");
        }
        while_the_answer_is_on_its_way = {
          box: every_drawn_box_html(),
          card: every_drawn_card_words(),
        };
        release_the_answer();
        const answer = await the_poll_that_carries_the_text;
        if (answer.status !== 200 || !answer.answer) {
          throw new Error(`The poll of the run failed: ${answer.status}.`);
        }
        apply_poll_tick_json_to_screen(
          create_minimal_whiteboard_document(),
          answer.answer as PollTickJsonForScreen,
        );
        after_the_answer = { box: every_drawn_box_html(), card: every_drawn_card_words() };
      },
      expect_the_row: async () => {
        assert_the_page_waits_with_waiting_words(while_waiting);
        assert_the_page_waits_with_waiting_words(while_the_answer_is_on_its_way);
        assert_the_page_then_shows_the_text(after_the_answer, LONG_TEXT);
      },
    });
  });

  it("one piece of several is given up, and the text counts as not saved", async () => {
    const recording_key = "one-piece-given-up";
    const program = program_prefix_of_this_isolate();
    const first_piece = "the first piece of a text that was cut in two";
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        const stub = env.RUN_STORE.get(env.RUN_STORE.idFromName(recording_key));
        const response = await append_a_delivery(
          stub,
          a_delivery(
            [
              a_line({
                number: 1,
                moment: "function_went_in",
                program,
                call: "1",
                data: { given: `flower {"$stored_value":1}` },
              }),
            ],
            {
              recording_key,
              program,
              values: [{ program, value_number: 1, piece: 0, pieces: 2, text: first_piece }],
            },
          ),
        );
        if (!response.ok) {
          throw new Error(`Seeding one piece of a two-piece value failed: ${response.status}.`);
        }
        // The attempt row names the store the lines were seeded into (point E, :1950, :923).
        await record_a_marked_attempt_row(env, "10.2-text-given-up one piece", recording_key);
        create_empty_whiteboard_client_session();
        open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
        await poll_and_apply(recording_key, [{ program, value_number: 1 }]);
      },
      expect_the_row: async () => {
        assert_a_text_with_one_piece_missing_is_not_shown_as_whole(
          stored_value_text_held_by_the_page(program, 1),
          first_piece,
        );
        assert_the_box_and_card_say_the_text_was_not_saved({
          box: every_drawn_box_html(),
          card: every_drawn_card_words(),
        });
      },
    });
  });
});
