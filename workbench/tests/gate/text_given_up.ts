import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * 10.2-text-given-up: the service refuses twice the delivery that carries a text, and the page
 * says what it knows. Three cases, and one broken version for each fault the law names.
 *
 * The law lines this row reads:
 * - Stored values: "When a line is in the store and its text is not, the text was given up;
 *   this holds in a live run too." and "When the answer has come and holds no whole text, they
 *   say exactly: `This text was not saved.`"
 * - Stored values: "Until an answer to that question has come, the box and the card show `…`."
 * - Stored values: "a text in several pieces is in the store only when all its pieces are
 *   there: every piece from 0 to `pieces − 1`."
 * - DL36: "A line that holds a stored value's mark is sent only after every delivery that
 *   carries that value's text is settled: stored, or given up after its second try."
 * - DL39: "A delivery that is given up never stops the deliveries after it (T9)."
 */

export const THE_NOT_SAVED_WORDS = "This text was not saved.";

export function assert_the_line_that_points_to_the_text_is_stored(lines: readonly string[]): void {
  if (!lines.some((text) => text.includes("$stored_value"))) {
    throw new Error(
      `The line that points to the text must be stored; the stored lines are ${JSON.stringify(lines.map((text) => text.slice(0, 80)))}.`,
    );
  }
}

export function assert_the_later_lines_are_stored(lines: readonly string[], later_call_name: string): void {
  if (!lines.some((text) => text.includes(later_call_name))) {
    throw new Error(
      `The later lines must be stored after a delivery was given up; ${JSON.stringify(later_call_name)} is missing from ${JSON.stringify(lines.map((text) => text.slice(0, 80)))}.`,
    );
  }
}

export function assert_the_box_and_card_say_the_text_was_not_saved(drawn: {
  box: string;
  card: string;
}): void {
  for (const [where, html] of [
    ["box", drawn.box],
    ["card", drawn.card],
  ] as const) {
    if (!html.includes(THE_NOT_SAVED_WORDS)) {
      throw new Error(
        `The box and card say ${JSON.stringify(THE_NOT_SAVED_WORDS)} when the answer holds no whole text; the drawn ${where} is ${JSON.stringify(html.slice(0, 200))}.`,
      );
    }
    if (html.includes("$stored_value")) {
      throw new Error(
        `The mark itself is never drawn; the drawn ${where} shows ${JSON.stringify(html.slice(0, 200))}.`,
      );
    }
  }
}

export function assert_the_page_waits_with_waiting_words(drawn: { box: string; card: string }): void {
  for (const [where, html] of [
    ["box", drawn.box],
    ["card", drawn.card],
  ] as const) {
    if (!html.includes("…") || html.includes("$stored_value")) {
      throw new Error(
        `Until the answer that carries the text has come, the ${where} shows …; it shows ${JSON.stringify(html.slice(0, 200))}.`,
      );
    }
  }
}

export function assert_the_page_then_shows_the_text(drawn: { box: string; card: string }, the_text: string): void {
  if (!drawn.card.includes(the_text)) {
    throw new Error(
      `After the answer comes, the card shows the text; it shows ${JSON.stringify(drawn.card.slice(0, 200))}.`,
    );
  }
  if (!drawn.box.includes(the_text.slice(0, 40))) {
    throw new Error(
      `After the answer comes, the box shows the start of the text; it shows ${JSON.stringify(drawn.box.slice(0, 200))}.`,
    );
  }
}

export function assert_a_text_with_one_piece_missing_is_not_shown_as_whole(held: string | undefined, the_first_piece: string): void {
  if (held !== undefined && held === the_first_piece) {
    throw new Error(
      `A text with a piece missing is not whole, so it is not shown: the page joined ${JSON.stringify(held.slice(0, 80))}.`,
    );
  }
}

export const broken_versions_of_the_text_given_up_row: BrokenVersionOfThisRow[] = [
  {
    // The line that holds the mark travels with the text, so stopping at the given-up delivery
    // loses it first; the later lines are lost too, and the first missing thing is the line.
    name: "the push stops at the delivery that was given up",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service.ts",
      text: "lines_that_were_given_up.push(...delivery.lines);",
      by: 'throw new Error("the push stopped at a given-up delivery");',
      piece: "statement",
    },
    the_words_the_row_fails_with: "The line that points",
  },
  {
    name: "the page goes on showing …",
    broken_version: {
      file: "whiteboard/paint_run_map_from_layout_payload.ts",
      text: "const held = stored_value_text_held_by_the_page(program, value_number);",
      by: "const held = undefined;",
      piece: "statement",
    },
    // The waiting check still sees "…"; the check after the answer is the one that fails.
    the_words_the_row_fails_with: "After the answer comes",
  },
  {
    name: "a text with a piece missing is shown as if it were whole",
    broken_version: {
      file: "whiteboard/hold_open_tabs_and_poll_cursor_state.ts",
      text: `  if (!whether_every_piece_of_this_value_is_held(program, value_number)) {
    return undefined;
  }`,
      by: "",
      piece: "statement",
    },
    the_words_the_row_fails_with: "A text with a piece missing",
  },
];
