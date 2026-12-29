import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import {
  copy_a_value_for_a_line,
  keep_a_text_as_a_stored_value,
} from "../../dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line";
import { program_prefix_of_this_isolate } from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { create_minimal_whiteboard_document } from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import {
  apply_poll_tick_json_to_screen,
  type PollTickJsonForScreen,
} from "../../whiteboard/apply_poll_tick_json_to_screen";
import {
  create_empty_whiteboard_client_session,
  open_tier_1_attempt_as_run_tab_on_whiteboard_session,
  open_tier_2_scratch_watch_as_tab_on_whiteboard_session,
  snapshot_for_poll_request,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import { watch_one_fetch_handler } from "../../dev_log_machinery/dev_log_runtime/watch_a_program_entry";
import { one_open_tab, poll_the_workbench_program } from "./poll_boxes_and_trigger";
import {
  a_delivery,
  a_line,
  append_a_delivery,
  record_a_marked_attempt_row,
} from "./harness_for_run_store_rows";

import {
  assert_a_long_text_inside_another_value_is_shown_in_its_place,
  assert_a_product_text_and_object_that_read_like_a_mark_are_drawn_as_they_are,
  assert_after_the_answer_the_box_and_card_show,
  assert_before_the_answer_the_box_and_card_show_only_waiting,
  assert_each_programs_value_shows_its_own_text,
  assert_the_mark_itself_is_never_drawn,
  every_drawn_card_words,
  every_drawn_box_html,
} from "./long_value_on_the_page";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * 10.2-long-value-on-the-page: the box and the card of a call given a text over 200 characters,
 * before and after the answer that carries it, for a kept run; the value asked again at or
 * below N; two programs with the same value number; lookalike marks; and a long text inside
 * another value. Every case collects what the page drew at each stage and asserts it in the
 * row's own expectation, never in its preparation.
 */
const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

const LONG_TEXT_A =
  "program a: a long text that the copy keeps apart from its line, over two hundred characters, so that every place it is drawn has to look it up by the program that wrote it and by its number, never by number alone.";
const LONG_TEXT_B =
  "program b: a different long text under the same value number, over two hundred characters, so that looking a value up by number alone would show the wrong text in one of the two programs.";

const THE_MARK_WORDS = '{"$stored_value":7}';

type AskMark = { program: string; value_number: number };

function asked_by_the_page(): AskMark[] {
  return (snapshot_for_poll_request().value_numbers_the_page_does_not_hold ?? []) as AskMark[];
}

async function poll_and_apply(
  recording_key: string,
  value_numbers: AskMark[],
  over: Record<string, unknown> = {},
): Promise<PollTickJsonForScreen> {
  const poll = await poll_the_workbench_program(env, {
    open_watch_tabs: [one_open_tab(recording_key)],
    ...(value_numbers.length > 0 ? { value_numbers_the_page_does_not_hold: value_numbers } : {}),
    ...over,
  });
  if (poll.status !== 200 || !poll.answer) {
    throw new Error(`The poll failed: ${poll.status}.`);
  }
  const tick = poll.answer as PollTickJsonForScreen;
  apply_poll_tick_json_to_screen(create_minimal_whiteboard_document(), tick);
  return tick;
}

/** The settings a watched source runs with in the gate, as the workbench entry hands them over. */
const SETTINGS_FOR_A_WATCHED_SOURCE = {
  whether_all_moment_kinds_are_recorded: true,
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  known_secret_field_names_for_redaction: [] as string[],
  names_that_are_not_secrets: [] as string[],
  paths_never_watched: [] as string[],
};

/**
 * A temporary run made the product's way: the entry wrap opens a scratch recording for the
 * request, the call is made inside it, and the delivery's own envelope names the ephemeral
 * watch key the page will read.
 */
async function push_one_temporary_run(
  make_the_call: () => void,
): Promise<{ ephemeral_watch_key: string; envelope: DevLogBatchEnvelope }> {
  let envelope: DevLogBatchEnvelope | undefined;
  const service_env = {
    ...env,
    whether_scratch_watches_are_allowed: true,
    DEV_LOG_SERVICE: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        if (request.method === "POST") {
          envelope ??= (await request.clone().json()) as DevLogBatchEnvelope;
        }
        return env.DEV_LOG_SERVICE.fetch(request);
      },
    },
  };
  const handler = watch_one_fetch_handler(
    async () => {
      make_the_call();
      return new Response("ok");
    },
    SETTINGS_FOR_A_WATCHED_SOURCE,
  );
  const pending: Array<Promise<unknown>> = [];
  await handler(
    new Request("http://bench.test/situation/accept_write", { method: "POST" }),
    service_env as never,
    { waitUntil: (promise: Promise<unknown>) => pending.push(promise) } as never,
  );
  await Promise.all(pending);
  if (!envelope?.recording.ephemeral_watch_key_for_tier_2) {
    throw new Error("The temporary run never delivered its lines.");
  }
  return {
    ephemeral_watch_key: envelope.recording.ephemeral_watch_key_for_tier_2,
    envelope,
  };
}

