import type {
  DevLogLineRow,
  DevLogPlaceRow,
  DevLogValuePiece,
} from "../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";

type SqlStorageLike = {
  exec: (query: string, ...params: unknown[]) => {
    toArray: () => Array<Record<string, unknown>>;
  };
};

/**
 * One stored line of the new form, with the display number the poll cursor counts, its program's
 * part, and the moment its append committed (`stored_at_epoch_ms`, 0 for a run saved before the
 * store kept it). The line's own shape (table 1.2) is unchanged: these are store-side fields.
 */
export type Tier1StoredLine = DevLogLineRow & {
  display_line_number: number;
  part?: string;
  stored_at_epoch_ms?: number;
};

export type Tier1ReadQuestion = {
  display_number_n: number;
  call_id_whose_inside_is_open?: string;
  highest_display_line_number_page_holds_inside_the_open_call?: number;
  value_numbers_the_page_does_not_hold?: Array<{ program: string; value_number: number }>;
};

export type Tier1ReadAnswer = {
  lines: Tier1StoredLine[];
  places: DevLogPlaceRow[];
  values: DevLogValuePiece[];
  /**
   * The build id of the recording, kept with its programs (:791). Empty before any line was
   * saved. A recording may span several watched programs, each built on its own: the first
   * program's build is here, and every program's own build is in `build_by_program`.
   */
  build: string;
  /**
   * The build of each line's own program, by program prefix: the card's code record is named by
   * the build of the shown box's own call (:1129).
   */
  build_by_program: Record<string, string>;
  /**
   * Whether the store holds any line of this run at all (DL18). It is false only when nothing
   * of the run was ever kept: the `lines` and `programs` tables are empty. A read creates the
   * tables but no rows, so a run that never delivered anything answers false on every read.
   */
  whether_any_line_of_the_run_is_kept: boolean;
  /**
   * How many lines of this run were never saved (DL39): for each program its highest number
   * minus how many of its lines are stored (numbers are 1, 2, 3… with no gaps among the lines
   * made), summed across programs. Counted over the whole run, never the slice after N and
   * never the inside of one call (RS4).
   */
  how_many_lines_of_the_run_were_not_saved: number;
  /**
   * How many lines arrived after this run's ending and were not kept (RS10): the running total
   * the store kept over every delivery after the ending. Counted over the whole run, never the
   * slice after N. 0 when none came, and for a run saved in the old form, whose rows carry no
   * such count.
   */
  how_many_later_lines_were_not_kept: number;
};

/**
 * The ending state of one run, for a poll that needs only to know whether it ended: its
 * `run ended` rows (at most one is kept, RS10), whether the store holds any line of it (DL18),
 * and how many later lines it counted and did not keep (RS10). It is a small read - the ending
 * rows only, never the run's whole record - so a poll that watches many runs does not pay for
 * each one's record to learn that it is still running.
 */
export type Tier1EndingStateAnswer = {
  ending_lines: Tier1EndingLine[];
  whether_any_line_of_the_run_is_kept: boolean;
  how_many_later_lines_were_not_kept: number;
};

/** One stored ending row as the poll reads it: its outcome and the error message it may carry. */
export type Tier1EndingLine = {
  moment: string;
  /** The ending's own outcome column (the old form); the new form keeps it in `data.outcome`. */
  outcome: string | null;
  data: Record<string, unknown>;
  payload: Record<string, unknown>;
};

/**
 * The fault a gate row switches on to prove its check: the read is the real one, with one law
 * broken on purpose. Only a gate row calls the switch, or passes the start-command var.
 */
export type RunStoreReadFaultForOneGateRow =
  | "none"
  | "serve_the_place_names_from_memory_only"
  | "do_not_read_the_old_table"
  | "return_no_pieces";

let read_fault_for_the_gate_row: RunStoreReadFaultForOneGateRow = "none";

export function switch_the_run_store_read_fault_for_one_gate_row(fault: RunStoreReadFaultForOneGateRow): void {
  read_fault_for_the_gate_row = fault;
}

/** Places this isolate saw on append, kept in memory only, for the fault that serves names from memory. */
const places_kept_in_memory_by_this_isolate = new Map<string, DevLogPlaceRow[]>();

