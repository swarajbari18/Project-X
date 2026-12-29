import {
  assign_display_line_number_for_incoming_dev_log_rows,
  row_identity_key,
  type WhichDisplayAssignmentPathRan,
} from "../dev_log_machinery/dev_log_runtime/assign_display_line_number_for_incoming_dev_log_rows";
import type {
  DevLogLineRow,
  DevLogPlaceRow,
  DevLogValuePiece,
} from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { remember_the_places_in_memory_for_the_gate_fault } from "./read_tier_1_lines_after_display_number";

type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => {
    toArray: () => Array<Record<string, unknown>>;
  };
};

type StorageWithTransaction = {
  transactionSync: (work: () => void) => void;
};

/**
 * The fault a gate row switches on to prove T16's check: the second ending replaces the first
 * in the store. Only a gate row calls this; a real delivery never does.
 */
export type RunStoreEndingFaultForOneGateRow = "none" | "keep_the_second_ending";

let run_store_ending_fault_for_one_gate_row: RunStoreEndingFaultForOneGateRow = "none";

export function switch_the_run_store_ending_fault_for_one_gate_row(
  fault: RunStoreEndingFaultForOneGateRow,
): void {
  run_store_ending_fault_for_one_gate_row = fault;
}

/** One delivery as the run store keeps it: the lines, their places, their values, and where the program hangs. */
export type Tier1DeliveryForTheRunStore = {
  recording_key: string;
  program: string;
  part: string;
  build: string;
  places: DevLogPlaceRow[];
  hangs_under: { call: string; position: number };
  lines: DevLogLineRow[];
  values: DevLogValuePiece[];
  lines_made: number;
};

function load_existing_rows_with_display(sql: SqlStorageLike): Array<DevLogLineRow & { display_line_number: number }> {
  const rows = sql
    .exec(
      `
      SELECT program, number, moment, place, call, called_by, position, time, display_line_number
      FROM lines
      ORDER BY display_line_number ASC
    `,
    )
    .toArray();
  return rows.map((row) => ({
    program: String(row.program),
    number: Number(row.number),
    moment: String(row.moment),
    place: Number(row.place),
    call: String(row.call),
    called_by: String(row.called_by),
    position: String(row.position),
    time: Number(row.time),
    data: {},
    display_line_number: Number(row.display_line_number),
  }));
}

