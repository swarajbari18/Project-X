/**
 * The child that runs the build step for T21: it stands at the made-up consumer root, makes
 * the one broken version in memory when the row asks for it, and then loads the real compile
 * pipeline entry.
 *
 * The pipeline ends by calling process.exit itself, so this child's exit code is exactly the
 * build step's exit code: the row's parent reads it and never a wrapper's.
 */
import { register_the_one_broken_version_hooks_for_plain_tsx } from "./load_one_broken_version_in_memory";
import { read_the_one_broken_version_from_environment } from "./one_broken_version_in_memory";

const consumer_root_absolute = process.argv[2];
if (!consumer_root_absolute) {
  throw new Error("The build step child needs the consumer root as its first argument.");
}
process.chdir(consumer_root_absolute);
await register_the_one_broken_version_hooks_for_plain_tsx(
  read_the_one_broken_version_from_environment(),
);
await import("../../dev_log_machinery/dev_log_transformer/compile_pipeline_command_entry");
