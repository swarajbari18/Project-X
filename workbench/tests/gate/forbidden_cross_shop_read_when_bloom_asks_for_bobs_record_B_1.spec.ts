import { SELF } from "cloudflare:test";
import { describe, it, beforeAll, expect } from "vitest";

import { ensure_bloom_and_bob_loaded_for_every_gate_run } from "./ensure_bloom_and_bob_loaded_for_every_gate_run";
import { assert_bloom_cannot_read_bob_record_B_1_and_response_has_no_bob_data } from "./forbidden_cross_shop_read_when_bloom_asks_for_bobs_record_B_1";

describe("Bloom cannot read Bob-only record B-1 when acting as Bloom", () => {
  beforeAll(() => {
    ensure_bloom_and_bob_loaded_for_every_gate_run();
  });

  it("refuses the cross-shop read and returns no Bob payload", async () => {
    const response = await SELF.fetch("http://example.com/gate-probe");
    expect(response.status).toBe(200);
    expect(() =>
      assert_bloom_cannot_read_bob_record_B_1_and_response_has_no_bob_data(),
    ).not.toThrow();
  });
});