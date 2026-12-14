import { wrap_worker_handler_for_watched_run } from "../../../../dev_log_machinery/dev_log_runtime/wrap_worker_handler_for_watched_run";
import { handle_one_finished_watched_shop_call } from "./sample_watched_business_handler";

const wrapped = wrap_worker_handler_for_watched_run(
  async (_request, _env, _ctx) => handle_one_finished_watched_shop_call(),
);

/**
 * Sample watched Worker entry for hand stories (not under gate harness).
 */
export default {
  async fetch(
    request: Request,
    env: Parameters<typeof wrapped>[1],
    ctx: ExecutionContext,
  ): Promise<Response> {
    return wrapped(request, env, ctx);
  },
};