/** Called on append; it keeps the places only while the fault is switched on. */
export function remember_the_places_in_memory_for_the_gate_fault(build: string, places: DevLogPlaceRow[]): void {
  if (read_fault_for_the_gate_row !== "serve_the_place_names_from_memory_only") {
    return;
  }
  const kept = places_kept_in_memory_by_this_isolate.get(build) ?? [];
  kept.push(...places);
  places_kept_in_memory_by_this_isolate.set(build, kept);
}

/** The old form's row, kept for runs saved before piece 10.2 (RS9). */
export type Tier1StoredDevLogLine = {
  logical_line_id: string;
  fragment_index: number;
  fragment_count: number;
  run: string;
  call: string;
  called_by: string;
  position: string;
  part: string;
  where: string;
  moment: string;
  outcome?: string | null;
  changed_json?: string | null;
  full_data_pointer?: string | null;
  payload: Record<string, unknown>;
  display_line_number: number;
};

/**
 * Whether a table of the new form holds any row: `lines` or `programs` is empty exactly when
 * nothing of the run was ever kept (DL18). A read creates the tables but no rows, so this stays
 * false for a run that never delivered anything.
 */
function whether_the_new_form_table_holds_a_row(
  sql: SqlStorageLike,
  table: "lines" | "programs",
): boolean {
  const rows = sql.exec(`SELECT EXISTS (SELECT 1 FROM ${table}) AS held`).toArray();
  return Number(rows[0]?.held ?? 0) === 1;
}

