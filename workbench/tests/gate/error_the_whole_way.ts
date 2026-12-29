import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";
import { words_of_the_pages_html } from "./a_page_stand_in_for_the_map_painters";

/**
 * 10.2-error-the-whole-way: the assertions of the row, and one broken version for each joint
 * the law names: the error's name, the message, the copy, the delivery, the store, the poll
 * answer, the page's state, the box, the card.
 */
export const THE_MESSAGE = "not json: the watched function read a text that is not json";

export type TraceOfOneError = {
  /** The copy of the thrown error alone, by the product's copy function. */
  the_error_as_copied: string;
  /** The came-out line's data, made by the product's own moment-kind function. */
  the_line_copy: string;
  /** The line as the delivery carries it. */
  the_line_left_by_error: string;
  /** Whether a delivery reached the service carrying the came-out line at all. */
  the_delivery_holds_the_line: boolean;
  the_store_left_by_error: string;
  the_poll_left_by_error: string;
  /** The ending of the box, read from the map the page kept after applying the poll answer. */
  the_page_box_ending_text: string;
  /** The HTML the page's own box painter writes for that box. */
  the_box_html: string;
  /** The words of the card's blocks (the card painter's input; see the row's note). */
  the_card_blocks_text: string;
};

export function assert_the_one_error_went_the_whole_way(trace: TraceOfOneError): void {
  if (!trace.the_error_as_copied.includes("SyntaxError: ")) {
    throw new Error(
      `The error's name: the copy must hold SyntaxError: ; got ${JSON.stringify(trace.the_error_as_copied.slice(0, 160))}.`,
    );
  }
  if (!trace.the_error_as_copied.includes(THE_MESSAGE)) {
    throw new Error(
      `The error's message: the copy must hold it; got ${JSON.stringify(trace.the_error_as_copied.slice(0, 160))}.`,
    );
  }
  if (!trace.the_line_copy.includes("SyntaxError: ") || !trace.the_line_copy.includes(THE_MESSAGE)) {
    throw new Error(
      `The copy: the made line must hold the error's name and message; got ${JSON.stringify(trace.the_line_copy.slice(0, 160))}.`,
    );
  }
  if (!trace.the_delivery_holds_the_line) {
    throw new Error("The delivery: no delivery reached the service with the came-out line.");
  }
  const the_whole_error = `SyntaxError: ${THE_MESSAGE}`;
  if (!trace.the_line_left_by_error.includes(the_whole_error)) {
    throw new Error(
      `The delivery: the delivered line must hold the error's name and message; got ${JSON.stringify(trace.the_line_left_by_error.slice(0, 160))}.`,
    );
  }
  if (!trace.the_store_left_by_error.includes(the_whole_error)) {
    throw new Error(
      `The store: the stored line must hold the error's name and message; got ${JSON.stringify(trace.the_store_left_by_error.slice(0, 160))}.`,
    );
  }
  if (!trace.the_poll_left_by_error.includes(the_whole_error)) {
    throw new Error(
      `The poll answer: the polled line must hold the error's name and message; got ${JSON.stringify(trace.the_poll_left_by_error.slice(0, 160))}.`,
    );
  }
  if (!trace.the_page_box_ending_text.includes(THE_MESSAGE)) {
    throw new Error(
      `The page's state: the map the page kept must hold the error; got ${JSON.stringify(trace.the_page_box_ending_text.slice(0, 160))}.`,
    );
  }
  // Screen §9.1: the box shows the word "error" and the error's message. The words are read
  // from the HTML, so any markup that draws them counts, not one shape of tag.
  const box_words = words_of_the_pages_html(trace.the_box_html);
  if (!/\berror\b/.test(box_words) || !box_words.includes(THE_MESSAGE)) {
    throw new Error(
      `The box: it must show the word error and the message; got ${JSON.stringify(trace.the_box_html.slice(0, 200))}.`,
    );
  }
  if (!trace.the_card_blocks_text.includes(`SyntaxError: ${THE_MESSAGE}`)) {
    throw new Error(
      `The card: it must show the error's name and message; got ${JSON.stringify(trace.the_card_blocks_text.slice(0, 200))}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_error_row_in_order = [
  "The error's name:",
  "The error's message:",
  "The copy:",
  "The delivery:",
  "The store:",
  "The poll answer:",
  "The page's state:",
  "The box:",
  "The card:",
];

export const broken_versions_of_the_error_row: BrokenVersionOfThisRow[] = [
  {
    name: "the error's name is not copied",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line.ts",
      text: "object.name",
      by: '"Error"',
      piece: "expression",
    },
    the_words_the_row_fails_with: "The error's name:",
  },
  {
    name: "the error's message is not copied",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line.ts",
      text: "object.message",
      by: '""',
      piece: "expression",
    },
    the_words_the_row_fails_with: "The error's message:",
  },
  {
    name: "the copy writes a wrong answer instead of the error",
    broken_version: {
      file: "dev_log_machinery/moment_kinds/function_came_out/make_this_line.ts",
      text: 'data.left_by_error = copy_a_value_for_a_line(input.settled_with.left_by_error, "left_by_error");',
      by: 'data.left_by_error = "a wrong answer";',
      piece: "statement",
    },
    the_words_the_row_fails_with: "The copy:",
  },
  {
    name: "the delivery drops the lines",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service.ts",
      text: "current.lines.push(cut.line);",
      by: "void cut.line;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The delivery:",
  },
  {
    name: "the store keeps no data",
    broken_version: {
      file: "run_store/append_tier_1_line_rows_to_sqlite.ts",
      text: "JSON.stringify(row.data ?? {})",
      by: '"{}"',
      piece: "expression",
    },
    the_words_the_row_fails_with: "The store:",
  },
  {
    name: "the poll answer drops the new lines",
    broken_version: {
      file: "workbench_program/read_tier_1_or_tier_2_watch_lines_for_page.ts",
      text: `  const new_dev_log_lines = dedupe_watch_line_fragments_after_display_shift(
    whole_lines as Array<WatchLineIdentity & Record<string, unknown>>,
    known,
  ).sort((a, b) => Number(a.display_line_number ?? 0) - Number(b.display_line_number ?? 0)) as WatchLineRowForPage[];`,
      by: "  const new_dev_log_lines: WatchLineRowForPage[] = [];",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The poll answer:",
  },
  {
    name: "the page's state keeps no map",
    broken_version: {
      file: "whiteboard/apply_poll_tick_json_to_screen.ts",
      text: "last_run_map = tick.run_map_layout_slice;",
      by: "last_run_map = null;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The page's state:",
  },
  {
    name: "the box draws no ending",
    broken_version: {
      file: "whiteboard/paint_run_map_from_layout_payload.ts",
      text: "moments += ending_html(box.ending);",
      by: "void box.ending;",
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
