import type { StoreSqlExecutor, StoreReadOutcome } from "../shapes/store_sql_executor";
import {
  link_reason_is_known,
  read_the_created_rows,
} from "../business_register_store/business_register_store_sqlite";

/**
 * The register’s link and unlink door (R8–R10).
 *
 * A link is a register row, written with the write that makes it. It never
 * changes a situation’s versions and wakes no acting part. A removal is a
 * marked row, never a delete. Marking a number row wrong is the same door
 * beside unlink.
 */

export type LinkRow = {
  first_situation_id: string;
  second_situation_id: string;
  reason: string;
  signal: string;
  made_by: string;
  made_at: string;
  removed_by: string;
  removed_at: string;
  removal_reason: string;
};

export type LinkDoorWriteOutcome =
  | { ok: true; already_written: boolean }
  | { ok: false; reason: "link_reason_unknown" };

/**
 * Make one link row. One row per pair and reason; a second write of the same
 * pair and reason is harmless.
 */
export function make_a_link_row(
  executor: StoreSqlExecutor,
  row: {
    first_situation_id: string;
    second_situation_id: string;
    reason: string;
    signal: string;
    made_by: string;
    made_at: string;
  },
): LinkDoorWriteOutcome {
  if (!link_reason_is_known(row.reason)) {
    return { ok: false, reason: "link_reason_unknown" };
  }
  const existing = executor.read_one<{ link_number: number; removed_by: string }>(
    `SELECT link_number, removed_by FROM link_rows
      WHERE first_situation_id = ? AND second_situation_id = ? AND reason = ?
      ORDER BY link_number LIMIT 1`,
    row.first_situation_id,
    row.second_situation_id,
    row.reason,
  );
  if (existing !== undefined) {
    // One row per pair and reason: a removed row is marked, never deleted, so
    // a re-link finds it instead of writing a second row.
    return { ok: true, already_written: true };
  }
  executor.run(
    `INSERT INTO link_rows
       (first_situation_id, second_situation_id, reason, signal, made_by,
        made_at, removed_by, removed_at, removal_reason)
     VALUES (?, ?, ?, ?, ?, ?, '', '', '')`,
    row.first_situation_id,
    row.second_situation_id,
    row.reason,
    row.signal,
    row.made_by,
    row.made_at,
  );
  return { ok: true, already_written: false };
}

/**
 * Remove one link row by marking it: the row stays with who removed it, when
 * and why. Removing one reason leaves the other reasons’ rows.
 *
 * The decision (mark, or delete) is a table with the real rule as default, so
 * a fault run can pass the old rule that deletes the row.
 */
export function remove_a_link_row(
  executor: StoreSqlExecutor,
  row: {
    first_situation_id: string;
    second_situation_id: string;
    reason: string;
    removed_by: string;
    removed_at: string;
    removal_reason: string;
  },
  remove_by: (input: {
    executor: StoreSqlExecutor;
    link_number: number;
    removed_by: string;
    removed_at: string;
    removal_reason: string;
  }) => void = mark_the_link_row_removed,
): { ok: boolean; already_removed: boolean } {
  const existing = executor.read_one<{ link_number: number; removed_by: string }>(
    `SELECT link_number, removed_by FROM link_rows
      WHERE first_situation_id = ? AND second_situation_id = ? AND reason = ?
      ORDER BY link_number LIMIT 1`,
    row.first_situation_id,
    row.second_situation_id,
    row.reason,
  );
  if (existing === undefined) {
    return { ok: false, already_removed: false };
  }
  if (existing.removed_by.length > 0) {
    return { ok: true, already_removed: true };
  }
  remove_by({
    executor,
    link_number: existing.link_number,
    removed_by: row.removed_by,
    removed_at: row.removed_at,
    removal_reason: row.removal_reason,
  });
  return { ok: true, already_removed: false };
}

/** The real rule: the row is marked, never deleted. */
function mark_the_link_row_removed(input: {
  executor: StoreSqlExecutor;
  link_number: number;
  removed_by: string;
  removed_at: string;
  removal_reason: string;
}): void {
  input.executor.run(
    `UPDATE link_rows
        SET removed_by = ?, removed_at = ?, removal_reason = ?
      WHERE link_number = ?`,
    input.removed_by,
    input.removed_at,
    input.removal_reason,
    input.link_number,
  );
}


