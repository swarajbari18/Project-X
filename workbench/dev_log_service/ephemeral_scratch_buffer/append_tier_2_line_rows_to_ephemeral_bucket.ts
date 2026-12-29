import {
  assign_display_line_number_for_incoming_dev_log_rows,
  row_identity_key,
} from "../../dev_log_machinery/dev_log_runtime/assign_display_line_number_for_incoming_dev_log_rows";
import type {
  DevLogCodeRecordFunctionRow,
  DevLogCodeRecordPart,
  DevLogLineRow,
  DevLogPlaceRow,
  DevLogValuePiece,
} from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import {
  utf8_bytes_of_json,
  utf8_bytes_of_text,
} from "../../dev_log_machinery/dev_log_runtime/utf8_bytes_of_a_text";

type StoredRow = DevLogLineRow & { display_line_number: number };

/**
 * The code record of one build inside one bucket: the same rows the code record store keeps
 * (:776), first write wins, beside the bucket's places and trigger words. It lives and dies
 * with the bucket (DL38, :775).
 */
type CodeRecordInABucket = {
  file_texts: Map<string, string>;
  functions: Map<string, DevLogCodeRecordFunctionRow & { file: string }>;
  places: Map<number, DevLogPlaceRow>;
  startup_values: Map<string, string>;
  /** A text that arrived in pieces, until every piece of one row is there. */
  pieces: Map<string, { pieces: number; text_by_piece: Map<number, string> }>;
};

function an_empty_code_record(): CodeRecordInABucket {
  return {
    file_texts: new Map(),
    functions: new Map(),
    places: new Map(),
    startup_values: new Map(),
    pieces: new Map(),
  };
}

type Bucket = {
  rows: StoredRow[];
  places: Map<number, DevLogPlaceRow>;
  values: Map<string, DevLogValuePiece[]>;
  trigger_words: string;
  part: string;
  bytes_kept: number;
  /** The build whose code record this bucket keeps, once one has arrived. */
  build: string;
  code_records: Map<string, CodeRecordInABucket>;
};

const buckets = new Map<string, Bucket>();

function an_empty_bucket(): Bucket {
  return {
    rows: [],
    places: new Map(),
    values: new Map(),
    trigger_words: "",
    part: "",
    bytes_kept: 0,
    build: "",
    code_records: new Map(),
  };
}

function bucket_for(ephemeral_watch_key: string): Bucket {
  let bucket = buckets.get(ephemeral_watch_key);
  if (!bucket) {
    bucket = an_empty_bucket();
    buckets.set(ephemeral_watch_key, bucket);
  }
  return bucket;
}

function bytes_of_a_line(line: DevLogLineRow): number {
  return utf8_bytes_of_json(line);
}

/**
 * Appends one delivery into one bucket, in place, by the numberer's plan. Returns lines stored.
 * The same function runs a delivery as a trial on a copy, so what a delivery would add is
 * counted by the very code that keeps it.
 */
