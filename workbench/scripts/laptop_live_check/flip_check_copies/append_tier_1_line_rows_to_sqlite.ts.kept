import {
  assign_display_line_number_for_incoming_dev_log_rows,
  type WhichDisplayAssignmentPathRan,
} from "../dev_log_machinery/dev_log_runtime/assign_display_line_number_for_incoming_dev_log_rows";
import type { DevLogLineRow } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => {
    toArray: () => Array<Record<string, unknown>>;
  };
};

type StorageWithTransaction = {
  transactionSync: (work: () => void) => void;
};

function row_key(logical_line_id: string, fragment_index: number): string {
  return `${logical_line_id}:${fragment_index}`;
}

function load_existing_rows_with_display(
  sql: SqlStorageLike,
): Array<DevLogLineRow & { display_line_number: number }> {
  const rows = sql
    .exec(
      `
      SELECT
        logical_line_id,
        fragment_index,
        fragment_count,
        run,
        call,
        called_by,
        position,
        part,
        "where" AS where_field,
        moment,
        payload_json,
        display_line_number
      FROM tier_1_dev_log_lines
      ORDER BY display_line_number ASC
    `,
    )
    .toArray();
  return rows.map((row) => {
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(String(row.payload_json ?? "{}")) as Record<
        string,
        unknown
      >;
    } catch {
      payload = {};
    }
    return {
      logical_line_id: String(row.logical_line_id),
      fragment_index: Number(row.fragment_index),
      fragment_count: Number(row.fragment_count),
      run: String(row.run),
      call: String(row.call),
      called_by: String(row.called_by),
      position: String(row.position),
      part: String(row.part),
      where: String(row.where_field),
      moment: String(row.moment),
      payload,
      display_line_number: Number(row.display_line_number),
    };
  });
}

function insert_line_row(
  sql: SqlStorageLike,
  row: DevLogLineRow & { display_line_number: number },
  recording_key: string,
): void {
  const outcome =
    typeof row.payload.outcome === "string" ? row.payload.outcome : null;
  const changed_json =
    row.payload.changed !== undefined
      ? JSON.stringify(row.payload.changed)
      : null;
  const full_data_pointer =
    typeof row.payload.full_data_pointer === "string"
      ? row.payload.full_data_pointer
      : null;
  sql.exec(
    `
    INSERT INTO tier_1_dev_log_lines (
      logical_line_id,
      fragment_index,
      fragment_count,
      run,
      call,
      called_by,
      position,
      part,
      "where",
      moment,
      outcome,
      changed_json,
      full_data_pointer,
      payload_json,
      display_line_number
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
    row.logical_line_id,
    row.fragment_index,
    row.fragment_count,
    row.run.trim() || recording_key,
    row.call,
    row.called_by,
    row.position,
    row.part,
    row.where,
    row.moment,
    outcome,
    changed_json,
    full_data_pointer,
    JSON.stringify(row.payload ?? {}),
    row.display_line_number,
  );
}

/**
 * One transaction per batch: shared display numberer (fast / shift / thrash fallback),
 * then INSERT new fragments. Rejected: fallback as the only non-fast path (enforced in assigner).
 */
export function append_tier_1_line_rows_to_sqlite(
  sql: SqlStorageLike,
  storage: StorageWithTransaction,
  recording_key: string,
  incoming_lines: DevLogLineRow[],
): {
  newly_stored_count: number;
  which_assignment_path_ran: WhichDisplayAssignmentPathRan;
} {
  let newly_stored_count = 0;
  let which_assignment_path_ran: WhichDisplayAssignmentPathRan =
    "fast_tail_append";

  storage.transactionSync(() => {
    const existing = load_existing_rows_with_display(sql);
    const existing_keys = new Set(
      existing.map((row) => row_key(row.logical_line_id, row.fragment_index)),
    );
    const deduped_incoming = incoming_lines.filter(
      (row) => !existing_keys.has(row_key(row.logical_line_id, row.fragment_index)),
    );
    if (deduped_incoming.length === 0) {
      which_assignment_path_ran = "fast_tail_append";
      newly_stored_count = 0;
      return;
    }

    const assignment = assign_display_line_number_for_incoming_dev_log_rows(
      existing,
      deduped_incoming,
    );
    which_assignment_path_ran = assignment.which_assignment_path_ran;

    const incoming_keys = new Set(
      deduped_incoming.map((row) =>
        row_key(row.logical_line_id, row.fragment_index),
      ),
    );

    const existing_after_assignment = assignment.all_rows_in_display_order.filter(
      (row) => !incoming_keys.has(row_key(row.logical_line_id, row.fragment_index)),
    );

    // Two-phase update avoids UNIQUE(display_line_number) collisions while shifting.
    for (const row of existing_after_assignment) {
      sql.exec(
        `
        UPDATE tier_1_dev_log_lines
        SET display_line_number = ?
        WHERE logical_line_id = ? AND fragment_index = ?
      `,
        -1_000_000 - row.display_line_number,
        row.logical_line_id,
        row.fragment_index,
      );
    }
    for (const row of existing_after_assignment) {
      sql.exec(
        `
        UPDATE tier_1_dev_log_lines
        SET display_line_number = ?
        WHERE logical_line_id = ? AND fragment_index = ?
      `,
        row.display_line_number,
        row.logical_line_id,
        row.fragment_index,
      );
    }

    for (const row of assignment.all_rows_in_display_order) {
      const key = row_key(row.logical_line_id, row.fragment_index);
      if (!incoming_keys.has(key)) {
        continue;
      }
      insert_line_row(sql, row, recording_key);
      newly_stored_count += 1;
    }
  });

  return { newly_stored_count, which_assignment_path_ran };
}