/** One scratch watch tab as the page sends it. */
function one_scratch_tab(
  ephemeral_watch_key: string,
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    which_watched_recording_tier: "tier_2",
    ephemeral_watch_key_for_tier_2: ephemeral_watch_key,
    display_line_number_after_which_to_read: 0,
    client_known_line_identities: [],
    ...over,
  };
}

async function poll_the_scratch_page(
  ephemeral_watch_key: string,
  value_numbers: AskMark[],
  over: Record<string, unknown> = {},
): Promise<PollTickJsonForScreen> {
  const poll = await poll_the_workbench_program(env, {
    open_watch_tabs: [one_scratch_tab(ephemeral_watch_key, over)],
    ...(value_numbers.length > 0 ? { value_numbers_the_page_does_not_hold: value_numbers } : {}),
  });
  if (poll.status !== 200 || !poll.answer) {
    throw new Error(`The poll failed: ${poll.status}.`);
  }
  const tick = poll.answer as PollTickJsonForScreen;
  apply_poll_tick_json_to_screen(create_minimal_whiteboard_document(), tick);
  return tick;
}

async function record_one_call_given_a_long_text(
  thing_name: string,
): Promise<{ recording_key: string; program: string; value_number: number }> {
  let recording_key = "";
  let program = "";
  let value_number = 0;
  const capturing_env = {
    ...env,
    DEV_LOG_SERVICE: {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        if (request.method === "POST") {
          const delivery = (await request.clone().json()) as DevLogBatchEnvelope;
          program = delivery.program;
          const given = delivery.lines.find((line) => line.moment === "function_went_in")?.data as
            | Record<string, unknown>
            | undefined;
          const mark = /\{"\$stored_value":(\d+)\}/.exec(String(given?.given ?? ""));
          if (mark) {
            value_number = Number(mark[1]);
          }
        }
        return env.DEV_LOG_SERVICE.fetch(request);
      },
    },
  };
  await begin_tier_1_watched_recording_for_thing(
    capturing_env as never,
    { thing_name, how_started: "gate" },
    async (ceremony) => {
      recording_key = ceremony.recording_key;
      try {
        run_call_inside_its_frame(
          { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
          0,
          "the_call_given_a_long_text",
          undefined,
          false,
          () => [["flower", LONG_TEXT_A]],
          () => "the answer",
        );
      } finally {
        await end_tier_1_watched_recording_with_outcome(capturing_env as never, {
          outcome: "finished",
        });
      }
    },
  );
  if (!recording_key || !program || !value_number) {
    throw new Error("The recording did not deliver the mark this row follows.");
  }
  return { recording_key, program, value_number };
}

