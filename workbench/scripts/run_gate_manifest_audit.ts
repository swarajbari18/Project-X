/**
 * GT1/GT2/GT4: manifest rows match the law table; each locked test id appears once.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  all_locked_manifest_test_ids_in_gate_manifest,
  gate_forbidden_scan_manifest_row,
  gate_production_bundle_scan_manifest_row,
  gate_vitest_specs_bound_to_locked_manifest_rows,
} from "../tests/gate/locked_gate_manifest_correlation";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workbenchRoot = path.resolve(__dirname, "..");
const manifestPath = path.join(
  workbenchRoot,
  "tests/gate/gate_test_manifest.tsv",
);

const LAW_ROWS: Record<
  string,
  { given: string; when: string; then: string }
> = {
  "TS4-a": {
    given:
      "Bloom and Bob are loaded. Bob has record B-1, only in Bob's store.",
    when: "Test code acting as Bloom asks for B-1.",
    then: "Refused with product refusal (outcome: refused). Nothing of Bob's is in the response.",
  },
  "CL3-a": {
    given:
      "business_calendar_clock_for_priya is Thursday 09:00. wait_timer_clock_for_same_situation is Thursday 08:00.",
    when: "Only the first clock is advanced to Thursday 10:00.",
    then: "The second clock still reads Thursday 08:00.",
  },
  "RS3-a": {
    given: "A component's code. In this plan, sample code.",
    when: "The scan reads its imports.",
    then: "No import of the run store.",
  },
  "DL4-a": {
    given:
      "Gate Vitest pool uses a minimal watched stub Worker with dev log service binding.",
    when: "One request hits the wrapped stub and attempts a dev log batch.",
    then: "Status 200 and response body byte-identical to the locked healthy JSON probe body.",
  },
  "DL8-a": {
    given: "A reference consumer Worker is built production-shaped.",
    when: "The gate script reads the emitted bundle as UTF-8.",
    then: "None of the locked dev log runtime symbol names appear in the bundle text.",
  },
};

function normalizeManifestField(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.;]/g, "")
    .trim();
}

function fail(message: string): never {
  console.error(`workbench-gate (manifest audit): ${message}`);
  process.exit(1);
}

if (!fs.existsSync(manifestPath)) {
  fail(`Missing gate manifest at tests/gate/gate_test_manifest.tsv.`);
}

const lines = fs
  .readFileSync(manifestPath, "utf8")
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l.length > 0);

const manifestById = new Map<string, { input: string; expected: string }>();

for (const line of lines) {
  const parts = line.split("\t");
  if (parts.length !== 3) {
    fail(`Manifest line must be test id, input, expected (tab-separated): ${line}`);
  }
  const [testId, input, expected] = parts;
  if (manifestById.has(testId)) {
    fail(`Manifest lists test id ${testId} more than once.`);
  }
  manifestById.set(testId, { input, expected });
}

for (const id of all_locked_manifest_test_ids_in_gate_manifest) {
  if (!manifestById.has(id)) {
    fail(`Manifest is missing locked test id ${id} from gate manifest scope.`);
  }
}

for (const id of manifestById.keys()) {
  if (
    !all_locked_manifest_test_ids_in_gate_manifest.includes(
      id as (typeof all_locked_manifest_test_ids_in_gate_manifest)[number],
    )
  ) {
    fail(
      `Manifest contains test id ${id} outside locked gate scope; update the plan before adding ids.`,
    );
  }
}

for (const id of all_locked_manifest_test_ids_in_gate_manifest) {
  const law = LAW_ROWS[id];
  const row = manifestById.get(id)!;
  const manifestGivenWhen = `${row.input}`;
  const manifestThen = row.expected;

  if (
    !normalizeManifestField(manifestGivenWhen).includes(
      normalizeManifestField(law.given).slice(0, 40),
    )
  ) {
    fail(
      `Manifest input for ${id} does not match the plan Given/When story (GT4).`,
    );
  }
  if (id === "RS3-a") {
    if (!normalizeManifestField(manifestThen).includes("run store")) {
      fail(`Manifest expected for RS3-a must require no run store import.`);
    }
  } else if (id === "TS4-a") {
    if (
      !normalizeManifestField(manifestThen).includes("refused") ||
      !normalizeManifestField(manifestThen).includes("bob")
    ) {
      fail(`Manifest expected for TS4-a must require refused and no Bob payload.`);
    }
  } else if (id === "CL3-a") {
    if (
      !normalizeManifestField(manifestThen).includes("08:00") ||
      !normalizeManifestField(manifestThen).includes("wait_timer")
    ) {
      fail(
        `Manifest expected for CL3-a must require wait_timer still at Thursday 08:00.`,
      );
    }
  } else if (id === "DL4-a") {
    if (
      !normalizeManifestField(manifestThen).includes("200") ||
      !normalizeManifestField(manifestThen).includes("byte")
    ) {
      fail(`Manifest expected for DL4-a must require status 200 and identical body.`);
    }
  } else if (id === "DL8-a") {
    if (!normalizeManifestField(manifestThen).includes("record_dev_log_moment")) {
      fail(
        `Manifest expected for DL8-a must list forbidden dev log runtime symbol names.`,
      );
    }
  }
}

const idsInCorrelation = new Set<string>();
for (const row of gate_vitest_specs_bound_to_locked_manifest_rows) {
  if (idsInCorrelation.has(row.plan_test_id)) {
    fail(`Vitest correlation lists ${row.plan_test_id} more than once (GT2).`);
  }
  idsInCorrelation.add(row.plan_test_id);
  const specAbs = path.join(workbenchRoot, row.vitest_spec_relative_path);
  if (!fs.existsSync(specAbs)) {
    fail(
      `Vitest spec for manifest row ${row.plan_test_id} missing at ${row.vitest_spec_relative_path}.`,
    );
  }
}

idsInCorrelation.add(gate_forbidden_scan_manifest_row.plan_test_id);
idsInCorrelation.add(gate_production_bundle_scan_manifest_row.plan_test_id);

const sampleAbs = path.join(
  workbenchRoot,
  gate_forbidden_scan_manifest_row.sample_product_path_relative_to_workbench,
);
if (!fs.existsSync(sampleAbs)) {
  fail(`RS3-a sample product path missing at ${sampleAbs}.`);
}

const bundleScriptAbs = path.join(
  workbenchRoot,
  gate_production_bundle_scan_manifest_row.gate_script_relative_path,
);
if (!fs.existsSync(bundleScriptAbs)) {
  fail(`DL8-a gate script missing at ${bundleScriptAbs}.`);
}

if (idsInCorrelation.size !== all_locked_manifest_test_ids_in_gate_manifest.length) {
  fail("Not every manifest id is bound exactly once in gate correlation (GT2).");
}

console.log(
  `workbench-gate (manifest audit): ${manifestPath.replace(workbenchRoot + path.sep, "workbench/")} matches locked rows for TS4-a, CL3-a, RS3-a, DL4-a, DL8-a; test ids once each — ok`,
);