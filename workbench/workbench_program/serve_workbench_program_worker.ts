import { call_run_store_binding_for_tier_1_read_after_n } from "./call_run_store_binding_for_tier_1_read_after_n";

export type WorkbenchProgramEnv = {
  WORKBENCH_HOME_CATALOG: DurableObjectNamespace;
  RUN_STORE: DurableObjectNamespace;
};

const HOME_CATALOG_SINGLETON = "workbench_home_catalog_singleton";

async function call_home_catalog(
  env: WorkbenchProgramEnv,
  body: Record<string, unknown>,
): Promise<Response> {
  const id = env.WORKBENCH_HOME_CATALOG.idFromName(HOME_CATALOG_SINGLETON);
  const stub = env.WORKBENCH_HOME_CATALOG.get(id);
  return stub.fetch("https://workbench-home-catalog/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/**
 * Piece 7 minimal workbench program: starter binding routes + tier-1 read-after-N.
 * No whiteboard/poll pages.
 */
export default {
  async fetch(
    request: Request,
    env: WorkbenchProgramEnv,
  ): Promise<Response> {
    const url = new URL(request.url);
    if (
      request.method === "POST" &&
      url.pathname === "/workbench/give_next_attempt_number_for_thing"
    ) {
      const body = (await request.json()) as { thing_name?: string };
      return call_home_catalog(env, {
        operation: "give_next_attempt_number_for_thing",
        thing_name: body.thing_name,
      });
    }
    if (
      request.method === "POST" &&
      url.pathname === "/workbench/record_tier_1_attempt_metadata"
    ) {
      const body = (await request.json()) as {
        thing_name?: string;
        attempt_number_for_thing?: number;
        recording_key?: string;
        started_at?: string;
        how_started?: string;
      };
      return call_home_catalog(env, {
        operation: "record_tier_1_attempt_metadata_from_starter",
        ...body,
      });
    }
    if (
      request.method === "POST" &&
      url.pathname === "/workbench/read_tier_1_lines_after_display_number"
    ) {
      const body = (await request.json()) as {
        recording_key?: string;
        display_number_n?: number;
      };
      const lines = await call_run_store_binding_for_tier_1_read_after_n(
        env,
        String(body.recording_key ?? ""),
        Number(body.display_number_n ?? 0),
      );
      return Response.json({ lines });
    }
    return new Response("workbench program route not found", { status: 404 });
  },
};

export { WorkbenchHomeCatalogDurableObject } from "./workbench_home_catalog_durable_object";
export { Tier1RunStoreDurableObject } from "../run_store/tier_1_run_store_durable_object";