describe("10.2-long-value-on-the-page", () => {
  it("a kept run: … before the answer, the value asked again at or below N, then the text", async () => {
    let drawn_before_the_answer = { box: "", card: "" };
    let asked_at_or_below_n: AskMark[] = [];
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        const recorded = await record_one_call_given_a_long_text("10.2-long-value-on-the-page");
        create_empty_whiteboard_client_session();
        open_tier_1_attempt_as_run_tab_on_whiteboard_session(recorded.recording_key);
        // First poll: the page draws the lines and remembers the mark; no text is held yet.
        await poll_and_apply(recorded.recording_key, []);
        drawn_before_the_answer = { box: every_drawn_box_html(), card: every_drawn_card_words() };
        // Poll again with the line at or below N while the text is still not held: the page
        // must still ask for it.
        await poll_and_apply(recorded.recording_key, [], {
          open_watch_tabs: [
            one_open_tab(recorded.recording_key, { display_line_number_after_which_to_read: 1000 }),
          ],
        });
        asked_at_or_below_n = asked_by_the_page();
        // Now the answer that carries the text, sent from the page's own ask list.
        await poll_and_apply(recorded.recording_key, asked_at_or_below_n);
      },
      expect_the_row: async () => {
        assert_before_the_answer_the_box_and_card_show_only_waiting(drawn_before_the_answer);
        if (asked_at_or_below_n.length === 0) {
          throw new Error(
            "A mark at or below N is asked for: the page draws the mark and asked for nothing.",
          );
        }
        assert_the_mark_itself_is_never_drawn();
        assert_after_the_answer_the_box_and_card_show(LONG_TEXT_A);
      },
    });
  });

  it("a mark the page draws at or below N is asked for, though the page never held it", async () => {
    let asked: AskMark[] = [];
    let the_value_number = 0;
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        const recorded = await record_one_call_given_a_long_text(
          "10.2-long-value-on-the-page at or below N",
        );
        the_value_number = recorded.value_number;
        create_empty_whiteboard_client_session();
        open_tier_1_attempt_as_run_tab_on_whiteboard_session(recorded.recording_key);
        // The tab's cursor already stands at 1000 (a later poll of the same tab), while the page
        // holds no line and no piece of text: the box is still drawn from the whole record.
        await poll_and_apply(recorded.recording_key, [], {
          open_watch_tabs: [
            one_open_tab(recorded.recording_key, { display_line_number_after_which_to_read: 1000 }),
          ],
        });
        asked = asked_by_the_page();
      },
      expect_the_row: async () => {
        if (!asked.some((mark) => mark.value_number === the_value_number)) {
          throw new Error(
            `A mark at or below N is asked for: the page draws the mark but asked for ${JSON.stringify(asked)}.`,
          );
        }
      },
    });
  });

  it("two programs of the run each hold value 1 with different texts, and each box shows its own", async () => {
    let asked_for_both: AskMark[] = [];
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        const recording_key = "two-programs-one-number";
        const stub = env.RUN_STORE.get(env.RUN_STORE.idFromName(recording_key));
        // Each program's call has its own id, as the product makes them: the map keys calls
        // by their id, so one id for both would draw one box and hide one program's text.
        for (const [program, text, call_id] of [
          ["a-", LONG_TEXT_A, "1"],
          ["b-", LONG_TEXT_B, "2"],
        ] as const) {
          const response = await append_a_delivery(
            stub,
            a_delivery(
              [
                a_line({
                  number: 1,
                  moment: "function_went_in",
                  program,
                  call: call_id,
                  data: { given: `flower {"$stored_value":1}` },
                }),
              ],
              {
                recording_key,
                program,
                values: [{ program, value_number: 1, piece: 0, pieces: 1, text }],
              },
            ),
          );
          if (!response.ok) {
            throw new Error(`Seeding ${program} value 1 failed: ${response.status}.`);
          }
        }
        // The attempt row names the store the lines were seeded into (point E, :1950, :923).
        await record_a_marked_attempt_row(env, "10.2-long-value-on-the-page two programs", recording_key);
        create_empty_whiteboard_client_session();
        open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
        await poll_and_apply(recording_key, []);
        asked_for_both = asked_by_the_page();
        await poll_and_apply(recording_key, asked_for_both);
      },
      expect_the_row: async () => {
        for (const program of ["a-", "b-"]) {
          if (!asked_for_both.some((mark) => mark.program === program && mark.value_number === 1)) {
            throw new Error(
              `The page must ask for ${program} value 1; it asked for ${JSON.stringify(asked_for_both)}.`,
            );
          }
        }
        assert_each_programs_value_shows_its_own_text([
          { program: "a-", text: LONG_TEXT_A, text_of_the_other_program: LONG_TEXT_B },
          { program: "b-", text: LONG_TEXT_B, text_of_the_other_program: LONG_TEXT_A },
        ]);
      },
    });
  });

  it("lookalike marks and a long text inside another value", async () => {
    let the_copied_text_that_reads_like_a_mark = "";
    let the_copied_object_that_reads_like_a_mark = "";
    let the_long_text_holding_a_mark = "";
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        // All copied by the product's copy, none written by hand.
        the_copied_text_that_reads_like_a_mark = copy_a_value_for_a_line(THE_MARK_WORDS);
        the_copied_object_that_reads_like_a_mark = copy_a_value_for_a_line({
          $stored_value: 7,
        });
        the_long_text_holding_a_mark = `before ${THE_MARK_WORDS} after ${"filler that makes it longer than two hundred characters. ".repeat(4)}`;
        const kept = keep_a_text_as_a_stored_value(the_long_text_holding_a_mark);
        const recording_key = "lookalike-marks";
        const program = program_prefix_of_this_isolate();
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
                data: {
                  given: `text ${the_copied_text_that_reads_like_a_mark} object ${the_copied_object_that_reads_like_a_mark} long ${kept.mark}`,
                },
              }),
            ],
            {
              recording_key,
              program,
              values: [
                {
                  program,
                  value_number: kept.value_number,
                  piece: 0,
                  pieces: 1,
                  text: the_long_text_holding_a_mark,
                },
              ],
            },
          ),
        );
        if (!response.ok) {
          throw new Error(`Seeding the lookalike marks failed: ${response.status}.`);
        }
        // The attempt row names the store the lines were seeded into (point E, :1950, :923).
        await record_a_marked_attempt_row(env, "10.2-long-value-on-the-page lookalike marks", recording_key);
        create_empty_whiteboard_client_session();
        open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
        await poll_and_apply(recording_key, []);
        await poll_and_apply(recording_key, asked_by_the_page());
      },
      expect_the_row: async () => {
        assert_a_product_text_and_object_that_read_like_a_mark_are_drawn_as_they_are(
          the_copied_text_that_reads_like_a_mark,
          the_copied_object_that_reads_like_a_mark,
        );
        assert_a_long_text_inside_another_value_is_shown_in_its_place(the_long_text_holding_a_mark);
      },
    });
  });

  it("a temporary run: … before the answer, the value asked again at or below N, then the text", async () => {
    let drawn_before_the_answer = { box: "", card: "" };
    let asked_at_or_below_n: AskMark[] = [];
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        const pushed = await push_one_temporary_run(() => {
          run_call_inside_its_frame(
            { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
            0,
            "the_call_given_a_long_text",
            undefined,
            false,
            () => [["flower", LONG_TEXT_A]],
            () => "the answer",
          );
        });
        create_empty_whiteboard_client_session();
        open_tier_2_scratch_watch_as_tab_on_whiteboard_session(pushed.ephemeral_watch_key);
        // First poll: the striped tab draws the lines and remembers the mark; no text held yet.
        await poll_the_scratch_page(pushed.ephemeral_watch_key, []);
        drawn_before_the_answer = { box: every_drawn_box_html(), card: every_drawn_card_words() };
        // Poll again with the line at or below N while the text is still not held.
        await poll_the_scratch_page(pushed.ephemeral_watch_key, [], {
          display_line_number_after_which_to_read: 1000,
        });
        asked_at_or_below_n = asked_by_the_page();
        await poll_the_scratch_page(pushed.ephemeral_watch_key, asked_at_or_below_n);
      },
      expect_the_row: async () => {
        assert_before_the_answer_the_box_and_card_show_only_waiting(drawn_before_the_answer);
        if (asked_at_or_below_n.length === 0) {
          throw new Error(
            "A mark at or below N is asked for: the page draws the mark and asked for nothing.",
          );
        }
        assert_the_mark_itself_is_never_drawn();
        assert_after_the_answer_the_box_and_card_show(LONG_TEXT_A);
      },
    });
  });

  it("a temporary run: a mark the page draws at or below N is asked for, though the page never held it", async () => {
    let asked: AskMark[] = [];
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        const pushed = await push_one_temporary_run(() => {
          run_call_inside_its_frame(
            { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
            0,
            "the_call_given_a_long_text",
            undefined,
            false,
            () => [["flower", LONG_TEXT_A]],
            () => "the answer",
          );
        });
        create_empty_whiteboard_client_session();
        open_tier_2_scratch_watch_as_tab_on_whiteboard_session(pushed.ephemeral_watch_key);
        // The tab's cursor already stands at 1000, while the page holds no line and no piece.
        await poll_the_scratch_page(pushed.ephemeral_watch_key, [], {
          display_line_number_after_which_to_read: 1000,
        });
        asked = asked_by_the_page();
      },
      expect_the_row: async () => {
        if (asked.length === 0) {
          throw new Error(
            "A mark at or below N is asked for: the page draws the mark and asked for nothing.",
          );
        }
      },
    });
  });

  it("a temporary run: two programs with value 1 each, lookalike marks, and a long text inside another value", async () => {
    let asked_for_both: AskMark[] = [];
    let first_program = "";
    let the_copied_text_that_reads_like_a_mark = "";
    let the_copied_object_that_reads_like_a_mark = "";
    let the_long_text_holding_a_mark = "";
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        const pushed = await push_one_temporary_run(() => {
          run_call_inside_its_frame(
            { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
            0,
            "the_call_given_a_long_text",
            undefined,
            false,
            () => [["flower", LONG_TEXT_A]],
            () => "the answer",
          );
        });
        first_program = pushed.envelope.program;
        the_copied_text_that_reads_like_a_mark = copy_a_value_for_a_line(THE_MARK_WORDS);
        the_copied_object_that_reads_like_a_mark = copy_a_value_for_a_line({
          $stored_value: 7,
        });
        the_long_text_holding_a_mark = `before ${THE_MARK_WORDS} after ${"filler that makes it longer than two hundred characters. ".repeat(4)}`;
        const kept = keep_a_text_as_a_stored_value(the_long_text_holding_a_mark);
        // One number names one text in one program (low_level_spec.md:336): the kept long text
        // gets its own number, never the 1 the second program's answer already holds, and the
        // line's mark says that number.
        const number_of_the_long_text = kept.value_number === 1 ? 2 : kept.value_number;
        const mark_of_the_long_text = `{"$stored_value":${number_of_the_long_text}}`;
        // A second program in the same temporary run: its own call id, value 1 with another text,
        // and one line holding the lookalike marks and the kept long text.
        const second_program = "temporary-second-program-";
        const second_delivery: DevLogBatchEnvelope = {
          ...pushed.envelope,
          program: second_program,
          delivery_number: pushed.envelope.delivery_number + 1,
          hangs_under: { call: "0", position: 0 },
          lines: [
            a_line({
              number: 1,
              moment: "function_went_in",
              program: second_program,
              call: "2",
              data: { given: `flower {"$stored_value":1}` },
            }),
            a_line({
              number: 2,
              moment: "function_went_in",
              program: second_program,
              call: "3",
              data: {
                given: `text ${the_copied_text_that_reads_like_a_mark} object ${the_copied_object_that_reads_like_a_mark} long ${mark_of_the_long_text}`,
              },
            }),
          ],
          values: [
            { program: second_program, value_number: 1, piece: 0, pieces: 1, text: LONG_TEXT_B },
            {
              program: second_program,
              value_number: number_of_the_long_text,
              piece: 0,
              pieces: 1,
              text: the_long_text_holding_a_mark,
            },
          ],
        };
        const accepted = await env.DEV_LOG_SERVICE.fetch(
          new Request("https://dev-log-service/", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(second_delivery),
          }),
        );
        if (!accepted.ok) {
          throw new Error(`The second program's delivery was refused: ${accepted.status}.`);
        }
        create_empty_whiteboard_client_session();
        open_tier_2_scratch_watch_as_tab_on_whiteboard_session(pushed.ephemeral_watch_key);
        await poll_the_scratch_page(pushed.ephemeral_watch_key, []);
        asked_for_both = asked_by_the_page();
        await poll_the_scratch_page(pushed.ephemeral_watch_key, asked_for_both);
      },
      expect_the_row: async () => {
        for (const program of [first_program, "temporary-second-program-"]) {
          if (!asked_for_both.some((mark) => mark.program === program && mark.value_number === 1)) {
            throw new Error(
              `The page must ask for ${program} value 1; it asked for ${JSON.stringify(asked_for_both)}.`,
            );
          }
        }
        assert_each_programs_value_shows_its_own_text([
          { program: first_program, text: LONG_TEXT_A, text_of_the_other_program: LONG_TEXT_B },
          {
            program: "temporary-second-program-",
            text: LONG_TEXT_B,
            text_of_the_other_program: LONG_TEXT_A,
          },
        ]);
        assert_a_product_text_and_object_that_read_like_a_mark_are_drawn_as_they_are(
          the_copied_text_that_reads_like_a_mark,
          the_copied_object_that_reads_like_a_mark,
        );
        assert_a_long_text_inside_another_value_is_shown_in_its_place(the_long_text_holding_a_mark);
      },
    });
  });
});
