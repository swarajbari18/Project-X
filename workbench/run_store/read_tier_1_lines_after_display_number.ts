import type { DevLogLineRow } from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => {
    toArray: () => Array<Record<string, unknown>>;
  };
};

export type Tier1StoredDevLogLine = DevLogLineRow & {
  display_line_number: number;
  outcome?: string | null;
  changed_json?: string | null;
  full_data_pointer?: string | null;
};

/**
 * Poll read: rows with display_line_number > N, ordered by display_line_number.
 * Does not sort by call tree on read.
 */
export function read_tier_1_lines_after_display_number(
  sql: SqlStorageLike,
  display_number_n: number,
): Tier1StoredDevLogLine[] {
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
        outcome,
        changed_json,
        full_data_pointer,
        payload_json,
        display_line_number
      FROM tier_1_dev_log_lines
      WHERE display_line_number > ?
      ORDER BY display_line_number ASC
    `,
      display_number_n,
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
      outcome: row.outcome == null ? null : String(row.outcome),
      changed_json: row.changed_json == null ? null : String(row.changed_json),
      full_data_pointer:
        row.full_data_pointer == null ? null : String(row.full_data_pointer),
      payload,
      display_line_number: Number(row.display_line_number),
    };
  });
}
