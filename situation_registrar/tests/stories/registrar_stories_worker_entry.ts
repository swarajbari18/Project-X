/**
 * Vitest story Worker: workbench program + dev-log receive routes, plus the
 * Situation Registrar Durable Object. Not the laptop wrangler.toml main.
 */

import { wrap_worker_handler_for_watched_run } from "../../../workbench/dev_log_machinery/dev_log_runtime/wrap_worker_handler_for_watched_run";
import type { DevLogBatchEnvelope } from "../../../workbench/dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { receive_dev_log_batch_from_watched_worker } from "../../../workbench/dev_log_service/receive_dev_log_batch_from_watched_worker";
import workbench_program from "../../../workbench/workbench_program/serve_workbench_program_worker";

export { Tier1RunStoreDurableObject } from "../../../workbench/run_store/tier_1_run_store_durable_object";
export { WorkbenchHomeCatalogDurableObject } from "../../../workbench/workbench_program/workbench_home_catalog_durable_object";
export { DevLogServiceCoordinator } from "../../../workbench/dev_log_service/dev_log_service_coordinator";
export { SituationDurableObject } from "../../situation_durable_object";

type StoryEnv = {
  whether_scratch_watches_are_allowed?: boolean;
  DEV_LOG_SERVICE: { fetch: typeof fetch };
  DEV_LOG_COORDINATOR: DurableObjectNamespace;
  RUN_STORE: DurableObjectNamespace;
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
  WORKBENCH_PROGRAM: { fetch: typeof fetch };
  SITUATION: DurableObjectNamespace;
};

const wrapped = wrap_worker_handler_for_watched_run(
  async (request, env, _ctx) => {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/workbench/")) {
      return workbench_program.fetch(request, env as never);
    }
    if (
      request.method === "POST" &&
      (url.pathname === "/batch" || url.pathname === "/dev-log-batch")
    ) {
      const envelope = (await request.json()) as DevLogBatchEnvelope;
      return receive_dev_log_batch_from_watched_worker(env as never, envelope);
    }
    return new Response("situation registrar stories worker ok", { status: 200 });
  },
);

export default {
  async fetch(
    request: Request,
    env: StoryEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    return wrapped(request, env as never, ctx);
  },
};
