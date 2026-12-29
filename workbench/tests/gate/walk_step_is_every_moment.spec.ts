import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";
import { assert_the_walk_is_every_recorded_moment } from "./walk_step_is_every_moment";

/**
 * 10.6-walk-step-is-every-moment (WB4, WB13; screen §10.2 and §10.4; table 1.4): a finished
 * run's walk is every recorded moment of table 1.4, one step each, in DL11 order, each step on
 * the box of its call and saying in words what it is. The run is made by hand with the gate's
 * line harness and read by the real layout builder; a save is a mark, not a step.
 *
 * The broken versions are made in memory, each alone (GT3): one kind's step dropped, and a
 * step in the wrong order. Both must fail the row by its own words.
 */

const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

describe("10.6-walk-step-is-every-moment", () => {
  it("every recorded moment of the run is exactly one step, in display order, with its box and its words", async () => {
    await run_one_row_with_its_broken_version(wanted, {
      prepare: () => {},
      expect_the_row: () => {
        assert_the_walk_is_every_recorded_moment();
      },
    });
  });
});
