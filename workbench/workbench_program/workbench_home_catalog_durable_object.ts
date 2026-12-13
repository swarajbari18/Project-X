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
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return new Response(message, { status: 400 });
      }
      return Response.json({ recorded: true });
    }

    if (body.operation === "apply_run_ended_outcome_to_attempt_metadata") {
      const result = apply_run_ended_outcome_to_attempt_metadata(sql, {
        recording_key: String(body.recording_key ?? ""),
        outcome: String(body.outcome ?? "finished"),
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
