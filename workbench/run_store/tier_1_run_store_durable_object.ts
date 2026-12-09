import { append_tier_1_line_rows_to_sqlite } from "./append_tier_1_line_rows_to_sqlite";
import { ensure_run_store_sqlite_schema_ready } from "./initialize_run_store_sqlite_schema";
import { read_tier_1_lines_after_display_number } from "./read_tier_1_lines_after_display_number";
import type { DevLogLineRow } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

/**
 * Thin binding door for one tier-1 recording key: append batches or read after N.
 */
export class Tier1RunStoreDurableObject {
  constructor(
    private readonly state: DurableObjectState,
    _env: unknown,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const sql = this.state.storage.sql;

    if (request.method === "POST" && url.pathname.endsWith("/append")) {
      ensure_run_store_sqlite_schema_ready(sql);
      const body = (await request.json()) as { lines?: DevLogLineRow[] };
      const lines = Array.isArray(body.lines) ? body.lines : [];
      const recording_key =
        this.state.id.name ||
        lines.find((row) => row.run.trim())?.run ||
        "";
      if (!recording_key) {
        return new Response(
          "run store append needs a recording key from the object name or line run field",
          { status: 400 },
        );
      }
      const result = append_tier_1_line_rows_to_sqlite(
        sql,
        this.state.storage,
        recording_key,
        lines,
      );
      return Response.json({
        append_accepted: true,
        stored_line_count: result.newly_stored_count,
        which_assignment_path_ran: result.which_assignment_path_ran,
      });
    }

    if (
      request.method === "POST" &&
      url.pathname.endsWith("/read_after_display_number")
    ) {
      ensure_run_store_sqlite_schema_ready(sql);
      const body = (await request.json()) as { display_number_n?: number };
      const display_number_n = Number(body.display_number_n ?? 0);
      const lines = read_tier_1_lines_after_display_number(sql, display_number_n);
      return Response.json({ lines });
    }

    return new Response("run store route not found", { status: 404 });
  }
}

export default Tier1RunStoreDurableObject;
