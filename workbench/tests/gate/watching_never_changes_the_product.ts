import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * T13 (low_level_spec.md:1410), the watching-never-changes row of piece 10.7:
 *
 *   "Service down, slow, or answering 400 | Compare status, body and product rows | Same status,
 *    same body, and the same rows in the product's own database | Yes | The error reaches the
 *    product"
 *
 * The law it reads:
 * - DL4 (:247): "Watching never changes a product answer, error or saved row. A tier 2 request
 *   never waits for a delivery. In a story, only the starter waits. Copying never reads a request
 *   or response body, runs a getter, or calls a promise's `then`. A fault inside the machinery is
 *   swallowed, and the product goes on."
 * - DL43 (:283): "Lines are sent while the work is still running: at most 500 ms after the first
 *   moment the code waits. The final send still happens at the end."
 *
 * One real watched run of the same work is done four times: with the dev log service healthy,
 * down (every call throws), slow (it answers after a delay), and answering 400. Each run is
 * compared with the healthy one on what the product answered (status and body) and on the rows
 * the product saved in its own database. Every expected answer here is written from the law,
 * never from what the code prints.
 *
 * This helper holds the pure parts (the service behaviours, the checks, the joints and the
 * broken versions), so `rows_that_have_a_broken_version.ts` can read them in plain Node. The spec
 * runs them in the Workers pool.
 */

/** How long the slow dev log service holds a delivery before it answers it. */
export const SLOW_DEV_LOG_ANSWER_DELAY_MS = 50;

/** The four ways the dev log service is made to behave in this row. */
export type WhichWayTheDevLogServiceBehaves =
  | "healthy"
  | "down"
  | "slow"
  | "answering_400";

export const THE_FOUR_WAYS_IN_ORDER: WhichWayTheDevLogServiceBehaves[] = [
  "healthy",
  "down",
  "slow",
  "answering_400",
];

/** Each way in words for a failure message. */
export const WORDS_OF_EACH_SERVICE_BEHAVIOUR: Record<
  WhichWayTheDevLogServiceBehaves,
  string
> = {
  healthy: "healthy",
  down: "down, every call throws",
  slow: `slow, it answers after ${SLOW_DEV_LOG_ANSWER_DELAY_MS} ms`,
  answering_400: "answering 400",
};

/** The words the product writes into the row it saves; the row reads them back. */
export const THE_WORDS_THE_PRODUCT_SAVES = "the price of a rose is 12";

/** The status and body the product answers, the same under every service. */
export const THE_STATUS_THE_PRODUCT_ANSWERS = 201;
export const THE_BODY_THE_PRODUCT_ANSWERS = JSON.stringify({
  outcome: "ok",
  saved: THE_WORDS_THE_PRODUCT_SAVES,
});

export type OneDevLogServiceForThisRow = {
  /** The binding handed to the watched run in place of `DEV_LOG_SERVICE`. */
  binding: { fetch: typeof fetch };
  /** How many deliveries (and other calls) reached this behaviour. */
  calls: () => number;
  /** How many of them it failed: threw, or answered 400. */
  faults: () => number;
  /** How many of them it held for the delay first. */
  delays: () => number;
};

/**
 * The dev log service as this row needs it. `real` is the gate's real service: the healthy and
 * the slow behaviour delegate to it, so their accepted lines land in the run store exactly as a
 * normal run's would.
 */
export function a_dev_log_service_behaving_as(
  behaviour: WhichWayTheDevLogServiceBehaves,
  real: { fetch: typeof fetch },
): OneDevLogServiceForThisRow {
  let calls = 0;
  let faults = 0;
  let delays = 0;
  const fetch_through_this_behaviour = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    calls += 1;
    const request = input instanceof Request ? input : new Request(String(input), init);
    if (behaviour === "down") {
      faults += 1;
      throw new Error("the dev log service is down in this row: every call throws");
    }
    if (behaviour === "answering_400") {
      faults += 1;
      return new Response("the dev log service refuses every delivery in this row", {
        status: 400,
      });
    }
    if (behaviour === "slow") {
      delays += 1;
      await new Promise((resolve) => setTimeout(resolve, SLOW_DEV_LOG_ANSWER_DELAY_MS));
    }
    return real.fetch(request);
  };
  return {
    binding: { fetch: fetch_through_this_behaviour as typeof fetch },
    calls: () => calls,
    faults: () => faults,
    delays: () => delays,
  };
}

