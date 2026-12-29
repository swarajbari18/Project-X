import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * 10.2-came-out-the-whole-way: one really marked call answers a short value, another answers a
 * text over 200 characters. Both are followed through the copy, the delivery, the store, the
 * poll answer and the page's state to the words of the drawn card and the drawn box.
 *
 * The law lines this row reads:
 * - Table 1.3: text is copied as itself; "A text over 200 characters becomes a stored value".
 * - Table 1.4, function_came_out: "`answer` (settled value)".
 * - Screen §7 point 6 and screen §11 point 9: the box cuts a long line at its end with "…",
 *   the card shows the whole of its data.
 * - Stored values: "the mark itself is never drawn ... in the box and in the card".
 */

export const SHORT_ANSWER = "a short answer";
export const LONG_ANSWER =
  "a long answer, over two hundred characters, kept apart from its line: the card must show all of it, the box only its start, and neither the mark, so every reader has to look it up by the program that wrote it and by its number.";

export type TraceOfBothAnswers = {
  /** The came-out line's copied answer for the short call, as the delivery carries it. */
  the_short_answer_in_the_line: string;
  /** The came-out line's copied answer for the long call: the mark. */
  the_long_answer_in_the_line: string;
  /** The copy's own state at the push: the long text, under the mark's number. */
  the_copy_state_text: string;
  /** The delivery's values. */
  the_delivery_text: string;
  the_store_text: string;
  the_poll_text: string;
  the_page_held_text: string | undefined;
  the_box_html: string;
  the_card_blocks_text: string;
};

export function assert_both_answers_went_the_whole_way(trace: TraceOfBothAnswers): void {
  // The short value's copy: inline, whole, and drawn whole in box and card.
  if (!trace.the_short_answer_in_the_line.includes(SHORT_ANSWER)) {
    throw new Error(
      `The short value's copy: the line must hold it; got ${JSON.stringify(trace.the_short_answer_in_the_line.slice(0, 120))}.`,
    );
  }

  // The mark: the long answer is kept apart from its line.
  if (!/\{"\$stored_value":\d+\}/.test(trace.the_long_answer_in_the_line)) {
    throw new Error(
      `The mark: the long answer must be a stored-value mark; got ${JSON.stringify(trace.the_long_answer_in_the_line.slice(0, 120))}.`,
    );
  }
  if (trace.the_copy_state_text !== LONG_ANSWER) {
    throw new Error(
      `The copy: the copy's state must hold the whole long text; got ${JSON.stringify(trace.the_copy_state_text.slice(0, 120))}.`,
    );
  }
  if (trace.the_delivery_text !== LONG_ANSWER) {
    throw new Error(
      `The delivery: the delivery must carry the whole long text; got ${JSON.stringify(trace.the_delivery_text.slice(0, 120))}.`,
    );
  }
  if (trace.the_store_text !== LONG_ANSWER) {
    throw new Error(
      `The store: the run store must answer the whole long text; got ${JSON.stringify(trace.the_store_text.slice(0, 120))}.`,
    );
  }
  if (trace.the_poll_text !== LONG_ANSWER) {
    throw new Error(
      `The poll answer: the answer must carry the whole long text; got ${JSON.stringify(trace.the_poll_text.slice(0, 120))}.`,
    );
  }
  if (trace.the_page_held_text !== LONG_ANSWER) {
    throw new Error(
      `The page's state: the page must hold the whole long text; got ${JSON.stringify((trace.the_page_held_text ?? "").slice(0, 120))}.`,
    );
  }
  if (!trace.the_box_html.includes(SHORT_ANSWER)) {
    throw new Error(
      `The box: it must show the short answer too; got ${JSON.stringify(trace.the_box_html.slice(0, 200))}.`,
    );
  }
  if (!trace.the_box_html.includes(LONG_ANSWER.slice(0, 40)) || trace.the_box_html.includes("$stored_value")) {
    throw new Error(
      `The box: it must show the start of the long text, never the mark; got ${JSON.stringify(trace.the_box_html.slice(0, 200))}.`,
    );
  }
  if (!trace.the_card_blocks_text.includes(SHORT_ANSWER)) {
    throw new Error(
      `The card: it must show the short answer too; got ${JSON.stringify(trace.the_card_blocks_text.slice(0, 200))}.`,
    );
  }
  if (!trace.the_card_blocks_text.includes(LONG_ANSWER) || trace.the_card_blocks_text.includes("$stored_value")) {
    throw new Error(
      `The card: it must show the whole long text, never the mark; got ${JSON.stringify(trace.the_card_blocks_text.slice(0, 200))}.`,
    );
  }
}

export const joints_of_the_came_out_row_in_order = [
  "The short value's copy:",
  "The mark:",
  "The copy:",
  "The delivery:",
  "The store:",
  "The poll answer:",
  "The page's state:",
  "The box:",
  "The card:",
];

export const broken_versions_of_the_came_out_row: BrokenVersionOfThisRow[] = [
  {
    name: "the short value's copy is cut",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line.ts",
      text: "return JSON.stringify(text);",
      by: "return JSON.stringify(text.slice(0, 3));",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The short value's copy:",
  },
  {
    name: "the mark is not made",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line.ts",
      text: "text.length > LONGEST_TEXT_KEPT_INLINE",
      by: "false",
      piece: "expression",
    },
    the_words_the_row_fails_with: "The mark:",
  },
  {
    name: "the copy keeps only the start of the long text",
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
    // The box shows an answer twice (its moment and its ending), so the fault removes both.
    name: "the box draws no data",
    broken_version: {
      file: "whiteboard/paint_run_map_from_layout_payload.ts",
      text: 'html += `<div class="moments-clip"><dl class="moments">${moments}</dl><span class="box-more-hint" aria-hidden="true">… more</span></div>`;',
      by: "void moments;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The box:",
  },
  {
    name: "the card draws no blocks",
    broken_version: {
      file: "whiteboard/paint_run_map_from_layout_payload.ts",
      text: "card_blocks_at_this_step(box, c)",
      by: '{ blocks: [], state_line: "" }',
      piece: "expression",
    },
    the_words_the_row_fails_with: "The card:",
  },
];
