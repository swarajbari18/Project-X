import { assign_display_line_number_for_incoming_dev_log_rows } from "../../dev_log_machinery/dev_log_runtime/assign_display_line_number_for_incoming_dev_log_rows";
import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

type StoredRow = DevLogLineRow & { display_line_number: number };

const buckets = new Map<string, StoredRow[]>();

/**
 * Append tier-2 scratch lines into one ephemeral watch bucket, in place, by the numberer's plan:
 * the fast path only adds rows at the end; a shift moves up only the rows numbered at or after
 * each incoming row's rank and puts the row at that rank; a renumber changes only the rows whose
 * number changes. A row the plan does not name stays the very same object with the same number.
 */
export function append_tier_2_line_rows_to_ephemeral_bucket(
  ephemeral_watch_key: string,
  incoming_lines: DevLogLineRow[],
): number {
  const held = buckets.get(ephemeral_watch_key) ?? [];
  // A fragment the bucket already holds is not stored again, whatever the dedupe ledger said: two
  // sends of the same fragment that overlap in time both pass the ledger before either is recorded.
  const fragments_held = new Set(held.map((row) => `${row.logical_line_id}\u0000${row.fragment_index}`));
  const lines = incoming_lines.filter((line) => {
    const fragment = `${line.logical_line_id}\u0000${line.fragment_index}`;
    if (fragments_held.has(fragment)) {
      return false;
    }
    fragments_held.add(fragment);
    return true;
  });
  if (lines.length === 0) {
    return 0;
  }
  const assignment = assign_display_line_number_for_incoming_dev_log_rows(
    held,
    lines,
  );
  const plan = assignment.plan_for_the_held_display_numbers;
  if (plan.kind === "tail_append") {
    held.push(...plan.incoming_rows_with_their_numbers);
  } else if (plan.kind === "shift_on_insert") {
    for (const insertion of plan.insertions_in_ascending_rank_order) {
      // The held rows are in number order, so the rows numbered at or after the rank are the tail.
      let place_of_the_rank = held.findIndex((row) => row.display_line_number >= insertion.rank_k);
      if (place_of_the_rank === -1) {
        place_of_the_rank = held.length;
      }
      for (let index = place_of_the_rank; index < held.length; index += 1) {
        held[index]!.display_line_number += 1;
      }
      held.splice(place_of_the_rank, 0, insertion.row);
    }
  } else {
    const number_after_by_row = new Map(
      plan.held_rows_whose_number_changes.map((change) => [
        `${change.logical_line_id}:${change.fragment_index}`,
        change.number_after,
      ]),
    );
    for (const row of held) {
      const number_after = number_after_by_row.get(`${row.logical_line_id}:${row.fragment_index}`);
      if (number_after !== undefined) {
        row.display_line_number = number_after;
      }
    }
    held.push(...plan.incoming_rows_with_their_numbers);
    held.sort((left, right) => left.display_line_number - right.display_line_number);
  }
  buckets.set(ephemeral_watch_key, held);
  return assignment.newly_assigned_incoming_count;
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
