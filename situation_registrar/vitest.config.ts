import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/gate/**/*.spec.ts"],
    fileParallelism: false,
    environment: "node",
  },
});
