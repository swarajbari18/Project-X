/**
 * Offline checks on the push of one batch to the dev log service:
 *
 *  - The first try fails by throwing, by answering 500, or by answering 200 without the
 *    logging-accept body: the batch is sent once more, and when the second try is accepted
 *    the push returns true.
 *  - Both tries fail: the push returns false after exactly two tries and never throws, whatever
 *    the failure was.
 *  - An accepted first try is not repeated.
 *
 * Run: npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_dev_log_push_is_tried_once_more_after_any_failure_and_then_gives_up_without_throwing.ts
 */
import { push_dev_log_batch_to_dev_log_service } from "../../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";
import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { expect_that, finish_the_check_and_set_the_exit_code } from "./support_for_offline_checks_that_run_instrumented_samples";

type HowOneTryAnswers = "accept" | "throw" | "answer_500" | "answer_200_without_accept_body" | "throw_durable_object_invalidation";

function an_envelope_with_one_line(): DevLogBatchEnvelope {
  return {
    recording_context_snapshot: {
      which_watched_recording_tier: "tier_2",
      recording_key_for_tier_1: "",
      ephemeral_watch_key_for_tier_2: "ephemeral-key-for-the-push-check",
      thing_name_for_home_row: "push_check",
      attempt_number_for_thing: 0,
      how_this_run_was_started_when_known: "scratch_http_fetch",
    },
    lines: [
      {
        run: "",
        call: "1",
        called_by: "0",
        position: "0",
        part: "Push Check Part",
        where: "1",
        moment: "function_went_in",
        logical_line_id: "line-for-the-push-check",
        fragment_index: 0,
        fragment_count: 1,
        payload: { name: "f" },
      },
    ],
    batch_sequence_in_request: 0,
    ephemeral_watch_key: "ephemeral-key-for-the-push-check",
  };
}

async function push_with_tries_that_answer(tries: HowOneTryAnswers[]): Promise<{ result: boolean | "threw"; tries_made: number; error?: unknown }> {
  let tries_made = 0;
  const env = {
    DEV_LOG_SERVICE: {
      fetch: (async () => {
        const how = tries[Math.min(tries_made, tries.length - 1)]!;
        tries_made += 1;
        if (how === "throw") throw new Error("The dev log service is unreachable (made up for this check).");
        if (how === "throw_durable_object_invalidation") throw new Error("Network connection lost; invalidating this Durable Object (made up for this check).");
        if (how === "answer_500") return new Response("refused", { status: 500 });
        if (how === "answer_200_without_accept_body") return Response.json({ something_else: true });
        return Response.json({ accepted_line_count: 1 });
      }) as typeof fetch,
    },
  };
  try {
    const result = await push_dev_log_batch_to_dev_log_service(env, an_envelope_with_one_line());
    return { result, tries_made };
  } catch (error) {
    return { result: "threw", tries_made, error };
  }
}

async function main() {
  for (const first_failure of ["throw", "answer_500", "answer_200_without_accept_body", "throw_durable_object_invalidation"] as const) {
    const outcome = await push_with_tries_that_answer([first_failure, "accept"]);
    expect_that(
      `First try fails (${first_failure}), second try is accepted: the push returns true after two tries`,
      outcome.result === true && outcome.tries_made === 2,
      `result ${String(outcome.result)} after ${outcome.tries_made} try(ies)${outcome.error ? `; error ${String(outcome.error)}` : ""}`,
    );
    const both_fail = await push_with_tries_that_answer([first_failure, first_failure]);
    expect_that(
      `Both tries fail (${first_failure}): the push returns false after exactly two tries and does not throw`,
      both_fail.result === false && both_fail.tries_made === 2,
      `result ${String(both_fail.result)} after ${both_fail.tries_made} try(ies)${both_fail.error ? `; error ${String(both_fail.error)}` : ""}`,
    );
  }
  const first_try_accepted = await push_with_tries_that_answer(["accept"]);
  expect_that(
    "An accepted first try is not repeated",
    first_try_accepted.result === true && first_try_accepted.tries_made === 1,
    `result ${String(first_try_accepted.result)} after ${first_try_accepted.tries_made} try(ies)`,
  );
  finish_the_check_and_set_the_exit_code();
}

await main();
