import fs from "node:fs";
import path from "node:path";

import { make_one_folder_that_git_ignores_itself } from "./make_fresh_folder_that_git_ignores_itself";
import { remember_the_run_folder_of_this_process } from "./remove_or_keep_the_run_folders_when_the_run_ends";

export const NAME_OF_THE_TEE_PROBE_WORKER = "laptop-live-check-tee-probe";

const FOLDERS_NEVER_COPIED = new Set(["node_modules", ".wrangler", ".workbench-instrumented"]);

function copy_folder_without_the_folders_never_copied(from: string, to: string): void {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!FOLDERS_NEVER_COPIED.has(entry.name)) {
        copy_folder_without_the_folders_never_copied(
          path.join(from, entry.name),
          path.join(to, entry.name),
        );
      }
    } else if (entry.isFile()) {
      fs.copyFileSync(path.join(from, entry.name), path.join(to, entry.name));
    }
  }
}

/**
 * Copies the real registrar folder to a new folder directly under the repository root (the
 * registrar entry imports `../workbench/...`, so the copy must sit at that depth). In the copy
 * only, the dev log service binding points at the tee probe. The real registrar folder, its
 * wrangler.toml and its output tree are read and never written. Returns the copy's folder.
 */
export function build_temporary_registrar_copy_that_sends_through_the_tee_probe(options: {
  repository_root_absolute: string;
  copy_folder_name: string;
}): string {
  const real_registrar = path.join(options.repository_root_absolute, "situation_registrar");
  const copy_root = path.join(options.repository_root_absolute, options.copy_folder_name);
  // The copy is a folder of the run that asked for it: removed when that run ends well, kept after a failure.
  remember_the_run_folder_of_this_process(copy_root);
  copy_folder_without_the_folders_never_copied(real_registrar, copy_root);
  // The copy holds no logged copy of its own: LW1 starts it with the output tree deleted.
  fs.rmSync(path.join(copy_root, ".workbench-instrumented"), { recursive: true, force: true });
  fs.writeFileSync(path.join(copy_root, ".gitignore"), "*\n", "utf8");

  const wrangler_toml_path = path.join(copy_root, "wrangler.toml");
  const real_text = fs.readFileSync(wrangler_toml_path, "utf8");
  const binding_to_replace = 'service = "workbench-dev-log-service"';
  if (!real_text.includes(binding_to_replace)) {
    throw new Error(
      "The registrar wrangler.toml no longer names workbench-dev-log-service as the dev log service binding; the tee probe copy cannot be made.",
    );
  }
  fs.writeFileSync(
    wrangler_toml_path,
    real_text.replace(binding_to_replace, `service = "${NAME_OF_THE_TEE_PROBE_WORKER}"`),
    "utf8",
  );
  return copy_root;
}

/** The probe's own folder: a wrangler.toml that binds the real dev log service, and nothing else. */
export function write_tee_probe_folder(options: {
  probe_folder_absolute: string;
  probe_worker_source_absolute: string;
}): void {
  make_one_folder_that_git_ignores_itself(options.probe_folder_absolute);
  fs.writeFileSync(
    path.join(options.probe_folder_absolute, "wrangler.toml"),
    [
      `name = "${NAME_OF_THE_TEE_PROBE_WORKER}"`,
      `main = "${options.probe_worker_source_absolute}"`,
      'compatibility_date = "2024-11-01"',
      'compatibility_flags = [ "nodejs_compat" ]',
      "",
      "[[services]]",
      'binding = "DEV_LOG_SERVICE"',
      'service = "workbench-dev-log-service"',
      'entrypoint = "ReceiveDevLogLines"',
      "",
    ].join("\n"),
    "utf8",
  );
}
