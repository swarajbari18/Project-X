/**
 * DL39: a delivery that fails for any reason is tried once more, then dropped. The push never
 * throws, so a logging problem never reaches the product.
 *
 * Run from the repository root:
 *   npx tsx workbench/scripts/laptop_live_check/run_offline_checks_that_a_dev_log_push_is_tried_once_more_after_any_failure_and_then_gives_up_without_throwing.ts
 */
import {
  expect_that,
  finish_the_check_and_set_the_exit_code,
} from "./support_for_offline_checks_that_run_instrumented_samples";
import {
  push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted,
  push_dev_log_batch_to_dev_log_service,
} from "../../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";
import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

function a_whole_delivery(): DevLogBatchEnvelope {
  return {
    wire_version: 2,
    recording: {
      which_watched_recording_tier: "tier_2",
      recording_key_for_tier_1: "",
      ephemeral_watch_key_for_tier_2: "temporary-run-for-the-push-check",
      thing_name_for_home_row: "",
      attempt_number_for_thing: 0,
      how_this_run_was_started_when_known: "scratch_http_fetch",
      trigger_words_for_temporary_run: "POST /offline_check",
    },
    build: "build-for-the-push-check",
    part: "Offline Check",
    program: "push-check-program-",
    places: [],
    hangs_under: { call: "0", position: 0 },
    delivery_number: 0,
    lines: [
      { program: "push-check-program-", number: 1, moment: "function_went_in", place: 0, call: "1", called_by: "0", position: "0", time: 1, data: {} },
    ],
    values: [],
  };
}

function a_service_that_does(
  what: (attempt: number) => "throw" | "refuse_with_500" | "accept",
): { attempts: number; env: { DEV_LOG_SERVICE: { fetch: typeof fetch } } } {
  const service = { attempts: 0 };
  return {
    get attempts() {
      return service.attempts;
    },
    env: {
      DEV_LOG_SERVICE: {
        fetch: (async () => {
          service.attempts += 1;
          const how = what(service.attempts);
          if (how === "throw") {
            throw new Error("The dev log service is unreachable (made up for this check).");
          }
          if (how === "refuse_with_500") {
            return new Response("refused (made up for this check)", { status: 500 });
          }
          return Response.json({ accepted_line_count: 1 });
        }) as typeof fetch,
      },
    },
  };
}

async function main(): Promise<void> {
  const throwing = a_service_that_does(() => "throw");
  let whetherItThrew = false;
  let pushed = false;
  try {
    pushed = await push_dev_log_batch_to_dev_log_service(throwing.env, a_whole_delivery());
  } catch {
    whetherItThrew = true;
  }
  expect_that(
    "A push whose service always throws gives up after two tries and never throws",
    !whetherItThrew && pushed === false && throwing.attempts === 2,
    `threw ${whetherItThrew} pushed ${pushed} attempts ${throwing.attempts}`,
  );

  const refusing = a_service_that_does(() => "refuse_with_500");
  const refused = await push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted(
    refusing.env,
    a_whole_delivery(),
  );
  expect_that(
    "A push whose service refuses twice is dropped after two tries, with no accepted lines",
    refused.accepted_every_delivery === false &&
      refused.lines_that_were_accepted.length === 0 &&
      refusing.attempts === 2,
    `accepted every ${refused.accepted_every_delivery} lines ${refused.lines_that_were_accepted.length} attempts ${refusing.attempts}`,
  );

  const accepting = a_service_that_does(() => "accept");
  const accepted = await push_dev_log_batch_to_dev_log_service(accepting.env, a_whole_delivery());
  expect_that(
    "An accepted first try is not repeated",
    accepted && accepting.attempts === 1,
    `accepted ${accepted} attempts ${accepting.attempts}`,
  );

  finish_the_check_and_set_the_exit_code();
}

await main();
