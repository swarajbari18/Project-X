import {
  assign_display_line_number_for_incoming_dev_log_rows,
  type WhichDisplayAssignmentPathRan,
} from "../dev_log_machinery/dev_log_runtime/assign_display_line_number_for_incoming_dev_log_rows";
import { derive_the_columns_kept_beside_a_line_payload } from "../dev_log_machinery/dev_log_runtime/derive_the_columns_kept_beside_a_line_payload";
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

/**
 * The numberer and the duplicate check need where each stored row stands (its call, moment, place and
 * number), never what it says. A stored row can hold a fragment of up to about 1 MiB, so the payload
 * column is not read: reading every stored payload to store one more line would grow with the run
 * until the Durable Object ran out of memory.
 */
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
        display_line_number
      FROM tier_1_dev_log_lines
      ORDER BY display_line_number ASC
    `,
    )
    .toArray();
  return rows.map((row) => {
    const payload: Record<string, unknown> = {};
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
  const { outcome, changed_json, full_data_pointer } =
    derive_the_columns_kept_beside_a_line_payload(row.payload);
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
 * One transaction per batch. The shared display numberer decides the plan (fast tail append,
 * shift on insert, or renumber of the rows that really change) and this function applies exactly
 * that plan to the table: no UPDATE at all on the fast path; the two bulk statements per incoming
 * row on the shift path; two phases over only the changed rows on the fallback.
 * Rejected: updating every stored row on every batch.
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

    const plan = assignment.plan_for_the_held_display_numbers;
    if (plan.kind === "tail_append") {
      // Every incoming row comes after every stored row: no stored row is touched.
      for (const row of plan.incoming_rows_with_their_numbers) {
        insert_line_row(sql, row, recording_key);
        newly_stored_count += 1;
      }
    } else if (plan.kind === "shift_on_insert") {
      // For each incoming row, in ascending rank k: move every row numbered k or higher up by one
      // (negative first, then flipped back, so UNIQUE(display_line_number) holds at every step),
      // then store the row at k. Rows numbered below the smallest k are never touched.
      for (const insertion of plan.insertions_in_ascending_rank_order) {
        sql.exec(
          `
          UPDATE tier_1_dev_log_lines
          SET display_line_number = -(display_line_number + 1)
          WHERE display_line_number >= ?
        `,
          insertion.rank_k,
        );
        sql.exec(
          `
          UPDATE tier_1_dev_log_lines
          SET display_line_number = -display_line_number
          WHERE display_line_number < 0
        `,
        );
        insert_line_row(sql, insertion.row, recording_key);
        newly_stored_count += 1;
      }
    } else {
      // The incoming rows change the order of rows already numbered, or shifting would touch more
      // rows than the bucket holds. Only the rows whose number really changes are updated, in two
      // phases: first to their final number made negative, then flipped to positive.
      for (const change of plan.held_rows_whose_number_changes) {
        sql.exec(
          `
          UPDATE tier_1_dev_log_lines
          SET display_line_number = ?
          WHERE logical_line_id = ? AND fragment_index = ?
        `,
          -change.number_after,
          change.logical_line_id,
          change.fragment_index,
        );
      }
      if (plan.held_rows_whose_number_changes.length > 0) {
        sql.exec(
          `
          UPDATE tier_1_dev_log_lines
          SET display_line_number = -display_line_number
          WHERE display_line_number < 0
        `,
        );
      }
      for (const row of plan.incoming_rows_with_their_numbers) {
        insert_line_row(sql, row, recording_key);
        newly_stored_count += 1;
      }
    }
  });

  return { newly_stored_count, which_assignment_path_ran };
}