function save_the_places_of_the_build(sql: SqlStorageLike, build: string, places: DevLogPlaceRow[]): void {
  for (const place of places) {
    sql.exec(
      `
      INSERT OR IGNORE INTO places (
        build, place_number, file, line, "function", "class", name, kind_word,
        source_text_of_the_test, written_types, written_inside, asks_an_ai_model
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      build,
      place.place_number,
      place.file,
      place.line,
      place.function_name,
      place.class_name,
      place.name,
      place.kind_word,
      place.source_text_of_the_test,
      place.written_types,
      place.written_inside,
      place.asks_an_ai_model ? 1 : 0,
    );
  }
}

function save_the_values(sql: SqlStorageLike, values: DevLogValuePiece[]): number {
  let saved = 0;
  for (const value of values) {
    const result = sql.exec(
      `
      INSERT OR IGNORE INTO line_values (program, value_number, piece, pieces, text)
      VALUES (?, ?, ?, ?, ?)
    `,
      value.program,
      value.value_number,
      value.piece,
      value.pieces,
      value.text,
    );
    if (Number((result as { changes?: number }).changes ?? 0) > 0) {
      saved += 1;
    }
  }
  return saved;
}

/**
 * RS10: the store keeps the running total of lines that arrived after the run's ending and
 * were not kept, added to inside the same transaction as the save and kept in its own SQLite
 * (`run_ending_meta`), never in the business's storage. The page reads it later to say
 * "stopped · 12 later lines were not kept".
 */
function add_to_the_later_lines_not_kept_total(sql: SqlStorageLike, count: number): void {
  if (count <= 0) {
    return;
  }
  sql.exec(
    `UPDATE run_ending_meta SET later_lines_not_kept = later_lines_not_kept + ? WHERE id = 1`,
    count,
  );
}

function save_the_program_row(sql: SqlStorageLike, delivery: Tier1DeliveryForTheRunStore): void {
  sql.exec(
    `
    INSERT INTO programs (program, part, build, hangs_under_json, lines_made)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (program) DO UPDATE SET lines_made = excluded.lines_made
  `,
    delivery.program,
    delivery.part,
    delivery.build,
    JSON.stringify(delivery.hangs_under),
    delivery.lines_made,
  );
}

function insert_line_row(sql: SqlStorageLike, row: DevLogLineRow & { display_line_number: number }): void {
  sql.exec(
    `
    INSERT INTO lines (
      program, number, moment, place, call, called_by, position, time, data_json, display_line_number
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
    row.program,
    row.number,
    row.moment,
    row.place,
    row.call,
    row.called_by,
    row.position,
    row.time,
    JSON.stringify(row.data ?? {}),
    row.display_line_number,
  );
}

/**
 * One transaction per delivery. The store decides "already saved" in the same transaction as the
 * save (DL32, RS6): a line whose (`program`, `number`) is stored is skipped. The shared display
 * numberer decides the plan (fast tail append, shift on insert, or renumber of the rows that really
 * change) and this function applies exactly that plan: no UPDATE at all on the fast path; the two
 * bulk statements per incoming row on the shift path; two phases over only the changed rows on the
 * fallback. Rejected: a separate ledger deciding "already saved"; updating every stored row on
 * every delivery.
 */
export function append_tier_1_line_rows_to_sqlite(
  sql: SqlStorageLike,
  storage: StorageWithTransaction,
  delivery: Tier1DeliveryForTheRunStore,
): {
  newly_stored_count: number;
  stored_value_count: number;
  which_assignment_path_ran: WhichDisplayAssignmentPathRan;
  run_closed: boolean;
  stored_outcome?: string;
  later_lines_not_kept: number;
} {
  let newly_stored_count = 0;
  let stored_value_count = 0;
  let which_assignment_path_ran: WhichDisplayAssignmentPathRan = "fast_tail_append";
  let run_closed = false;
  let stored_outcome: string | undefined;
  let later_lines_not_kept = 0;

  storage.transactionSync(() => {
    /* The highest sequence already stored: every row this transaction stores is above it, so the
       commit stamp below can name exactly this delivery's rows. */
    const highest_seq_before = Number(
      sql.exec(`SELECT COALESCE(MAX(storage_insert_seq), 0) AS highest FROM lines`).toArray()[0]
        ?.highest ?? 0,
    );
    save_the_places_of_the_build(sql, delivery.build, delivery.places);
    remember_the_places_in_memory_for_the_gate_fault(delivery.build, delivery.places);
    stored_value_count = save_the_values(sql, delivery.values);
    save_the_program_row(sql, delivery);
    // RS10: one `run ended` for each run. The first one stored stands; after it, later lines are
    // not kept and are counted.
    const ending_rows = sql.exec(`SELECT data_json FROM lines WHERE moment = 'run ended' LIMIT 1`).toArray();
    if (ending_rows.length > 0) {
      const second_ending =
        run_store_ending_fault_for_one_gate_row === "keep_the_second_ending"
          ? delivery.lines.find((row) => row.moment === "run ended")
          : undefined;
      if (second_ending) {
        // The fault: the second ending replaces the first, so T16 fails by its own words.
        sql.exec(
          `UPDATE lines SET data_json = ? WHERE moment = 'run ended'`,
          JSON.stringify(second_ending.data ?? {}),
        );
        const outcome = (second_ending.data as { outcome?: unknown } | undefined)?.outcome;
        stored_outcome = typeof outcome === "string" ? outcome : undefined;
        return;
      }
      run_closed = true;
      try {
        const outcome = (JSON.parse(String(ending_rows[0]!.data_json)) as { outcome?: unknown }).outcome;
        stored_outcome = typeof outcome === "string" ? outcome : undefined;
      } catch {
        stored_outcome = undefined;
      }
      add_to_the_later_lines_not_kept_total(sql, delivery.lines.length);
      later_lines_not_kept = delivery.lines.length;
      return;
    }
    let whether_the_ending_was_kept = false;
    const lines_to_store = delivery.lines.filter((row) => {
      if (row.moment !== "run ended") {
        return true;
      }
      if (whether_the_ending_was_kept) {
        later_lines_not_kept += 1;
        return false;
      }
      whether_the_ending_was_kept = true;
      return true;
    });
    // RS10: endings after the first in one delivery are later lines too, and are kept in the count.
    add_to_the_later_lines_not_kept_total(sql, later_lines_not_kept);
    const kept_ending_row = lines_to_store.find((row) => row.moment === "run ended");
    if (kept_ending_row) {
      // What the store kept, so the log service can say when the kept ending's outcome is unknown.
      const outcome = (kept_ending_row.data as { outcome?: unknown } | undefined)?.outcome;
      stored_outcome = typeof outcome === "string" ? outcome : undefined;
    }
    const existing = load_existing_rows_with_display(sql);
    const existing_keys = new Set(existing.map(row_identity_key));
    // A line sent twice in one delivery is stored once too (RS6).
    const keys_seen_in_this_delivery = new Set<string>();
    const deduped_incoming = lines_to_store.filter((row) => {
      const key = row_identity_key(row);
      if (existing_keys.has(key) || keys_seen_in_this_delivery.has(key)) {
        return false;
      }
      keys_seen_in_this_delivery.add(key);
      return true;
    });
    if (deduped_incoming.length === 0) {
      which_assignment_path_ran = "fast_tail_append";
      newly_stored_count = 0;
      return;
    }
    const assignment = assign_display_line_number_for_incoming_dev_log_rows(existing, deduped_incoming);
    which_assignment_path_ran = assignment.which_assignment_path_ran;
    const plan = assignment.plan_for_the_held_display_numbers;
    if (plan.kind === "tail_append") {
      for (const row of plan.incoming_rows_with_their_numbers) {
        insert_line_row(sql, row);
        newly_stored_count += 1;
      }
    } else if (plan.kind === "shift_on_insert") {
      for (const insertion of plan.insertions_in_ascending_rank_order) {
        sql.exec(
          `UPDATE lines SET display_line_number = -(display_line_number + 1) WHERE display_line_number >= ?`,
          insertion.rank_k,
        );
        sql.exec(`UPDATE lines SET display_line_number = -display_line_number WHERE display_line_number < 0`);
        insert_line_row(sql, insertion.row);
        newly_stored_count += 1;
      }
    } else {
      for (const change of plan.held_rows_whose_number_changes) {
        sql.exec(
          `UPDATE lines SET display_line_number = ? WHERE program = ? AND number = ?`,
          -change.number_after,
          change.program,
          change.number,
        );
      }
      if (plan.held_rows_whose_number_changes.length > 0) {
        sql.exec(`UPDATE lines SET display_line_number = -display_line_number WHERE display_line_number < 0`);
      }
      for (const row of plan.incoming_rows_with_their_numbers) {
        insert_line_row(sql, row);
        newly_stored_count += 1;
      }
    }
    /* The moment this append commits, stamped on the rows it stored and no others (a row kept
       earlier keeps its own stamp). The S1 row reads it to measure the storage delay itself,
       never the page's poll latency. */
    sql.exec(
      `UPDATE lines SET stored_at_epoch_ms = ? WHERE storage_insert_seq > ? AND stored_at_epoch_ms = 0`,
      Date.now(),
      highest_seq_before,
    );
  });

  return {
    newly_stored_count,
    stored_value_count,
    which_assignment_path_ran,
    run_closed,
    stored_outcome,
    later_lines_not_kept,
  };
}
