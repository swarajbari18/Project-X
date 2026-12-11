import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  assert_after_display_number_1_is_changed_then_came_out,
  locked_rs4_seed_lines,
} from "./read_after_display_number_returns_changed_then_came_out";

describe("asking the run store what comes after display number 1", () => {
  it("returns exactly the changed line then the came-out line", async () => {
    const recording_key = "recording-key-for-rs4-a-gate";
    const id = env.RUN_STORE.idFromName(recording_key);
    const stub = env.RUN_STORE.get(id);
    const append = await stub.fetch("https://run-store/append", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines: locked_rs4_seed_lines() }),
    });
    if (!append.ok) {
      throw new Error("Seeding three run-store lines for the after-N read probe failed.");
    }
    const read = await stub.fetch("https://run-store/read_after_display_number", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ display_number_n: 1 }),
    });
    if (!read.ok) {
      throw new Error("Reading lines after display number 1 from the run store failed.");
    }
    const body = (await read.json()) as {
      lines: Array<{ moment: string; logical_line_id: string }>;
    };
    assert_after_display_number_1_is_changed_then_came_out(body.lines);
  });
});
