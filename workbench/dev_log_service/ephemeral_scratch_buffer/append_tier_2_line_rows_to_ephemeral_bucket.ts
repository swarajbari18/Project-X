import {
  assign_display_line_number_for_incoming_dev_log_rows,
  row_identity_key,
} from "../../dev_log_machinery/dev_log_runtime/assign_display_line_number_for_incoming_dev_log_rows";
import type {
  DevLogLineRow,
  DevLogPlaceRow,
  DevLogValuePiece,
} from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

type StoredRow = DevLogLineRow & { display_line_number: number };

type Bucket = {
  rows: StoredRow[];
  places: Map<number, DevLogPlaceRow>;
  values: Map<string, DevLogValuePiece[]>;
  trigger_words: string;
  part: string;
  bytes_kept: number;
};

const buckets = new Map<string, Bucket>();

function bucket_for(ephemeral_watch_key: string): Bucket {
  let bucket = buckets.get(ephemeral_watch_key);
  if (!bucket) {
    bucket = { rows: [], places: new Map(), values: new Map(), trigger_words: "", part: "", bytes_kept: 0 };
    buckets.set(ephemeral_watch_key, bucket);
  }
  return bucket;
}

function bytes_of_a_line(line: DevLogLineRow): number {
  return JSON.stringify(line).length;
}

/** Appends into one ephemeral watch bucket, in place, by the numberer's plan. Returns lines stored. */
export function append_tier_2_line_rows_to_ephemeral_bucket(
  ephemeral_watch_key: string,
  incoming_lines: DevLogLineRow[],
  places: DevLogPlaceRow[] = [],
  values: DevLogValuePiece[] = [],
  trigger_words = "",
  part = "",
): number {
  const bucket = bucket_for(ephemeral_watch_key);
  const held_keys = new Set(bucket.rows.map(row_identity_key));
  const lines = incoming_lines.filter((line) => {
    const key = row_identity_key(line);
    if (held_keys.has(key)) {
      return false;
    }
    held_keys.add(key);
    return true;
  });
  for (const place of places) {
    bucket.places.set(place.place_number, place);
  }
  for (const value of values) {
    const key = `${value.program}\u0000${value.value_number}`;
    const pieces = bucket.values.get(key) ?? [];
    if (!pieces.some((piece) => piece.piece === value.piece)) {
      pieces.push(value);
      pieces.sort((left, right) => left.piece - right.piece);
      bucket.values.set(key, pieces);
    }
  }
  // The first accepted delivery that carries trigger words sets them; a later one is kept when
  // the first had none.
  if (trigger_words && !bucket.trigger_words) {
    bucket.trigger_words = trigger_words;
  }
  if (part && !bucket.part) {
    bucket.part = part;
  }
  if (lines.length === 0) {
    return 0;
  }
  const assignment = assign_display_line_number_for_incoming_dev_log_rows(bucket.rows, lines);
  const plan = assignment.plan_for_the_held_display_numbers;
  if (plan.kind === "tail_append") {
    bucket.rows.push(...plan.incoming_rows_with_their_numbers);
  } else if (plan.kind === "shift_on_insert") {
    for (const insertion of plan.insertions_in_ascending_rank_order) {
      let place_of_the_rank = bucket.rows.findIndex((row) => row.display_line_number >= insertion.rank_k);
      if (place_of_the_rank === -1) {
        place_of_the_rank = bucket.rows.length;
      }
      for (let index = place_of_the_rank; index < bucket.rows.length; index += 1) {
        bucket.rows[index]!.display_line_number += 1;
      }
      bucket.rows.splice(place_of_the_rank, 0, insertion.row);
    }
  } else {
    const number_after_by_row = new Map(
      plan.held_rows_whose_number_changes.map((change) => [
        row_identity_key({ program: change.program, number: change.number }),
        change.number_after,
      ]),
    );
    for (const row of bucket.rows) {
      const number_after = number_after_by_row.get(row_identity_key(row));
      if (number_after !== undefined) {
        row.display_line_number = number_after;
      }
    }
    bucket.rows.push(...plan.incoming_rows_with_their_numbers);
    bucket.rows.sort((left, right) => left.display_line_number - right.display_line_number);
  }
  for (const line of lines) {
    bucket.bytes_kept += bytes_of_a_line(line);
  }
  return assignment.newly_assigned_incoming_count;
}

/** How many bytes one bucket keeps now, for the log service's memory cap (WR11). */
export function bytes_kept_by_ephemeral_bucket(ephemeral_watch_key: string): number {
  return buckets.get(ephemeral_watch_key)?.bytes_kept ?? 0;
}

export function read_ephemeral_bucket_rows_internal(ephemeral_watch_key: string): StoredRow[] {
  return buckets.get(ephemeral_watch_key)?.rows ?? [];
}

export function read_the_places_of_ephemeral_bucket(ephemeral_watch_key: string): DevLogPlaceRow[] {
  return [...(buckets.get(ephemeral_watch_key)?.places.values() ?? [])];
}

export function read_the_trigger_words_of_ephemeral_bucket(ephemeral_watch_key: string): string {
  return buckets.get(ephemeral_watch_key)?.trigger_words ?? "";
}

export function read_the_part_of_ephemeral_bucket(ephemeral_watch_key: string): string {
  return buckets.get(ephemeral_watch_key)?.part ?? "";
}

export function read_the_values_of_ephemeral_bucket(
  ephemeral_watch_key: string,
  value_numbers: ReadonlyArray<{ program: string; value_number: number }>,
): DevLogValuePiece[] {
  const bucket = buckets.get(ephemeral_watch_key);
  const pieces: DevLogValuePiece[] = [];
  for (const asked of value_numbers) {
    pieces.push(...(bucket?.values.get(`${asked.program}\u0000${asked.value_number}`) ?? []));
  }
  return pieces;
}

export function delete_ephemeral_scratch_bucket_map_entry(ephemeral_watch_key: string): void {
  buckets.delete(ephemeral_watch_key);
}
