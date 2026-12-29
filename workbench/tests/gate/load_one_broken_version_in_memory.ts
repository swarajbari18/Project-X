/**
 * The loading half of GT3's one broken version in memory: it replaces one named piece of one
 * product file's text while the row loads the product, for that run only.
 *
 * Two ways a gate row loads the product are supported:
 * - the Workers test pool, through the Vite plugin this module returns for the pool's config;
 * - plain tsx, through Node's own module hooks, registered in the row before it imports the
 *   product.
 *
 * Both count the piece on disk first: it must occur exactly once, so a later code change
 * cannot quietly turn the fault off. This module runs in Node only; the row half is
 * `one_broken_version_in_memory.ts`.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { OneBrokenVersionInMemory } from "./one_broken_version_in_memory";
import { the_text_that_stands_in } from "./one_broken_version_in_memory";

export function workbench_folder(): string {
  return path.resolve(import.meta.dirname, "..", "..");
}

export function absolute_path_of(wanted: OneBrokenVersionInMemory): string {
  return path.join(workbench_folder(), wanted.file);
}

export function count_occurrences_in_the_file_on_disk(wanted: OneBrokenVersionInMemory): number {
  const absolute = absolute_path_of(wanted);
  if (!fs.existsSync(absolute)) {
    throw new Error(`BROKEN VERSION NOT MADE: the file does not exist: ${wanted.file}`);
  }
  return fs.readFileSync(absolute, "utf8").split(wanted.text).length - 1;
}

export function assert_the_piece_occurs_exactly_once_on_disk(
  wanted: OneBrokenVersionInMemory,
): void {
  const count = count_occurrences_in_the_file_on_disk(wanted);
  if (count !== 1) {
    throw new Error(
      `BROKEN VERSION NOT MADE: the text occurs ${count} times in ${wanted.file}, not once: ${wanted.text}`,
    );
  }
  console.log(
    `[one broken version] ${wanted.file} holds the named piece exactly once: ${wanted.text}`,
  );
}

/**
 * The Vite plugin for the Workers test pool. It replaces the piece in the module the pool
 * loads, and prints the file and the text it replaced. The replaced code prints the RAN
 * words itself, from whatever isolate it runs in.
 */
export function one_broken_version_vite_plugin(wanted: OneBrokenVersionInMemory | undefined): {
  name: string;
  enforce: "pre";
  transform: (
    code: string,
    id: string,
  ) => { code: string; map: null } | null;
} {
  const absolute = wanted ? absolute_path_of(wanted) : "";
  if (wanted) {
    assert_the_piece_occurs_exactly_once_on_disk(wanted);
  }
  return {
    name: "one-broken-version-in-memory",
    enforce: "pre",
    transform(code, id) {
      if (!wanted || id.split("?")[0] !== absolute) {
        return null;
      }
      const count = code.split(wanted.text).length - 1;
      if (count !== 1) {
        throw new Error(
          `BROKEN VERSION NOT MADE: the text occurs ${count} times in what the loader sees of ${wanted.file}, not once: ${wanted.text}`,
        );
      }
      console.log(
        `[one broken version] REPLACED once in ${wanted.file}: ${wanted.text}`,
      );
      return {
        code: code.replace(wanted.text, () => the_text_that_stands_in(wanted)),
        map: null,
      };
    },
  };
}

/**
 * Plain tsx: Node's own module hooks, registered in the row before the product is imported.
 * The file is read from disk and its named piece is replaced, then its types are stripped.
 */
export async function register_the_one_broken_version_hooks_for_plain_tsx(
  wanted: OneBrokenVersionInMemory | undefined,
): Promise<void> {
  if (!wanted) {
    return;
  }
  assert_the_piece_occurs_exactly_once_on_disk(wanted);
  const absolute = absolute_path_of(wanted);
  const { registerHooks, stripTypeScriptTypes } = await import("node:module");
  registerHooks({
    load(url, context, nextLoad) {
      if (!url.startsWith("file:") || path.resolve(fileURLToPath(url.split("?")[0])) !== absolute) {
        return nextLoad(url, context);
      }
      const on_disk = fs.readFileSync(absolute, "utf8");
      const count = on_disk.split(wanted.text).length - 1;
      if (count !== 1) {
        throw new Error(
          `BROKEN VERSION NOT MADE: the text occurs ${count} times in ${wanted.file}, not once: ${wanted.text}`,
        );
      }
      console.log(
        `[one broken version] REPLACED once in ${wanted.file}: ${wanted.text}`,
      );
      const replaced = on_disk.replace(wanted.text, () => the_text_that_stands_in(wanted));
      return {
        format: "module",
        shortCircuit: true,
        source: stripTypeScriptTypes(replaced, { mode: "transform" }),
      };
    },
  });
}

export type ChildRunResult = {
  exit_code: number | null;
  output: string;
  whether_stopped_by_its_time_limit: boolean;
  /** The run's own process group: its leader is the child, and every process of the run keeps it. */
  process_group_id: number;
};

/**
 * Runs one child in its own process group and watches it to its end. On its time limit the
 * whole group is stopped, not only the npx process, so no vitest, node or workerd child of
 * that run can survive it.
 */
export async function run_one_child_in_its_own_process_group(command: {
  program: string;
  arguments_: string[];
  cwd: string;
  environment: NodeJS.ProcessEnv;
  limit_in_milliseconds: number;
}): Promise<ChildRunResult> {
  const { spawn } = await import("node:child_process");
  return await new Promise<ChildRunResult>((resolve) => {
    const child = spawn(command.program, command.arguments_, {
      cwd: command.cwd,
      env: command.environment,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });
    let whether_stopped_by_its_time_limit = false;
    const timer = setTimeout(() => {
      whether_stopped_by_its_time_limit = true;
      try {
        process.kill(-(child.pid ?? 0), "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    }, command.limit_in_milliseconds);
    child.on("exit", (code) => {
      clearTimeout(timer);
      // Nothing of the group may outlive the run, also when npx exited by itself.
      try {
        process.kill(-(child.pid ?? 0), "SIGKILL");
      } catch {
        // The group is already gone.
      }
      resolve({
        exit_code: code,
        output,
        whether_stopped_by_its_time_limit,
        process_group_id: child.pid ?? 0,
      });
    });
  });
}

/**
 * The processes of one run that survive it, read from its own process group, never from the
 * whole machine: another person's test run can never fail this gate.
 */
export async function processes_of_one_run_still_alive(
  process_group_id: number,
): Promise<string[]> {
  const group_is_gone = (): boolean => {
    try {
      process.kill(-process_group_id, 0);
      return false;
    } catch {
      return true;
    }
  };
  // The group was just killed: give the kernel a moment to reap it, so a process still dying
  // is not read as one that survived.
  for (let tries = 0; tries < 40 && !group_is_gone(); tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  if (group_is_gone()) {
    return [];
  }
  const { spawnSync } = await import("node:child_process");
  const listing = spawnSync("ps", ["-eo", "pid,ppid,pgid,cmd"], { encoding: "utf8" }).stdout ?? "";
  return listing
    .split("\n")
    .filter((line) => {
      const columns = line.trim().split(/\s+/);
      return columns[2] === String(process_group_id);
    });
}
