import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import {
  watch_one_fetch_handler,
  type RecordingSettingsInTheCopy,
} from "../../dev_log_machinery/dev_log_runtime/watch_a_program_entry";
import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { switch_the_poll_fault_for_one_gate_row } from "../../workbench_program/assemble_poll_tick_response_for_browser";
import { switch_the_dedupe_fault_for_one_gate_row } from "../../workbench_program/dedupe_watch_line_fragments_after_display_shift";
import { build_home_bar_run_and_compare_screen_payloads } from "../../workbench_program/build_home_bar_run_and_compare_screen_payloads";
import { run_strip_html } from "../../whiteboard/render_run_strip_from_tick_payload";
import { top_bar_html } from "../../whiteboard/render_top_bar_from_tick_payload";
import {
  add_striped_tab_for_new_temporary_run_without_switching_screen,
  create_empty_whiteboard_client_session,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import {
  assert_no_line_was_resent,
  assert_only_the_open_calls_lines,
  highest_number_held,
  inside_numbers_of,
  one_open_tab,
  poll_the_workbench_program,
  seed_a_run_with_two_calls,
} from "./poll_boxes_and_trigger";
import { count_the_broken_version_failed_only_by_the_rows_own_words } from "./count_the_broken_version_failed_only_by_the_rows_own_words";

const SETTINGS_FOR_THIS_ROW: RecordingSettingsInTheCopy = {
  whether_all_moment_kinds_are_recorded: true,
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  known_secret_field_names_for_redaction: ["token"],
  names_that_are_not_secrets: [],
  paths_never_watched: [],
};

/**
 * Runs one assertion, then the same assertion on the product switched into its fault: it must
 * fail by the row's own words. Any other error is thrown again raw, never counted as proof.
 */
async function assert_it_holds_and_its_fault_fails(
  holds: () => Promise<void> | void,
  switchTheFault: () => void,
  switchTheFaultOff: () => void,
  words: string,
  first_words_of_the_rows_own_failures: readonly string[],
): Promise<void> {
  await holds();
  let theFaultyVersionFailed = false;
  switchTheFault();
  try {
    await holds();
  } catch (error) {
    count_the_broken_version_failed_only_by_the_rows_own_words(error, first_words_of_the_rows_own_failures);
    theFaultyVersionFailed = true;
  } finally {
    switchTheFaultOff();
  }
  if (!theFaultyVersionFailed) {
    throw new Error(`${words}: the broken version passed, so the check proves nothing.`);
  }
}

describe("the poll's boxes, inside reads and trigger words", () => {
  it("10.2-day: a poll without the laptop time zone is refused with 400 and no day is drawn", async () => {
    // The broken version: the product with the old fallback switched on answers with a day.
    await assert_it_holds_and_its_fault_fails(
      async () => {
        const answer = await poll_the_workbench_program(env, {}, { leave_out_time_zone: true });
        if (answer.status !== 400) {
          throw new Error(`A poll without laptop_time_zone_for_civil_day must be 400; got ${answer.status}.`);
        }
      },
      () => switch_the_poll_fault_for_one_gate_row("answer_without_the_laptop_time_zone"),
      () => switch_the_poll_fault_for_one_gate_row("none"),
      "A poll without the laptop time zone is refused",
      ["A poll without laptop_time_zone_for_civil_day must be 400"],
    );
  });

  it("10.2-boxes-only: the answer carries the open call's lines, not every line inside every call", async () => {
    const recordingKey = "boxes-row";
    await seed_a_run_with_two_calls(env.RUN_STORE.get(env.RUN_STORE.idFromName(recordingKey)));
    const wholeRun = await poll_the_workbench_program(env, {
      open_watch_tabs: [one_open_tab(recordingKey)],
    });
    const slice = wholeRun.answer?.run_map_layout_slice;
    if (!slice || slice.layout.boxes.length === 0) {
      throw new Error("One poll answer must carry the boxes of the run.");
    }
    if (slice.lines_inside_the_call_whose_inside_is_open !== undefined) {
      throw new Error("No line of the inside may be sent while no call is opened.");
    }
    const opened = () =>
      poll_the_workbench_program(env, {
        open_watch_tabs: [
          one_open_tab(recordingKey, {
            call_id_whose_inside_is_open: "2",
            highest_display_line_number_page_holds_inside_the_open_call: 0,
          }),
        ],
      });
    await assert_it_holds_and_its_fault_fails(
      async () => assert_only_the_open_calls_lines(inside_numbers_of((await opened()).answer)),
      () => switch_the_poll_fault_for_one_gate_row("send_the_whole_run_as_the_inside"),
      () => switch_the_poll_fault_for_one_gate_row("none"),
      "The poll carries only the open call's lines",
      ["The inside of call 2 is exactly lines 2, 3 and 4"],
    );
  });

  it("10.2-inside-not-resent: the second poll holds no line the first already sent", async () => {
    const recordingKey = "inside-row";
    await seed_a_run_with_two_calls(env.RUN_STORE.get(env.RUN_STORE.idFromName(recordingKey)));
    const firstNumbers = inside_numbers_of(
      (await poll_the_workbench_program(env, {
        open_watch_tabs: [
          one_open_tab(recordingKey, {
            call_id_whose_inside_is_open: "2",
            highest_display_line_number_page_holds_inside_the_open_call: 0,
          }),
        ],
      })).answer,
    );
    if (firstNumbers.length === 0) {
      throw new Error("The first inside poll must carry lines.");
    }
    const secondPollWith = () =>
      poll_the_workbench_program(env, {
        open_watch_tabs: [
          one_open_tab(recordingKey, {
            call_id_whose_inside_is_open: "2",
            highest_display_line_number_page_holds_inside_the_open_call: highest_number_held(firstNumbers),
          }),
        ],
      });
    await assert_it_holds_and_its_fault_fails(
      async () => assert_no_line_was_resent(firstNumbers, inside_numbers_of((await secondPollWith()).answer)),
      () => switch_the_poll_fault_for_one_gate_row("resend_the_inside_whole"),
      () => switch_the_poll_fault_for_one_gate_row("none"),
      "The inside is not re-sent whole on every tick",
      ["The inside of a call must not be re-sent whole"],
    );
  });

  it("10.2-dedupe-after-a-display-shift: a line the page already holds is not drawn twice", async () => {
    const recordingKey = "dedupe-row";
    await seed_a_run_with_two_calls(env.RUN_STORE.get(env.RUN_STORE.idFromName(recordingKey)));
    const known = { program: "gate-program-", number: 1 };
    const pollWith = () =>
      poll_the_workbench_program(env, {
        open_watch_tabs: [one_open_tab(recordingKey, { client_known_line_identities: [known] })],
      });
    await assert_it_holds_and_its_fault_fails(
      async () => {
        const answer = await pollWith();
        const numbers = (
          answer.answer?.per_tab_new_watch_lines?.[recordingKey]?.new_dev_log_lines ?? []
        ).map((line) => Number(line.number));
        if (numbers.length === 0) {
          throw new Error("The poll must carry the lines the page does not hold.");
        }
        if (numbers.includes(known.number)) {
          throw new Error(`The poll sent line ${known.number} again although the page holds it.`);
        }
      },
      () => switch_the_dedupe_fault_for_one_gate_row("keep_the_line_the_page_already_holds"),
      () => switch_the_dedupe_fault_for_one_gate_row("none"),
      "A line the page already holds is not sent again",
      ["The poll must carry the lines the page does not hold", "The poll sent line"],
    );
  });

  it("10.2-trigger: the drawn tab and strip show the method and path of the request that opened the run", async () => {
    let captured: DevLogBatchEnvelope | undefined;
    const service_env = {
      DEV_LOG_SERVICE: {
        fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
          const request = input instanceof Request ? input : new Request(String(input), init);
          const envelope = (await request.json()) as DevLogBatchEnvelope;
          captured = envelope;
          return Response.json({
            accepted_line_count: envelope.lines.length,
            which_watched_recording_tier: "tier_2",
            ephemeral_watch_key: envelope.recording.ephemeral_watch_key_for_tier_2,
          });
        },
      },
      whether_scratch_watches_are_allowed: true,
    };
    const run_the_locked_curl = async (options: { whether_to_keep_the_trigger_words?: boolean }) => {
      captured = undefined;
      const handler = watch_one_fetch_handler(
        async () => {
          run_call_inside_its_frame(
            { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
            0,
            "handle_the_write",
            undefined,
            false,
            () => [],
            () => undefined,
          );
          return new Response("ok");
        },
        SETTINGS_FOR_THIS_ROW,
        options,
      );
      const pending: Array<Promise<unknown>> = [];
      await handler(
        new Request("http://bench.test/situation/accept_write", { method: "POST" }),
        service_env as never,
        { waitUntil: (promise: Promise<unknown>) => pending.push(promise) } as never,
      );
      await Promise.all(pending);
      if (!captured) {
        throw new Error("The delivery of the locked curl was never sent.");
      }
      return captured;
    };
    const drawn_words = (delivery: DevLogBatchEnvelope) => {
      const key = delivery.recording.ephemeral_watch_key_for_tier_2;
      create_empty_whiteboard_client_session();
      add_striped_tab_for_new_temporary_run_without_switching_screen(key);
      const payloads = build_home_bar_run_and_compare_screen_payloads({
        which_screen_is_visible: "run_tab",
        whether_home_rows_are_frozen: false,
        whether_simulation_controls_visible: false,
        now_ms: 1,
        lines_by_recording_key: { [key]: [] },
        all_attempts: [],
        opened_tabs: [
          {
            which_watched_recording_tier: "tier_2",
            tab_key: key,
            scratch_trigger_words: delivery.recording.trigger_words_for_temporary_run || null,
          },
        ],
        running_attempts: [],
        active_run: {
          recording_key: key,
          which_watched_recording_tier: "tier_2",
          lines: [],
          trigger_words_for_temporary_run: delivery.recording.trigger_words_for_temporary_run,
        },
      });
      return {
        strip: payloads.run_strip_screen_slice ? run_strip_html(payloads.run_strip_screen_slice, "") : "",
        tab: top_bar_html(payloads.bar_screen_slice),
      };
    };
    const assert_both_show_the_locked_curl = (delivery: DevLogBatchEnvelope): void => {
      const words = drawn_words(delivery);
      for (const [where, html] of [["strip", words.strip], ["tab", words.tab]] as const) {
        if (!html.includes('<span class="mono">POST /situation/accept_write</span>')) {
          throw new Error(`The drawn ${where} must show POST /situation/accept_write in fixed-width type; got ${html.slice(0, 300)}.`);
        }
      }
    };
    assert_both_show_the_locked_curl(await run_the_locked_curl({}));
    // The broken version: the entry wrap does not keep the trigger words, so the drawn words
    // are "unknown trigger".
    let theBrokenVersionFailed = false;
    try {
      assert_both_show_the_locked_curl(await run_the_locked_curl({ whether_to_keep_the_trigger_words: false }));
    } catch (error) {
      count_the_broken_version_failed_only_by_the_rows_own_words(error, [
        "The drawn strip must show",
        "The drawn tab must show",
      ]);
      theBrokenVersionFailed = true;
    }
    if (!theBrokenVersionFailed) {
      throw new Error("The broken version without trigger words passed, so the check proves nothing.");
    }
  });
});
