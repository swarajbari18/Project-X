/**
 * Starts the four private programs the step 1 to 4 rows need, each as its own wrangler dev
 * process: the dev log service, the workbench program, the tee probe (bound to the dev log
 * service), and a temporary copy of the registrar whose dev log binding points at the probe.
 * Every folder it makes is new, uniquely named, ignored by git, and left in place.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  build_temporary_registrar_copy_that_sends_through_the_tee_probe,
  write_tee_probe_folder,
} from "./build_temporary_registrar_copy_that_sends_through_the_tee_probe";
import { make_fresh_uniquely_named_folder_that_git_ignores_itself, make_one_folder_that_git_ignores_itself } from "./make_fresh_folder_that_git_ignores_itself";
import {
  PRIVATE_PORTS,
  start_one_wrangler_dev_program,
  wait_until_url_answers_with_status,
  type RunningWranglerProgram,
} from "./start_and_stop_wrangler_programs_on_private_ports";

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPOSITORY_ROOT_ABSOLUTE = path.resolve(here, "../../..");
export const WORKBENCH_FOLDER_ABSOLUTE = path.join(REPOSITORY_ROOT_ABSOLUTE, "workbench");

export type PrivateWorld = {
  check_folder_absolute: string;
  registrar_copy_root_absolute: string;
  registry_folder_absolute: string;
  persist_to_folder_absolute: string;
  logs_folder_absolute: string;
  process_id_record_file_absolute: string;
  dev_log_service: RunningWranglerProgram;
  workbench_program: RunningWranglerProgram;
  tee_probe: RunningWranglerProgram;
  registrar_copy: RunningWranglerProgram | null;
  base_urls: { workbench_program: string; dev_log_service: string; registrar_copy: string; tee_probe: string };
};

export function start_the_registrar_copy(world: Pick<PrivateWorld, "registrar_copy_root_absolute" | "registry_folder_absolute" | "persist_to_folder_absolute" | "logs_folder_absolute" | "process_id_record_file_absolute">, extra_log_name = "registrar_copy"): RunningWranglerProgram {
  return start_one_wrangler_dev_program({
    name_in_words: "temporary registrar copy",
    working_directory_absolute: world.registrar_copy_root_absolute,
    wrangler_dev_arguments: [
      ".workbench-instrumented/registrar_watched_worker_entry.ts",
      "--config",
      "wrangler.toml",
    ],
    port: PRIVATE_PORTS.registrar_copy.port,
    inspector_port: PRIVATE_PORTS.registrar_copy.inspector_port,
    persist_to_folder_absolute: world.persist_to_folder_absolute,
    registry_folder_absolute: world.registry_folder_absolute,
    log_file_absolute: path.join(world.logs_folder_absolute, `${extra_log_name}.log`),
    process_id_record_file_absolute: world.process_id_record_file_absolute,
  });
}

export async function start_the_private_programs_around_a_temporary_registrar_copy(options: {
  whether_to_start_the_registrar_copy: boolean;
}): Promise<PrivateWorld> {
  const check_folder_absolute = make_fresh_uniquely_named_folder_that_git_ignores_itself(
    REPOSITORY_ROOT_ABSOLUTE,
    "laptop_live_check_builder_a_run",
  );
  const folder_id = path.basename(check_folder_absolute).replace("laptop_live_check_builder_a_run_", "");
  const registry_folder_absolute = path.join(check_folder_absolute, "wrangler_registry");
  const persist_to_folder_absolute = path.join(check_folder_absolute, "persisted_state");
  const logs_folder_absolute = path.join(check_folder_absolute, "logs");
  const probe_folder_absolute = path.join(check_folder_absolute, "tee_probe");
  const process_id_record_file_absolute = path.join(check_folder_absolute, "process_ids_started_by_this_check.txt");
  for (const folder of [registry_folder_absolute, persist_to_folder_absolute, logs_folder_absolute]) {
    make_one_folder_that_git_ignores_itself(folder);
  }
  write_tee_probe_folder({
    probe_folder_absolute,
    probe_worker_source_absolute: path.join(here, "tee_probe_between_registrar_copy_and_dev_log_service_worker.ts"),
  });
  const registrar_copy_root_absolute = build_temporary_registrar_copy_that_sends_through_the_tee_probe({
    repository_root_absolute: REPOSITORY_ROOT_ABSOLUTE,
    copy_folder_name: `laptop_live_check_builder_a_registrar_copy_${folder_id}`,
  });
  fs.writeFileSync(
    path.join(check_folder_absolute, "where_things_are.txt"),
    `registrar copy: ${registrar_copy_root_absolute}\nregistry: ${registry_folder_absolute}\npersisted state: ${persist_to_folder_absolute}\n`,
    "utf8",
  );

  const common = { registry_folder_absolute, persist_to_folder_absolute, process_id_record_file_absolute };
  const dev_log_service = start_one_wrangler_dev_program({
    ...common,
    name_in_words: "dev log service",
    working_directory_absolute: REPOSITORY_ROOT_ABSOLUTE,
    wrangler_dev_arguments: ["--config", "workbench/dev_log_service/wrangler.toml"],
    port: PRIVATE_PORTS.dev_log_service.port,
    inspector_port: PRIVATE_PORTS.dev_log_service.inspector_port,
    log_file_absolute: path.join(logs_folder_absolute, "dev_log_service.log"),
  });
  const dev_log_up = await wait_until_url_answers_with_status(`http://localhost:${PRIVATE_PORTS.dev_log_service.port}/health`, 200, 60_000);
  if (!dev_log_up.answered) {
    throw new Error(`The dev log service did not answer /health on port ${PRIVATE_PORTS.dev_log_service.port}: ${dev_log_up.last_status_or_error}. Log: ${dev_log_service.log_file_absolute}`);
  }
  const workbench_program = start_one_wrangler_dev_program({
    ...common,
    name_in_words: "workbench program",
    working_directory_absolute: WORKBENCH_FOLDER_ABSOLUTE,
    wrangler_dev_arguments: ["--config", "workbench_program/wrangler.toml"],
    port: PRIVATE_PORTS.workbench_program.port,
    inspector_port: PRIVATE_PORTS.workbench_program.inspector_port,
    log_file_absolute: path.join(logs_folder_absolute, "workbench_program.log"),
  });
  const tee_probe = start_one_wrangler_dev_program({
    ...common,
    name_in_words: "tee probe",
    working_directory_absolute: probe_folder_absolute,
    wrangler_dev_arguments: ["--config", "wrangler.toml"],
    port: PRIVATE_PORTS.tee_probe.port,
    inspector_port: PRIVATE_PORTS.tee_probe.inspector_port,
    log_file_absolute: path.join(logs_folder_absolute, "tee_probe.log"),
  });
  const probe_up = await wait_until_url_answers_with_status(`http://localhost:${PRIVATE_PORTS.tee_probe.port}/probe/health`, 200, 60_000);
  if (!probe_up.answered) {
    throw new Error(`The tee probe did not answer on port ${PRIVATE_PORTS.tee_probe.port}: ${probe_up.last_status_or_error}. Log: ${tee_probe.log_file_absolute}`);
  }
  const world: PrivateWorld = {
    check_folder_absolute,
    registrar_copy_root_absolute,
    registry_folder_absolute,
    persist_to_folder_absolute,
    logs_folder_absolute,
    process_id_record_file_absolute,
    dev_log_service,
    workbench_program,
    tee_probe,
    registrar_copy: null,
    base_urls: {
      workbench_program: `http://localhost:${PRIVATE_PORTS.workbench_program.port}`,
      dev_log_service: `http://localhost:${PRIVATE_PORTS.dev_log_service.port}`,
      registrar_copy: `http://localhost:${PRIVATE_PORTS.registrar_copy.port}`,
      tee_probe: `http://localhost:${PRIVATE_PORTS.tee_probe.port}`,
    },
  };
  if (options.whether_to_start_the_registrar_copy) {
    world.registrar_copy = start_the_registrar_copy(world);
  }
  return world;
}

export async function stop_every_program_this_check_started(world: PrivateWorld): Promise<string[]> {
  const lines: string[] = [];
  for (const program of [world.registrar_copy, world.tee_probe, world.workbench_program, world.dev_log_service]) {
    if (program) {
      lines.push(await program.stop_by_process_id_with_interrupt_first());
    }
  }
  return lines;
}

/** Runs the rows and always stops the programs this check started, even when a row throws. */
export async function run_rows_and_always_stop_the_programs_this_check_started<T>(
  world: PrivateWorld,
  rows: () => Promise<T>,
): Promise<{ result: T | undefined; error: unknown; stop_lines: string[] }> {
  let result: T | undefined;
  let error: unknown;
  try {
    result = await rows();
  } catch (caught) {
    error = caught;
  }
  const stop_lines = await stop_every_program_this_check_started(world);
  return { result, error, stop_lines };
}
