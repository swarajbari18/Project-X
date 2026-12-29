#!/usr/bin/env node
/**
 * Deploy the workbench to the one documented simulation target (SD1).
 * Never deploys beta or production. Requires Wrangler auth outside this repo.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workbenchRoot = path.resolve(__dirname, "..");

function run(label, args) {
  console.log(`workbench-deploy-simulation: ${label}`);
  const result = spawnSync("npx", ["wrangler", ...args], {
    cwd: workbenchRoot,
    stdio: "inherit",
    // WORKBENCH_STAGE=simulation so the build step runs for this deploy (DL31, PR12, SD1).
    env: { ...process.env, WORKBENCH_STAGE: "simulation" },
  });
  if (result.status !== 0) {
    console.error(
      `workbench-deploy-simulation: ${label} failed (exit ${result.status ?? "unknown"}). Check Wrangler login for the simulation Cloudflare account only.`,
    );
    process.exit(result.status ?? 1);
  }
}

run("deploy simulation dev log service", [
  "deploy",
  "--config",
  "simulation_deploy/wrangler.simulation.dev_log_service.toml",
]);
run("deploy simulation workbench program", [
  "deploy",
  "--config",
  "simulation_deploy/wrangler.simulation.workbench_program.toml",
]);

console.log(
  "workbench-deploy-simulation: both simulation Workers deployed. Set WORKBENCH_SIMULATION_BASE_URL to the workbench program URL for requires_simulation gate rows.",
);
