import {
  run_with_dev_log_batch_buffer,
} from "../dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send";
import { with_call_tree_for_recording_scope } from "../dev_log_machinery/dev_log_runtime/maintain_call_tree_state_for_run";
import { run_inside_watched_recording_context } from "../dev_log_machinery/dev_log_runtime/read_watched_recording_context";
import { build_tier_1_watched_recording_context_for_ceremony } from "./build_tier_1_watched_recording_context_for_ceremony";
import {
  call_workbench_program_for_next_attempt_number,
  type WorkbenchProgramBindingEnv,
} from "./call_workbench_program_for_next_attempt_number";
import { mint_tier_1_recording_key } from "./mint_tier_1_recording_key";
import { register_tier_1_attempt_metadata_with_workbench_program } from "./register_tier_1_attempt_metadata_with_workbench_program";

export type BeginTier1Env = WorkbenchProgramBindingEnv;

/**
 * Open a tier-1 watched recording: attempt number → mint key → metadata → ALS + batch buffer → work.
 * Callers must end the recording inside `work` while context is still active.
 */
export async function begin_tier_1_watched_recording_for_thing<T>(
  env: BeginTier1Env,
  args: {
    thing_name: string;
    how_started: string;
  },
  work: (ceremony: {
    recording_key: string;
    attempt_number_for_thing: number;
  }) => Promise<T> | T,
): Promise<T> {
  const attempt_number_for_thing =
    await call_workbench_program_for_next_attempt_number(env, args.thing_name);
  const recording_key = mint_tier_1_recording_key();
  await register_tier_1_attempt_metadata_with_workbench_program(env, {
    thing_name: args.thing_name,
    attempt_number_for_thing,
    recording_key,
    started_at: new Date().toISOString(),
    how_started: args.how_started,
  });
  const context = build_tier_1_watched_recording_context_for_ceremony({
    thing_name: args.thing_name,
    attempt_number_for_thing,
    recording_key,
    how_started: args.how_started,
  });
  return run_with_dev_log_batch_buffer(() =>
    with_call_tree_for_recording_scope(() =>
      run_inside_watched_recording_context(context, () =>
        work({ recording_key, attempt_number_for_thing }),
      ),
    ),
  );
}
