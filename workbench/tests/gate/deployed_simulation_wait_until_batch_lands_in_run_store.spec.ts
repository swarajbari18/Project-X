import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import { LAPTOP_HOME_VISUAL_SEED_THING_NAME } from "../../workbench_program/seed_one_finished_tier_1_attempt_for_laptop_home_visual";
import {
  assert_simulation_run_store_holds_watched_lines,
  read_simulation_base_url_from_env,
} from "./deployed_simulation_wait_until_batch_lands_in_run_store";

const simulation_base_url = read_simulation_base_url_from_env(
  env.WORKBENCH_SIMULATION_BASE_URL,
);

async function poll_until_lines(
  base: string,
  recording_key: string,
): Promise<Array<{ moment: string; run: string }>> {
  let last: Array<{ moment: string; run: string }> = [];
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const poll = await fetch(`${base}/workbench/poll_tick`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        poll_client_request_version: 1,
        which_screen_is_visible: "run_tab",
        whether_home_rows_are_frozen: false,
        open_watch_tabs: [
          {
            which_watched_recording_tier: "tier_1",
            recording_key_for_tier_1: recording_key,
            display_line_number_after_which_to_read: 0,
            client_known_logical_line_fragment_pairs: [],
          },
        ],
      }),
    });
    if (!poll.ok) {
      throw new Error(
        `Simulation poll after waitUntil run_again failed (${poll.status}).`,
      );
    }
    const poll_body = (await poll.json()) as {
      per_tab_new_watch_lines?: Record<
        string,
        { new_dev_log_lines?: Array<{ moment: string; run: string }> }
      >;
    };
    last =
      poll_body.per_tab_new_watch_lines?.[recording_key]?.new_dev_log_lines ??
      [];
    if (
      last.some((line) => line.moment === "function_went_in") &&
      last.some((line) => line.moment === "function_came_out")
    ) {
      return last;
    }
    // waitUntil work lands after the HTTP reply — brief pause between polls.
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return last;
}

describe("deployed simulation waitUntil batch lands in the run store", () => {
  it.skipIf(!simulation_base_url)(
    "requires_simulation: run_again waitUntil flush leaves watched lines in the run store",
    async () => {
      const base = simulation_base_url!;

      const seed = await fetch(
        `${base}/workbench/seed_one_finished_tier_1_attempt_for_laptop_home_visual`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        },
      );
      if (!seed.ok) {
        throw new Error(
          `Simulation seed before waitUntil proof failed (${seed.status}) at ${base}.`,
        );
      }

      // run_again returns after registering the rest of the run with ctx.waitUntil.
      const again = await fetch(`${base}/workbench/run_again`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          thing_name: LAPTOP_HOME_VISUAL_SEED_THING_NAME,
        }),
      });
      if (!again.ok) {
        throw new Error(
          `Simulation run_again waitUntil proof failed (${again.status}).`,
        );
      }
      const again_body = (await again.json()) as {
        started?: boolean;
        recording_key?: string;
      };
      if (!again_body.started || !again_body.recording_key) {
        throw new Error(
          "Simulation run_again must start and return recording_key for the waitUntil proof.",
        );
      }

      const lines = await poll_until_lines(base, again_body.recording_key);
      assert_simulation_run_store_holds_watched_lines({
        lines,
        recording_key: again_body.recording_key,
      });
    },
    30_000,
  );

  it("keeps the laptop gate green when WORKBENCH_SIMULATION_BASE_URL is unset", () => {
    if (simulation_base_url) {
      return;
    }
    // requires_simulation half is skipped above — intentional for laptop gate.
  });
});