/** What one of the four runs left for the row to compare. */
export type OneRunOfTheSameWork = {
  which_service: WhichWayTheDevLogServiceBehaves;
  /** The product's HTTP status; 0 when it never answered. */
  status: number;
  /** The product's response body; "" when it never answered. */
  body: string;
  /** The rows the product saved in its own database, read back through the same store door. */
  product_rows: Array<Record<string, unknown>>;
  /** The whole read, for a failure message. */
  the_whole_read_kept_as_text: string;
  /** What the run threw instead of answering, if it threw. */
  error_words: string;
  service_calls: number;
  service_faults: number;
  service_delays: number;
};

function the_name_of(run: OneRunOfTheSameWork): string {
  return `the run with the dev log service ${WORDS_OF_EACH_SERVICE_BEHAVIOUR[run.which_service]}`;
}

function the_healthy_run(runs: readonly OneRunOfTheSameWork[], row_id: string): OneRunOfTheSameWork {
  const healthy = runs.find((run) => run.which_service === "healthy");
  if (!healthy) {
    throw new Error(`${row_id}: the row must run the healthy case too; it did not.`);
  }
  return healthy;
}

/**
 * The four runs really met the four services: each one was called at least once, so the compared
 * answers were made while the dev log service misbehaved, not in a quiet run. Down and 400 failed
 * every call; slow delayed every call it answered.
 */
export function assert_each_service_behaved_as_the_row_needs(
  runs: readonly OneRunOfTheSameWork[],
): void {
  for (const run of runs) {
    if (run.service_calls === 0) {
      throw new Error(
        `The service was asked: ${the_name_of(run)} never received a call, so nothing of the send path ran under it and the comparison proves nothing.`,
      );
    }
    if (run.which_service === "down" && run.service_faults !== run.service_calls) {
      throw new Error(
        `The service was asked: the down service must throw on every call; it threw on ${run.service_faults} of ${run.service_calls}.`,
      );
    }
    if (run.which_service === "answering_400" && run.service_faults !== run.service_calls) {
      throw new Error(
        `The service was asked: the service answering 400 must answer 400 to every call; it did to ${run.service_faults} of ${run.service_calls}.`,
      );
    }
    if (run.which_service === "slow" && run.service_delays === 0) {
      throw new Error(
        `The service was asked: the slow service must answer after a delay; it never delayed a call (${run.service_calls} calls).`,
      );
    }
  }
}

/** T13's first Then: the same status. */
export function assert_the_status_is_the_same(runs: readonly OneRunOfTheSameWork[]): void {
  const healthy = the_healthy_run(runs, "The status");
  if (healthy.status < 100) {
    throw new Error(
      `The status: the healthy run must answer a real HTTP status; it answered ${healthy.status}${healthy.error_words ? ` and threw ${JSON.stringify(healthy.error_words)}` : ""}.`,
    );
  }
  if (healthy.status !== THE_STATUS_THE_PRODUCT_ANSWERS) {
    throw new Error(
      `The status: the healthy run answered ${healthy.status}; the watched product of this row answers ${THE_STATUS_THE_PRODUCT_ANSWERS}.`,
    );
  }
  for (const run of runs) {
    if (run.error_words) {
      throw new Error(
        `The status: ${the_name_of(run)} threw instead of answering: ${JSON.stringify(run.error_words)}. Watching never changes a product answer or error (DL4), so it must answer ${healthy.status}.`,
      );
    }
    if (run.status !== healthy.status) {
      throw new Error(
        `The status: ${the_name_of(run)} answered ${run.status}; the healthy run answered ${healthy.status}. T13: same status under a down, slow or 400 dev log service.`,
      );
    }
  }
}

