/**
 * Starts each program as its own `wrangler dev` process on private ports and stops only the
 * process ids it started, with SIGINT first. Never a name match, never `pkill`, never the
 * ports or the registry that Swaraj's own programs use.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { make_one_folder_that_git_ignores_itself } from "./make_fresh_folder_that_git_ignores_itself";

const here = path.dirname(fileURLToPath(import.meta.url));

/** The four ports the live check may use. Nothing else, and never 8787, 8788 or 8789. */
export const PRIVATE_PORTS = {
  workbench_program: { port: 18787, inspector_port: 19787 },
  dev_log_service: { port: 18788, inspector_port: 19788 },
  registrar_copy: { port: 18789, inspector_port: 19789 },
  tee_probe: { port: 18790, inspector_port: 19790 },
} as const;

export type RunningWranglerProgram = {
  name_in_words: string;
  process_id: number;
  port: number;
  log_file_absolute: string;
  stop_by_process_id_with_interrupt_first: () => Promise<string>;
};

export function find_the_wrangler_script_installed_for_this_project(): string {
  const script = path.resolve(here, "../../../node_modules/wrangler/bin/wrangler.js");
  if (!fs.existsSync(script)) {
    throw new Error(`The wrangler script is not installed where this project keeps it: ${script}`);
  }
  return script;
}

export function build_environment_for_private_wrangler_programs(
  registry_folder_absolute: string,
): NodeJS.ProcessEnv {
  return {
    ...process.env,
    WRANGLER_REGISTRY_PATH: registry_folder_absolute,
    WRANGLER_SEND_METRICS: "false",
    NO_COLOR: "1",
    // Local wrangler dev needs no Cloudflare account; this stands in for a login and is not a real token.
    CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN ?? "fake_token_for_local_wrangler_dev_only",
  };
}

export function start_one_wrangler_dev_program(options: {
  name_in_words: string;
  working_directory_absolute: string;
  /** Everything after `wrangler dev`, for example a script path and `--config wrangler.toml`. */
  wrangler_dev_arguments: string[];
  port: number;
  inspector_port: number;
  persist_to_folder_absolute: string;
  registry_folder_absolute: string;
  log_file_absolute: string;
  /** Written beside the log, so the process id of each program stays on record. */
  process_id_record_file_absolute: string;
}): RunningWranglerProgram {
  make_one_folder_that_git_ignores_itself(path.dirname(options.log_file_absolute));
  make_one_folder_that_git_ignores_itself(options.persist_to_folder_absolute);
  make_one_folder_that_git_ignores_itself(options.registry_folder_absolute);
  const log_descriptor = fs.openSync(options.log_file_absolute, "a");
  const child = spawn(
    process.execPath,
    [
      find_the_wrangler_script_installed_for_this_project(),
      "dev",
      ...options.wrangler_dev_arguments,
      "--port",
      String(options.port),
      "--inspector-port",
      String(options.inspector_port),
      "--persist-to",
      options.persist_to_folder_absolute,
      "--show-interactive-dev-session=false",
    ],
    {
      cwd: options.working_directory_absolute,
      env: build_environment_for_private_wrangler_programs(options.registry_folder_absolute),
      stdio: ["ignore", log_descriptor, log_descriptor],
    },
  );
  if (!child.pid) {
    throw new Error(`Could not start ${options.name_in_words}: the process did not get a process id.`);
  }
  const process_id = child.pid;
  fs.appendFileSync(
    options.process_id_record_file_absolute,
    `${options.name_in_words}\tprocess id ${process_id}\tport ${options.port}\n`,
  );
  let whether_exited = false;
  child.on("exit", () => {
    whether_exited = true;
  });
  return {
    name_in_words: options.name_in_words,
    process_id,
    port: options.port,
    log_file_absolute: options.log_file_absolute,
    stop_by_process_id_with_interrupt_first: async () => {
      if (whether_exited) {
        return `${options.name_in_words} (process id ${process_id}) had already stopped.`;
      }
      process.kill(process_id, "SIGINT");
      for (let waited = 0; waited < 10_000 && !whether_exited; waited += 200) {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      if (!whether_exited) {
        process.kill(process_id, "SIGTERM");
        for (let waited = 0; waited < 5_000 && !whether_exited; waited += 200) {
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
        return whether_exited
          ? `${options.name_in_words} (process id ${process_id}) needed SIGTERM after SIGINT.`
          : `${options.name_in_words} (process id ${process_id}) did not stop after SIGINT and SIGTERM.`;
      }
      return `${options.name_in_words} (process id ${process_id}) stopped after SIGINT.`;
    },
  };
}

export async function wait_until_url_answers_with_status(
  url: string,
  expected_status: number,
  give_up_after_milliseconds: number,
): Promise<{ answered: boolean; last_status_or_error: string }> {
  const started_at = Date.now();
  let last = "no answer yet";
  while (Date.now() - started_at < give_up_after_milliseconds) {
    try {
      const response = await fetch(url);
      last = `status ${response.status}`;
      if (response.status === expected_status) {
        return { answered: true, last_status_or_error: last };
      }
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return { answered: false, last_status_or_error: last };
}
