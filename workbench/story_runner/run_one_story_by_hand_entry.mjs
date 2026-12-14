#!/usr/bin/env node
/**
 * PR5 workbench-story — run one story id by hand through starters and the
 * sample watched entry (open item 9).
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workbenchRoot = path.resolve(__dirname, "..");

const STORY_SPECS_BY_ID = {
  hand_story_one_finished_watched_call_on_sample_entry:
    "tests/stories/hand_story_one_finished_watched_call_on_sample_entry.spec.ts",
};

const storyId = process.argv[2];
if (!storyId) {
  console.error(
    "workbench-story: pass one story id, for example hand_story_one_finished_watched_call_on_sample_entry",
  );
  process.exit(2);
}

const specRelative = STORY_SPECS_BY_ID[storyId];
if (!specRelative) {
  console.error(
    `workbench-story: unknown story id "${storyId}". Known: ${Object.keys(STORY_SPECS_BY_ID).join(", ")}`,
  );
  process.exit(1);
}

const result = spawnSync(
  "npx",
  ["vitest", "run", "--config", "vitest.stories.config.ts", specRelative],
  {
    cwd: workbenchRoot,
    stdio: "inherit",
    env: process.env,
  },
);

if (result.error) {
  console.error(
    `workbench-story: failed to start Vitest for ${storyId}: ${result.error.message}`,
  );
  process.exit(1);
}

process.exit(result.status === null ? 1 : result.status);
