import { append_tier_1_line_rows_to_sqlite, type Tier1DeliveryForTheRunStore } from "./append_tier_1_line_rows_to_sqlite";
import {
  ensure_run_store_sqlite_schema_ready,
  SCHEMA_VERSION_OF_THE_NEW_RUN_STORE_FORM,
} from "./initialize_run_store_sqlite_schema";
import {
  read_old_saved_run_lines_after_display_number,
  read_the_ending_state_of_an_old_saved_run,
  read_the_ending_state_of_one_run_from_the_new_form,
  read_tier_1_lines_after_display_number_from_the_new_form,
  switch_the_run_store_read_fault_for_one_gate_row,
  whether_the_old_saved_run_kept_any_line,
  type Tier1ReadQuestion,
} from "./read_tier_1_lines_after_display_number";

/**
 * Binding-only door for one tier-1 recording key: append (lines, places and values) or read
 * (lines, places and value pieces). The object name is the recording key. An object saved in the
 * old form answers reads from its old table and takes no new line (RS9).
 */
export class Tier1RunStoreDurableObject {
  constructor(
    private readonly state: DurableObjectState,
    private readonly env: { WORKBENCH_GATE_FAULT_FOR_ONE_ROW?: string } = {},
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname.endsWith("/check_reachable")) {
      /* A poll reusing a cached ended-attempt answer asks only whether this store answers:
         the route reads no row and does not touch SQLite. */
      return Response.json({ reachable: true });
    }
    const sql = this.state.storage.sql;
    if (this.env.WORKBENCH_GATE_FAULT_FOR_ONE_ROW === "serve_the_place_names_from_memory_only") {
      switch_the_run_store_read_fault_for_one_gate_row("serve_the_place_names_from_memory_only");
    }
    const schema_version = ensure_run_store_sqlite_schema_ready(sql);

    if (request.method === "POST" && url.pathname.endsWith("/append")) {
      const body = (await request.json()) as Partial<Tier1DeliveryForTheRunStore> & {
        recording_key?: string;
      };
      const nameOfTheObject = this.state.id.name || "";
      const keyFromTheBody = String(body.recording_key ?? "");
      if (nameOfTheObject && keyFromTheBody && nameOfTheObject !== keyFromTheBody) {
        // The body never selects a different key than the binding target.
        return new Response("run store append: the body's recording key is not the object's", { status: 400 });
      }
      const recording_key = nameOfTheObject || keyFromTheBody;
      if (!recording_key) {
        return new Response(
          "run store append needs a recording key: the object name is the recording key",
          { status: 400 },
        );
      }
      if (schema_version === 1) {
        // RS9: a run saved in the old form takes no new line.
        return Response.json({ append_accepted: true, stored_line_count: 0 });
      }
      const delivery: Tier1DeliveryForTheRunStore = {
        recording_key,
        program: String(body.program ?? ""),
        part: String(body.part ?? ""),
        build: String(body.build ?? ""),
        places: Array.isArray(body.places) ? body.places : [],
        hangs_under: body.hangs_under ?? { call: "0", position: 0 },
        lines: Array.isArray(body.lines) ? body.lines : [],
        values: Array.isArray(body.values) ? body.values : [],
        lines_made: Number(body.lines_made ?? 0),
      };
      const result = append_tier_1_line_rows_to_sqlite(sql, this.state.storage, delivery);
      return Response.json({
        append_accepted: true,
        stored_line_count: result.newly_stored_count,
        stored_value_count: result.stored_value_count,
        which_assignment_path_ran: result.which_assignment_path_ran,
        run_closed: result.run_closed,
        stored_outcome: result.stored_outcome,
        later_lines_not_kept: result.later_lines_not_kept,
      });
    }

    if (request.method === "POST" && url.pathname.endsWith("/read_after_display_number")) {
      const body = (await request.json()) as Tier1ReadQuestion;
      if (schema_version === 1) {
        const lines = read_old_saved_run_lines_after_display_number(
          sql,
          Number(body.display_number_n ?? 0),
        );
        return Response.json({
          lines,
          places: [],
          values: [],
          whether_any_line_of_the_run_is_kept: whether_the_old_saved_run_kept_any_line(sql),
          // The old rows carry no per-program numbers, so the gaps cannot be counted: 0.
          how_many_lines_of_the_run_were_not_saved: 0,
          // The old form counted no later lines: nothing was kept after an ending in it.
          how_many_later_lines_were_not_kept: 0,
        });
      }
      return Response.json(read_tier_1_lines_after_display_number_from_the_new_form(sql, body));
    }

    if (request.method === "POST" && url.pathname.endsWith("/read_the_ending_state")) {
      /* The small question a poll asks about a run it does not draw: did it end, and what does
         its store say about kept lines and later lines. The run's whole record is not read. */
      if (schema_version === 1) {
        return Response.json(read_the_ending_state_of_an_old_saved_run(sql));
      }
      return Response.json(read_the_ending_state_of_one_run_from_the_new_form(sql));
    }

    return new Response("run store route not found", { status: 404 });
  }
}

export { SCHEMA_VERSION_OF_THE_NEW_RUN_STORE_FORM };

export default Tier1RunStoreDurableObject;
