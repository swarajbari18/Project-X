import fs from "node:fs";
import path from "node:path";

export type WorkbenchTomlReadResult = {
  whether_instrumentation_runs: boolean;
  ignore_folders: string[];
  ignore_files: string[];
};

export function read_workbench_toml_for_watch_globs(
  consumerRoot: string,
): WorkbenchTomlReadResult {
  const tomlPath = path.join(consumerRoot, "workbench.toml");
  if (!fs.existsSync(tomlPath)) {
    throw new Error(`missing workbench.toml at consumer root ${consumerRoot}`);
  }
  const text = fs.readFileSync(tomlPath, "utf8");
  const instrumentationMatch = text.match(
    /whether_instrumentation_runs\s*=\s*(true|false)/,
  );
  if (!instrumentationMatch) {
    throw new Error(
      `workbench.toml at ${consumerRoot} must set whether_instrumentation_runs`,
    );
  }
  return {
    whether_instrumentation_runs: instrumentationMatch[1] === "true",
    ignore_folders: [],
    ignore_files: [],
  };
}