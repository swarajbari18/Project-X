/**
 * T13 (low_level_spec.md:1410): service down, slow, or answering 400 - the product's status, body
 * and saved rows are the same every time. Law: DL4 (:247) and DL43 (:283), quoted in
 * `watching_never_changes_the_product.ts`, which also holds the four service behaviours and the
 * row's checks.
 *
 * One real watched run of the same work is done four times: the watched fetch handler runs
 * inside a real tier-1 recording (the real starter opens it), makes a watched call through the
 * real frame helper, and saves one row in the product's own database (the shared run store, the
 * database the product keeps its runs in). The dev log service is healthy, down (every call
 * throws), slow (it answers after a delay), or answering 400 - and each run's status, body and
 * saved row must equal the healthy run's.
 */
import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import {
  watch_one_fetch_handler,
  type RecordingSettingsInTheCopy,
} from "../../dev_log_machinery/dev_log_runtime/watch_a_program_entry";
import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { a_delivery, a_line, read_lines_after } from "./harness_for_run_store_rows";
import type { GateEnvForStoryOnHomeRows } from "./story_on_home_rows";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";
import {
  THE_BODY_THE_PRODUCT_ANSWERS,
  THE_FOUR_WAYS_IN_ORDER,
  THE_STATUS_THE_PRODUCT_ANSWERS,
  a_dev_log_service_behaving_as,
  assert_each_service_behaved_as_the_row_needs,
  assert_the_body_is_the_same,
  assert_the_product_rows_are_the_same,
  assert_the_status_is_the_same,
  type OneRunOfTheSameWork,
  type WhichWayTheDevLogServiceBehaves,
} from "./watching_never_changes_the_product";

const gate_env = env as unknown as GateEnvForStoryOnHomeRows;

const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

/** The recording settings of the gate's watched copy (:163-168; the same as the gate entry's). */
const SETTINGS_FOR_THESE_ROWS: RecordingSettingsInTheCopy = {
  whether_all_moment_kinds_are_recorded: true,
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  known_secret_field_names_for_redaction: ["token"],
  names_that_are_not_secrets: [],
  paths_never_watched: [],
};

/**
 * One real watched run of the same work, under one dev log service. The work is a watched fetch
 * handler: a watched call computes a value (so the run really makes lines), then the product
 * saves one row holding that value in its own database and answers a fixed status and body.
 * The story's ending is awaited inside the work, as a story runner ends its recording.
 */
async function run_the_same_watched_work_once(
  which_service: WhichWayTheDevLogServiceBehaves,
): Promise<OneRunOfTheSameWork> {
  const service = a_dev_log_service_behaving_as(which_service, gate_env.DEV_LOG_SERVICE);
  const env_for_this_run = { ...gate_env, DEV_LOG_SERVICE: service.binding };
  const observed: OneRunOfTheSameWork = {
    which_service,
    status: 0,
    body: "",
    product_rows: [],
    the_whole_read_kept_as_text: "",
    error_words: "",
    service_calls: 0,
    service_faults: 0,
    service_delays: 0,
  };
  const pending: Array<Promise<unknown>> = [];
  // The product's own rows live under its own key, not the recording's: a run's object also
  // holds the dev log's own lines when the service is healthy, and this row reads only what the
  // product saved.
  const product_key = `T13-the-rows-the-product-saved-${which_service}`;
  const watched_handler = watch_one_fetch_handler(
    async () => {
      try {
        const price = run_call_inside_its_frame(
          { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
          0,
          "price_of_a_rose",
          undefined,
          true,
          () => [["flower", "rose"]],
          () => 12,
        );
        const saved = await save_the_products_row(product_key, price);
        if (!saved.ok) {
          throw new Error(
            `The product's own save was refused (${saved.status}: ${await saved.text()}).`,
          );
        }
        return new Response(THE_BODY_THE_PRODUCT_ANSWERS, {
          status: THE_STATUS_THE_PRODUCT_ANSWERS,
          headers: { "content-type": "application/json" },
        });
      } finally {
        await end_tier_1_watched_recording_with_outcome(env_for_this_run as never, {
          outcome: "finished",
        });
      }
    },
    SETTINGS_FOR_THESE_ROWS,
  );
  try {
    await begin_tier_1_watched_recording_for_thing(
      env_for_this_run as never,
      { thing_name: `T13-the-same-work-${which_service}`, how_started: "gate" },
      async () => {
        const answer = await watched_handler(
          new Request("https://bench.test/T13-the-same-work", { method: "POST" }),
          env_for_this_run as never,
          { waitUntil: (promise: Promise<unknown>) => pending.push(promise) } as never,
        );
        observed.status = answer.status;
        observed.body = await answer.text();
      },
    );
  } catch (error) {
    observed.error_words = error instanceof Error ? error.message : String(error);
  }
  await Promise.allSettled(pending);
  observed.service_calls = service.calls();
  observed.service_faults = service.faults();
  observed.service_delays = service.delays();
  // The product's own database: the run store object the product saved its row in, read through
  // the store's own read door. One object per case: the store keeps a line once (DL32), so the
  // same object for every case would store the first save only and hide a later lost one.
  const read_back = await read_lines_after(
    gate_env.RUN_STORE.get(gate_env.RUN_STORE.idFromName(product_key)),
    0,
  );
  observed.the_whole_read_kept_as_text = JSON.stringify(read_back);
  observed.product_rows = read_back.lines;
  return observed;
}

/** The product's own save: one row in the run store, holding the value its watched call made. */
async function save_the_products_row(
  product_key: string,
  price: number,
): Promise<Response> {
  return gate_env.RUN_STORE.get(
    gate_env.RUN_STORE.idFromName(product_key),
  ).fetch("https://run-store/append", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(
      a_delivery(
        [
          a_line({
            number: 1,
            moment: "function_went_in",
            call: "1",
            position: "0",
            data: { saved_by_the_product: `the price of a rose is ${price}` },
          }),
        ],
        { recording_key: product_key },
      ),
    ),
  });
}

describe("T13: watching never changes the product", () => {
  it("the same watched run under a healthy, down, slow and 400 dev log service answers the same status and body and saves the same product rows", async () => {
    let runs: OneRunOfTheSameWork[] = [];
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        runs = [];
        for (const which_service of THE_FOUR_WAYS_IN_ORDER) {
          runs.push(await run_the_same_watched_work_once(which_service));
        }
      },
      expect_the_row: async () => {
        assert_each_service_behaved_as_the_row_needs(runs);
        assert_the_status_is_the_same(runs);
        assert_the_body_is_the_same(runs);
        assert_the_product_rows_are_the_same(runs);
      },
    });
  });
});