function parse_data_json(text: unknown): Record<string, unknown> {
  try {
    const parsed = JSON.parse(String(text ?? "{}")) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** One stored line of the new form, from the row the store keeps. */
function stored_line_from_row(row: Record<string, unknown>): Tier1StoredLine {
  return {
    program: String(row.program),
    number: Number(row.number),
    moment: String(row.moment),
    place: Number(row.place),
    call: String(row.call),
    called_by: String(row.called_by),
    position: String(row.position),
    time: Number(row.time),
    data: parse_data_json(row.data_json),
    display_line_number: Number(row.display_line_number),
    stored_at_epoch_ms: Number(row.stored_at_epoch_ms ?? 0),
  };
}

/**
 * The new form's read (RS4, RS7): lines with `display_line_number > N`, in display order; when
 * the read names a call whose inside is open, only the lines inside that call after the number
 * the page holds for it (0 on the first poll after opening; a call's inside is never re-sent
 * whole on every tick); the value pieces the page asks for; and the places of the build the
 * lines use, so a box shows its function and class name after any restart. A read before any
 * save answers an empty list.
 */
export function read_tier_1_lines_after_display_number_from_the_new_form(
  sql: SqlStorageLike,
  question: Tier1ReadQuestion,
): Tier1ReadAnswer {
  const inside_is_open =
    typeof question.call_id_whose_inside_is_open === "string" &&
    question.call_id_whose_inside_is_open !== "";
  const after = inside_is_open
    ? Number(question.highest_display_line_number_page_holds_inside_the_open_call ?? 0)
    : Number(question.display_number_n ?? 0);
  const rows = inside_is_open
    ? sql
        .exec(
          `
          SELECT program, number, moment, place, call, called_by, position, time, data_json, display_line_number, stored_at_epoch_ms
          FROM lines
          WHERE call = ? AND display_line_number > ?
          ORDER BY display_line_number ASC
        `,
          question.call_id_whose_inside_is_open,
          after,
        )
        .toArray()
    : sql
        .exec(
          `
          SELECT program, number, moment, place, call, called_by, position, time, data_json, display_line_number, stored_at_epoch_ms
          FROM lines
          WHERE display_line_number > ?
          ORDER BY display_line_number ASC
        `,
          after,
        )
        .toArray();
  const lines: Tier1StoredLine[] = rows.map(stored_line_from_row);

  const program_names = [...new Set(lines.map((line) => line.program))];
  const builds = new Set<string>();
  const part_by_program = new Map<string, string>();
  const build_by_program: Record<string, string> = {};
  for (const program of program_names) {
    for (const row of sql.exec(`SELECT build, part FROM programs WHERE program = ?`, program).toArray()) {
      builds.add(String(row.build));
      part_by_program.set(program, String(row.part));
      build_by_program[program] = String(row.build);
    }
  }
  // The part of a line is its program's part, kept with the build: a box shows it after any restart.
  for (const line of lines) {
    line.part = part_by_program.get(line.program) ?? "";
  }
  /* Only the places the lines use: a box shows its function and class name from its own line's
     place, and the build's whole table (thousands of rows) is not what the answer is about. The
     lines the read returned are named by the same question the lines query asked, so the place
     numbers come from a subquery over them and never from a long list of question marks. */
  const places: DevLogPlaceRow[] = [];
  if (read_fault_for_the_gate_row === "serve_the_place_names_from_memory_only") {
    // The fault: the names come only from this isolate's memory, so they are gone after a restart.
    for (const build of builds) {
      places.push(...(places_kept_in_memory_by_this_isolate.get(build) ?? []));
    }
  } else {
    for (const build of builds) {
      const place_rows = inside_is_open
        ? sql.exec(
            `SELECT place_number, file, line, "function", "class", name, kind_word, source_text_of_the_test, written_types, written_inside, asks_an_ai_model FROM places WHERE build = ? AND place_number IN (SELECT place FROM lines WHERE call = ? AND display_line_number > ?) ORDER BY place_number ASC`,
            build,
            question.call_id_whose_inside_is_open,
            after,
          )
        : sql.exec(
            `SELECT place_number, file, line, "function", "class", name, kind_word, source_text_of_the_test, written_types, written_inside, asks_an_ai_model FROM places WHERE build = ? AND place_number IN (SELECT place FROM lines WHERE display_line_number > ?) ORDER BY place_number ASC`,
            build,
            after,
          );
      for (const row of place_rows.toArray()) {
        places.push({
          place_number: Number(row.place_number),
          file: String(row.file),
          line: Number(row.line),
          function_name: String(row.function),
          class_name: String(row.class),
          name: String(row.name),
          kind_word: String(row.kind_word),
          source_text_of_the_test: String(row.source_text_of_the_test),
          written_types: String(row.written_types),
          written_inside: String(row.written_inside),
          asks_an_ai_model: Number(row.asks_an_ai_model) === 1,
        });
      }
    }
  }

  const values: DevLogValuePiece[] = [];
  for (const asked of question.value_numbers_the_page_does_not_hold ?? []) {
    if (read_fault_for_the_gate_row === "return_no_pieces") {
      // The fault: the page asks for its pieces and the answer holds none.
      continue;
    }
    for (const row of sql
      .exec(
        `SELECT program, value_number, piece, pieces, text FROM line_values WHERE program = ? AND value_number = ? ORDER BY piece ASC`,
        asked.program,
        asked.value_number,
      )
      .toArray()) {
      values.push({
        program: String(row.program),
        value_number: Number(row.value_number),
        piece: Number(row.piece),
        pieces: Number(row.pieces),
        text: String(row.text),
      });
    }
  }

  /* DL39: the count is of the whole run, so it reads the whole table by each program's own
     numbers, never the slice after N and never the inside of one call (RS4). A program that
     stays alive numbers its next run after the last number of the earlier run, so the run's
     baseline is its own lowest stored number: the gaps are the numbers missing inside that
     range (highest − lowest + 1 − how many are stored), never the earlier run's numbers. */
  const how_many_lines_of_the_run_were_not_saved = sql
    .exec(
      `SELECT program, MAX(number) AS highest_number, MIN(number) AS lowest_number, COUNT(*) AS stored_line_count FROM lines GROUP BY program`,
    )
    .toArray()
    .reduce(
      (missing, row) =>
        missing +
        Math.max(
          0,
          Number(row.highest_number ?? 0) -
            Number(row.lowest_number ?? 0) +
            1 -
            Number(row.stored_line_count ?? 0),
        ),
      0,
    );

  return {
    lines,
    places,
    values,
    build: [...builds][0] ?? "",
    build_by_program,
    whether_any_line_of_the_run_is_kept:
      whether_the_new_form_table_holds_a_row(sql, "lines") ||
      whether_the_new_form_table_holds_a_row(sql, "programs"),
    how_many_lines_of_the_run_were_not_saved,
    how_many_later_lines_were_not_kept: how_many_later_lines_the_store_did_not_keep(sql),
  };
}

/**
 * RS10: the running total of lines that arrived after this run's ending and were not kept,
 * kept by the store in `run_ending_meta`. Read whole, never by the slice after N: the page's
 * note is about the run, not about what the cursor holds. A store with no such row answers 0.
 */
function how_many_later_lines_the_store_did_not_keep(sql: SqlStorageLike): number {
  const rows = sql
    .exec(`SELECT later_lines_not_kept FROM run_ending_meta WHERE id = 1`)
    .toArray();
  return Number(rows[0]?.later_lines_not_kept ?? 0);
}

/**
 * Whether the old table holds any line of this run (RS9, DL18): the old form's answer to
 * "was anything of the run ever kept". It counts the whole table, not the slice after N, so a
 * poll that already holds every line still gets the true answer.
 */
export function whether_the_old_saved_run_kept_any_line(sql: SqlStorageLike): boolean {
  const rows = sql.exec(`SELECT EXISTS (SELECT 1 FROM tier_1_dev_log_lines) AS held`).toArray();
  return Number(rows[0]?.held ?? 0) === 1;
}

/**
 * The old form's read, for a run saved before piece 10.2 (RS9): rows of the old table with
 * `display_line_number > N`, in display order. The page joins their fragments with the old
 * joiner. It never reads a run in the new form.
 */
export function read_old_saved_run_lines_after_display_number(
  sql: SqlStorageLike,
  display_number_n: number,
): Tier1StoredDevLogLine[] {
  if (read_fault_for_the_gate_row === "do_not_read_the_old_table") {
    // The fault: the old table is not read, so a run saved before the new form opens empty.
    return [];
  }
  const rows = sql
    .exec(
      `
      SELECT
        logical_line_id, fragment_index, fragment_count, run, call, called_by, position,
        part, "where" AS where_field, moment, outcome, changed_json, full_data_pointer,
        payload_json, display_line_number
      FROM tier_1_dev_log_lines
      WHERE display_line_number > ?
      ORDER BY display_line_number ASC
    `,
      display_number_n,
    )
    .toArray();
  return rows.map((row) => ({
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
    full_data_pointer: row.full_data_pointer == null ? null : String(row.full_data_pointer),
    payload: parse_data_json(row.payload_json),
    display_line_number: Number(row.display_line_number),
  }));
}

/**
 * The ending state of one run of the new form (RS10, DL18): its `run ended` rows only, whether
 * the store holds any line of it, and the later-lines count. One indexed-free scan of the lines
 * for the ending rows is far less than the run's whole record, and it is the only question a
 * poll asks about a run it does not draw.
 */
export function read_the_ending_state_of_one_run_from_the_new_form(
  sql: SqlStorageLike,
): Tier1EndingStateAnswer {
  const rows = sql
    .exec(
      `
      SELECT program, number, moment, place, call, called_by, position, time, data_json, display_line_number, stored_at_epoch_ms
      FROM lines
      WHERE moment = 'run ended' OR moment = 'run_ended'
      ORDER BY display_line_number ASC
    `,
    )
    .toArray();
  return {
    ending_lines: rows.map((row) => {
      const stored = stored_line_from_row(row);
      return { moment: stored.moment, outcome: null, data: stored.data, payload: {} };
    }),
    whether_any_line_of_the_run_is_kept:
      whether_the_new_form_table_holds_a_row(sql, "lines") ||
      whether_the_new_form_table_holds_a_row(sql, "programs"),
    how_many_later_lines_were_not_kept: how_many_later_lines_the_store_did_not_keep(sql),
  };
}

/**
 * The ending state of a run saved in the old form (RS9, DL18): its `run ended` fragments, whether
 * the old table holds any line, and 0 later lines (the old form counted none).
 */
export function read_the_ending_state_of_an_old_saved_run(sql: SqlStorageLike): Tier1EndingStateAnswer {
  if (read_fault_for_the_gate_row === "do_not_read_the_old_table") {
    // The fault: the old table is not read, so a run saved before the new form shows no ending.
    return { ending_lines: [], whether_any_line_of_the_run_is_kept: false, how_many_later_lines_were_not_kept: 0 };
  }
  const rows = sql
    .exec(
      `
      SELECT moment, outcome, payload_json, display_line_number
      FROM tier_1_dev_log_lines
      WHERE moment = 'run ended'
      ORDER BY display_line_number ASC
    `,
    )
    .toArray();
  return {
    ending_lines: rows.map((row) => ({
      moment: String(row.moment),
      outcome: row.outcome == null ? null : String(row.outcome),
      data: {},
      payload: parse_data_json(row.payload_json),
    })),
    whether_any_line_of_the_run_is_kept: whether_the_old_saved_run_kept_any_line(sql),
    how_many_later_lines_were_not_kept: 0,
  };
}
