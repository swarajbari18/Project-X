import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";

import {
  assert_http_body_unchanged_when_dev_log_path_misbehaves,
  locked_http_body_when_logging_probe_runs,
  wrong_body_that_would_pass_a_loose_gate,
} from "./logging_must_not_change_http_answer_when_dev_log_fails";

describe("Logging must not change the HTTP answer when dev log push fails or succeeds", () => {
  it("returns the locked JSON body when the dev log service accepts batches", async () => {
    const response = await SELF.fetch(
      "http://example.com/dl4-logging-probe-with-healthy-dev-log-service",
    );
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(() =>
      assert_http_body_unchanged_when_dev_log_path_misbehaves(body),
    ).not.toThrow();
    expect(body).toBe(locked_http_body_when_logging_probe_runs);
  });

  it("would reject the wrong body, so the check is not loose", () => {
    // The broken version is switched on here: a wrong body must fail the same assertion.
    expect(() =>
      assert_http_body_unchanged_when_dev_log_path_misbehaves(
        wrong_body_that_would_pass_a_loose_gate(),
      ),
    ).toThrow();
  });

  it("returns the same locked JSON body when the dev log service rejects every batch", async () => {
    const response = await SELF.fetch(
      "http://example.com/dl4-logging-probe-with-dev-log-service-outage",
    );
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(() =>
      assert_http_body_unchanged_when_dev_log_path_misbehaves(body),
    ).not.toThrow();
    expect(body).toBe(locked_http_body_when_logging_probe_runs);
  });
});