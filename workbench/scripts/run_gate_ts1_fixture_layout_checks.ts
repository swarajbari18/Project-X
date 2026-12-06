/**
 * Piece 5 gate: TS1 Bloom/Bob load plus ST fixture layout (formerly in piece 3).
 * Behavioral TS4-a judgments run in Vitest; not duplicated here.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { load_fresh_bloom_and_bob_for_gate_and_stories } from "../../simulated_businesses/fixture/load_fresh_bloom_and_bob_for_gate_and_stories";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workbenchRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(workbenchRoot, "..");

function fail(message: string): never {
  console.error(`workbench-gate (TS1 and fixture layout): ${message}`);
  process.exit(1);
}

const bloomDir = path.join(repoRoot, "simulated_businesses", "bloom");
const bobDir = path.join(repoRoot, "simulated_businesses", "bob");
const fixtureDir = path.join(repoRoot, "simulated_businesses", "fixture");
if (!fs.existsSync(bloomDir) || !fs.statSync(bloomDir).isDirectory()) {
  fail(
    "Bloom must live in simulated_businesses/bloom at the repository root (beside workbench, not inside it).",
  );
}
if (!fs.existsSync(bobDir) || !fs.statSync(bobDir).isDirectory()) {
  fail(
    "Bob must live in simulated_businesses/bob at the repository root (beside workbench, not inside it).",
  );
}
if (!fs.existsSync(fixtureDir) || !fs.statSync(fixtureDir).isDirectory()) {
  fail(
    "The shared Bloom-and-Bob fixture entry must live under simulated_businesses/fixture/.",
  );
}
if (bloomDir.startsWith(workbenchRoot)) {
  fail("Bloom must not live under the workbench package folder.");
}
if (bobDir.startsWith(workbenchRoot)) {
  fail("Bob must not live under the workbench package folder.");
}
const rootTests = path.join(repoRoot, "tests");
if (fs.existsSync(rootTests)) {
  fail("The repository root must not have a top-level tests/ folder.");
}

const loaded = load_fresh_bloom_and_bob_for_gate_and_stories();
if (loaded.bloom_context.which_test_business_this_call_is_for !== "bloom") {
  fail(
    "Every gate run must load Bloom: bloom_context.which_test_business_this_call_is_for must be bloom.",
  );
}
if (loaded.bob_context.which_test_business_this_call_is_for !== "bob") {
  fail(
    "Every gate run must load Bob: bob_context.which_test_business_this_call_is_for must be bob.",
  );
}

console.log(
  "workbench-gate (TS1 and fixture layout): Bloom and Bob beside workbench, shared fixture, both shops loaded — ok",
);