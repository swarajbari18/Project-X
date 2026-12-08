import { assign_display_line_number_for_incoming_dev_log_rows } from "../../dev_log_machinery/dev_log_runtime/assign_display_line_number_for_incoming_dev_log_rows";
import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

type StoredRow = DevLogLineRow & { display_line_number: number };

const buckets = new Map<string, StoredRow[]>();

export function append_tier_2_line_rows_to_ephemeral_bucket(
  ephemeral_watch_key: string,
  lines: DevLogLineRow[],
): number {
  const existing = buckets.get(ephemeral_watch_key) ?? [];
  const assigned = assign_display_line_number_for_incoming_dev_log_rows(
    existing,
    lines,
  );
  buckets.set(ephemeral_watch_key, [...existing, ...assigned]);
  return assigned.length;
}

export function read_ephemeral_bucket_rows_internal(
  ephemeral_watch_key: string,
): StoredRow[] {
  return buckets.get(ephemeral_watch_key) ?? [];
}

export function delete_ephemeral_scratch_bucket_map_entry(
  ephemeral_watch_key: string,
): void {
  buckets.delete(ephemeral_watch_key);
}