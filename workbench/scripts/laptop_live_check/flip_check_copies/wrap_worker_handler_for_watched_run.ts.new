import {
  hand_the_drain_to_wait_until_and_never_throw,
  run_with_dev_log_batch_buffer,
  whether_a_batch_buffer_is_in_scope,
} from "./hold_dev_log_lines_until_send";
import { mint_time_ordered_unique_string } from "./mint_time_ordered_unique_string";
import type { DevLogServiceBindingEnv } from "./push_dev_log_batch_to_dev_log_service";
import {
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

export type WrapWorkerHandlerOptions = {
  /** Exact URL paths (for example "/health") that run with no recording: no key, no line, no send. */
  paths_never_watched?: string[];
};

/**
 * Runs the product, then registers ONE drain with `ctx.waitUntil`. The drain starts inside the
 * batch buffer scope that holds the lines (a send started after that scope has ended would find
 * no lines), sends them and stays open while a call the product started has not come out. It is
 * registered even when the product throws; the product's own error still reaches the caller.
 */
async function run_the_product_then_send_what_it_recorded(
  run_the_product: () => Promise<Response> | Response,
  env: ScratchTierGateEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  try {
    return await run_the_product();
  } finally {
    await hand_the_drain_to_wait_until_and_never_throw(
      env,
      typeof ctx?.waitUntil === "function" ? ctx.waitUntil.bind(ctx) : undefined,
    );
  }
}

export function wrap_worker_handler_for_watched_run(
  originalFetch: WorkerHandler,
  options: WrapWorkerHandlerOptions = {},
): WorkerHandler {
  const paths_never_watched = new Set(options.paths_never_watched ?? []);
  return async (request, env, ctx) => {
    if (paths_never_watched.has(new URL(request.url).pathname)) {
      return originalFetch(request, env, ctx);
    }
    const run_the_product = () => originalFetch(request, env, ctx);
    if (whether_watched_recording_context_is_active()) {
      if (whether_a_batch_buffer_is_in_scope()) {
        // The caller opened this recording and holds its lines: the product runs inside that buffer
        // and call tree. This wrap opens no buffer and registers no drain; the caller sends the
        // lines and closes the recording.
        return run_the_product();
      }
      return run_with_dev_log_batch_buffer(() =>
        run_the_product_then_send_what_it_recorded(run_the_product, env, ctx),
      );
    }
    if (env.whether_scratch_watches_are_allowed === false) {
      return run_the_product();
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
        run_inside_watched_recording_context(snapshot, () =>
          run_the_product_then_send_what_it_recorded(run_the_product, env, ctx),
        ),
      ),
    );
  };
}
