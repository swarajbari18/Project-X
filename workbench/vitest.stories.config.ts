import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

/** Hand stories only — separate from the gate suite so Durable Objects stay stable. */
export default defineWorkersConfig({
  test: {
    include: ["tests/stories/**/*.spec.ts"],
    poolOptions: {
      workers: {
        wrangler: { configPath: "./tests/gate/wrangler_for_gate_vitest.toml" },
        singleWorker: true,
        isolatedStorage: false,
      },
    },
  },
});
