import { give_next_attempt_number_for_thing } from "./give_next_attempt_number_for_thing";
import { ensure_workbench_home_catalog_sqlite_schema_ready } from "./initialize_workbench_home_catalog_sqlite_schema";
import { record_tier_1_attempt_metadata_from_starter } from "./record_tier_1_attempt_metadata_from_starter";
import { apply_run_ended_outcome_to_attempt_metadata } from "./apply_run_ended_outcome_to_attempt_metadata";
import {
  read_attempt_note_plain_text,
  save_attempt_note_plain_text,
} from "./read_or_save_attempt_note_plain_text";
import {
  group_forever_kept_attempts_into_home_rows,
  list_forever_kept_tier_1_attempt_rows_from_home_catalog,
  list_running_tier_1_attempt_rows_from_home_catalog,
} from "./read_forever_kept_attempts_and_running_from_home_catalog";

/**
 * Singleton home-catalog Durable Object: attempt counters, attempt metadata, notes.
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
      terminal_start_id?: string;
      outcome?: string;
      outcome_error_message?: string | null;
      note_plain_text?: string;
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
          terminal_start_id:
            typeof body.terminal_start_id === "string"
              ? body.terminal_start_id
              : undefined,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return new Response(message, { status: 400 });
      }
      return Response.json({ recorded: true });
    }

    if (body.operation === "store_terminal_start_id_for_attempt") {
      const recording_key = String(body.recording_key ?? "").trim();
      const terminal_start_id = String(body.terminal_start_id ?? "").trim();
      if (!recording_key || !terminal_start_id) {
        return new Response(
          "Storing a terminal start id needs the attempt's recording key and the terminal start id.",
          { status: 400 },
        );
      }
      const existing = sql.exec(
        `SELECT recording_key FROM tier_1_attempt_metadata WHERE recording_key = ?`,
        recording_key,
      );
      const existing_rows =
        typeof existing.toArray === "function" ? existing.toArray() : [];
      if (existing_rows.length === 0) {
        return new Response(
          `The attempt row ${recording_key} is not in the home catalog, so the terminal start id was not stored.`,
          { status: 404 },
        );
      }
      sql.exec(
        `UPDATE tier_1_attempt_metadata SET terminal_start_id = ? WHERE recording_key = ?`,
        terminal_start_id,
        recording_key,
      );
      return Response.json({ stored: true });
    }

    if (body.operation === "read_attempt_row_for_recording_key") {
      const recording_key = String(body.recording_key ?? "").trim();
      if (!recording_key) {
        return new Response("Reading one attempt row needs its recording key.", {
          status: 400,
        });
      }
      const attempt = sql.exec(
        `SELECT recording_key, thing_name, attempt_number_for_thing, started_at,
                how_started, terminal_start_id, run_kept_in, outcome,
                outcome_error_message, note_plain_text
         FROM tier_1_attempt_metadata
         WHERE recording_key = ?`,
        recording_key,
      );
      const attempt_rows =
        typeof attempt.toArray === "function" ? attempt.toArray() : [];
      if (attempt_rows.length === 0) {
        return new Response(
          `The attempt row ${recording_key} is not in the home catalog.`,
          { status: 404 },
        );
      }
      const row = attempt_rows[0] as Record<string, unknown>;
      return Response.json({
        recording_key: String(row.recording_key ?? ""),
        thing_name: String(row.thing_name ?? ""),
        attempt_number_for_thing: Number(row.attempt_number_for_thing ?? 0),
        started_at: String(row.started_at ?? ""),
        how_started: row.how_started == null ? null : String(row.how_started),
        terminal_start_id:
          row.terminal_start_id == null ? "" : String(row.terminal_start_id),
        run_kept_in: row.run_kept_in == null ? "" : String(row.run_kept_in),
        outcome: row.outcome == null ? null : String(row.outcome),
        outcome_error_message:
          row.outcome_error_message == null
            ? null
            : String(row.outcome_error_message),
        note_plain_text: String(row.note_plain_text ?? ""),
      });
    }

    if (body.operation === "apply_run_ended_outcome_to_attempt_metadata") {
      const result = apply_run_ended_outcome_to_attempt_metadata(sql, {
        recording_key: String(body.recording_key ?? ""),
        /* The outcome as the line carried it. No default guesses an ending: a line with no
           outcome is an unknown ending, shown as `ending not known` (DL18). */
        outcome: String(body.outcome ?? ""),
        outcome_error_message: body.outcome_error_message,
      });
      return Response.json(result);
    }

    if (body.operation === "read_attempt_note_plain_text") {
      try {
        const note = read_attempt_note_plain_text(
          sql,
          String(body.recording_key ?? ""),
        );
        return Response.json({ note_plain_text: note });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return new Response(message, { status: 404 });
      }
    }

    if (body.operation === "save_attempt_note_plain_text") {
      try {
        save_attempt_note_plain_text(
          sql,
          String(body.recording_key ?? ""),
          String(body.note_plain_text ?? ""),
        );
        return Response.json({ saved: true });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return new Response(message, { status: 404 });
      }
    }

    if (body.operation === "list_forever_kept_and_running_for_home_and_bar") {
      const forever_kept =
        list_forever_kept_tier_1_attempt_rows_from_home_catalog(sql);
      const running = list_running_tier_1_attempt_rows_from_home_catalog(sql);
      return Response.json({
        home_rows: group_forever_kept_attempts_into_home_rows(forever_kept),
        running_attempts: running.map((row) => ({
          thing_name: row.thing_name,
          attempt_number_for_thing: row.attempt_number_for_thing,
          recording_key: row.recording_key,
        })),
        forever_kept_attempts: forever_kept,
      });
    }

    return Response.json(
      { error: "unknown_home_catalog_operation" },
      { status: 400 },
    );
  }
}

export default WorkbenchHomeCatalogDurableObject;
