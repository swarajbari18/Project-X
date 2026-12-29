import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { dedupe_watch_line_fragments_after_display_shift } from "../../../workbench_program/dedupe_watch_line_fragments_after_display_shift";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "../one_broken_version_in_memory";

/**
 * The fixture row that proves GT3's one-broken-version helper under the Workers test pool.
 * Its own check runner (`scripts/run_gate_broken_version_helper_checks.ts`) starts it once per
 * case, each with a different broken version in the environment. The case decides what the
 * row does; the broken version in memory decides whether it is the healthy or the broken run.
 */
const bindings = env as unknown as Record<string, string | undefined>;
const which_case =
  bindings.WB_BROKEN_VERSION_HELPER_CHECK_CASE ||
  "the_row_passes_without_the_broken_version";
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

const recording_key = "helper-check-run-store";
const program = "helper-check-program-";
const value_number = 7;
const whole_text = "the whole text of a stored value, joined from its pieces";

async function seed_and_read_the_stored_value(): Promise<string[]> {
  const stub = env.RUN_STORE.get(env.RUN_STORE.idFromName(recording_key));
  const append = await stub.fetch("https://run-store/append", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      recording_key,
      program,
      part: "Gate",
      build: "helper-check-build",
      places: [],
      hangs_under: { call: "0", position: 0 },
      lines: [
        {
          program,
          number: 1,
          moment: "function_went_in",
          place: 0,
          call: "1",
          called_by: "0",
          position: "0",
          time: 1,
          data: { given: `{"$stored_value":${value_number}}` },
        },
      ],
      values: [
        {
          program,
          value_number,
          piece: 0,
          pieces: 1,
          text: whole_text,
        },
      ],
    }),
  });
  if (!append.ok) {
    throw new Error(`Seeding the stored value in the run store failed: ${append.status}`);
  }
  const read = await stub.fetch("https://run-store/read_after_display_number", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      display_number_n: 0,
      value_numbers_the_page_does_not_hold: [{ program, value_number }],
    }),
  });
  if (!read.ok) {
    throw new Error(`Reading the stored value from the run store failed: ${read.status}`);
  }
  const body = (await read.json()) as {
    values: Array<{ program: string; value_number: number; piece: number; pieces: number; text: string }>;
  };
  return (body.values ?? [])
    .filter((value) => value.program === program && value.value_number === value_number)
    .sort((left, right) => left.piece - right.piece)
    .map((value) => value.text);
}

describe("one broken version in memory, under the Workers test pool", () => {
  // The time-limit case must outlive Vitest's own timeout: the run's limit is what stops it.
  it(which_case, async () => {
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        if (which_case === "a_run_stopped_by_its_time_limit") {
          // Keeps the test alive past Vitest's own 5 s timeout, so the run's own limit stops it.
          setInterval(() => {}, 1000);
          await new Promise(() => {});
        }
        if (which_case === "a_type_error_in_preparation") {
          throw new TypeError("the preparation read a field of nothing");
        }
        if (which_case === "a_failed_preparation") {
          throw new Error("the preparation could not open its store");
        }
        if (which_case === "a_preparation_failure_after_the_replaced_code_ran") {
          dedupe_watch_line_fragments_after_display_shift([{ program: "p-", number: 1 }], []);
          throw new TypeError("the preparation failed after the replaced code ran");
        }
      },
      expect_the_row: async () => {
        if (which_case === "a_type_error_inside_the_expectation") {
          dedupe_watch_line_fragments_after_display_shift([{ program: "p-", number: 1 }], []);
          throw new TypeError("the expectation read a field of nothing");
        }
        if (which_case === "the_code_inside_a_durable_object_ran_with_its_broken_version") {
          const pieces = await seed_and_read_the_stored_value();
          if (pieces.join("") !== whole_text) {
            throw new Error(
              `The run store must answer the pieces of the value the page asked for; got ${JSON.stringify(pieces)}.`,
            );
          }
          return;
        }
        if (
          which_case === "the_replaced_code_never_ran" ||
          which_case === "the_named_file_was_never_loaded"
        ) {
          return;
        }
        const kept = dedupe_watch_line_fragments_after_display_shift(
          [{ program: "p-", number: 1 }],
          [{ program: "p-", number: 1 }],
        );
        if (kept.length !== 0) {
          throw new Error(
            `A line the page already holds must be dropped; got ${JSON.stringify(kept)}.`,
          );
        }
      },
    });
  }, 120_000);
});
