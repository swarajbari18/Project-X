import { split_a_dev_log_batch_into_deliveries_that_each_fit } from "./split_a_dev_log_batch_into_deliveries_that_each_fit";
import type {
  BatchAcceptanceBody,
  DevLogBatchEnvelope,
  DevLogLineRow,
} from "./types_for_dev_log_line_and_envelope";

export type DevLogServiceBindingEnv = {
  DEV_LOG_SERVICE: { fetch: typeof fetch };
};

function whether_response_is_logging_accept(response: Response): boolean {
  if (response.status < 200 || response.status >= 300) {
    return false;
  }
  const contentType = response.headers.get("content-type") ?? "";
  return contentType.includes("application/json");
}

async function post_once(
  env: DevLogServiceBindingEnv,
  envelope: DevLogBatchEnvelope,
): Promise<boolean> {
  const request = new Request("https://dev-log-service.internal/batch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(envelope),
  });
  const response = await env.DEV_LOG_SERVICE.fetch(request);
  if (!whether_response_is_logging_accept(response)) {
    return false;
  }
  try {
    const body = (await response.json()) as BatchAcceptanceBody;
    return typeof body.accepted_line_count === "number";
  } catch {
    return false;
  }
}

/** Sends one delivery; when that fails for any reason sends it once more; false after the second failure. */
async function push_one_delivery_with_one_retry(
  env: DevLogServiceBindingEnv,
  delivery: DevLogBatchEnvelope,
): Promise<boolean> {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      if (await post_once(env, delivery)) {
        return true;
      }
    } catch {
      // Tried again below, then given up on.
    }
  }
  return false;
}

export type WhatAPushDelivered = {
  accepted_every_delivery: boolean;
  /** The lines of the deliveries that were accepted, in the order they were sent. */
  lines_that_were_accepted: DevLogLineRow[];
  /** How many deliveries were tried, a delivery that failed on both of its tries included. */
  deliveries_tried: number;
};

/**
 * Sends the batch as deliveries, one after another in order, each at most 2 MiB (a batch that
 * fits is one delivery). A delivery that fails for any reason (a refusal, a reply that is not a
 * logging accept, a throw, including a Durable Object invalidation) is sent once more. After its
 * second failure the push stops, so a later delivery never arrives before an earlier one, and
 * says which lines were accepted so far. It never throws: a logging problem never reaches the product.
 */
export async function push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted(
  env: DevLogServiceBindingEnv,
  envelope: DevLogBatchEnvelope,
): Promise<WhatAPushDelivered> {
  if (!envelope.lines.length) {
    return { accepted_every_delivery: true, lines_that_were_accepted: [], deliveries_tried: 0 };
  }
  const lines_that_were_accepted: DevLogLineRow[] = [];
  let deliveries_tried = 0;
  try {
    for (const delivery of split_a_dev_log_batch_into_deliveries_that_each_fit(envelope)) {
      deliveries_tried += 1;
      if (!(await push_one_delivery_with_one_retry(env, delivery))) {
        return { accepted_every_delivery: false, lines_that_were_accepted, deliveries_tried };
      }
      lines_that_were_accepted.push(...delivery.lines);
    }
  } catch {
    return { accepted_every_delivery: false, lines_that_were_accepted, deliveries_tried };
  }
  return { accepted_every_delivery: true, lines_that_were_accepted, deliveries_tried };
}

/** Whether every delivery of the batch was accepted (see `push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted`). */
export async function push_dev_log_batch_to_dev_log_service(
  env: DevLogServiceBindingEnv,
  envelope: DevLogBatchEnvelope,
): Promise<boolean> {
  return (await push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted(env, envelope)).accepted_every_delivery;
}
