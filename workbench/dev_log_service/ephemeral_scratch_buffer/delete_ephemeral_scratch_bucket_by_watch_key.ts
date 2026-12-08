import { delete_ephemeral_scratch_bucket_map_entry } from "./append_tier_2_line_rows_to_ephemeral_bucket";

export function delete_ephemeral_scratch_bucket_by_watch_key(
  ephemeral_watch_key: string,
): void {
  delete_ephemeral_scratch_bucket_map_entry(ephemeral_watch_key);
}