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
import {
  choose_the_late_alarm_join_for_a_claim,
  late_alarm_join_from_row,
  record_the_claimed_late_alarm_join,
} from "./late_alarm_join_claim";

/** The alarm's join when it rang: the run it got, and the instant it rang. */
const LATE_ALARM_JOIN_COLUMNS = `join_id, alarm_object_id, alarm_object_name, alarm_fire_at_epoch_ms,
  joined_to_recording_key, joined_to_attempt_number, set_at, alarm_recording_key, rang_at, made_at`;

/** The join id of one alarm the platform holds: its object and the instant it is for. */
function late_alarm_join_id(alarm_object_id: string, alarm_fire_at_epoch_ms: number): string {
  return `${alarm_object_id}@${alarm_fire_at_epoch_ms}`;
}

/**
 * The fault a gate row switches on to prove its check: the program reads an attempt that has
 * kept lines but no ending as `no ending record` at its start, though nothing of its run says
 * so (DL18). Only a gate row calls this; a real poll never does.
 */
export type NoEndingRecordFaultForOneGateRow = "none" | "no_ending_record_at_start";

let no_ending_record_fault_for_one_gate_row: NoEndingRecordFaultForOneGateRow = "none";

export function switch_the_no_ending_record_fault_for_one_gate_row(
  fault: NoEndingRecordFaultForOneGateRow,
): void {
  no_ending_record_fault_for_one_gate_row = fault;
}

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
      alarm_object_id?: string;
      alarm_object_name?: string;
      alarm_fire_at_epoch_ms?: number;
      joined_to_recording_key?: string;
      joined_to_attempt_number?: number;
      set_at?: string;
      alarm_recording_key?: string;
      rang_at?: string;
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

    if (body.operation === "read_attempt_row_for_terminal_start_id") {
      const terminal_start_id = String(body.terminal_start_id ?? "").trim();
      if (!terminal_start_id) {
        return new Response(
          "Reading an attempt by terminal start id needs the terminal start id.",
          { status: 400 },
        );
      }
      const attempt = sql.exec(
        `SELECT recording_key FROM tier_1_attempt_metadata
         WHERE terminal_start_id = ?
         ORDER BY started_at DESC LIMIT 1`,
        terminal_start_id,
      );
      const attempt_rows =
        typeof attempt.toArray === "function" ? attempt.toArray() : [];
      if (attempt_rows.length === 0) {
        return new Response(
          `No attempt was started by the terminal start id ${terminal_start_id}.`,
          { status: 404 },
        );
      }
      return Response.json({
        recording_key: String(
          (attempt_rows[0] as Record<string, unknown>).recording_key ?? "",
        ),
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

    /* DL42, the alarm's join (:422): a story set this object's alarm; the row remembers the
       story's recording key and attempt number and the moment it was set, so the alarm's own
       kept run can be joined to it when it rings. Nothing of it goes into the business's own
       storage (RS2). */
    if (body.operation === "record_late_alarm_join") {
      const alarm_object_id = String(body.alarm_object_id ?? "").trim();
      const alarm_fire_at_epoch_ms = Number(body.alarm_fire_at_epoch_ms ?? 0);
      const joined_to_recording_key = String(body.joined_to_recording_key ?? "").trim();
      const joined_to_attempt_number = Number(body.joined_to_attempt_number ?? 0);
      const set_at = String(body.set_at ?? "").trim();
      if (
        !alarm_object_id ||
        !Number.isFinite(alarm_fire_at_epoch_ms) ||
        alarm_fire_at_epoch_ms <= 0 ||
        !joined_to_recording_key ||
        joined_to_attempt_number < 1 ||
        !set_at
      ) {
        return new Response(
          "Recording an alarm join needs the object, the alarm's instant, the story's recording key and attempt number, and the moment it was set.",
          { status: 400 },
        );
      }
      const join_id = late_alarm_join_id(alarm_object_id, alarm_fire_at_epoch_ms);
      /* DL42: the platform holds one alarm per object, so an object has one pending join.
         Setting the alarm again replaces the earlier set, so the earlier pending join is
         deleted in the same transaction as the new one: it would never ring. A join that
         already rang keeps its kept run, as the record of that alarm's own run. */
      this.state.storage.transactionSync(() => {
        sql.exec(
          `DELETE FROM late_alarm_joins
           WHERE alarm_object_id = ? AND alarm_recording_key = '' AND join_id != ?`,
          alarm_object_id,
          join_id,
        );
        sql.exec(
          `INSERT INTO late_alarm_joins (
             join_id, alarm_object_id, alarm_object_name, alarm_fire_at_epoch_ms,
             joined_to_recording_key, joined_to_attempt_number, set_at, made_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(join_id) DO UPDATE SET
             alarm_object_name = excluded.alarm_object_name,
             joined_to_recording_key = excluded.joined_to_recording_key,
             joined_to_attempt_number = excluded.joined_to_attempt_number,
             set_at = excluded.set_at,
             made_at = excluded.made_at`,
          join_id,
          alarm_object_id,
          String(body.alarm_object_name ?? ""),
          alarm_fire_at_epoch_ms,
          joined_to_recording_key,
          joined_to_attempt_number,
          set_at,
          new Date().toISOString(),
        );
      });
      return Response.json({ recorded: true });
    }

    if (body.operation === "forget_late_alarm_join") {
      const alarm_object_id = String(body.alarm_object_id ?? "").trim();
      const alarm_fire_at_epoch_ms = Number(body.alarm_fire_at_epoch_ms ?? 0);
      sql.exec(
        `DELETE FROM late_alarm_joins
         WHERE join_id = ? AND alarm_recording_key = ''`,
        late_alarm_join_id(alarm_object_id, alarm_fire_at_epoch_ms),
      );
      return Response.json({ forgotten: true });
    }

    if (body.operation === "claim_late_alarm_kept_run") {
      const alarm_object_id = String(body.alarm_object_id ?? "").trim();
      const alarm_fire_at_epoch_ms = Number(body.alarm_fire_at_epoch_ms ?? 0);
      const alarm_recording_key = String(body.alarm_recording_key ?? "").trim();
      const rang_at = String(body.rang_at ?? "").trim();
      if (!alarm_object_id || !alarm_recording_key || !rang_at) {
        return new Response(
          "Claiming a late alarm's kept run needs the object, the run's recording key and the instant it rang.",
          { status: 400 },
        );
      }
      /* The alarm's own row: the shared claim choice (DL42, :422) - a pending join at this
         instant (or any pending when the platform gives none), the object's pending join when
         a re-armed alarm rings outside the story, or a row already rung at this instant for a
         retried alarm. A rung row of an older alarm is never taken for a new one, so an alarm
         set outside a story stays temporary work. */
      const chosen = choose_the_late_alarm_join_for_a_claim(
        sql,
        LATE_ALARM_JOIN_COLUMNS,
        alarm_object_id,
        alarm_fire_at_epoch_ms,
      );
      if (!chosen) {
        return new Response(
          `No alarm join is kept for the object ${alarm_object_id}.`,
          { status: 404 },
        );
      }
      let join = chosen.join;
      const attempt_of_a_kept_run = (recording_key: string) => {
        const rows = sql
          .exec(
            `SELECT thing_name, attempt_number_for_thing FROM tier_1_attempt_metadata WHERE recording_key = ?`,
            recording_key,
          )
          .toArray();
        return rows.length === 0
          ? undefined
          : {
              thing_name: String(rows[0]!.thing_name ?? ""),
              attempt_number_for_thing: Number(rows[0]!.attempt_number_for_thing ?? 0),
            };
      };
      if (join.alarm_recording_key) {
        const attempt = attempt_of_a_kept_run(join.alarm_recording_key);
        if (!attempt) {
          return new Response(
            `The alarm join ${join.join_id} names the kept run ${join.alarm_recording_key}, but its attempt row is not in the catalog.`,
            { status: 404 },
          );
        }
        return Response.json({ join, ...attempt });
      }
      const story_rows = sql
        .exec(
          `SELECT thing_name FROM tier_1_attempt_metadata WHERE recording_key = ?`,
          join.joined_to_recording_key,
        )
        .toArray();
      if (story_rows.length === 0) {
        return new Response(
          `The alarm join ${join.join_id} names the story ${join.joined_to_recording_key}, but its attempt row is not in the catalog.`,
          { status: 404 },
        );
      }
      const thing_name = String(story_rows[0]!.thing_name ?? "");
      const attempt_number_for_thing = give_next_attempt_number_for_thing(
        sql,
        this.state.storage,
        thing_name,
      );
      record_tier_1_attempt_metadata_from_starter(sql, {
        thing_name,
        attempt_number_for_thing,
        recording_key: alarm_recording_key,
        started_at: rang_at,
        how_started: "from_the_workbench",
      });
      join = record_the_claimed_late_alarm_join(
        sql,
        chosen,
        alarm_fire_at_epoch_ms,
        alarm_recording_key,
        rang_at,
      );
      return Response.json({ join, thing_name, attempt_number_for_thing });
    }

    /* Point E / 10.7: an alarm's kept run claimed through the dev-log join store has no
       attempt row in the catalog yet. The poll ensures the row before reading the catalog, so
       the Home and screens carry the alarm run's attempt metadata. Idempotent. */
    if (body.operation === "ensure_alarm_kept_run_attempt_row") {
      const recording_key = String(body.recording_key ?? "").trim();
      const thing_name = String(body.thing_name ?? "").trim();
      const started_at = String(body.started_at ?? "").trim();
      if (!recording_key || !thing_name || !started_at) {
        return new Response(
          "Ensuring the alarm run's attempt row needs its recording key, its thing and when it started.",
          { status: 400 },
        );
      }
      const existing_rows = sql
        .exec(
          `SELECT attempt_number_for_thing FROM tier_1_attempt_metadata WHERE recording_key = ?`,
          recording_key,
        )
        .toArray();
      if (existing_rows.length > 0) {
        return Response.json({
          ensured: true,
          already_existed: true,
          attempt_number_for_thing: Number(
            (existing_rows[0] as Record<string, unknown>).attempt_number_for_thing ?? 0,
          ),
        });
      }
      const attempt_number_for_thing = give_next_attempt_number_for_thing(
        sql,
        this.state.storage,
        thing_name,
      );
      record_tier_1_attempt_metadata_from_starter(sql, {
        thing_name,
        attempt_number_for_thing,
        recording_key,
        started_at,
        how_started: "from_the_workbench",
      });
      return Response.json({
        ensured: true,
        already_existed: false,
        attempt_number_for_thing,
      });
    }

    if (body.operation === "list_forever_kept_and_running_for_home_and_bar") {
      let forever_kept =
        list_forever_kept_tier_1_attempt_rows_from_home_catalog(sql);
      const running = list_running_tier_1_attempt_rows_from_home_catalog(sql);
      if (no_ending_record_fault_for_one_gate_row === "no_ending_record_at_start") {
        // The gate row's broken version: an attempt still running is read as
        // `no ending record` at the program's start (DL18). Only a gate row switches this on.
        forever_kept = forever_kept.map((row) =>
          row.outcome == null ? { ...row, outcome: "no_ending_record" } : row,
        );
      }
      const late_alarm_joins = sql
        .exec(
          `SELECT ${LATE_ALARM_JOIN_COLUMNS} FROM late_alarm_joins ORDER BY made_at DESC`,
        )
        .toArray()
        .map((row) => late_alarm_join_from_row(row as Record<string, unknown>));
      return Response.json({
        home_rows: group_forever_kept_attempts_into_home_rows(forever_kept),
        running_attempts: running.map((row) => ({
          thing_name: row.thing_name,
          attempt_number_for_thing: row.attempt_number_for_thing,
          recording_key: row.recording_key,
        })),
        forever_kept_attempts: forever_kept,
        late_alarm_joins,
      });
    }

    return Response.json(
      { error: "unknown_home_catalog_operation" },
      { status: 400 },
    );
  }
}

export default WorkbenchHomeCatalogDurableObject;
