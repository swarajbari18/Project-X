/**
 * The structure rows of piece 10.2: 10.2-coordinator-gone, 10.2-private-door,
 * 10.2-settings-into-copy, 10.2-flip-inside and 10.2-toml-watched.
 *
 * Each row checks the real tree and then checks the same check against a broken text it makes
 * up itself, so a row cannot pass by checking nothing.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { read_workbench_toml_for_watch_globs } from "../dev_log_machinery/dev_log_transformer/read_workbench_toml_for_watch_globs";
import { copy_a_value_for_a_line } from "../dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line";
import {
  run_with_secret_hiding_for_one_recording,
  switch_the_hiding_fault_for_one_gate_row,
} from "../dev_log_machinery/dev_log_runtime/hide_secrets_while_copying";
import {
  BUNDLED_FULL_SIMULATION_PROFILE_CONFIG,
  BUNDLED_LAPTOP_QUIET_PROFILE_CONFIG,
} from "../config/profile_configs_bundled_beside_jsonc_for_worker";
import { build_temporary_registrar_copy_that_sends_through_the_tee_probe } from "./laptop_live_check/build_temporary_registrar_copy_that_sends_through_the_tee_probe";
import { make_the_real_dev_log_service_in_process } from "./laptop_live_check/support_for_offline_checks_that_run_the_real_dev_log_service_in_process";
import { a_whole_delivery } from "../tests/gate/delivery_door_and_retry";
import {
  make_fresh_uniquely_named_folder_that_git_ignores_itself,
  make_one_folder_that_git_ignores_itself,
} from "./laptop_live_check/make_fresh_folder_that_git_ignores_itself";
import { remove_or_keep_the_run_folders_when_the_run_ends } from "./laptop_live_check/remove_or_keep_the_run_folders_when_the_run_ends";
import {
  list_compile_pipeline_rebuild_lines_in_a_program_log,
  wait_for_something_to_appear,
  wait_three_seconds_then_look_once,
} from "./laptop_live_check/small_helpers_for_live_rows";
import {
  PRIVATE_PORTS,
  start_one_wrangler_dev_program,
  wait_until_url_answers_with_status,
} from "./laptop_live_check/start_and_stop_wrangler_programs_on_private_ports";

const workbenchRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repositoryRoot = path.resolve(workbenchRoot, "..");
const registrarRoot = path.join(repositoryRoot, "situation_registrar");

const failures: string[] = [];

function row(id: string, check: (broken: boolean, run_folders_absolute: string[]) => void | Promise<void>): Promise<void> | void {
  const run = async () => {
    const run_folders_of_the_real_check: string[] = [];
    let the_real_check_threw = false;
    try {
      await check(false, run_folders_of_the_real_check);
    } catch (error) {
      the_real_check_threw = true;
      failures.push(`${id}: ${error instanceof Error ? error.message : String(error)}`);
    }
    remove_or_keep_the_run_folders_when_the_run_ends({
      run_folders_absolute: run_folders_of_the_real_check,
      whether_the_run_ended_well: !the_real_check_threw,
    });
    if (the_real_check_threw) {
      return;
    }
    const run_folders_of_the_broken_check: string[] = [];
    let whether_the_broken_run_threw = false;
    let theBrokenVersionsFailure: unknown;
    try {
      await check(true, run_folders_of_the_broken_check);
    } catch (error) {
      whether_the_broken_run_threw = true;
      theBrokenVersionsFailure = error;
    }
    // The broken version is proved only when the row's own check failed by its own words.
    const whether_the_broken_version_failed_by_the_rows_own_check =
      theBrokenVersionsFailure instanceof TheRowsOwnCheckFailure;
    // The broken version's run ended well exactly when it failed as it must; its folder is kept otherwise.
    remove_or_keep_the_run_folders_when_the_run_ends({
      run_folders_absolute: run_folders_of_the_broken_check,
      whether_the_run_ended_well: whether_the_broken_version_failed_by_the_rows_own_check,
    });
    if (whether_the_broken_run_threw && !whether_the_broken_version_failed_by_the_rows_own_check) {
      throw theBrokenVersionsFailure;
    }
    if (!whether_the_broken_version_failed_by_the_rows_own_check) {
      failures.push(`${id}: the broken version passed, so the check proves nothing.`);
      return;
    }
    console.log(`PASS ${id}: the row held, and its broken version failed.`);
  };
  return run();
}

/**
 * The failure of a row's own check, thrown only by `expect`. A broken version is proved only
 * when this is what failed: any other error (a port in use, a TypeError, a failed setup) is
 * reported with its raw words and proves nothing.
 */
