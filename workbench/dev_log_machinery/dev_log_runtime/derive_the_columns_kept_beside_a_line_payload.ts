/**
 * The three columns the run store keeps beside a line's payload, read from the payload: the
 * `outcome` (when it is text), the `changed` value as JSON text (when the payload has one), and the
 * `full_data_pointer` (when it is text). The run store writes them when it stores a line that fits
 * in one row; the page reader writes them on a line it has joined from fragments, whose
 * fragments carry none of them. One rule, so both sides read the same three values.
 */
export function derive_the_columns_kept_beside_a_line_payload(payload: Record<string, unknown>): {
  outcome: string | null;
  changed_json: string | null;
  full_data_pointer: string | null;
} {
  return {
    outcome: typeof payload.outcome === "string" ? payload.outcome : null,
    changed_json: payload.changed !== undefined ? JSON.stringify(payload.changed) : null,
    full_data_pointer: typeof payload.full_data_pointer === "string" ? payload.full_data_pointer : null,
  };
}
