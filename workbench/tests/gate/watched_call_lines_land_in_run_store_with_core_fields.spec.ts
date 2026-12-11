import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { record_dev_log_moment } from "../../dev_log_machinery/dev_log_runtime/record_dev_log_moment";
import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { assert_went_in_and_came_out_rows_for_recording_key } from "./watched_call_lines_land_in_run_store_with_core_fields";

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
});
