import { a_delivery } from "./harness_for_run_store_rows";
import { a_line } from "./harness_for_run_store_rows";
import { push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted } from "../../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";
import { run_an_outside_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { run_with_dev_log_batch_buffer } from "../../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { with_call_tree_for_recording_scope } from "../../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { mint_time_ordered_unique_string } from "../../dev_log_machinery/dev_log_runtime/mint_time_ordered_unique_string";
import { WatchedRecordingContext, run_inside_watched_recording_context } from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

export const RECORDING_DOOR_HEADER = "x-workbench-recording-door";

export function a_whole_delivery(): DevLogBatchEnvelope {
  const base = a_delivery([a_line({ number: 1, moment: "function_went_in", call: "1", position: "0" })]);
  return {
    wire_version: 2,
    recording: {
      which_watched_recording_tier: "tier_2",
      recording_key_for_tier_1: "",
      ephemeral_watch_key_for_tier_2: "temporary-run-for-the-door-row",
      thing_name_for_home_row: "",
      attempt_number_for_thing: 0,
      how_this_run_was_started_when_known: "scratch_http_fetch",
      trigger_words_for_temporary_run: "POST /situation/accept_write",
    },
    build: "gate-build",
    part: base.part,
    program: base.program,
    places: [],
    hangs_under: base.hangs_under,
    delivery_number: 0,
    lines: base.lines,
    values: [],
  };
}

/** Runs one outside call to a binding-like receiver and hands back the request it received. */
export function call_a_binding_like_receiver_with_a_forged_door_header(
  options: { open_a_recording?: boolean } = {},
): Request {
  let received: Request | undefined;
  const receiver = {
    fetch: async (request: Request) => {
      received = request;
      return new Response("ok");
    },
  };
  const forgedArguments: unknown[] = [
    new Request("https://binding.test/inside", {
      headers: { [RECORDING_DOOR_HEADER]: "forged" },
    }),
  ];
  if (options.open_a_recording === false) {
    // No recording: nothing writes the real door value, so a forged one is either removed or kept.
    run_an_outside_call_inside_its_frame(0, "binding.fetch", receiver, forgedArguments, () =>
      receiver.fetch(forgedArguments[0] as Request),
    );
  } else {
    const context = WatchedRecordingContext.create({
      which_watched_recording_tier: "tier_2",
      recording_key_for_tier_1: "",
      ephemeral_watch_key_for_tier_2: mint_time_ordered_unique_string(),
      thing_name_for_home_row: "",
      attempt_number_for_thing: 0,
      how_this_run_was_started_when_known: "scratch_http_fetch",
      trigger_words_for_temporary_run: "POST /situation/accept_write",
    });
    run_with_dev_log_batch_buffer(() =>
      with_call_tree_for_recording_scope(() =>
        run_inside_watched_recording_context(context, () => {
          run_an_outside_call_inside_its_frame(0, "binding.fetch", receiver, forgedArguments, () =>
            receiver.fetch(forgedArguments[0] as Request),
          );
        }),
      ),
    );
  }
  if (!received) {
    throw new Error("The receiver was never called.");
  }
  return received;
}

/**
 * A batch the product really sends as two deliveries: each line carries a text over 1 MiB, so one
 * delivery (at most 2 MiB, DL15) holds one of them, and the second line opens the next delivery.
 */
export function a_batch_of_two_deliveries(): DevLogBatchEnvelope {
  const base = a_whole_delivery();
  const over_a_megabyte_of_text = "x".repeat(1_100_000);
  return {
    ...base,
    lines: [
      a_line({
        number: 1,
        moment: "function_went_in",
        data: { name: "first_delivery_function", given: over_a_megabyte_of_text },
      }),
      a_line({
        number: 2,
        moment: "function_went_in",
        data: { name: "second_delivery_function", given: over_a_megabyte_of_text },
      }),
    ],
  };
}

export type OneRequestTheServiceReceived = {
  /** The delivery's own number, read from the body of the request. */
  delivery_number: number;
  /** The line numbers the delivery carried, in order. */
  line_numbers: number[];
  /** Whether the service answered this request by accepting it. */
  whether_accepted: boolean;
};

export type RetryRun = {
  /** Every request the service received, in the order it received them. */
  requests: OneRequestTheServiceReceived[];
  /** The line numbers the push reports as accepted. */
  accepted_line_numbers: number[];
  /** The line numbers the push reports as given up. */
  given_up_line_numbers: number[];
};

/** The requests in words: one per request, with its delivery, its lines and its answer. */
export function words_of_the_requests(run: RetryRun): string {
  return run.requests
    .map(
      (request) =>
        `delivery ${request.delivery_number} [${request.line_numbers.join(", ")}] ${
          request.whether_accepted ? "accepted" : "failed"
        }`,
    )
    .join("; ");
}

/**
 * Pushes the two-delivery batch to a service that fails the first two requests it receives and
 * accepts every request after them. With one retry per delivery, the first delivery is sent
 * twice and given up, and the second delivery is sent once and accepted.
 */
export async function push_a_two_delivery_batch_with_a_service_that_fails_twice(
  options: { most_tries_per_delivery?: number } = {},
): Promise<RetryRun> {
  const requests: OneRequestTheServiceReceived[] = [];
  const env = {
    DEV_LOG_SERVICE: {
      fetch: (async (request: Request) => {
        const delivery = (await request.json()) as DevLogBatchEnvelope;
        const whether_accepted = requests.length >= 2;
        requests.push({
          delivery_number: delivery.delivery_number,
          line_numbers: delivery.lines.map((line) => line.number),
          whether_accepted,
        });
        if (!whether_accepted) {
          return new Response("failed (made up)", { status: 500 });
        }
        return Response.json({ accepted_line_count: delivery.lines.length });
      }) as typeof fetch,
    },
  };
  const result = await push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted(
    env,
    a_batch_of_two_deliveries(),
    options,
  );
  return {
    requests,
    accepted_line_numbers: result.lines_that_were_accepted.map((line) => line.number),
    given_up_line_numbers: result.lines_that_were_given_up.map((line) => line.number),
  };
}
