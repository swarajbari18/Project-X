import {
  flush_dev_log_batch_to_service,
  run_with_dev_log_batch_buffer,
  whether_batch_has_lines,
} from "./hold_dev_log_lines_until_send";
import { mint_time_ordered_unique_string } from "./mint_time_ordered_unique_string";
import type { DevLogServiceBindingEnv } from "./push_dev_log_batch_to_dev_log_service";
import {
  read_watched_recording_context,
  run_inside_watched_recording_context,
  WatchedRecordingContext,
  whether_watched_recording_context_is_active,
} from "./read_watched_recording_context";
import { with_call_tree_for_recording_scope } from "./maintain_call_tree_state_for_run";

export type ScratchTierGateEnv = DevLogServiceBindingEnv & {
  whether_scratch_watches_are_allowed?: boolean;
};

export type WorkerHandler = (
  request: Request,
  env: ScratchTierGateEnv,
  ctx: ExecutionContext,
) => Promise<Response> | Response;

export function wrap_worker_handler_for_watched_run(
  originalFetch: WorkerHandler,
): WorkerHandler {
  return async (request, env, ctx) => {
    const execute = async (): Promise<Response> => {
      const runHandler = () => originalFetch(request, env, ctx);
      if (whether_watched_recording_context_is_active()) {
        return run_with_dev_log_batch_buffer(() => runHandler());
      }
      if (env.whether_scratch_watches_are_allowed === false) {
        return runHandler();
      }
      const snapshot = WatchedRecordingContext.create({
        which_watched_recording_tier: "tier_2",
        recording_key_for_tier_1: "",
        ephemeral_watch_key_for_tier_2: mint_time_ordered_unique_string(),
        thing_name_for_home_row: "scratch_http_fetch",
        attempt_number_for_thing: 0,
        how_this_run_was_started_when_known: "scratch_http_fetch",
      });
      return run_with_dev_log_batch_buffer(() =>
        with_call_tree_for_recording_scope(() =>
          run_inside_watched_recording_context(snapshot, () => runHandler()),
        ),
      );
    };

    let response!: Response;
    try {
      response = await execute();
    } finally {
      if (read_watched_recording_context() && whether_batch_has_lines()) {
        const flushPromise = flush_dev_log_batch_to_service(env).catch(
          () => false,
        );
        ctx.waitUntil(flushPromise);
      }
    }
    return response;
  };
}