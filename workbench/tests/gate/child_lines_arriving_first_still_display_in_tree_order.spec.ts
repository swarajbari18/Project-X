import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  assert_display_order_is_parent_child_tree,
  locked_dl11_child_first_arrival_batches,
} from "./child_lines_arriving_first_still_display_in_tree_order";
import { append_a_delivery, read_lines_after } from "./harness_for_run_store_rows";

describe("display order follows the call tree when children arrive first", () => {
  it("shows outer went-in, inner pair, then outer came-out", async () => {
    const recording_key = "recording-key-for-dl11-a-gate";
    const batches = locked_dl11_child_first_arrival_batches();
    const id = env.RUN_STORE.idFromName(recording_key);
    const stub = env.RUN_STORE.get(id);

    if (!(await append_a_delivery(stub, batches.already_stored_parent_went_in)).ok) {
      throw new Error("Seeding parent went-in for display-order probe failed.");
    }
    // Child lines arrive / append first (before parent came-out).
    if (!(await append_a_delivery(stub, batches.first_delivery_child_lines)).ok) {
      throw new Error("Appending child-first delivery for display-order probe failed.");
    }
    if (!(await append_a_delivery(stub, batches.second_delivery_parent_came_out)).ok) {
      throw new Error("Appending parent came-out for display-order probe failed.");
    }

    const body = await read_lines_after(stub, 0);
    assert_display_order_is_parent_child_tree(
      body.lines as Array<{ number: number; display_line_number: number }>,
    );
  });
});
