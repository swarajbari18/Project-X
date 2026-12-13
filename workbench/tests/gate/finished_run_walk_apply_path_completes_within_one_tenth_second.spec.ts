import { describe, it } from "vitest";
import {
  assert_finished_run_walk_apply_path_within_100_ms,
  measure_finished_run_walk_apply_path_ms,
} from "./finished_run_walk_apply_path_completes_within_one_tenth_second";

describe("finished run walk apply path latency", () => {
  it("completes DOM patch within one tenth of a second without a real browser", () => {
    const elapsed = measure_finished_run_walk_apply_path_ms();
    assert_finished_run_walk_apply_path_within_100_ms(elapsed);
  });
});
