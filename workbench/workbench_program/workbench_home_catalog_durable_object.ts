import { give_next_attempt_number_for_thing } from "./give_next_attempt_number_for_thing";
import { ensure_workbench_home_catalog_sqlite_schema_ready } from "./initialize_workbench_home_catalog_sqlite_schema";
import { record_tier_1_attempt_metadata_from_starter } from "./record_tier_1_attempt_metadata_from_starter";

/**
 * Singleton home-catalog Durable Object: attempt counters and attempt metadata only.
 */
export class WorkbenchHomeCatalogDurableObject {
  constructor(
    private readonly state: DurableObjectState,
    _env: unknown,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const sql = this.state.storage.sql;
    ensure_workbench_home_catalog_sqlite_schema_ready(sql);
    const body = (await request.json()) as {
      operation?: string;
      thing_name?: string;
      attempt_number_for_thing?: number;
      recording_key?: string;
      started_at?: string;
      how_started?: string;
    };

    if (body.operation === "give_next_attempt_number_for_thing") {
      const attempt = give_next_attempt_number_for_thing(
        sql,
        this.state.storage,
        String(body.thing_name ?? ""),
      );
      return Response.json({ attempt_number_for_thing: attempt });
    }

    if (body.operation === "record_tier_1_attempt_metadata_from_starter") {
      try {
        record_tier_1_attempt_metadata_from_starter(sql, {
          thing_name: String(body.thing_name ?? ""),
          attempt_number_for_thing: Number(body.attempt_number_for_thing ?? 0),
          recording_key: String(body.recording_key ?? ""),
          started_at: String(body.started_at ?? new Date().toISOString()),
          how_started: String(body.how_started ?? ""),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return new Response(message, { status: 400 });
      }
      return Response.json({ recorded: true });
    }

    return Response.json(
      { error: "unknown_home_catalog_operation" },
      { status: 400 },
    );
  }
}

export default WorkbenchHomeCatalogDurableObject;
