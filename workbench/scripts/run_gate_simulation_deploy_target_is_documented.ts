/**
 * SD1: one documented simulation deploy target; resources not shared with
 * beta/production; no secrets in this public repo.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workbenchRoot = path.resolve(__dirname, "..");
const docPath = path.join(
  workbenchRoot,
  "simulation_deploy/SIMULATION_DEPLOY_TARGET.md",
);
const programToml = path.join(
  workbenchRoot,
  "simulation_deploy/wrangler.simulation.workbench_program.toml",
);
const serviceToml = path.join(
  workbenchRoot,
  "simulation_deploy/wrangler.simulation.dev_log_service.toml",
);

function fail(message: string): never {
  console.error(`workbench-gate (simulation deploy target): ${message}`);
  process.exit(1);
}

for (const file of [docPath, programToml, serviceToml]) {
  if (!fs.existsSync(file)) {
    fail(`Missing simulation deploy artifact at ${file}`);
  }
}

const doc = fs.readFileSync(docPath, "utf8");
if (!doc.toLowerCase().includes("simulation")) {
  fail("Simulation deploy doc must name the simulation target.");
}
if (!doc.toLowerCase().includes("not beta") && !doc.includes("Not beta")) {
  fail("Simulation deploy doc must say the target is not beta.");
}
if (
  !doc.toLowerCase().includes("not production") &&
  !doc.includes("Not production")
) {
  fail("Simulation deploy doc must say the target is not production.");
}
if (!doc.includes("WORKBENCH_SIMULATION_BASE_URL")) {
  fail("Simulation deploy doc must name WORKBENCH_SIMULATION_BASE_URL.");
}
if (!doc.toLowerCase().includes("secret")) {
  fail("Simulation deploy doc must say secrets stay out of this public repo.");
}

const program = fs.readFileSync(programToml, "utf8");
const service = fs.readFileSync(serviceToml, "utf8");
if (!program.includes("workbench-program-simulation")) {
  fail("Simulation program Wrangler name must stay simulation-prefixed.");
}
if (!service.includes("workbench-dev-log-service-simulation")) {
  fail("Simulation dev log service Wrangler name must stay simulation-prefixed.");
}
if (/api[_-]?token|CLOUDFLARE_API|secret\s*=\s*"[^"]+/i.test(program + service)) {
  fail("Simulation Wrangler configs must not embed secrets.");
}
if (
  !program.includes('script_name = "workbench-dev-log-service-simulation"')
) {
  fail(
    "Simulation program RUN_STORE must bind the log-service Worker via script_name so append and poll share one store.",
  );
}
const program_claims_local_run_store_owner =
  /new_sqlite_classes\s*=\s*\[[^\]]*Tier1RunStoreDurableObject/s.test(program);
const program_deleted_local_run_store =
  /deleted_classes\s*=\s*\[[^\]]*Tier1RunStoreDurableObject/s.test(program);
if (program_claims_local_run_store_owner && !program_deleted_local_run_store) {
  fail(
    "Simulation program must not keep Tier1RunStoreDurableObject as a locally owned sqlite class; delete it after any historical migration and leave ownership on the log service.",
  );
}
if (!/new_sqlite_classes\s*=\s*\[[^\]]*Tier1RunStoreDurableObject/s.test(service)) {
  fail(
    "Simulation log service must own Tier1RunStoreDurableObject in its sqlite migrations.",
  );
}

console.log(
  "workbench-gate (simulation deploy target): documented simulation-only target — ok",
);
