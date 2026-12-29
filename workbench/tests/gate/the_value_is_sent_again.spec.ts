import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { flush_dev_log_batch_to_service } from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { program_prefix_of_this_isolate } from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { stored_value_text_held_by_the_page } from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import {
  every_drawn_box_html,
  every_drawn_card_words,
} from "./long_value_on_the_page";
import {
  a_dev_log_service_that_fails_these_deliveries_twice,
  open_the_run_tab_on_the_page,
  poll_and_draw_the_run_page,
  the_value_numbers_the_page_does_not_hold,
  type GateEnvForMissingLines,
  type OneAttemptTheServiceSaw,
} from "./missing_lines_and_the_value_again";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * T10 (:1407), DL36 (:276) and DL39 (:279): "The delivery that carries value 7 is dropped; a
 * later line uses the same value | Read the later delivery and the page | Value 7 is sent again
 * and shown | Yes | The line points to nothing".
 *
 * A real watched recording keeps six distinct long texts first (values 1 to 6, all delivered),
 * so the shared text that follows is value 7. Its delivery is failed twice and given up; then a
 * later call uses the same text. DL36: "A line that holds a stored value's mark is sent only
 * after every delivery that carries that value's text is settled: stored, or given up after its
 * second try." A text whose delivery was given up is not sent, so the later push carries it
 * again, and the page can draw the mark as the whole text.
 */
const gate_env = env as unknown as GateEnvForMissingLines;

const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

/** The text value 7 holds: over two hundred characters, so the copy keeps it apart from its line. */
const SHARED_TEXT =
  "the text of value 7, kept once per program and sent again when its delivery was given up. " +
  "it is longer than two hundred characters on purpose, so the copy keeps it apart from its line. " +
  "every piece of it is different from the next, so a missing piece shows when the pieces are joined.";

/** One call that copies a text into its `given`, as marked code does. */
function call_given_a_text(function_name: string, text: string): void {
  run_call_inside_its_frame(
    { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
    0,
    function_name,
    undefined,
    false,
    () => [["flower", text]],
    () => "the answer",
  );
}

describe("T10: a dropped value is sent again by the later line that uses it, and the page shows it", () => {
  it("value 7's delivery is dropped, the later delivery carries value 7 again, and the page draws the whole text", async () => {
    let recording_key = "";
    let times_value_seven_failed = 0;
    let text_sent_again = "";
    let whether_the_later_delivery_came_after_the_drop = false;
    let held_text: string | undefined;
    let page_words = "";
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        const failing = a_dev_log_service_that_fails_these_deliveries_twice(
          gate_env.DEV_LOG_SERVICE,
          (delivery) => (delivery.values ?? []).some((piece) => Number(piece.value_number) === 7),
        );
        const recording_env = { ...gate_env, DEV_LOG_SERVICE: failing.binding };
        await begin_tier_1_watched_recording_for_thing(
          recording_env as never,
          { thing_name: "T10-the-dropped-value", how_started: "gate" },
          async (ceremony) => {
            recording_key = ceremony.recording_key;
            try {
              // Six distinct long texts first: they are values 1 to 6, and all are delivered.
              for (let filler = 1; filler <= 6; filler += 1) {
                call_given_a_text(
                  `the_filler_${filler}`,
                  `the filler text number ${filler} of this run: ${"f".repeat(220)}`,
                );
              }
              await flush_dev_log_batch_to_service(recording_env as never);
              // The shared text is value 7; this flush carries it, and the service fails it twice.
              call_given_a_text("the_call_that_holds_value_7", SHARED_TEXT);
              await flush_dev_log_batch_to_service(recording_env as never);
              // A later line uses the same value: because it was never sent, it travels again.
              call_given_a_text("the_later_call", SHARED_TEXT);
              await flush_dev_log_batch_to_service(recording_env as never);
            } finally {
              await end_tier_1_watched_recording_with_outcome(recording_env as never, {
                outcome: "finished",
              });
            }
          },
        );

        const with_their_index = failing.attempts.map((attempt, index) => ({ attempt, index }));
        const carrying_value_seven = with_their_index.filter(({ attempt }) =>
          attempt.value_numbers.includes(7),
        );
        const failed = carrying_value_seven.filter(
          ({ attempt }) => !attempt.whether_accepted,
        );
        times_value_seven_failed = failed.length;
        const index_of_the_last_failure = failed[failed.length - 1]?.index ?? -1;
        const sent_again = carrying_value_seven.find(
          ({ attempt, index }) => attempt.whether_accepted && index > index_of_the_last_failure,
        );
        whether_the_later_delivery_came_after_the_drop = sent_again !== undefined;
        if (sent_again) {
          text_sent_again = pieces_of_one_value_joined(sent_again.attempt, 7);
        }

        open_the_run_tab_on_the_page(recording_key);
        await poll_and_draw_the_run_page(gate_env, recording_key);
        const asked = the_value_numbers_the_page_does_not_hold();
        page_words = (await poll_and_draw_the_run_page(gate_env, recording_key, asked)).page_words;
        held_text = stored_value_text_held_by_the_page(program_prefix_of_this_isolate(), 7);
      },
      expect_the_row: async () => {
        if (times_value_seven_failed !== 2) {
          throw new Error(
            `The later delivery: the delivery that carries value 7 must be failed twice and then dropped (DL39); it was failed ${times_value_seven_failed} time(s).`,
          );
        }
        if (!whether_the_later_delivery_came_after_the_drop) {
          throw new Error(
            `The later delivery: after value 7's delivery was given up, a later line uses value 7, so the product must send value 7's text again (DL36); no later delivery carried value 7.`,
          );
        }
        if (text_sent_again !== SHARED_TEXT) {
          throw new Error(
            `The later delivery: it must carry the whole text of value 7 again; it carried ${JSON.stringify(text_sent_again.slice(0, 120))}.`,
          );
        }
        if (held_text !== SHARED_TEXT) {
          throw new Error(
            `The page: it must hold the whole text of the mark; it holds ${JSON.stringify((held_text ?? "").slice(0, 120))}.`,
          );
        }
        const card = every_drawn_card_words();
        if (!card.includes(SHARED_TEXT)) {
          throw new Error(
            `The page: the card must show the whole text of the mark; it shows ${JSON.stringify(card.slice(0, 200))}.`,
          );
        }
        const box = every_drawn_box_html();
        if (!box.includes(SHARED_TEXT.slice(0, 40))) {
          throw new Error(
            `The page: the box must show the start of the text; it shows ${JSON.stringify(box.slice(0, 200))}.`,
          );
        }
        if (!page_words.includes(SHARED_TEXT.slice(0, 40))) {
          throw new Error(
            `The page: the drawn page must hold the text the mark names; its words are ${JSON.stringify(page_words.slice(0, 200))}.`,
          );
        }
      },
    });
  });
});

/** One value's pieces in one delivery, joined in piece order. */
function pieces_of_one_value_joined(attempt: OneAttemptTheServiceSaw, value_number: number): string {
  return attempt.pieces_of_each_value
    .filter((piece) => piece.value_number === value_number)
    .sort((left, right) => left.piece - right.piece)
    .map((piece) => piece.text)
    .join("");
}
