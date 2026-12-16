import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { record_dev_log_moment } from "../../dev_log_machinery/dev_log_runtime/record_dev_log_moment";
import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import {
  assert_batch_replay_accepts_zero_new_lines,
  assert_consult_reports_no_new_fragments_when_ledger_already_holds_them,
  type CoordinatorFragmentRef,
} from "./coordinator_dedupe_ledger_survives_new_isolate_and_replay";
import { assert_went_in_and_came_out_rows_for_recording_key } from "./watched_call_lines_land_in_run_store_with_core_fields";

/** Vitest pool may reload the Worker entry; Cloudflare asks to retry the stub fetch. */
async function fetch_with_durable_object_invalidation_retry(
  fetch_once: () => Promise<Response>,
): Promise<Response> {
  try {
    return await fetch_once();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("invalidating this Durable Object")) {
      return fetch_once();
    }
    throw error;
  }
}

describe("tier-1 starters put watched call lines into the run store", () => {
  it("stores went-in and came-out with core fields for the recording key", async () => {
    let recording_key = "";
    await begin_tier_1_watched_recording_for_thing(
      env,
      {
        thing_name: "DL1-a",
        how_started: "gate",
      },
      async (ceremony) => {
        recording_key = ceremony.recording_key;
        try {
          record_dev_log_moment(
            "function_went_in",
            { name: "watched_gate_call" },
            "10",
          );
          record_dev_log_moment(
            "function_came_out",
            { name: "watched_gate_call" },
            "10",
          );
        } finally {
          await end_tier_1_watched_recording_with_outcome(env, {
            outcome: "finished",
          });
        }
      },
    );

    const id = env.RUN_STORE.idFromName(recording_key);
    const stub = env.RUN_STORE.get(id);
    const read = await stub.fetch("https://run-store/read_after_display_number", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ display_number_n: 0 }),
    });
    if (!read.ok) {
      throw new Error("Reading stored watched-call lines after ceremony failed.");
    }
    const body = (await read.json()) as {
      lines: Array<{
        run: string;
        call: string;
        called_by: string;
        position: string;
        part: string;
        where: string;
        moment: string;
      }>;
    };
    assert_went_in_and_came_out_rows_for_recording_key(recording_key, body.lines);
  });

  it("keeps coordinator dedupe ledger in Durable Object storage across replay", async () => {
    const fragment: CoordinatorFragmentRef = {
      bucket_key: "recording-key-for-durable-dedupe-ledger",
      logical_line_id: "durable-ledger-line-1",
      fragment_index: 0,
    };
    const id = env.DEV_LOG_COORDINATOR.idFromName(
      "dev_log_coordinator_singleton_for_storage_seed",
    );
    const stub = env.DEV_LOG_COORDINATOR.get(id);

    const seed = await fetch_with_durable_object_invalidation_retry(() =>
      stub.fetch("https://coordinator/dedupe-seed-storage-for-gate", {
        method: "POST",
        body: JSON.stringify({ fragments: [fragment] }),
      }),
    );
    if (!seed.ok) {
      throw new Error(
        "Coordinator storage seed for the durable ledger gate must succeed.",
      );
    }

    const consult = await fetch_with_durable_object_invalidation_retry(() =>
      stub.fetch("https://coordinator/dedupe-consult", {
        method: "POST",
        body: JSON.stringify({ fragments: [fragment] }),
      }),
    );
    if (!consult.ok) {
      throw new Error(
        "Coordinator consult after seeding Durable Object storage must succeed.",
      );
    }
    const consult_body = (await consult.json()) as {
      new_fragments: CoordinatorFragmentRef[];
    };
    assert_consult_reports_no_new_fragments_when_ledger_already_holds_them(
      consult_body.new_fragments,
    );

    const recording_key = "recording-key-for-durable-dedupe-replay";
    const envelope = {
      batch_sequence_in_request: 0,
      lines: [
        {
          run: recording_key,
          call: "1",
          called_by: "0",
          position: "0",
          part: "durable_ledger_replay",
          where: "1",
          moment: "function_went_in",
          logical_line_id: "durable-replay-line-1",
          fragment_index: 0,
          fragment_count: 1,
          payload: { name: "durable_replay" },
        },
      ],
      recording_context_snapshot: {
        which_watched_recording_tier: "tier_1" as const,
        recording_key_for_tier_1: recording_key,
        ephemeral_watch_key_for_tier_2: "",
        thing_name_for_home_row: "durable_ledger_replay",
        attempt_number_for_thing: 1,
        how_this_run_was_started_when_known: "gate",
      },
    };

    const first = await fetch_with_durable_object_invalidation_retry(() =>
      env.DEV_LOG_SERVICE.fetch("https://dev-log-service/batch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(envelope),
      }),
    );
    if (!first.ok) {
      throw new Error(
        `First durable-ledger batch must be accepted; status ${first.status}.`,
      );
    }
    const first_body = (await first.json()) as { accepted_line_count?: number };
    if (first_body.accepted_line_count !== 1) {
      throw new Error(
        `First durable-ledger batch must accept 1 new line; got ${first_body.accepted_line_count}.`,
      );
    }

    const second = await fetch_with_durable_object_invalidation_retry(() =>
      env.DEV_LOG_SERVICE.fetch("https://dev-log-service/batch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(envelope),
      }),
    );
    if (!second.ok) {
      throw new Error(
        `Replay durable-ledger batch must still return logging accept; status ${second.status}.`,
      );
    }
    const second_body = (await second.json()) as {
      accepted_line_count?: number;
    };
    assert_batch_replay_accepts_zero_new_lines(
      second_body.accepted_line_count ?? -1,
    );
  });
});
