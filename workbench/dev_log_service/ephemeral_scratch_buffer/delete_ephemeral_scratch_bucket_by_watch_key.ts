import { remove_ephemeral_watch_key_for_good_until_the_service_stops } from "../record_ephemeral_watch_key_for_poll_discovery";
import { delete_ephemeral_scratch_bucket_map_entry } from "./append_tier_2_line_rows_to_ephemeral_bucket";

/** Deletes the bucket and takes its key off the poll's list for good, until this service stops. */
export function delete_ephemeral_scratch_bucket_by_watch_key(
  ephemeral_watch_key: string,
): void {
  delete_ephemeral_scratch_bucket_map_entry(ephemeral_watch_key);
  remove_ephemeral_watch_key_for_good_until_the_service_stops(ephemeral_watch_key);
}
