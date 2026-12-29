import { changed_line_words_of_the_box_html } from "./drawn_change_line";
import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * 10.5-changed-the-whole-way (implementation_pieces.md:990): one watched save changes a field
 * from an old value to a new one, one of them over 200 characters. Both values are followed
 * through the saved mark, the copy, the delivery, the store, the poll answer and the page's
 * state to the words of the drawn card and the drawn box, every step made by the product and
 * none by hand.
 *
 * Law lines:
 * - The `saved` mark (:377): "That answer is an object with a field `changes_saved`: a list of
 *   `{ table, row, field, old, new }`, where `old` and `new` are copied by the value-text rule.
 *   The runtime reads `changes_saved` from the answer it already copies, with no second read."
 * - The value-text rule (:369): "a text is JSON-quoted (`"rose"`) ... A text over 200
 *   characters is written as the stored-value mark."
 * - Table 1.3 (:324): "A text over 200 characters becomes a stored value: the field holds
 *   `{"$stored_value": 7}`, and the text is in `line_values`."
 * - Stored values (:336): "Only a mark that the copy wrote is a mark ... The pieces of a kept
 *   run's values are rows of the run store's `line_values` ... A delivery carries `values` as
 *   `(number, piece, pieces, text)`, each different value once per program."
 * - Stored values (:338): "the page asks for every value whose mark it draws and whose text it
 *   does not hold ... It asks with `{ program, value_number }` objects ... The mark itself is
 *   never drawn: a mark inside a text is drawn as the text it names, in the box and in the card."
 * - Screen §7 point 5 (:1713): the `changed` line is "the field, what it was, an arrow, and
 *   what it became". Screen §11 point 9 (:1837): "A change is written as the field, then "from"
 *   and what it was, then "to" and what it became."
 */

/** The field this row's save changed. */
export const THE_FIELD = "note";

/** The old value: a short text, so the box line shows it whole. */
export const THE_OLD_TEXT = "the old draft value";

/**
 * The new value: over 200 characters, and no two pieces of it alike, so a missing or doubled
 * piece shows when the pieces are joined.
 */
export function the_long_new_text_of_this_row(): string {
  return (
    "the new value of one saved change, followed from the saved mark to the drawn box and card. " +
    "this text is longer than two hundred characters on purpose, so the copy keeps it apart from its line. " +
    "every piece of it is different from the next, so a missing or doubled piece shows when the pieces are joined. " +
    "the old value stays short, so the arrow and both values fit on the box's one line."
  );
}

export type TraceOfOneChange = {
  the_old_text: string;
  the_new_text: string;
  /** The came-out line's `saved` entries, as the delivery carries them. */
  the_saved_entries: Array<Record<string, unknown>>;
  /** The saved entry's `old`, as the value-text rule wrote it. */
  the_old_in_the_mark: unknown;
  /** The saved entry's `new`, as the value-text rule wrote it. */
  the_new_in_the_mark: unknown;
  /** The value number inside the new value's mark, read from the mark itself. */
  the_mark_number: number | null;
  /** The copy's own state at the moment of the push: what it kept for this program. */
  the_copy_state_values: Array<{ value_number: number; text: string }>;
  /** The values the delivery carried: number, piece, pieces, text. */
  the_delivery_values: Array<{ value_number: number; piece: number; pieces: number; text: string }>;
  /** The pieces the run store answered when the page asked for the value by program and number. */
  the_store_pieces: string[];
  /** The pieces the poll answer carried. */
  the_poll_pieces: string[];
  /** The text the page's own state holds for the value, after the poll answer was applied. */
  the_page_held_text: string | undefined;
  /** The words of the box's own `changed` line, from the page's box painter. */
  the_box_changed_line: string;
  /** The words of every card the page paints, from the card painter's own HTML. */
  the_card_words: string;
};

function text_of(values: ReadonlyArray<{ text: string }>): string {
  return values.map((value) => value.text).join("");
}

