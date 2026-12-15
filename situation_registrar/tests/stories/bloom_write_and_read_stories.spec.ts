/**
 * Both Bloom stories share one Vitest file so the Workers pool keeps Durable
 * Objects stable (reloading a second spec file invalidates stubs).
 */

import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  BLOOM_WRITE_STORY_ID,
  run_bloom_write_story_checks_save_freshness_then_starts_delivery,
} from "./bloom_write_story_checks_save_freshness_then_starts_delivery";
import {
  BLOOM_READ_STORY_ID,
  run_bloom_read_story_tip_and_person_file_hold_for_version,
} from "./bloom_read_story_tip_and_person_file_hold_for_version";

describe("Situation Registrar Bloom write and read stories under tier 1", () => {
  it(BLOOM_WRITE_STORY_ID, async () => {
    const result =
      await run_bloom_write_story_checks_save_freshness_then_starts_delivery(
        env,
      );
    if (
      result.outer_chain_steps.join(">") !==
      "write_checks>situation_save>save_path_freshness>notice_delivery"
    ) {
      throw new Error(
        `Bloom write story chain must be checks → save → freshness → delivery start; got ${result.outer_chain_steps.join(" → ")}.`,
      );
    }
    if (
      result.tier_1_run_store_line_count < 1 ||
      result.run_ended_line_count < 1
    ) {
      throw new Error(
        "Bloom write story must leave a tier-1 run with run ended on the run store.",
      );
    }
    if (result.tip_newest_version !== 1) {
      throw new Error("Bloom write story tip must hold version 1.");
    }
  });

  it(BLOOM_READ_STORY_ID, async () => {
    const result =
      await run_bloom_read_story_tip_and_person_file_hold_for_version(env);
    if (result.tip_newest_version !== 1) {
      throw new Error(
        `Bloom read story tip must be version 1; got ${result.tip_newest_version}.`,
      );
    }
    if (result.person_file_version_held !== 1) {
      throw new Error(
        `Bloom read story person-file hold must be version 1; got ${result.person_file_version_held}.`,
      );
    }
    if (
      result.tier_1_run_store_line_count < 1 ||
      result.run_ended_line_count < 1
    ) {
      throw new Error(
        "Bloom read story must leave a tier-1 run with run ended on the run store.",
      );
    }
  });
});
