import {
  choose_the_late_alarm_join_for_a_claim,
  late_alarm_join_from_row,
  record_the_claimed_late_alarm_join,
} from "../workbench_program/late_alarm_join_claim";

/**
 * DL42 (:282), the alarm paragraph (:422): the dev-log service's own store of alarm joins.
 * A production-shaped Worker may have only the dev-log service binding, so the join the story
 * sets and the alarm later claims lives here as well as in the home catalog. The join keeps the
 * `thing_name` too, so the workbench poll can ensure the alarm's kept-run attempt row in the
 * home catalog once the alarm rings.
 *
 * One row per alarm the platform holds, keyed by the object and the instant the alarm is for
 * (the join id); the row keeps the story it was set in, the two moments, and the kept run the
 * alarm got. It lives inside the dev-log service, never in the business's storage (RS2).
 */

const LATE_ALARM_JOIN_COLUMNS = `join_id, alarm_object_id, alarm_object_name, alarm_fire_at_epoch_ms,
  joined_to_recording_key, joined_to_attempt_number, set_at, alarm_recording_key, rang_at,
  made_at, thing_name`;

const LATE_ALARM_JOIN_ID_SUFFIX = "@";

function late_alarm_join_id(
  alarm_object_id: string,
  alarm_fire_at_epoch_ms: number,
): string {
  return `${alarm_object_id}${LATE_ALARM_JOIN_ID_SUFFIX}${alarm_fire_at_epoch_ms}`;
}

type SqlStorageLike = DurableObjectState["storage"]["sql"];

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS late_alarm_joins (
     join_id TEXT PRIMARY KEY,
     alarm_object_id TEXT NOT NULL,
     alarm_object_name TEXT NOT NULL DEFAULT '',
     alarm_fire_at_epoch_ms INTEGER NOT NULL,
     joined_to_recording_key TEXT NOT NULL,
     joined_to_attempt_number INTEGER NOT NULL,
     set_at TEXT NOT NULL,
     alarm_recording_key TEXT NOT NULL DEFAULT '',
     rang_at TEXT NOT NULL DEFAULT '',
     made_at TEXT NOT NULL,
     thing_name TEXT NOT NULL DEFAULT ''
   )`,
  `CREATE INDEX IF NOT EXISTS idx_late_alarm_joins_story
   ON late_alarm_joins (joined_to_recording_key)`,
];

export class LateAlarmJoinStoreDurableObject {
  private schema_is_ready = false;

  constructor(private readonly state: DurableObjectState) {}

  private ensure_schema(sql: SqlStorageLike): void {
    if (this.schema_is_ready) {
      return;
    }
    for (const statement of SCHEMA_STATEMENTS) {
      sql.exec(statement);
    }
    this.schema_is_ready = true;
  }

  async fetch(request: Request): Promise<Response> {
    const sql = this.state.storage.sql;
    this.ensure_schema(sql);
    if (request.method !== "POST") {
      return new Response("late alarm join store route not found", { status: 404 });
    }
    const body = (await request.json()) as {
      operation?: string;
      alarm_object_id?: string;
      alarm_object_name?: string;
      alarm_fire_at_epoch_ms?: number;
      joined_to_recording_key?: string;
      joined_to_attempt_number?: number;
      set_at?: string;
      alarm_recording_key?: string;
      rang_at?: string;
      thing_name?: string;
    };

    if (body.operation === "record_late_alarm_join") {
      const alarm_object_id = String(body.alarm_object_id ?? "").trim();
      const alarm_fire_at_epoch_ms = Number(body.alarm_fire_at_epoch_ms ?? 0);
      const joined_to_recording_key = String(body.joined_to_recording_key ?? "").trim();
      const joined_to_attempt_number = Number(body.joined_to_attempt_number ?? 0);
      const set_at = String(body.set_at ?? "").trim();
      const thing_name = String(body.thing_name ?? "").trim();
      if (
        !alarm_object_id ||
        !Number.isFinite(alarm_fire_at_epoch_ms) ||
        alarm_fire_at_epoch_ms <= 0 ||
        !joined_to_recording_key ||
        joined_to_attempt_number < 1 ||
        !set_at ||
        !thing_name
      ) {
        return new Response(
          "Recording an alarm join needs the object, the alarm's instant, the story's recording key and attempt number, the moment it was set, and the story's thing.",
          { status: 400 },
        );
      }
      const join_id = late_alarm_join_id(alarm_object_id, alarm_fire_at_epoch_ms);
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
             joined_to_recording_key, joined_to_attempt_number, set_at, made_at, thing_name
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(join_id) DO UPDATE SET
             alarm_object_name = excluded.alarm_object_name,
             joined_to_recording_key = excluded.joined_to_recording_key,
             joined_to_attempt_number = excluded.joined_to_attempt_number,
             set_at = excluded.set_at,
             made_at = excluded.made_at,
             thing_name = excluded.thing_name`,
          join_id,
          alarm_object_id,
          String(body.alarm_object_name ?? ""),
          alarm_fire_at_epoch_ms,
          joined_to_recording_key,
          joined_to_attempt_number,
          set_at,
          new Date().toISOString(),
          thing_name,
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
      const join = record_the_claimed_late_alarm_join(
        sql,
        chosen,
        alarm_fire_at_epoch_ms,
        alarm_recording_key,
        rang_at,
      );
      return Response.json({
        join,
        thing_name: chosen.thing_name,
        attempt_number_for_thing: join.joined_to_attempt_number,
      });
    }

    if (body.operation === "list_late_alarm_joins") {
      const late_alarm_joins = sql
        .exec(
          `SELECT ${LATE_ALARM_JOIN_COLUMNS} FROM late_alarm_joins ORDER BY made_at DESC`,
        )
        .toArray()
        .map((raw) => {
          const row = raw as Record<string, unknown>;
          return {
            ...late_alarm_join_from_row(row),
            thing_name: String(row.thing_name ?? ""),
          };
        });
      return Response.json({ late_alarm_joins });
    }

    return Response.json(
      { error: "unknown_late_alarm_join_store_operation" },
      { status: 400 },
    );
  }
}

export default LateAlarmJoinStoreDurableObject;