export function assert_the_one_change_went_the_whole_way(trace: TraceOfOneChange): void {
  const entry = trace.the_saved_entries[0];
  if (trace.the_saved_entries.length !== 1 || !entry) {
    throw new Error(
      `The saved mark: the save wrote one row, so its came-out line must carry exactly one saved entry (:381); got ${trace.the_saved_entries.length}.`,
    );
  }
  if (String(entry.field ?? "") !== THE_FIELD) {
    throw new Error(
      `The saved mark: the entry must name the field ${JSON.stringify(THE_FIELD)}; it names ${JSON.stringify(entry.field ?? null)}.`,
    );
  }
  // The old value: a short text, JSON-quoted by the value-text rule.
  const expected_old = JSON.stringify(trace.the_old_text);
  if (String(trace.the_old_in_the_mark ?? "") !== expected_old) {
    throw new Error(
      `The old value: the mark's old must be the value before the save, written by the value-text rule as ${expected_old}; got ${JSON.stringify(trace.the_old_in_the_mark ?? null)}.`,
    );
  }
  // The new value: over 200 characters, so the mark holds the stored-value mark, not the text.
  if (!/\{"\$stored_value":\d+\}/.test(String(trace.the_new_in_the_mark ?? ""))) {
    throw new Error(
      `The new value: a text over 200 characters is written as the stored-value mark (:369); got ${JSON.stringify(String(trace.the_new_in_the_mark ?? "").slice(0, 120))}.`,
    );
  }
  if (String(trace.the_new_in_the_mark).includes(trace.the_new_text)) {
    throw new Error("The new value: the mark must not hold the whole text as well.");
  }
  if (trace.the_mark_number === null) {
    throw new Error(
      `The new value: no value number could be read from ${JSON.stringify(String(trace.the_new_in_the_mark))}.`,
    );
  }
  // The copy: its own state holds the whole text under that number.
  const copied = text_of(trace.the_copy_state_values);
  if (copied !== trace.the_new_text) {
    throw new Error(
      `The copy: the copy's state must hold the whole text; got ${JSON.stringify(copied.slice(0, 120))}.`,
    );
  }
  if (!trace.the_copy_state_values.every((value) => value.value_number === trace.the_mark_number)) {
    throw new Error(
      `The copy: the text must be kept under the mark's number ${trace.the_mark_number}; got ${trace.the_copy_state_values.map((value) => value.value_number).join(",")}.`,
    );
  }
  // The delivery: every piece from 0 to pieces - 1 is on the wire.
  const delivered = text_of(trace.the_delivery_values);
  if (delivered !== trace.the_new_text) {
    throw new Error(
      `The delivery: the delivery must carry the whole text; got ${JSON.stringify(delivered.slice(0, 120))}.`,
    );
  }
  const pieceNumbers = trace.the_delivery_values.map((value) => value.piece).sort((left, right) => left - right);
  const pieces = trace.the_delivery_values[0]?.pieces ?? 0;
  if (pieceNumbers.join(",") !== Array.from({ length: pieces }, (_, index) => index).join(",")) {
    throw new Error(`The delivery: pieces ${pieceNumbers.join(",")} of ${pieces} arrived.`);
  }
  // The store: the pieces kept for the program and number join to the text.
  if (trace.the_store_pieces.join("") !== trace.the_new_text) {
    throw new Error(
      `The store: the run store must answer every piece of the value; got ${JSON.stringify(trace.the_store_pieces.join("").slice(0, 120))}.`,
    );
  }
  // The poll answer: the page asked by program and number, and the answer carries the pieces.
  if (trace.the_poll_pieces.join("") !== trace.the_new_text) {
    throw new Error(
      `The poll answer: the answer must carry the pieces the page asked for; got ${JSON.stringify(trace.the_poll_pieces.join("").slice(0, 120))}.`,
    );
  }
  // The page's state: after applying the answer, the page holds the text.
  if (trace.the_page_held_text !== trace.the_new_text) {
    throw new Error(
      `The page's state: the page must hold the whole text; got ${JSON.stringify((trace.the_page_held_text ?? "").slice(0, 120))}.`,
    );
  }
  // The box: one line, the field, the old value, an arrow and the start of the new value.
  const line = trace.the_box_changed_line;
  const start_of_the_new = trace.the_new_text.slice(0, 40);
  const field_at = line.indexOf(`${THE_FIELD}:`);
  const old_at = line.indexOf(expected_old, Math.max(field_at, 0));
  const arrow_at = line.indexOf("→", Math.max(old_at, 0));
  const new_at = line.indexOf(start_of_the_new, Math.max(arrow_at, 0));
  if (!(field_at >= 0 && old_at > field_at && arrow_at > old_at && new_at > arrow_at)) {
    throw new Error(
      `The box: its changed line must read the field, the old value, an arrow and the new value (screen §7.5, :1713), cut at its end (screen §7.6, :1717); got ${JSON.stringify(line.slice(0, 240))}.`,
    );
  }
  // The card: the field, "from" the old value, "to" the new value, the whole of both.
  const card = trace.the_card_words;
  for (const part of [
    `${THE_FIELD}`,
    `from  ${expected_old}`,
    `to    ${trace.the_new_text}`,
  ]) {
    if (!card.includes(part)) {
      throw new Error(
        `The card: a change is written as the field, then "from" and what it was, then "to" and what it became (screen §11.9, :1837); ${JSON.stringify(part.slice(0, 80))} is missing from ${JSON.stringify(card.slice(0, 240))}.`,
      );
    }
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_changed_row_in_order = [
  "The saved mark:",
  "The old value:",
  "The new value:",
  "The copy:",
  "The delivery:",
  "The store:",
  "The poll answer:",
  "The page's state:",
  "The box:",
  "The card:",
];

/**
 * The piece's broken versions (:990), one for each joint, each alone. The saved-mark reading
 * and the five new kinds are being built in this piece, so a version whose product text does
 * not exist yet waits with its joint named.
 */
export const broken_versions_of_the_changed_row: BrokenVersionOfThisRow[] = [
  {
    name: "the saved mark is missing",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/run_call_inside_its_frame.ts",
      text: "    if (saved.length > 0) {\n      data.saved = saved;\n    }",
      by: "    if (saved.length > 0) {\n      void saved;\n    }",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The saved mark:",
  },
  {
    name: "the old value is read after the save",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/run_call_inside_its_frame.ts",
      text: '        one.old = copy_a_value_for_a_line(record.old, "old");',
      by: '        one.old = copy_a_value_for_a_line(record.new, "old");',
      piece: "statement",
    },
    the_words_the_row_fails_with: "The old value:",
  },
  {
    name: "the new value keeps the old one",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/run_call_inside_its_frame.ts",
      text: '        one.new = copy_a_value_for_a_line(record.new, "new");',
      by: '        one.new = copy_a_value_for_a_line(record.old, "new");',
      piece: "statement",
    },
    the_words_the_row_fails_with: "The new value:",
  },
  {
    name: "the copy keeps only the start of the text",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line.ts",
      text: `    state.values.set(value_number, {
      program: program_prefix_of_this_isolate(),
      value_number,
      text,
      sent: false,
    });`,
      by: `    state.values.set(value_number, {
      program: program_prefix_of_this_isolate(),
      value_number,
      text: text.slice(0, 10),
      sent: false,
    });`,
      piece: "statement",
    },
    the_words_the_row_fails_with: "The copy:",
  },
  {
    name: "the delivery carries no values",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service.ts",
      text: "current.values.push(piece);",
      by: "void piece;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The delivery:",
  },
  {
    name: "the store keeps no value rows",
    broken_version: {
      file: "run_store/append_tier_1_line_rows_to_sqlite.ts",
      text: "stored_value_count = save_the_values(sql, delivery.values);",
      by: "stored_value_count = 0;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The store:",
  },
  {
    name: "the poll answer drops the pieces it read",
    broken_version: {
      file: "workbench_program/assemble_poll_tick_response_for_browser.ts",
      // The drawn tab's own read is what carries this row's pieces; its push is the one that
      // runs (the page polls one tab, the tab being looked at).
      text: "value_pieces_for_page.push(...whole.values);",
      by: "void whole.values;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The poll answer:",
  },
  {
    name: "the page's state keeps empty pieces",
    broken_version: {
      file: "whiteboard/hold_open_tabs_and_poll_cursor_state.ts",
      text: "s.value_pieces_held[`${piece.program}\\u0000${piece.value_number}\\u0000${piece.piece}`] = piece.text;",
      by: "s.value_pieces_held[`${piece.program}\\u0000${piece.value_number}\\u0000${piece.piece}`] = \"\";",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The page's state:",
  },
  {
    name: "the box draws the mark as it came",
    broken_version: {
      file: "whiteboard/paint_run_map_from_layout_payload.ts",
      text: "text_with_its_marks_drawn(line.text, box.program)",
      by: "line.text",
      piece: "expression",
    },
    the_words_the_row_fails_with: "The box:",
  },
  {
    name: "the card draws the mark as it came",
    broken_version: {
      file: "whiteboard/paint_run_map_from_layout_payload.ts",
      text: "text_with_its_marks_drawn(block.text, program)",
      by: "block.text",
      piece: "expression",
    },
    the_words_the_row_fails_with: "The card:",
  },
];

/** The box line of the change, read from a box's HTML by its own label (exported for its own row). */
export { changed_line_words_of_the_box_html };
