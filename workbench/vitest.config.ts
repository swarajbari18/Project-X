import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

export default defineWorkersConfig({
  test: {
    include: ["tests/gate/**/*.spec.ts"],
    poolOptions: {
      workers: {
        wrangler: { configPath: "./tests/gate/wrangler_for_gate_vitest.toml" },
        singleWorker: true,
        isolatedStorage: false,
      },
    },
  },
});