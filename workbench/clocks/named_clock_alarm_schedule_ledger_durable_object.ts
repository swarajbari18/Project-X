/**
 * Durable ledger of named-clock → Durable Object alarm schedules.
 * Survives isolate hibernate/restart the same way the coordinator dedupe ledger does.
 */

export type NamedClockAlarmScheduleRow = {
  schedule_key: string;
  clock_identifier: string;
  fire_when_clock_reaches: string;
  target_object_name: string;
  already_fired: boolean;
};

function ensure_schedule_ledger_schema(
  sql: DurableObjectState["storage"]["sql"],
): void {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS named_clock_alarm_schedules (
      schedule_key TEXT PRIMARY KEY NOT NULL,
      clock_identifier TEXT NOT NULL,
      fire_when_clock_reaches TEXT NOT NULL,
      target_object_name TEXT NOT NULL,
      already_fired INTEGER NOT NULL DEFAULT 0
    )
  `);
}

function row_from_sql(row: Record<string, unknown>): NamedClockAlarmScheduleRow {
  return {
    schedule_key: String(row.schedule_key),
    clock_identifier: String(row.clock_identifier),
    fire_when_clock_reaches: String(row.fire_when_clock_reaches),
    target_object_name: String(row.target_object_name),
    already_fired: Number(row.already_fired) !== 0,
  };
}

export class NamedClockAlarmScheduleLedgerDurableObject {
  constructor(
    private readonly state: DurableObjectState,
    _env: unknown,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const sql = this.state.storage.sql;
    ensure_schedule_ledger_schema(sql);

    if (request.method === "POST" && url.pathname === "/schedule") {
      const body = (await request.json()) as {
        schedule_key: string;
        clock_identifier: string;
        fire_when_clock_reaches: string;
        target_object_name: string;
      };
      sql.exec(
        `INSERT INTO named_clock_alarm_schedules (
          schedule_key, clock_identifier, fire_when_clock_reaches, target_object_name, already_fired
        ) VALUES (?, ?, ?, ?, 0)
        ON CONFLICT(schedule_key) DO UPDATE SET
          clock_identifier = excluded.clock_identifier,
          fire_when_clock_reaches = excluded.fire_when_clock_reaches,
          target_object_name = excluded.target_object_name,
          already_fired = 0`,
        body.schedule_key,
        body.clock_identifier,
        body.fire_when_clock_reaches,
        body.target_object_name,
      );
      return Response.json({ scheduled: true, schedule_key: body.schedule_key });
    }

    if (request.method === "POST" && url.pathname === "/list-pending") {
      const rows = sql
        .exec(
          `SELECT schedule_key, clock_identifier, fire_when_clock_reaches, target_object_name, already_fired
           FROM named_clock_alarm_schedules`,
        )
        .toArray()
        .map((row) => row_from_sql(row as Record<string, unknown>));
      return Response.json({ schedules: rows });
    }

    if (request.method === "POST" && url.pathname === "/mark-fired") {
      const body = (await request.json()) as { schedule_key: string };
      sql.exec(
        `UPDATE named_clock_alarm_schedules SET already_fired = 1 WHERE schedule_key = ?`,
        body.schedule_key,
      );
      return Response.json({ marked_fired: true, schedule_key: body.schedule_key });
    }

    if (
      request.method === "POST" &&
      url.pathname === "/reset-for-isolated-test"
    ) {
      sql.exec(`DELETE FROM named_clock_alarm_schedules`);
      return Response.json({ reset: true });
    }

    return new Response("named clock alarm schedule ledger route not found", {
      status: 404,
    });
  }
}

export default NamedClockAlarmScheduleLedgerDurableObject;
