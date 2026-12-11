import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  assert_display_order_is_parent_child_tree,
  locked_dl11_child_first_arrival_batches,
} from "./child_lines_arriving_first_still_display_in_tree_order";

describe("display order follows the call tree when children arrive first", () => {
  it("shows outer went-in, inner pair, then outer came-out", async () => {
    const recording_key = "recording-key-for-dl11-a-gate";
    const batches = locked_dl11_child_first_arrival_batches();
    const id = env.RUN_STORE.idFromName(recording_key);
    const stub = env.RUN_STORE.get(id);

    const seed_parent = await stub.fetch("https://run-store/append", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        lines: [batches.already_stored_parent_went_in],
      }),
    });
    if (!seed_parent.ok) {
      throw new Error("Seeding parent went-in for display-order probe failed.");
    }

    // Child lines arrive / append first (before parent came-out).
    const child_append = await stub.fetch("https://run-store/append", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines: batches.first_batch_child_lines }),
    });
    if (!child_append.ok) {
      throw new Error("Appending child-first batch for display-order probe failed.");
    }

    const parent_out = await stub.fetch("https://run-store/append", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines: batches.second_batch_parent_came_out }),
    });
    if (!parent_out.ok) {
      throw new Error("Appending parent came-out for display-order probe failed.");
    }

    const read = await stub.fetch("https://run-store/read_after_display_number", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ display_number_n: 0 }),
    });
    if (!read.ok) {
      throw new Error("Reading display-ordered lines for DL11 probe failed.");
    }
    const body = (await read.json()) as {
      lines: Array<{ logical_line_id: string; display_line_number: number }>;
    };
    assert_display_order_is_parent_child_tree(body.lines);
  });
});
