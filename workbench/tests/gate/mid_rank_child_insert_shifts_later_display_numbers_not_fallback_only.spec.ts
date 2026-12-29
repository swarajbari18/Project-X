import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  assert_mid_rank_child_used_shift_and_bumped_parent_came_out,
  locked_mid_rank_child_line,
  locked_parent_pair_before_mid_rank_child,
} from "./mid_rank_child_insert_shifts_later_display_numbers_not_fallback_only";
import { append_a_delivery, read_lines_after } from "./harness_for_run_store_rows";

describe("mid-rank child insert shifts later display numbers", () => {
  it("uses the shift path and bumps parent came-out, not fallback-only renumber", async () => {
    const recording_key = "recording-key-for-rs8-a-gate";
    const id = env.RUN_STORE.idFromName(recording_key);
    const stub = env.RUN_STORE.get(id);

    if (!(await append_a_delivery(stub, locked_parent_pair_before_mid_rank_child())).ok) {
      throw new Error("Seeding parent pair for mid-rank shift probe failed.");
    }
    const child = await append_a_delivery(stub, locked_mid_rank_child_line());
    if (!child.ok) {
      throw new Error("Appending mid-rank child for shift probe failed.");
    }
    const child_body = (await child.json()) as { which_assignment_path_ran?: string };
    const body = await read_lines_after(stub, 0);
    assert_mid_rank_child_used_shift_and_bumped_parent_came_out(
      String(child_body.which_assignment_path_ran ?? ""),
      body.lines as Array<{ number: number; display_line_number: number }>,
    );
  });
});
