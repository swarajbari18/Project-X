/**
 * GT1/GT2/GT4: manifest rows match the law table; each locked test id appears once.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  all_locked_manifest_test_ids_in_gate_manifest,
  gate_forbidden_scan_manifest_row,
  gate_node_scripts_bound_to_locked_manifest_rows,
  gate_production_bundle_scan_manifest_row,
  gate_whiteboard_program_only_scan_manifest_row,
  gate_development_shaped_watched_instrumentation_manifest_row,
  gate_simulation_deploy_target_manifest_row,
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
  "RS4-a": {
    given: "The run store holds line 1 went in, line 2 changed, line 3 came out.",
    when: "The page asks what comes after number 1.",
    then: "Exactly line 2 changed, then line 3 came out.",
  },
  "RS6-a": {
    given: "One run.",
    when: "300 lines are sent.",
    then: "300 are stored, with no duplicates.",
  },
  "DL1-a": {
    given: "Logging is on. Starters open a tier-1 watched recording.",
    when: "One watched call records went in and came out.",
    then: "Those lines are in the run store with core fields for that recording key.",
  },
  "DL11-a": {
    given: "outer_for_display_order_test / inner_for_display_order_test. Child lines may arrive first.",
    when: "The run store is read in display order.",
    then: "Order matches the call tree, not arrival.",
  },
  "RS8-a": {
    given: "Parent went-in and came-out already stored. A mid-rank child line is inserted.",
    when: "Display numbers are assigned on append.",
    then: "Assignment path is shift_on_insert; parent came-out display number bumps; fallback-only non-fast fails this check.",
  },
  "WB13-a": {
    given: "A finished run with many walk steps.",
    when: "Client apply path runs once (Vitest, no browser).",
    then: "Wall time from handler entry to DOM patch complete ≤ 100 ms.",
  },
  "CFG2-a": {
    given: "The quiet laptop profile, then the full simulation profile.",
    when: "The whiteboard is opened under each.",
    then: "Hidden under the first, shown under the second.",
  },
  "ST5-a": {
    given: "Whiteboard client modules under workbench/whiteboard/.",
    when: "Gate scans imports and HTTP call sites.",
    then: "No import of run-store, log-service, or scratch-buffer paths. Poll, profile, and action requests use only workbench program relative routes.",
  },
  "GT11-a": {
    given:
      "Development-shaped compile of a consumer with workbench.toml covering known exported functions in the reference tree.",
    when: "Gate reads emitted development-shaped bundle and resolved watch paths.",
    then: "Instrumentation evidence (run_call_inside_its_frame) for those watched functions; empty plan / mismatch fails.",
  },
  "SD1-a": {
    given:
      "Simulation deploy documentation and simulation-prefixed Wrangler configs in workbench/simulation_deploy/.",
    when: "Gate reads the deploy target doc and configs.",
    then: "One simulation target documented; not shared with beta/production; no secrets embedded; WORKBENCH_SIMULATION_BASE_URL named.",
  },
  "SD3-a": {
    given: "Alarm scheduled for named clock C at instant T on Durable Object X.",
    when: "Advance C to T with no wall sleep.",
    then: "X alarm handler ran exactly once; advancing another clock does not fire X.",
  },
  "SD4-a": {
    given:
      "Deployed simulation with WORKBENCH_SIMULATION_BASE_URL set; watched fetch returns after registering waitUntil flush of a dev-log batch.",
    when: "Gate runs the requires_simulation waitUntil proof against that base URL.",
    then: "Those lines are in the run store. Tagged requires_simulation; skips when env unset.",
  },
  "10.2-this-method-is-watched": {
    given:
      "A method of a watched class calls another method of the same class through this.",
    when: "Read the stored lines.",
    then: "The inner call is a function_went_in and a function_came_out of that method, under the caller, and no outside-call line stands for it; a call the compiler cannot resolve is stored as an outside call.",
  },
  "10.2-dedupe-after-a-display-shift": {
    given:
      "The page holds some lines; a later delivery makes a DL11 correction that shifts their display numbers past the number the page last asked for; the page polls again and names the lines it holds in client_known_line_identities as { program, number }.",
    when: "Read the answer.",
    then: "Every line whose display number is above N and that the page does not hold is there, and no line it holds comes a second time.",
  },
  "10.1-down": {
    given: "Measures two of the four reachability cases.",
    when: "Log service only down: poll. Page cannot reach the workbench program: poll.",
    then: "The two cases' words are exactly the law's words; the run store stays reachable while only the log service is down; the run store only down and both down cases are measured at piece 10.3 by 10.3-run-store-down and 10.3-both-down.",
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

  if (!law) {
    // Rows whose law text is not copied here: the manifest must still say something real.
    if (normalizeManifestField(manifestGivenWhen).length < 10 || normalizeManifestField(manifestThen).length < 8) {
      fail(`Manifest row for ${id} is too thin to be a check (GT4).`);
    }
    continue;
  }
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
    if (!normalizeManifestField(manifestThen).includes("make_one_line")) {
      fail(
        `Manifest expected for DL8-a must list forbidden dev log runtime symbol names.`,
      );
    }
  } else if (id === "RS4-a") {
    if (
      !normalizeManifestField(manifestThen).includes("changed") ||
      !normalizeManifestField(manifestThen).includes("came out")
    ) {
      fail(`Manifest expected for RS4-a must require changed then came out.`);
    }
  } else if (id === "RS6-a") {
    if (
      !normalizeManifestField(manifestThen).includes("300") ||
      !normalizeManifestField(manifestThen).includes("duplicate")
    ) {
      fail(`Manifest expected for RS6-a must require 300 stored with no duplicates.`);
    }
  } else if (id === "DL1-a") {
    if (
      !normalizeManifestField(manifestThen).includes("run store") ||
      !normalizeManifestField(manifestThen).includes("recording key")
    ) {
      fail(`Manifest expected for DL1-a must require run store lines for the recording key.`);
    }
  } else if (id === "DL11-a") {
    if (
      !normalizeManifestField(manifestThen).includes("tree") ||
      !normalizeManifestField(manifestThen).includes("arrival")
    ) {
      fail(`Manifest expected for DL11-a must require tree order not arrival.`);
    }
  } else if (id === "RS8-a") {
    if (
      !normalizeManifestField(manifestThen).includes("shift") ||
      !normalizeManifestField(manifestThen).includes("fallback")
    ) {
      fail(`Manifest expected for RS8-a must require shift path and reject fallback-only.`);
    }
  } else if (id === "WB13-a") {
    if (
      !normalizeManifestField(manifestThen).includes("100") ||
      !normalizeManifestField(manifestThen).includes("dom")
    ) {
      fail(`Manifest expected for WB13-a must require ≤ 100 ms DOM patch.`);
    }
  } else if (id === "CFG2-a") {
    if (
      !normalizeManifestField(manifestThen).includes("hidden") ||
      !normalizeManifestField(manifestThen).includes("shown")
    ) {
      fail(`Manifest expected for CFG2-a must require hidden then shown.`);
    }
  } else if (id === "ST5-a") {
    if (
      !normalizeManifestField(manifestThen).includes("workbench") ||
      !normalizeManifestField(manifestThen).includes("import")
    ) {
      fail(
        `Manifest expected for ST5-a must require program-only routes and no forbidden imports.`,
      );
    }
  } else if (id === "GT11-a") {
    if (
      !normalizeManifestField(manifestThen).includes("run_call_inside_its_frame") ||
      !normalizeManifestField(manifestThen).includes("mismatch")
    ) {
      fail(
        `Manifest expected for GT11-a must require run_call_inside_its_frame evidence and mismatch failure.`,
      );
    }
  } else if (id === "SD1-a") {
    if (
      !normalizeManifestField(manifestThen).includes("simulation") ||
      !normalizeManifestField(manifestThen).includes("secret")
    ) {
      fail(
        `Manifest expected for SD1-a must require simulation-only target and no secrets.`,
      );
    }
  } else if (id === "SD3-a") {
    if (
      !normalizeManifestField(manifestThen).includes("exactly once") ||
      !normalizeManifestField(manifestThen).includes("another clock")
    ) {
      fail(
        `Manifest expected for SD3-a must require exactly-once fire and other-clock isolation.`,
      );
    }
  } else if (id === "SD4-a") {
    if (
      !normalizeManifestField(manifestThen).includes("run store") ||
      !normalizeManifestField(manifestThen).includes("requires_simulation")
    ) {
      fail(
        `Manifest expected for SD4-a must require run store lines and requires_simulation tagging.`,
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

for (const row of gate_node_scripts_bound_to_locked_manifest_rows) {
  if (idsInCorrelation.has(row.plan_test_id)) {
    fail(`Gate correlation lists ${row.plan_test_id} more than once (GT2).`);
  }
  idsInCorrelation.add(row.plan_test_id);
  const scriptAbs = path.join(workbenchRoot, row.gate_script_relative_path);
  if (!fs.existsSync(scriptAbs)) {
    fail(`Gate script for manifest row ${row.plan_test_id} missing at ${row.gate_script_relative_path}.`);
  }
}

idsInCorrelation.add(gate_forbidden_scan_manifest_row.plan_test_id);
idsInCorrelation.add(gate_production_bundle_scan_manifest_row.plan_test_id);
idsInCorrelation.add(gate_whiteboard_program_only_scan_manifest_row.plan_test_id);
idsInCorrelation.add(
  gate_development_shaped_watched_instrumentation_manifest_row.plan_test_id,
);
idsInCorrelation.add(gate_simulation_deploy_target_manifest_row.plan_test_id);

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

const st5ScriptAbs = path.join(
  workbenchRoot,
  gate_whiteboard_program_only_scan_manifest_row.gate_script_relative_path,
);
if (!fs.existsSync(st5ScriptAbs)) {
  fail(`ST5-a gate script missing at ${st5ScriptAbs}.`);
}

const forbiddenScriptAbs = path.join(
  workbenchRoot,
  gate_forbidden_scan_manifest_row.gate_script_relative_path,
);
if (!fs.existsSync(forbiddenScriptAbs)) {
  fail(`RS3-a gate script missing at ${forbiddenScriptAbs}.`);
}

const gt11ScriptAbs = path.join(
  workbenchRoot,
  gate_development_shaped_watched_instrumentation_manifest_row
    .gate_script_relative_path,
);
if (!fs.existsSync(gt11ScriptAbs)) {
  fail(`GT11-a gate script missing at ${gt11ScriptAbs}.`);
}

const sd1ScriptAbs = path.join(
  workbenchRoot,
  gate_simulation_deploy_target_manifest_row.gate_script_relative_path,
);
if (!fs.existsSync(sd1ScriptAbs)) {
  fail(`SD1-a gate script missing at ${sd1ScriptAbs}.`);
}

if (idsInCorrelation.size !== all_locked_manifest_test_ids_in_gate_manifest.length) {
  fail("Not every manifest id is bound exactly once in gate correlation (GT2).");
}

console.log(
  `workbench-gate (manifest audit): ${manifestPath.replace(workbenchRoot + path.sep, "workbench/")} matches locked rows for ${all_locked_manifest_test_ids_in_gate_manifest.join(", ")}; test ids once each — ok`,
);