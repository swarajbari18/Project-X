import type { OneBrokenVersionInMemory } from "./one_broken_version_in_memory";

/**
 * 10.2-long-value-the-whole-way: one really marked call is given a text over 200 characters.
 * One text is followed through the mark, the copy, the delivery, the store, the poll answer and
 * the page's state to the words of the drawn card, every step made by the product and none by
 * hand.
 *
 * The law lines this row reads:
 * - Table 1.3: "A text over 200 characters becomes a stored value: the field holds
 *   `{"$stored_value": 7}`, and the text is in `line_values`" (DL36).
 * - Stored values: "A value number counts within one program, so a mark always reaches the box
 *   and the card together with its program, and the text is looked up by both"; "the page asks
 *   for every value whose mark it draws and whose text it does not hold ... It asks with
 *   `{ program, value_number }` objects in `value_numbers_the_page_does_not_hold`"; "the mark
 *   itself is never drawn: a mark inside a text is drawn as the text it names, in the box and in
 *   the card".
 * - Screen §7 point 6: "In a box, each moment takes one line. Data too long for the line is cut
 *   at its end with "…". The whole of it is in the card of part 11."
 * - Screen §11 point 9: the card's blocks show "the whole of its data, with one key to a line".
 */

/** The one text this row follows: over 200 characters, and no two pieces of it alike. */
export function the_long_text_of_this_row(): string {
  return (
    "the whole way of one stored value, followed from the mark to the card. " +
    "this text is longer than two hundred characters on purpose, so the copy keeps it apart from its line. " +
    "every piece of it is different from the next, so a missing or doubled piece shows when the pieces are joined."
  );
}

export type TraceOfOneText = {
  the_text: string;
  /** The mark the line's `given` holds, as the delivery carries it. */
  the_line_given: string;
  /** The value number inside that mark, read from the mark itself. */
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
  /** The words of the box's card blocks, as the page builds them for the card. */
  the_card_blocks_text: string;
  /** The HTML the page's own box painter writes for the box. */
  the_box_html: string;
  /** The page's own stylesheet, where a box's long line is cut with "…". */
  the_box_cut_css: string;
};

function text_of(values: ReadonlyArray<{ text: string }>): string {
  return values.map((value) => value.text).join("");
}

export function assert_the_one_text_went_the_whole_way(trace: TraceOfOneText): void {
  // The mark: the line holds a mark, not the text.
  if (!/\{"\$stored_value":\d+\}/.test(trace.the_line_given)) {
    throw new Error(
      `The mark: the line's given must hold a stored-value mark, not the text; got ${JSON.stringify(trace.the_line_given.slice(0, 120))}.`,
    );
  }
  if (trace.the_line_given.includes(trace.the_text)) {
    throw new Error("The mark: the line's given must not hold the whole text as well.");
  }
  if (trace.the_mark_number === null) {
    throw new Error(`The mark: no value number could be read from ${JSON.stringify(trace.the_line_given)}.`);
  }
  // The copy: its own state holds the whole text under that number.
  const copied = text_of(trace.the_copy_state_values);
  if (copied !== trace.the_text) {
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
  if (delivered !== trace.the_text) {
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
  if (trace.the_store_pieces.join("") !== trace.the_text) {
    throw new Error(
      `The store: the run store must answer every piece of the value; got ${JSON.stringify(trace.the_store_pieces.join("").slice(0, 120))}.`,
    );
  }
  // The poll answer: the page asked by program and number, and the answer carries the pieces.
  if (trace.the_poll_pieces.join("") !== trace.the_text) {
    throw new Error(
      `The poll answer: the answer must carry the pieces the page asked for; got ${JSON.stringify(trace.the_poll_pieces.join("").slice(0, 120))}.`,
    );
  }
  // The page's state: after applying the answer, the page holds the text.
  if (trace.the_page_held_text !== trace.the_text) {
    throw new Error(
      `The page's state: the page must hold the whole text; got ${JSON.stringify((trace.the_page_held_text ?? "").slice(0, 120))}.`,
    );
  }
  // The card: its block shows the whole text, never the mark.
  if (!trace.the_card_blocks_text.includes(trace.the_text)) {
    throw new Error(
      `The card: the card must show the whole text; it shows ${JSON.stringify(trace.the_card_blocks_text.slice(0, 160))}.`,
    );
  }
  if (trace.the_card_blocks_text.includes("$stored_value")) {
    throw new Error(
      `The card: the mark itself is never drawn; the card shows ${JSON.stringify(trace.the_card_blocks_text.slice(0, 160))}.`,
    );
  }
  // The box: it shows the start of the text on one line; its end is cut with "…" by the page's
  // own stylesheet, and an empty box fails.
  const start_of_the_text = trace.the_text.slice(0, 40);
  if (!trace.the_box_html.includes(start_of_the_text)) {
    throw new Error(
      `The box: it must show the start of the text; got ${JSON.stringify(trace.the_box_html.slice(0, 200))}.`,
    );
  }
  if (trace.the_box_html.includes("$stored_value")) {
    throw new Error(
      `The box: the mark itself is never drawn; the box shows ${JSON.stringify(trace.the_box_html.slice(0, 200))}.`,
    );
  }
  const cut_rule = /\.moment dd\.cut \{([^}]*)\}/.exec(trace.the_box_cut_css)?.[1] ?? "";
  if (!/white-space:\s*nowrap/.test(cut_rule) || !/text-overflow:\s*ellipsis/.test(cut_rule)) {
    throw new Error(
      `The box: its long line must be one line cut at its end with "…"; .moment dd.cut is ${JSON.stringify(cut_rule.trim())}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_long_value_row_in_order = [
  "The mark:",
  "The copy:",
  "The delivery:",
  "The store:",
  "The poll answer:",
  "The page's state:",
  "The card:",
  "The box:",
];

export type BrokenVersionOfThisRow = {
  name: string;
  /** Absent when it waits for product code that does not exist yet. */
  broken_version?: OneBrokenVersionInMemory;
  /** The words the row's own expectation must fail with under this broken version. */
  the_words_the_row_fails_with: string;
  /** Why it waits: the product code it would replace does not exist yet. */
  waiting_because?: string;
};

/**
 * One broken version for each joint, each alone. The ones that wait are named with the joint
 * they will break, and are not given a text to replace: the code that resolves a mark into the
 * card's words does not exist yet.
 */
export const broken_versions_of_the_long_value_row: BrokenVersionOfThisRow[] = [
  {
    name: "the mark is not made: a long text stays inline",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line.ts",
      text: "text.length > LONGEST_TEXT_KEPT_INLINE",
      by: "false",
      piece: "expression",
    },
    the_words_the_row_fails_with: "The mark:",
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
    name: "the card draws the mark as it came",
    broken_version: {
      file: "whiteboard/paint_run_map_from_layout_payload.ts",
      text: "text_with_its_marks_drawn(block.text, program)",
      by: "block.text",
      piece: "expression",
    },
    the_words_the_row_fails_with: "The card:",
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
];
