import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  assert_after_display_number_1_is_changed_then_came_out,
  locked_rs4_seed_lines,
  wrong_after_n_order_that_would_pass_a_loose_gate,
} from "./read_after_display_number_returns_changed_then_came_out";
import { count_the_broken_version_failed_only_by_the_rows_own_words } from "./count_the_broken_version_failed_only_by_the_rows_own_words";

describe("asking the run store what comes after display number 1", () => {
  it("returns exactly the changed line then the came-out line", async () => {
    // The broken version: the order a loose gate would accept. It must fail the same assertion
    // by its own words; any other error is thrown again raw, never counted as proof.
    let wrongOrderWasAccepted = false;
    try {
      assert_after_display_number_1_is_changed_then_came_out(wrong_after_n_order_that_would_pass_a_loose_gate());
      wrongOrderWasAccepted = true;
    } catch (error) {
      count_the_broken_version_failed_only_by_the_rows_own_words(error, [
        "First line after display number 1 must be the changed moment",
      ]);
      wrongOrderWasAccepted = false;
    }
    if (wrongOrderWasAccepted) {
      throw new Error("The assertion accepted the wrong order, so it could not catch a broken read.");
    }

    const recording_key = "recording-key-for-rs4-a-gate";
    const id = env.RUN_STORE.idFromName(recording_key);
    const stub = env.RUN_STORE.get(id);
    const append = await stub.fetch("https://run-store/append", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        recording_key,
        program: "gate-program-for-rs4-",
        part: "Gate",
        build: "gate-build",
        places: [],
        hangs_under: { call: "0", position: 0 },
        lines: locked_rs4_seed_lines(),
        values: [],
      }),
    });
    if (!append.ok) {
      throw new Error("Seeding three run-store lines for the after-N read probe failed.");
    }
    const read = await stub.fetch("https://run-store/read_after_display_number", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ display_number_n: 1, value_numbers_the_page_does_not_hold: [] }),
    });
    if (!read.ok) {
      throw new Error("Reading lines after display number 1 from the run store failed.");
    }
    const body = (await read.json()) as { lines: Array<{ moment: string; number: number }> };
    assert_after_display_number_1_is_changed_then_came_out(body.lines);
  });
});