class TheRowsOwnCheckFailure extends Error {}

function expect(condition: unknown, words: string): void {
  if (!condition) {
    throw new TheRowsOwnCheckFailure(words);
  }
}

function every_source_file_under(folder: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (["node_modules", ".wrangler", ".workbench-instrumented", ".git"].includes(entry.name)) {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|toml|json|jsonc|md|mjs)$/.test(entry.name)) {
        found.push(full);
      }
    }
  };
  walk(folder);
  return found;
}

/**
 * The names the removed coordinator must not carry any more. A `deleted_classes` migration
 * entry is its removal, not its use, so that one line is allowed.
 */
function names_of_the_removed_coordinator_in(text: string): string[] {
  const without_the_removal_migration = text.replace(/deleted_classes = \["DevLogServiceCoordinator"\]/g, "");
  return ["DEV_LOG_COORDINATOR", "DevLogServiceCoordinator", "DL32-a"].filter((name) =>
    without_the_removal_migration.includes(name),
  );
}

async function main(): Promise<void> {
  await row("10.2-coordinator-gone", async (broken) => {
    const thisCheckingScript = fileURLToPath(import.meta.url);
    const texts = [
      ...every_source_file_under(workbenchRoot),
      ...every_source_file_under(registrarRoot),
    ]
      .filter((file) => file !== thisCheckingScript)
      .map((file) => fs.readFileSync(file, "utf8"));
    const inTheRealTree = texts.flatMap(names_of_the_removed_coordinator_in);
    if (broken) {
      inTheRealTree.push(...names_of_the_removed_coordinator_in("export class DevLogServiceCoordinator {}"));
    }
    expect(
      inTheRealTree.length === 0,
      `nothing may name the removed coordinator or its ledger; found ${inTheRealTree.join(", ")}`,
    );
    // The store itself decides "already saved", in the same transaction as the save: one
    // delivery sent twice is stored once, with no coordinator or ledger in between.
    const service = make_the_real_dev_log_service_in_process();
    const delivery = a_whole_delivery();
    const recordingKey = "recording-key-for-the-coordinator-gone-row";
    const tierOne = {
      ...delivery,
      recording: {
        ...delivery.recording,
        which_watched_recording_tier: "tier_1" as const,
        recording_key_for_tier_1: recordingKey,
        ephemeral_watch_key_for_tier_2: "",
        thing_name_for_home_row: "10.2-coordinator-gone",
        attempt_number_for_thing: 1,
        how_this_run_was_started_when_known: "gate",
        trigger_words_for_temporary_run: "",
      },
    };
    for (let send = 0; send < 2; send += 1) {
      const answer = await service.env_for_a_sender.DEV_LOG_SERVICE.fetch(
        new Request("https://dev-log-service/batch", {
          method: "POST",
          body: JSON.stringify(tierOne),
        }),
      );
      expect(answer.ok, `the log service must accept the delivery; got ${answer.status}`);
    }
    const database = service.run_store_database_of(recordingKey);
    const repeated = database
      .prepare(
        "SELECT program, number, count(*) AS times FROM lines GROUP BY program, number HAVING times > 1",
      )
      .all();
    expect(
      repeated.length === 0,
      `a line sent twice must be stored once; repeated rows: ${JSON.stringify(repeated)}`,
    );
    const stored = database.prepare("SELECT count(*) AS count_of_lines FROM lines").get() as {
      count_of_lines: number;
    };
    expect(
      stored.count_of_lines === tierOne.lines.length,
      `${tierOne.lines.length} distinct line(s) expected; got ${stored.count_of_lines}`,
    );
  });

  await row("10.2-safe-name", (broken) => {
    // The registrar's own workbench.toml, read by the real reader: token is a safe name there.
    const toml = read_workbench_toml_for_watch_globs(registrarRoot);
    const copied = run_with_secret_hiding_for_one_recording(
      {},
      {
        known_secret_field_names_for_redaction: BUNDLED_LAPTOP_QUIET_PROFILE_CONFIG
          .known_secret_field_names_for_redaction as string[],
        names_that_are_not_secrets: toml.names_that_are_not_secrets,
      },
      () => {
        if (broken) {
          switch_the_hiding_fault_for_one_gate_row("match_safe_names_by_suffix");
        }
        try {
          return {
            token: copy_a_value_for_a_line("row\u0000key", "token"),
            other_token: copy_a_value_for_a_line("other", "other_token"),
          };
        } finally {
          switch_the_hiding_fault_for_one_gate_row("none");
        }
      },
    );
    expect(
      !copied.token.includes("[hidden"),
      `token is listed as not a secret in the registrar's workbench.toml and must be shown; got ${copied.token}`,
    );
    expect(
      copied.other_token.includes("[hidden"),
      `other_token is not listed and must be hidden; got ${copied.other_token}`,
    );
  });

  await row("10.2-settings-into-copy", (broken) => {
    const compileEntry = path.join(
      workbenchRoot,
      "dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry.ts",
    );
    const toml = read_workbench_toml_for_watch_globs(registrarRoot);
    const profiles = [
      ["laptop_quiet", BUNDLED_LAPTOP_QUIET_PROFILE_CONFIG],
      ["full_simulation", BUNDLED_FULL_SIMULATION_PROFILE_CONFIG],
    ] as const;
    const expectedKeys = [
      "whether_all_moment_kinds_are_recorded",
      "maximum_moment_lines_per_watched_call",
      "maximum_loop_iterations_logged_per_loop",
      "maximum_unsent_bytes_held_by_one_program",
      "known_secret_field_names_for_redaction",
      "names_that_are_not_secrets",
      "paths_never_watched",
      "alarm_trigger_words",
    ];
    for (const [profileName, profileConfig] of profiles) {
      const pipeline = spawnSync(process.execPath, ["--import", "tsx", compileEntry], {
        cwd: registrarRoot,
        env: { ...process.env, WRANGLER_COMMAND: "dev", WORKBENCH_ACTIVE_PROFILE: profileName },
        encoding: "utf8",
      });
      expect(pipeline.status === 0, `the compile pipeline must succeed on the registrar with ${profileName}: ${pipeline.stderr}`);
      const entryInCopy = path.join(
        registrarRoot,
        ".workbench-instrumented/registrar_watched_worker_entry.ts",
      );
      expect(fs.existsSync(entryInCopy), `the copy of the entry file must exist with ${profileName}`);
      let text = fs.readFileSync(entryInCopy, "utf8");
      if (broken) {
        text = text.replace("paths_never_watched:", "which_view_depth_on_whiteboard: \"detail_2\", paths_never_watched:");
      }
      const settingsStart = text.indexOf("whether_all_moment_kinds_are_recorded:");
      expect(settingsStart >= 0, `the entry copy must hand one literal settings object to the wrap with ${profileName}`);
      const settingsText = text.slice(settingsStart, text.indexOf("}", settingsStart));
      const keys = [...settingsText.matchAll(/([a-z_]+):/g)].map((match) => match[1]);
      expect(
        expectedKeys.every((key) => keys.includes(key)) && keys.length === expectedKeys.length,
        `the ${profileName} settings object must hold exactly the eight keys; got ${keys.join(", ")}`,
      );
      const expectedSettings: Array<[string, unknown]> = [
        ["whether_all_moment_kinds_are_recorded", profileConfig.whether_all_moment_kinds_are_recorded === "on"],
        ["maximum_moment_lines_per_watched_call", Number(profileConfig.maximum_moment_lines_per_watched_call)],
        ["maximum_loop_iterations_logged_per_loop", Number(profileConfig.maximum_loop_iterations_logged_per_loop)],
        ["maximum_unsent_bytes_held_by_one_program", Number(profileConfig.maximum_unsent_bytes_held_by_one_program)],
        ["known_secret_field_names_for_redaction", profileConfig.known_secret_field_names_for_redaction],
        ["names_that_are_not_secrets", toml.names_that_are_not_secrets],
        ["paths_never_watched", toml.paths_never_watched],
        ["alarm_trigger_words", toml.alarm_trigger_words],
      ];
      for (const [key, value] of expectedSettings) {
        expect(
          settingsText.includes(`${key}: ${JSON.stringify(value)}`),
          `the ${profileName} copy must hold ${key}: ${JSON.stringify(value)}; got ${settingsText}`,
        );
      }
      expect(
        !keys.includes("which_view_depth_on_whiteboard"),
        "no view depth may enter the copy's settings",
      );
    }
  });

  await row("10.2-flip-inside", (broken) => {
    const oldCopiesFolder = path.join(workbenchRoot, "scripts/laptop_live_check/flip_check_copies");
    expect(!fs.existsSync(oldCopiesFolder), "the folder of saved old code must be gone");
    const gateFolder = path.join(workbenchRoot, "tests/gate");
    const gateFiles = fs
      .readdirSync(gateFolder)
      .filter((name) => name.endsWith(".ts"))
      .map((name) => path.join(gateFolder, name));
    const texts = gateFiles.map((file) => ({ file, text: fs.readFileSync(file, "utf8") }));
    const savedCopyReferences = texts.filter(({ text }) => text.includes("flip_check_copies"));
    if (broken) {
      savedCopyReferences.push({ file: "made-up", text: "load a file under flip_check_copies/" });
    }
    expect(
      savedCopyReferences.length === 0,
      `no test may read a saved copy of old code: ${savedCopyReferences.map((entry) => entry.file).join(", ")}`,
    );
    // A helper's wrong-version export is the in-test broken version; its spec must call it.
    for (const { file, text } of texts) {
      if (!file.endsWith(".ts") || file.endsWith(".spec.ts")) {
        continue;
      }
      const wrongExports = [...text.matchAll(/export function (wrong_[A-Za-z0-9_]+)/g)].map((match) => match[1]!);
      if (wrongExports.length === 0) {
        continue;
      }
      const specFile = file.replace(/\.ts$/, ".spec.ts");
      if (!fs.existsSync(specFile)) {
        continue;
      }
      const specText = fs.readFileSync(specFile, "utf8");
      for (const wrong of wrongExports) {
        expect(
          specText.includes(wrong),
          `${path.basename(specFile)} must switch on ${wrong} inside the test, not read a saved copy`,
        );
      }
    }
  });

  await row("10.2-toml-watched", async (broken, run_folders_absolute) => {
    // The real registrar copy runs under wrangler dev; an edit to its workbench.toml must give
    // exactly one rebuild, and the rebuilt program must show the edit.
    const checkFolder = make_fresh_uniquely_named_folder_that_git_ignores_itself(
      repositoryRoot,
      "workbench_gate_toml_watched_run",
    );
    run_folders_absolute.push(checkFolder);
    const registryFolder = path.join(checkFolder, "wrangler_registry");
    // One storage folder per program: the emulator's own databases are shared by folder.
    const persistFolders = {
      dev_log_service: path.join(checkFolder, "persisted_state_dev_log_service"),
      registrar_copy: path.join(checkFolder, "persisted_state_registrar_copy"),
    };
    const logsFolder = path.join(checkFolder, "logs");
    const processIdRecord = path.join(checkFolder, "process_ids_started_by_this_check.txt");
    for (const folder of [registryFolder, ...Object.values(persistFolders), logsFolder]) {
      make_one_folder_that_git_ignores_itself(folder);
    }
    const copyRoot = build_temporary_registrar_copy_that_sends_through_the_tee_probe({
      repository_root_absolute: repositoryRoot,
      copy_folder_name: `workbench_gate_toml_watched_registrar_copy_${path
        .basename(checkFolder)
        .replace("workbench_gate_toml_watched_run_", "")}`,
    });
    run_folders_absolute.push(copyRoot);
    const copyWrangler = path.join(copyRoot, "wrangler.toml");
    let wranglerText = fs
      .readFileSync(copyWrangler, "utf8")
      .replace('service = "laptop-live-check-tee-probe"', 'service = "workbench-dev-log-service"');
    if (broken) {
      // The fault: workbench.toml is not in watch_dir, so an edit to it rebuilds nothing.
      wranglerText = wranglerText.replace(/\s*"workbench\.toml",?/, "");
    }
    fs.writeFileSync(copyWrangler, wranglerText, "utf8");
    const devLogService = start_one_wrangler_dev_program({
      registry_folder_absolute: registryFolder,
      persist_to_folder_absolute: persistFolders.dev_log_service,
      process_id_record_file_absolute: processIdRecord,
      name_in_words: "dev log service",
      working_directory_absolute: repositoryRoot,
      wrangler_dev_arguments: ["--config", "workbench/dev_log_service/wrangler.toml"],
      port: PRIVATE_PORTS.dev_log_service.port,
      inspector_port: PRIVATE_PORTS.dev_log_service.inspector_port,
      log_file_absolute: path.join(logsFolder, "dev_log_service.log"),
    });
    const registrarCopy = start_one_wrangler_dev_program({
      registry_folder_absolute: registryFolder,
      persist_to_folder_absolute: persistFolders.registrar_copy,
      process_id_record_file_absolute: processIdRecord,
      name_in_words: "temporary registrar copy",
      working_directory_absolute: copyRoot,
      wrangler_dev_arguments: [
        ".workbench-instrumented/registrar_watched_worker_entry.ts",
        "--config",
        "wrangler.toml",
      ],
      port: PRIVATE_PORTS.registrar_copy.port,
      inspector_port: PRIVATE_PORTS.registrar_copy.inspector_port,
      log_file_absolute: path.join(logsFolder, "registrar_copy.log"),
    });
    try {
      // A program that logs "Address already in use", or never prints its own ready line,
      // fails this row loudly with that raw line.
      await registrarCopy.wait_until_ready_or_fail_loudly(120_000);
      const up = await wait_until_url_answers_with_status(
        `http://localhost:${PRIVATE_PORTS.registrar_copy.port}/health`,
        200,
        120_000,
      );
      expect(up.answered, `the registrar copy must answer /health: ${up.last_status_or_error}; log ${registrarCopy.log_file_absolute}`);
      // The answering program must be this row's own registrar copy before either half is judged.
      expect(
        registrarCopy.whether_the_answering_program_is_mine(),
        `the program answering on port ${PRIVATE_PORTS.registrar_copy.port} is not this row's registrar copy (its log has no ready line for that port); log ${registrarCopy.log_file_absolute}`,
      );
      const linesBefore = list_compile_pipeline_rebuild_lines_in_a_program_log(registrarCopy.log_file_absolute).length;
      const tomlPath = path.join(copyRoot, "workbench.toml");
      fs.writeFileSync(
        tomlPath,
        fs
          .readFileSync(tomlPath, "utf8")
          .replace(/names_that_are_not_secrets = \[[^\]]*\]/, 'names_that_are_not_secrets = ["token", "another_safe_name"]'),
        "utf8",
      );
      const oneNewLine = await wait_for_something_to_appear(() => {
        const now = list_compile_pipeline_rebuild_lines_in_a_program_log(registrarCopy.log_file_absolute).length;
        return now > linesBefore ? now : undefined;
      });
      const entryInCopy = path.join(copyRoot, ".workbench-instrumented/registrar_watched_worker_entry.ts");
      const showsTheEdit = await wait_for_something_to_appear(() => {
        const text = fs.existsSync(entryInCopy) ? fs.readFileSync(entryInCopy, "utf8") : "";
        return text.includes("another_safe_name") ? text : undefined;
      });
      const linesThreeSecondsLater = await wait_three_seconds_then_look_once(
        () => list_compile_pipeline_rebuild_lines_in_a_program_log(registrarCopy.log_file_absolute).length,
      );
      const stillRunning = await wait_until_url_answers_with_status(
        `http://localhost:${PRIVATE_PORTS.registrar_copy.port}/health`,
        200,
        5_000,
      );
      expect(stillRunning.answered, "the registrar copy must still be running after the edit");
      expect(oneNewLine !== undefined, "one edit to workbench.toml must give one rebuild");
      expect(showsTheEdit !== undefined, "the rebuilt program's copy must show the edit");
      expect(
        linesThreeSecondsLater - linesBefore === 1,
        `exactly one rebuild after the edit; got ${linesThreeSecondsLater - linesBefore}`,
      );
    } finally {
      await registrarCopy.stop_by_process_id_with_interrupt_first();
      await devLogService.stop_by_process_id_with_interrupt_first();
    }
  });
}

await main();
if (failures.length > 0) {
  console.error("workbench-gate (piece 10.2 structure rows):");
  for (const words of failures) {
    console.error(`  - ${words}`);
  }
  process.exit(1);
}
console.log("workbench-gate (piece 10.2 structure rows): every row held and every broken version failed - ok");
