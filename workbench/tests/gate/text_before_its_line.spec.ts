import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { assert_no_line_arrives_before_its_text } from "./text_before_its_line";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * 10.2-text-before-its-line: two pushes overlap (the program starts its second push while the
 * service has not yet answered a delivery of the first), each with many lines holding long
 * texts, so one push makes several deliveries. The requests are read in the order the service
 * received them: no line arrives before the last piece of its text (DL36).
 */
const CALLS_PER_PUSH = 30;
const TEXT_BYTES_PER_CALL = 80 * 1024;

const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

function a_long_text_of_call(call: number): string {
  return `call ${call}: ${"a long text that is kept apart from its line. ".repeat(TEXT_BYTES_PER_CALL / 47)}`;
}

describe("10.2-text-before-its-line", () => {
  it("no line arrives before the last piece of its text, across two overlapping pushes", async () => {
    const requests_in_order: DevLogBatchEnvelope[] = [];
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        let first_answer_was_held_when_the_second_push_started = false;
        let release_the_first_answer: () => void = () => {};
        let posts = 0;
        const capturing_env = {
          ...env,
          DEV_LOG_SERVICE: {
            fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
              const request = input instanceof Request ? input : new Request(String(input), init);
              if (request.method === "POST") {
                requests_in_order.push((await request.clone().json()) as DevLogBatchEnvelope);
                posts += 1;
                if (posts === 1) {
                  // The service does not answer the first delivery until the second push has
                  // started; the second push then begins while this one is unanswered.
                  await new Promise<void>((resolve) => {
                    release_the_first_answer = resolve;
                  });
                  first_answer_was_held_when_the_second_push_started = posts >= 2;
                } else if (posts === 2) {
                  release_the_first_answer();
                }
              }
              return env.DEV_LOG_SERVICE.fetch(request);
            },
          },
        };
        const record_many_calls = async (thing_name: string): Promise<void> => {
          await begin_tier_1_watched_recording_for_thing(
            capturing_env as never,
            { thing_name, how_started: "gate" },
            async () => {
              try {
                for (let call = 1; call <= CALLS_PER_PUSH; call += 1) {
                  run_call_inside_its_frame(
                    { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
                    0,
                    `the_call_${call}`,
                    undefined,
                    false,
                    () => [["flower", a_long_text_of_call(call)]],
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
        };
        await Promise.all([
          record_many_calls("10.2-text-before-its-line a"),
          record_many_calls("10.2-text-before-its-line b"),
        ]);
        if (!first_answer_was_held_when_the_second_push_started) {
          throw new Error("The two pushes did not overlap: the second push did not start while the first was unanswered.");
        }
        if (requests_in_order.length < 3) {
          throw new Error(`Several deliveries were needed; the service got ${requests_in_order.length} request(s).`);
        }
      },
      expect_the_row: async () => {
        assert_no_line_arrives_before_its_text(requests_in_order);
      },
    });
  });
});