/** Every link row, removed ones included, in the order they were made. */
export function read_the_link_rows(executor: StoreSqlExecutor): LinkRow[] {
  return executor.read_all<LinkRow>(
    "SELECT * FROM link_rows ORDER BY link_number",
  );
}

/** The live (not removed) situations linked to one situation, with reasons. */
export function read_the_live_links_of_a_situation(
  executor: StoreSqlExecutor,
  situation_id: string,
): { other_situation_id: string; reason: string }[] {
  return executor.read_all<{ other_situation_id: string; reason: string }>(
    `SELECT CASE WHEN first_situation_id = ? THEN second_situation_id
                 ELSE first_situation_id END AS other_situation_id, reason
       FROM link_rows
      WHERE (first_situation_id = ? OR second_situation_id = ?)
        AND removed_by = ''`,
    situation_id,
    situation_id,
    situation_id,
  );
}

/**
 * Mark a number row wrong: the row stays, marked with who and when, and a
 * lookup by the number reports it marked (R11).
 */
export function mark_the_number_row_wrong(
  executor: StoreSqlExecutor,
  row: {
    number_kind: "order" | "incident";
    number: string;
    situation_id: string;
    marked_by: string;
    marked_at: string;
  },
  mark_by: (input: {
    executor: StoreSqlExecutor;
    row: {
      number_kind: "order" | "incident";
      number: string;
      situation_id: string;
      marked_by: string;
      marked_at: string;
    };
  }) => void = mark_the_number_row_in_place,
): { ok: boolean } {
  const existing = executor.read_one<{ marked_wrong: number }>(
    `SELECT marked_wrong FROM number_rows
      WHERE number_kind = ? AND number = ? AND situation_id = ?`,
    row.number_kind,
    row.number,
    row.situation_id,
  );
  if (existing === undefined) {
    return { ok: false };
  }
  mark_by({ executor, row });
  return { ok: true };
}

/** The real rule: the row stays, marked with who and when. */
function mark_the_number_row_in_place(input: {
  executor: StoreSqlExecutor;
  row: {
    number_kind: "order" | "incident";
    number: string;
    situation_id: string;
    marked_by: string;
    marked_at: string;
  };
}): void {
  input.executor.run(
    `UPDATE number_rows
        SET marked_wrong = 1, marked_wrong_by = ?, marked_wrong_at = ?
      WHERE number_kind = ? AND number = ? AND situation_id = ?`,
    input.row.marked_by,
    input.row.marked_at,
    input.row.number_kind,
    input.row.number,
    input.row.situation_id,
  );
}


/** The created rows' listing answer for one situation id (R46). */
export function is_a_situation_listed_in_the_created_rows(
  executor: StoreSqlExecutor,
  situation_id: string,
): boolean {
  const rows = read_the_created_rows(executor);
  return (
    rows.ok &&
    rows.value.some(
      (row) => row.created_kind === "situation" && row.created_id === situation_id,
    )
  );
}

/**
 * R20: how many open problems? It counts situation rows with `open` true and
 * no opened-for id. A situation opened for another is not a problem of its own.
 */
export function count_open_problems(
  executor: StoreSqlExecutor,
): StoreReadOutcome<number> {
  try {
    const row = executor.read_one<{ open_problems: number }>(
      `SELECT COUNT(*) AS open_problems FROM created_rows
        WHERE created_kind = 'situation' AND open = 1
          AND opened_for_situation_id = ''`,
    );
    return { ok: true, value: row?.open_problems ?? 0 };
  } catch (error) {
    return {
      ok: false,
      reason: "cannot_read",
      detail: `The Business register could not count open problems: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

/** A completed save marks its created situation row not open (R20). */
export function mark_a_created_situation_completed(
  executor: StoreSqlExecutor,
  situation_id: string,
): void {
  executor.run(
    "UPDATE created_rows SET open = 0 WHERE created_kind = 'situation' AND created_id = ?",
    situation_id,
  );
}

/** A reopened save marks it open again (R20). */
export function reopen_a_created_situation(
  executor: StoreSqlExecutor,
  situation_id: string,
): void {
  executor.run(
    "UPDATE created_rows SET open = 1 WHERE created_kind = 'situation' AND created_id = ?",
    situation_id,
  );
}
