/**
 * GT3: the Workers-test-pool way to run one gate row under one broken version made in memory.
 *
 * The named piece of one product file's text is replaced by the Vite plugin, for this process
 * only; nothing on disk changes. The row and the case it checks are handed to the worker as
 * bindings, because the host environment does not reach the Workers pool by itself.
 */
import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

import { one_broken_version_vite_plugin } from "./load_one_broken_version_in_memory";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

const raw_broken_version = process.env[ENV_NAME_OF_THE_ONE_BROKEN_VERSION]?.trim() ?? "";
const broken_version: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

export default defineWorkersConfig({
  plugins: [one_broken_version_vite_plugin(broken_version)],
  test: {
    include: ["tests/gate/**/*.spec.ts"],
    fileParallelism: false,
    poolOptions: {
      workers: {
        wrangler: { configPath: "./wrangler_for_gate_vitest.toml" },
        singleWorker: true,
        isolatedStorage: false,
        miniflare: {
          bindings: {
            [ENV_NAME_OF_THE_ONE_BROKEN_VERSION]: raw_broken_version,
            WB_BROKEN_VERSION_HELPER_CHECK_CASE:
              process.env.WB_BROKEN_VERSION_HELPER_CHECK_CASE ?? "",
          },
        },
      },
    },
  },
});
