import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { flush_dev_log_batch_to_service } from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import {
  a_dev_log_service_that_fails_these_deliveries_twice,
  assert_the_page_names_exactly_the_missing_lines,
  deliveries_in_order,
  open_the_run_tab_on_the_page,
  poll_and_draw_the_run_page,
  the_gaps_in_stored_lines,
  type GateEnvForMissingLines,
  type OneDeliveryInOrder,
} from "./missing_lines_and_the_value_again";
import { read_run_store_lines } from "./story_on_home_rows";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * T9 (:1406), DL39 (:279): "The service fails twice for delivery 2 of 3 | Read stored rows and
 * the page words | Deliveries 1 and 3 stored; the page names the exact number missing | Yes |
 * Dropped silently".
 *
 * A real watched recording makes three calls, each flushed on its own, so the run is sent as
 * three deliveries of lines. The second delivery is failed twice by the service and so given up;
 * the third is still sent (DL39). The row then reads the run store's rows and the page's words,
 * and the number the page must say is counted from the stored rows' own numbers, never from what
 * the code prints.
 */
const gate_env = env as unknown as GateEnvForMissingLines;

const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

describe("T9: a delivery that fails twice is dropped, the next is still sent, and the page names the exact number missing", () => {
  it("deliveries 1 and 3 are stored, and the page says N lines of this run were not saved with N the gaps", async () => {
    let recording_key = "";
    let deliveries: OneDeliveryInOrder[] = [];
    let stored_line_numbers: number[] = [];
    let page_words = "";
    let gaps = -1;
    let per_program: string[] = [];
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        // The second call's lines are 3 and 4: the first call makes 1 and 2.
        const failing = a_dev_log_service_that_fails_these_deliveries_twice(
          gate_env.DEV_LOG_SERVICE,
          (delivery) => (delivery.lines ?? []).some((line) => Number(line.number) === 3),
        );
        const recording_env = { ...gate_env, DEV_LOG_SERVICE: failing.binding };
        await begin_tier_1_watched_recording_for_thing(
          recording_env as never,
          { thing_name: "T9-the-dropped-delivery", how_started: "gate" },
          async (ceremony) => {
            recording_key = ceremony.recording_key;
            try {
              for (let which = 1; which <= 3; which += 1) {
                run_call_inside_its_frame(
                  { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
                  0,
                  `the_call_${which}`,
                  undefined,
                  false,
                  () => [["flower", `the line of call ${which}`]],
                  () => "the answer",
                );
                await flush_dev_log_batch_to_service(recording_env as never);
              }
            } finally {
              await end_tier_1_watched_recording_with_outcome(recording_env as never, {
                outcome: "finished",
              });
            }
          },
        );
        deliveries = deliveries_in_order(failing.attempts);
        const stored = await read_run_store_lines(gate_env, recording_key);
        stored_line_numbers = stored
          .map((line) => Number(line.number))
          .filter((number) => Number.isFinite(number))
          .sort((left, right) => left - right);
        const counted = the_gaps_in_stored_lines(stored);
        gaps = counted.gaps;
        per_program = counted.per_program;
        open_the_run_tab_on_the_page(recording_key);
        page_words = (await poll_and_draw_the_run_page(gate_env, recording_key)).page_words;
      },
      expect_the_row: async () => {
        const line_deliveries = deliveries.filter(
          (delivery) => !delivery.moments.includes("run ended"),
        );
        const ending_deliveries = deliveries.filter((delivery) =>
          delivery.moments.includes("run ended"),
        );
        if (line_deliveries.length !== 3) {
          throw new Error(
            `The stored rows: the run's lines must be sent as three deliveries, so delivery 2 of 3 can be failed; the service saw ${line_deliveries.length}: ${JSON.stringify(line_deliveries)}.`,
          );
        }
        const [first, second, third] = line_deliveries as [
          OneDeliveryInOrder,
          OneDeliveryInOrder,
          OneDeliveryInOrder,
        ];
        if (second.attempts !== 2 || second.whether_accepted) {
          throw new Error(
            `The stored rows: delivery 2 of 3 must fail twice and then be dropped; it was tried ${second.attempts} time(s) and ${second.whether_accepted ? "accepted" : "never accepted"}.`,
          );
        }
        if (!first.whether_accepted || !third.whether_accepted) {
          throw new Error(
            `The stored rows: deliveries 1 and 3 must still be sent after delivery 2 was given up (DL39); delivery 1 accepted: ${first.whether_accepted}; delivery 3 accepted: ${third.whether_accepted}.`,
          );
        }
        if (ending_deliveries.length !== 1 || !ending_deliveries[0]!.whether_accepted) {
          throw new Error(
            `The stored rows: the ending must still be sent after delivery 2 was given up (DL39); the ending deliveries are ${JSON.stringify(ending_deliveries)}.`,
          );
        }
        const must_be_stored = [
          ...first.line_numbers,
          ...third.line_numbers,
          ...ending_deliveries[0]!.line_numbers,
        ].sort((left, right) => left - right);
        if (stored_line_numbers.join(",") !== must_be_stored.join(",")) {
          throw new Error(
            `The stored rows: the lines of deliveries 1 and 3 (${must_be_stored.join(",")}) must be stored and delivery 2's (${second.line_numbers.join(",")}) must not; the run store holds ${stored_line_numbers.join(",") || "none"}.`,
          );
        }
        if (gaps <= 0) {
          throw new Error(
            `The stored rows: a dropped delivery leaves a gap in the program's numbers, so the count must be above 0; it is ${gaps} (${per_program.join("; ") || "no lines"}).`,
          );
        }
        assert_the_page_names_exactly_the_missing_lines(page_words, gaps);
      },
    });
  });
});
