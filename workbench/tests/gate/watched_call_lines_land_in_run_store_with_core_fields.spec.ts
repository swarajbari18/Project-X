import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { run_call_inside_its_frame } from "../../dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";
import { begin_tier_1_watched_recording_for_thing } from "../../starters/begin_tier_1_watched_recording_for_thing";
import { end_tier_1_watched_recording_with_outcome } from "../../starters/end_tier_1_watched_recording_with_outcome";
import { assert_went_in_and_came_out_rows_for_recording_key } from "./watched_call_lines_land_in_run_store_with_core_fields";

describe("tier-1 starters put watched call lines into the run store", () => {
  it("stores went-in and came-out with core fields for the recording key", async () => {
    let recording_key = "";
    await begin_tier_1_watched_recording_for_thing(
      env,
      { thing_name: "DL1-a", how_started: "gate" },
      async (ceremony) => {
        recording_key = ceremony.recording_key;
        try {
          run_call_inside_its_frame(
            { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
            0,
            "watched_gate_call",
            undefined,
            false,
            () => [],
            () => undefined,
          );
        } finally {
          await end_tier_1_watched_recording_with_outcome(env, { outcome: "finished" });
        }
      },
    );

    const id = env.RUN_STORE.idFromName(recording_key);
    const stub = env.RUN_STORE.get(id);
    const read = await stub.fetch("https://run-store/read_after_display_number", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ display_number_n: 0, value_numbers_the_page_does_not_hold: [] }),
    });
    if (!read.ok) {
      throw new Error("Reading stored watched-call lines after ceremony failed.");
    }
    const body = (await read.json()) as {
      lines: Array<{
        program: string;
        number: number;
        call: string;
        called_by: string;
        position: string;
        moment: string;
      }>;
    };
    assert_went_in_and_came_out_rows_for_recording_key(recording_key, body.lines);
  });
});
