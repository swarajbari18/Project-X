import { describe, it } from "vitest";

import { env } from "cloudflare:test";

import { WatchedRecordingContext } from "../../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import the_fixture_source from "./a_fixture_data_class_with_a_public_constructor.ts?raw";
import {
  assert_no_product_data_class_exposes_a_public_constructor_without_create,
  assert_the_create_refuses_a_tier_1_context_with_no_recording_key,
  data_classes_with_a_public_constructor_without_create,
  type OneProductSource,
} from "./refuse_a_product_data_class_with_a_public_constructor";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * T22 (low_level_spec.md:1419, PR17 :136): create a data object with a wrong input. The subject
 * class is `WatchedRecordingContext`, called as `WatchedRecordingContext.create` with a
 * `tier_1` input that has an empty recording key: `create` throws, and no object exists.
 *
 * The same spec scans every product data class for a public constructor without `create`. Its
 * broken version is the fixture class under `workbench/tests/gate/` with a public constructor:
 * the scan is run over that class too, and it must refuse it by the scan's own words.
 *
 * The product source files are read as text through a build-time glob, loaded on demand: the
 * broken version of the create joint replaces text in one of those files, and a file loaded as
 * raw text must not be the file being replaced. The create joint runs first and alone under its
 * broken version; the scan runs in the healthy run.
 */
const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

/**
 * Every product source file, as text, under the folders that hold product code (never tests,
 * scripts, simulation deploy files or the written-scope folder). `?raw` is resolved when the
 * spec is built and each file is loaded when it is asked for, so the scan reads exactly what is
 * on disk and a file is only loaded when the scan runs.
 */
const every_product_source_module = (
  import.meta as unknown as {
    glob: (
      pattern: string,
      options: { query: string; import: string },
    ) => Record<string, () => Promise<string>>;
  }
).glob(
  "../../{clocks,config,dev_log_machinery,dev_log_service,run_store,starters,story_runner,whiteboard,workbench_program}/**/*.ts",
  { query: "?raw", import: "default" },
);

async function every_product_source(): Promise<OneProductSource[]> {
  return await Promise.all(
    Object.entries(every_product_source_module).map(async ([path, load]) => ({
      path: path.replace(/^\.\.\/\.\.\//, ""),
      source: await load(),
    })),
  );
}

describe("T22", () => {
  it("create refuses a tier_1 context with no recording key, and the scan refuses a data class with a public constructor", async () => {
    await run_one_row_with_its_broken_version(wanted, {
      prepare: () => {},
      expect_the_row: async () => {
        assert_the_create_refuses_a_tier_1_context_with_no_recording_key(() =>
          WatchedRecordingContext.create({
            which_watched_recording_tier: "tier_1",
            recording_key_for_tier_1: "",
            ephemeral_watch_key_for_tier_2: "",
            thing_name_for_home_row: "T22",
            attempt_number_for_thing: 1,
            how_this_run_was_started_when_known: "gate",
          }),
        );
        if (wanted) {
          // This run proves the create joint's broken version; the scan is checked in the
          // healthy run, where no product file is replaced.
          return;
        }
        const sources = await every_product_source();
        if (sources.length === 0) {
          throw new Error("The scan: no product source was read, so the scan proves nothing.");
        }
        assert_no_product_data_class_exposes_a_public_constructor_without_create(sources);
        // The broken version: a fixture class under tests/gate with a public constructor. The
        // scan must refuse it by its own words; a scan that passes it proves nothing.
        const refused = data_classes_with_a_public_constructor_without_create([
          {
            path: "tests/gate/a_fixture_data_class_with_a_public_constructor.ts",
            source: the_fixture_source,
          },
        ]);
        if (refused.length !== 1 || !refused[0]!.includes("FixtureDataClassWithAPublicConstructor")) {
          throw new Error(
            `The scan: the fixture class with a public constructor must be refused, or the broken version cannot be switched on; it refused ${JSON.stringify(refused)}.`,
          );
        }
      },
    });
  });
});
