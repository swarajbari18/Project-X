import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  assert_display_order_is_the_order_made,
  the_13879_lines_of_the_huge_run,
} from "./display_order_is_kept_for_a_huge_run";
import { a_delivery, append_a_delivery } from "./harness_for_run_store_rows";

describe("T7: display order for a huge run", () => {
  it("keeps the made order and uses the fast path for 13,879 lines sent in three deliveries", async () => {
    const lines = the_13879_lines_of_the_huge_run();
    const id = env.RUN_STORE.idFromName("recording-key-for-t7");
    const stub = env.RUN_STORE.get(id);
    const sizes = [5000, 5000, 3879];
    let sent = 0;
    for (const size of sizes) {
      const response = await append_a_delivery(stub, a_delivery(lines.slice(sent, sent + size)));
      if (!response.ok) {
        throw new Error("Appending a delivery of the huge run failed.");
      }
      const body = (await response.json()) as { which_assignment_path_ran?: string };
      if (body.which_assignment_path_ran !== "fast_tail_append") {
        throw new Error(`The fast path must run for an append that only adds at the end; got ${body.which_assignment_path_ran}.`);
      }
      sent += size;
    }
    const read = await stub.fetch("https://run-store/read_after_display_number", {
      method: "POST",
      body: JSON.stringify({ display_number_n: 0 }),
    });
    const body = (await read.json()) as { lines: Array<{ number: number; moment: string; call: string }> };
    assert_display_order_is_the_order_made(body.lines);
  });
});
