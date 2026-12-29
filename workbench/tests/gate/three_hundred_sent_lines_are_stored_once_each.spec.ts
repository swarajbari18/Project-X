import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  assert_three_hundred_lines_stored_with_no_duplicates,
  build_three_hundred_unique_dev_log_lines,
} from "./three_hundred_sent_lines_are_stored_once_each";
import { a_delivery, append_a_delivery, read_lines_after } from "./harness_for_run_store_rows";
import { push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted } from "../../dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service";

describe("storing three hundred sent lines in the run store", () => {
  it("stores exactly three hundred rows with no duplicates", async () => {
    const recording_key = "recording-key-for-rs6-a-gate";
    const lines = build_three_hundred_unique_dev_log_lines();
    const id = env.RUN_STORE.idFromName(recording_key);
    const stub = env.RUN_STORE.get(id);
    const append = await append_a_delivery(stub, a_delivery(lines));
    if (!append.ok) {
      throw new Error("Appending three hundred lines to the run store failed.");
    }
    const append_body = (await append.json()) as { stored_line_count?: number };
    if (append_body.stored_line_count !== 300) {
      throw new Error(`Append must report 300 newly stored lines; got ${append_body.stored_line_count}.`);
    }
    const duplicate_append = await append_a_delivery(stub, a_delivery(lines));
    if (!duplicate_append.ok) {
      throw new Error("Re-sending the same three hundred lines must still succeed.");
    }
    const dup_body = (await duplicate_append.json()) as { stored_line_count?: number };
    if (dup_body.stored_line_count !== 0) {
      throw new Error(`Re-sending the same lines must store zero new rows; got ${dup_body.stored_line_count}.`);
    }
    const body = await read_lines_after(stub, 0);
    assert_three_hundred_lines_stored_with_no_duplicates(
      body.lines as Array<{ program: string; number: number }>,
    );
  });

  it("T8: one delivery sent twice is stored once, even when the answer is cut off after the save", async () => {
    const id = env.RUN_STORE.idFromName("recording-key-for-t8");
    const stub = env.RUN_STORE.get(id);
    const lines = build_three_hundred_unique_dev_log_lines();
    const delivery = a_delivery(lines);
    const envelope = {
      wire_version: 2 as const,
      recording: {
        which_watched_recording_tier: "tier_2" as const,
        recording_key_for_tier_1: "",
        ephemeral_watch_key_for_tier_2: "temporary-run-for-t8",
        thing_name_for_home_row: "",
        attempt_number_for_thing: 0,
        how_this_run_was_started_when_known: "scratch_http_fetch",
        trigger_words_for_temporary_run: "POST /situation/accept_write",
      },
      build: delivery.build,
      part: delivery.part,
      program: delivery.program,
      places: [],
      hangs_under: delivery.hangs_under,
      delivery_number: 0,
      lines,
      values: [],
    };
    let requests = 0;
    const service = {
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        requests += 1;
        const request = input instanceof Request ? input : new Request(String(input), init);
        const sent = (await request.json()) as typeof envelope;
        // The store saves the delivery first...
        const append = await append_a_delivery(stub, { ...sent, recording_key: "recording-key-for-t8" });
        if (!append.ok) {
          throw new Error("Appending the delivery to the run store failed.");
        }
        if (requests === 1) {
          // ...and the answer is cut off after the save, so the sender tries once more.
          throw new Error("the answer was cut off after the save (made up)");
        }
        return Response.json({ accepted_line_count: sent.lines.length });
      }) as typeof fetch,
    };
    const pushed = await push_dev_log_batch_in_deliveries_and_say_which_lines_were_accepted(
      { DEV_LOG_SERVICE: service },
      envelope,
    );

    if (requests !== 2) {
      throw new Error(`The cut-off delivery must be sent exactly once more; got ${requests} requests.`);
    }
    if (!pushed.accepted_every_delivery) {
      throw new Error("The second answer must be accepted.");
    }
    const read = await read_lines_after(stub, 0);
    if (read.lines.length !== 300) {
      throw new Error(`Each line must be stored once; got ${read.lines.length}.`);
    }
  });
});
