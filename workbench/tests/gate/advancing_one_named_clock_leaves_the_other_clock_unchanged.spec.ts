import { SELF } from "cloudflare:test";
import { describe, it, beforeAll, expect } from "vitest";

import { assert_advancing_business_calendar_clock_for_priya_does_not_move_wait_timer_clock } from "./advancing_one_named_clock_leaves_the_other_clock_unchanged";
import { ensure_bloom_and_bob_loaded_for_every_gate_run } from "./ensure_bloom_and_bob_loaded_for_every_gate_run";
import { reset_all_movable_clocks_for_isolated_test_run } from "../../clocks/movable_clock_registry_for_tests_and_simulation";

describe("Advancing one named movable clock leaves the other clock unchanged", () => {
  beforeAll(() => {
    ensure_bloom_and_bob_loaded_for_every_gate_run();
    reset_all_movable_clocks_for_isolated_test_run();
  });

  it("leaves wait_timer_clock_for_same_situation at Thursday 08:00 when only business_calendar_clock_for_priya advances", async () => {
    const response = await SELF.fetch("http://example.com/gate-probe");
    expect(response.status).toBe(200);
    expect(() =>
      assert_advancing_business_calendar_clock_for_priya_does_not_move_wait_timer_clock(),
    ).not.toThrow();
  });
});