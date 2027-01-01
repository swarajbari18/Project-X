import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

/** Registrar Bloom write/read stories — separate from Exact gate Vitest. */
export default defineWorkersConfig({
  test: {
    include: ["tests/stories/**/*.spec.ts"],
    poolOptions: {
      workers: {
        wrangler: {
          configPath: "./tests/stories/wrangler_for_registrar_stories.toml",
        },
        singleWorker: true,
        isolatedStorage: false,
      },
    },
  },
});