/** T13's second Then: the same body. */
export function assert_the_body_is_the_same(runs: readonly OneRunOfTheSameWork[]): void {
  const healthy = the_healthy_run(runs, "The body");
  if (healthy.body !== THE_BODY_THE_PRODUCT_ANSWERS) {
    throw new Error(
      `The body: the healthy run answered ${JSON.stringify(healthy.body)}; the watched product of this row answers ${JSON.stringify(THE_BODY_THE_PRODUCT_ANSWERS)}.`,
    );
  }
  for (const run of runs) {
    if (run.body !== healthy.body) {
      throw new Error(
        `The body: ${the_name_of(run)} answered ${JSON.stringify(run.body)}; the healthy run answered ${JSON.stringify(healthy.body)}. T13: same body under a down, slow or 400 dev log service.`,
      );
    }
  }
}

/**
 * The run store's own bookkeeping columns, beside the product's data: the display number the
 * poll cursor counts, the insert sequence the store assigns, and the moment the append
 * committed. The store writes them itself on every save (stored_at_epoch_ms is its clock, so it
 * differs by nature between two runs), so they are never the same twice and are not what the
 * product saved. The line's own shape (table 1.2) and its program's part are the product's data.
 */
const STORE_BOOKKEEPING_COLUMNS = new Set([
  "display_line_number",
  "storage_insert_seq",
  "stored_at_epoch_ms",
]);

/** One saved row as the product saved it: the product's own data, without the store's columns. */
function the_products_own_row(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).filter(([column]) => !STORE_BOOKKEEPING_COLUMNS.has(column)),
  );
}

/** T13's third Then: the same rows in the product's own database. */
export function assert_the_product_rows_are_the_same(
  runs: readonly OneRunOfTheSameWork[],
): void {
  const healthy = the_healthy_run(runs, "The product rows");
  const healthy_rows_as_text = JSON.stringify(healthy.product_rows.map(the_products_own_row));
  if (
    healthy.product_rows.length !== 1 ||
    !healthy_rows_as_text.includes(THE_WORDS_THE_PRODUCT_SAVES)
  ) {
    throw new Error(
      `The product rows: the healthy run must save exactly one row holding ${JSON.stringify(THE_WORDS_THE_PRODUCT_SAVES)}; the read of its store holds ${healthy.the_whole_read_kept_as_text}.`,
    );
  }
  for (const run of runs) {
    if (JSON.stringify(run.product_rows.map(the_products_own_row)) !== healthy_rows_as_text) {
      throw new Error(
        `The product rows: ${the_name_of(run)} left ${JSON.stringify(run.product_rows)} in the product's own database; the healthy run left ${healthy_rows_as_text}. T13: the same rows every time.`,
      );
    }
  }
}

/* ---------- joints and broken versions, for the gate's broken-version runner ---------- */

/** T13's checks in order: a broken version after today's first red proves nothing. */
export const joints_of_the_watching_never_changes_row_in_order = [
  "The service was asked:",
  "The status:",
  "The body:",
  "The product rows:",
];

/**
 * T13's broken version (:1410): "The error reaches the product". The send path turns a delivery
 * the dev log service did not accept into a thrown error, and nothing between it and the product
 * swallows it: the story's ending is awaited by the product, so the run throws instead of
 * answering.
 */
export const broken_versions_of_the_watching_never_changes_row: BrokenVersionOfThisRow[] = [
  {
    name: "the error reaches the product: an unaccepted delivery is thrown from the send path",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send.ts",
      text: "  const pushed = await push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted(env, envelope);",
      by: `  const pushed = await push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted(env, envelope);
  if (!pushed.accepted_every_delivery) {
    throw new Error("the dev log service did not accept the delivery, so the send path threw");
  }`,
      piece: "statement",
    },
    the_words_the_row_fails_with: "The status:",
  },
];
