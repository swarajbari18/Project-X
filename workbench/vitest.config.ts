import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

// Host shell env does not reach the Workers Vitest pool automatically. Pass the
// simulation base URL through at config load so requires_simulation rows can run.
const simulation_base_url_from_host =
  process.env.WORKBENCH_SIMULATION_BASE_URL?.trim() ?? "";

export default defineWorkersConfig({
  test: {
    // Gate suite only. Hand stories run via `npm run workbench-story` (separate Vitest
    // invocation) so they do not share the singleWorker Durable Object runtime with gate.
    include: ["tests/gate/**/*.spec.ts"],
    fileParallelism: false,
    env: {
      WORKBENCH_SIMULATION_BASE_URL: simulation_base_url_from_host,
    },
    poolOptions: {
      workers: {
        wrangler: { configPath: "./tests/gate/wrangler_for_gate_vitest.toml" },
        singleWorker: true,
        isolatedStorage: false,
        miniflare: {
          bindings: {
            WORKBENCH_SIMULATION_BASE_URL: simulation_base_url_from_host,
          },
        },
      },
    },
  },
});
