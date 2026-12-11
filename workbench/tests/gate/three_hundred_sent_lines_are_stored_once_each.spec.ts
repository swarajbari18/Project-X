import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  assert_three_hundred_lines_stored_with_no_duplicates,
  build_three_hundred_unique_dev_log_lines,
} from "./three_hundred_sent_lines_are_stored_once_each";

describe("storing three hundred sent lines in the run store", () => {
  it("stores exactly three hundred rows with no duplicates", async () => {
    const recording_key = "recording-key-for-rs6-a-gate";
    const lines = build_three_hundred_unique_dev_log_lines(recording_key);
    const id = env.RUN_STORE.idFromName(recording_key);
    const stub = env.RUN_STORE.get(id);
    const append = await stub.fetch("https://run-store/append", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines }),
    });
    if (!append.ok) {
      throw new Error("Appending three hundred lines to the run store failed.");
    }
    const append_body = (await append.json()) as { stored_line_count?: number };
    if (append_body.stored_line_count !== 300) {
      throw new Error(
        `Append must report 300 newly stored lines; got ${append_body.stored_line_count}.`,
      );
    }
    const duplicate_append = await stub.fetch("https://run-store/append", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lines }),
    });
    if (!duplicate_append.ok) {
      throw new Error("Re-sending the same three hundred lines must still succeed.");
    }
    const dup_body = (await duplicate_append.json()) as {
      stored_line_count?: number;
    };
    if (dup_body.stored_line_count !== 0) {
      throw new Error(
        `Re-sending the same lines must store zero new rows; got ${dup_body.stored_line_count}.`,
      );
    }
    const read = await stub.fetch("https://run-store/read_after_display_number", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ display_number_n: 0 }),
    });
    if (!read.ok) {
      throw new Error("Reading all stored volume-probe lines failed.");
    }
    const body = (await read.json()) as {
      lines: Array<{ logical_line_id: string }>;
    };
    assert_three_hundred_lines_stored_with_no_duplicates(body.lines);
  });
});
