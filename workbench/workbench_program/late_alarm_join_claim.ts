import type { LateAlarmJoinRow } from "./call_home_catalog_for_home_and_running_bar";

/**
 * DL42 (:282), the alarm paragraph (:422): whether a re-armed alarm, whose platform instant
 * differs from the pending join the story kept, may still claim that pending join. The pending
 * join belongs to the story that set the alarm; re-arming the platform alarm outside the story
 * changes when it rings, never whose alarm it is.
 */
export const WHETHER_A_REARMED_ALARM_MAY_CLAIM_A_PENDING_JOIN = true;

type SqlThatKeepsAlarmJoins = {
  exec: (query: string, ...params: unknown[]) => { toArray?: () => unknown[] };
};

function rows_of(result: { toArray?: () => unknown[] }): Record<string, unknown>[] {
  return (typeof result.toArray === "function" ? result.toArray() : []) as Record<
    string,
    unknown
  >[];
}

/** One stored join row as the home catalog and the screens read it. */
export function late_alarm_join_from_row(
  row: Record<string, unknown>,
): LateAlarmJoinRow {
  return {
    join_id: String(row.join_id ?? ""),
    alarm_object_id: String(row.alarm_object_id ?? ""),
    alarm_object_name: String(row.alarm_object_name ?? ""),
    alarm_fire_at_epoch_ms: Number(row.alarm_fire_at_epoch_ms ?? 0),
    joined_to_recording_key: String(row.joined_to_recording_key ?? ""),
    joined_to_attempt_number: Number(row.joined_to_attempt_number ?? 0),
    set_at: String(row.set_at ?? ""),
    alarm_recording_key: String(row.alarm_recording_key ?? ""),
    rang_at: String(row.rang_at ?? ""),
    made_at: String(row.made_at ?? ""),
  };
}

export type ChosenLateAlarmJoinForClaim = {
  join: LateAlarmJoinRow;
  /** The join's thing name when the table keeps it (the dev-log join store does). */
  thing_name: string;
  /** True when the chosen pending join's stored fire instant differs from a nonzero ringing one. */
  fire_time_differs: boolean;
};

/**
 * Chooses the join a ringing alarm claims (DL42, :422): first the pending join for this object at
 * the ringing instant (or any pending when the platform gave no instant); then, when the alarm
 * was re-armed after the story ended, the object's pending join whatever instant it stored; then
 * a row already rung at this instant, so a retried alarm answers with the run the first ring
 * opened. Returns the chosen join row and whether its stored fire instant differs from the
 * ringing one.
 */
export function choose_the_late_alarm_join_for_a_claim(
  sql: SqlThatKeepsAlarmJoins,
  selected_columns: string,
  alarm_object_id: string,
  alarm_fire_at_epoch_ms: number,
): ChosenLateAlarmJoinForClaim | undefined {
  const pending_exact = rows_of(
    sql.exec(
      `SELECT ${selected_columns} FROM late_alarm_joins
       WHERE alarm_object_id = ? AND alarm_recording_key = ''
         ${alarm_fire_at_epoch_ms > 0 ? "AND alarm_fire_at_epoch_ms = ?" : ""}
       ORDER BY made_at ASC LIMIT 1`,
      ...(alarm_fire_at_epoch_ms > 0
        ? [alarm_object_id, alarm_fire_at_epoch_ms]
        : [alarm_object_id]),
    ),
  );
  let row = pending_exact[0];
  if (
    !row &&
    alarm_fire_at_epoch_ms > 0 &&
    WHETHER_A_REARMED_ALARM_MAY_CLAIM_A_PENDING_JOIN
  ) {
    const pending_after_a_rearm = rows_of(
      sql.exec(
        `SELECT ${selected_columns} FROM late_alarm_joins
         WHERE alarm_object_id = ? AND alarm_recording_key = ''
         ORDER BY made_at ASC LIMIT 1`,
        alarm_object_id,
      ),
    );
    row = pending_after_a_rearm[0];
  }
  if (!row && alarm_fire_at_epoch_ms > 0) {
    const retried_at_the_same_instant = rows_of(
      sql.exec(
        `SELECT ${selected_columns} FROM late_alarm_joins
         WHERE alarm_object_id = ? AND alarm_fire_at_epoch_ms = ?
           AND alarm_recording_key != ''
         ORDER BY made_at DESC LIMIT 1`,
        alarm_object_id,
        alarm_fire_at_epoch_ms,
      ),
    );
    row = retried_at_the_same_instant[0];
  }
  if (!row) {
    return undefined;
  }
  const join = late_alarm_join_from_row(row);
  return {
    join,
    thing_name: String(row.thing_name ?? ""),
    fire_time_differs:
      !join.alarm_recording_key &&
      alarm_fire_at_epoch_ms > 0 &&
      join.alarm_fire_at_epoch_ms !== alarm_fire_at_epoch_ms,
  };
}

/**
 * Writes a pending chosen join as rung: its fire instant becomes the ringing instant when the
 * alarm was re-armed (keeping its join id, story key, attempt and set moment), and its kept
 * run's recording key and rang moment are recorded. A row that already rang is returned as it
 * stands, so a retried alarm answers with the first ring's run (RS10).
 */
export function record_the_claimed_late_alarm_join(
  sql: SqlThatKeepsAlarmJoins,
  chosen: ChosenLateAlarmJoinForClaim,
  alarm_fire_at_epoch_ms: number,
  alarm_recording_key: string,
  rang_at: string,
): LateAlarmJoinRow {
  if (chosen.join.alarm_recording_key) {
    return chosen.join;
  }
  if (chosen.fire_time_differs) {
    sql.exec(
      `UPDATE late_alarm_joins
       SET alarm_fire_at_epoch_ms = ?, alarm_recording_key = ?, rang_at = ?
       WHERE join_id = ?`,
      alarm_fire_at_epoch_ms,
      alarm_recording_key,
      rang_at,
      chosen.join.join_id,
    );
  } else {
    sql.exec(
      `UPDATE late_alarm_joins SET alarm_recording_key = ?, rang_at = ? WHERE join_id = ?`,
      alarm_recording_key,
      rang_at,
      chosen.join.join_id,
    );
  }
  return {
    ...chosen.join,
    ...(chosen.fire_time_differs ? { alarm_fire_at_epoch_ms } : {}),
    alarm_recording_key,
    rang_at,
  };
}