function append_one_tier_2_delivery_to_bucket(
  bucket: Bucket,
  incoming_lines: DevLogLineRow[],
  places: DevLogPlaceRow[],
  values: DevLogValuePiece[],
  trigger_words: string,
  part: string,
): number {
  const held_keys = new Set(bucket.rows.map(row_identity_key));
  const lines = incoming_lines.filter((line) => {
    const key = row_identity_key(line);
    if (held_keys.has(key)) {
      return false;
    }
    held_keys.add(key);
    return true;
  });
  // A line the bucket does not hold is memory from the moment it is taken: count it here, so a
  // delivery whose lines are all held adds nothing (WR11).
  for (const line of lines) {
    bucket.bytes_kept += bytes_of_a_line(line);
  }
  for (const place of places) {
    // A place the bucket keeps is memory like a line row: count the row it replaces out and the
    // row it now holds in, so the count stays the UTF-8 bytes of what is really held (WR11).
    const place_held_before = bucket.places.get(place.place_number);
    if (place_held_before) {
      bucket.bytes_kept -= utf8_bytes_of_json(place_held_before);
    }
    bucket.bytes_kept += utf8_bytes_of_json(place);
    bucket.places.set(place.place_number, place);
  }
  for (const value of values) {
    const key = `${value.program}\u0000${value.value_number}`;
    const pieces = bucket.values.get(key) ?? [];
    if (!pieces.some((piece) => piece.piece === value.piece)) {
      pieces.push(value);
      pieces.sort((left, right) => left.piece - right.piece);
      bucket.values.set(key, pieces);
      bucket.bytes_kept += utf8_bytes_of_json(value);
    }
  }
  // The first accepted delivery that carries trigger words sets them; a later one is kept when
  // the first had none.
  if (trigger_words && !bucket.trigger_words) {
    bucket.trigger_words = trigger_words;
    bucket.bytes_kept += utf8_bytes_of_json(trigger_words);
  }
  if (part && !bucket.part) {
    bucket.part = part;
    bucket.bytes_kept += utf8_bytes_of_json(part);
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
  return assignment.newly_assigned_incoming_count;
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
  return append_one_tier_2_delivery_to_bucket(
    bucket_for(ephemeral_watch_key),
    incoming_lines,
    places,
    values,
    trigger_words,
    part,
  );
}

/** How many bytes one bucket keeps now, for the log service's memory cap (WR11). */
export function bytes_kept_by_ephemeral_bucket(ephemeral_watch_key: string): number {
  return buckets.get(ephemeral_watch_key)?.bytes_kept ?? 0;
}

/**
 * How many bytes every temporary bucket keeps now: the log service's memory is one pool for the
 * whole service, so its cap is kept over this sum, never over one bucket (WR11).
 */
export function bytes_kept_by_all_ephemeral_buckets(): number {
  let total = 0;
  for (const bucket of buckets.values()) {
    total += bucket.bytes_kept;
  }
  return total;
}

/**
 * Whether temporary memory is full (WR11): it is full from the delivery that was refused because
 * there was no room for it, until a temporary run is deleted and its memory is free again, or the
 * service stops. It is a state, not only a sum: the refusal leaves less room than the next
 * delivery may need, so the next delivery is answered as full too, and the page says so.
 */
let temporary_memory_is_full = false;

export function note_that_a_delivery_was_refused_for_memory(): void {
  temporary_memory_is_full = true;
}

export function whether_temporary_memory_is_full(): boolean {
  return temporary_memory_is_full;
}

/** A bucket was deleted: its memory is free, so the service may take new lines again. */
export function note_that_temporary_memory_was_freed(): void {
  temporary_memory_is_full = false;
}

/**
 * Keeps one delivery's code record part in the bucket, beside its places and trigger words,
 * first write wins (:776, DL38).
 */
export function append_the_code_record_to_ephemeral_bucket(
  ephemeral_watch_key: string,
  build: string,
  part: DevLogCodeRecordPart,
): void {
  append_the_code_record_to_a_bucket(bucket_for(ephemeral_watch_key), build, part);
}

function append_the_code_record_to_a_bucket(
  bucket: Bucket,
  build: string,
  part: DevLogCodeRecordPart,
): void {
  if (build && !bucket.build) {
    bucket.build = build;
  }
  const record = bucket.code_records.get(build) ?? an_empty_code_record();
  bucket.code_records.set(build, record);
  /** Adds (or gives back) the bytes a text the record holds takes in memory, counted in UTF-8. */
  const note_text_bytes = (text: string, whether_held: boolean): void => {
    bucket.bytes_kept += whether_held ? utf8_bytes_of_text(text) : -utf8_bytes_of_text(text);
  };
  /**
   * Stages one piece of a multi-piece text and returns the whole once every piece is there.
   * `the_whole_text_already_held` is the text the record holds for this row, if any: a text held
   * whole is never staged again, and pieces staged for a row the record does not hold (first
   * write wins) are not memory, so they are given back.
   */
  const stage = (
    row_kind: string,
    row_name: string,
    the_whole_text_already_held: () => string | undefined,
    pieces: number,
    piece: number,
    text: string,
  ): string | undefined => {
    if (pieces <= 1) {
      return text;
    }
    const key = `${part.file}\u0000${row_kind}\u0000${row_name}`;
    const held_whole = the_whole_text_already_held();
    if (held_whole !== undefined) {
      const staged_before = record.pieces.get(key);
      if (staged_before) {
        for (const staged_text of staged_before.text_by_piece.values()) {
          note_text_bytes(staged_text, false);
        }
        record.pieces.delete(key);
      }
      return held_whole;
    }
    const staged = record.pieces.get(key) ?? { pieces, text_by_piece: new Map<number, string>() };
    const text_held_before = staged.text_by_piece.get(piece);
    if (text_held_before !== undefined) {
      note_text_bytes(text_held_before, false);
    }
    staged.text_by_piece.set(piece, text);
    note_text_bytes(text, true);
    record.pieces.set(key, staged);
    if (staged.text_by_piece.size < staged.pieces) {
      return undefined;
    }
    record.pieces.delete(key);
    return [...staged.text_by_piece.entries()].sort((left, right) => left[0] - right[0]).map((entry) => entry[1]).join("");
  };
  if (part.file_text_pieces > 0) {
    const whether_it_was_held_before = record.file_texts.has(part.file);
    const whole = stage(
      "file_text",
      "",
      () => record.file_texts.get(part.file),
      part.file_text_pieces,
      part.file_text_piece,
      part.file_text,
    );
    if (whole !== undefined && !whether_it_was_held_before) {
      record.file_texts.set(part.file, whole);
    }
    if (whole !== undefined) {
      // While it was staged, the whole's bytes were counted piece by piece (the whole is the
      // pieces joined). A one-piece text was never staged: it is counted now that it is held.
      // A text the record does not hold (first write wins, or the store line dropped it) is not
      // memory, so its staged bytes are given back.
      if (record.file_texts.has(part.file)) {
        if (part.file_text_pieces <= 1 && !whether_it_was_held_before) {
          note_text_bytes(whole, true);
        }
      } else if (part.file_text_pieces > 1) {
        note_text_bytes(whole, false);
      }
    }
  }
  for (const value of part.startup_values ?? []) {
    const key = `${part.file}\u0000${value.name}`;
    const whether_it_was_held_before = record.startup_values.has(key);
    const whole = stage(
      "startup_value",
      value.name,
      () => record.startup_values.get(key),
      value.pieces,
      value.piece,
      value.text,
    );
    if (whole !== undefined && !whether_it_was_held_before) {
      record.startup_values.set(key, whole);
    }
    if (whole !== undefined) {
      if (record.startup_values.has(key)) {
        if (value.pieces <= 1 && !whether_it_was_held_before) {
          note_text_bytes(whole, true);
        }
      } else if (value.pieces > 1) {
        note_text_bytes(whole, false);
      }
    }
  }
  for (const row of part.functions ?? []) {
    const key = `${row.file}\u0000${row.function_name}\u0000${row.class_name}\u0000${row.start_line}`;
    if (!record.functions.has(key)) {
      record.functions.set(key, row);
      bucket.bytes_kept += utf8_bytes_of_json(row);
    }
  }
  for (const place of part.places ?? []) {
    if (!record.places.has(place.place_number)) {
      record.places.set(place.place_number, place);
      bucket.bytes_kept += utf8_bytes_of_json(place);
    }
  }
}

/**
 * A copy of one build's code record to try a part on: its own maps and its own staged pieces, so
 * nothing the try changes reaches the record it was copied from.
 */
function a_copy_of_one_code_record(record: CodeRecordInABucket): CodeRecordInABucket {
  return {
    file_texts: new Map(record.file_texts),
    functions: new Map(record.functions),
    places: new Map(record.places),
    startup_values: new Map(record.startup_values),
    pieces: new Map(
      [...record.pieces.entries()].map(([key, staged]) => [
        key,
        { pieces: staged.pieces, text_by_piece: new Map(staged.text_by_piece) },
      ]),
    ),
  };
}

/**
 * A copy to try a delivery on: its own row array (row objects copied one level, because the
 * numberer changes only their display number), its own maps and its own code records, so
 * nothing the try changes reaches the bucket it was copied from.
 */
function a_measuring_copy_of_bucket(bucket: Bucket): Bucket {
  return {
    rows: bucket.rows.map((row) => ({ ...row })),
    places: new Map(bucket.places),
    values: new Map(
      [...bucket.values.entries()].map(([key, pieces]) => [key, [...pieces]] as const),
    ),
    trigger_words: bucket.trigger_words,
    part: bucket.part,
    bytes_kept: bucket.bytes_kept,
    build: bucket.build,
    code_records: new Map(
      [...bucket.code_records.entries()].map(([build, record]) => [
        build,
        a_copy_of_one_code_record(record),
      ]),
    ),
  };
}

/**
 * The bytes one delivery would really add to one bucket: it runs the delivery on a copy of the
 * bucket and reads how the copy's count grew. A retry whose every row is already held adds
 * nothing (WR11: only new lines are refused when memory is full), while a delivery of new rows
 * is counted exactly as the append counts it - line rows, places, value pieces, trigger words,
 * part text and code record alike.
 */
export function bytes_a_tier_2_delivery_would_add_to_ephemeral_bucket(
  ephemeral_watch_key: string,
  incoming_lines: DevLogLineRow[],
  places: DevLogPlaceRow[] = [],
  values: DevLogValuePiece[] = [],
  trigger_words = "",
  part = "",
  build = "",
  code_record?: DevLogCodeRecordPart,
): number {
  const held = buckets.get(ephemeral_watch_key);
  const measuring = held ? a_measuring_copy_of_bucket(held) : an_empty_bucket();
  const bytes_kept_before = measuring.bytes_kept;
  append_one_tier_2_delivery_to_bucket(
    measuring,
    incoming_lines,
    places,
    values,
    trigger_words,
    part,
  );
  if (code_record) {
    append_the_code_record_to_a_bucket(measuring, build, code_record);
  }
  return measuring.bytes_kept - bytes_kept_before;
}

/** Whether the bucket keeps the code record of this build (its file text is there). */
export function whether_the_ephemeral_bucket_keeps_the_code_record_of(
  ephemeral_watch_key: string,
  build: string,
): boolean {
  const record = buckets.get(ephemeral_watch_key)?.code_records.get(build);
  return (record?.file_texts.size ?? 0) > 0;
}

/** The build whose places and code record the bucket keeps, or empty before anything arrived. */
export function read_the_build_of_ephemeral_bucket(ephemeral_watch_key: string): string {
  return buckets.get(ephemeral_watch_key)?.build ?? "";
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
  note_that_temporary_memory_was_freed();
}
