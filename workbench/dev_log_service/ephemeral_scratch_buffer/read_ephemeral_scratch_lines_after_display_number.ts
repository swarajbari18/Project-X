import { read_ephemeral_bucket_rows_internal } from "./append_tier_2_line_rows_to_ephemeral_bucket";

export function read_ephemeral_scratch_lines_after_display_number(
  ephemeral_watch_key: string,
  afterDisplayNumber: number,
): ReturnType<typeof read_ephemeral_bucket_rows_internal> {
  return read_ephemeral_bucket_rows_internal(ephemeral_watch_key).filter(
    (row) => row.display_line_number > afterDisplayNumber,
  );
}