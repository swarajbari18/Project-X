import {
  build_map_paint_contents_for_the_run_page,
  read_last_run_slices,
} from "../../whiteboard/apply_poll_tick_json_to_screen";
import { box_face_html_for_a_machine_check } from "../../whiteboard/paint_run_map_from_layout_payload";
import {
  card_html_the_page_paints_for_every_box,
  words_of_the_pages_html,
} from "./a_page_stand_in_for_the_map_painters";
import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * 10.2-long-value-on-the-page: the drawn box and card of a call given a text over 200
 * characters, read as the HTML the page's own box painter writes and the card's blocks it
 * paints. The card's HTML itself is drawn only inside a pinned card, which needs a parsed
 * browser document; the Vitest stand-in document has no HTML parser, so the card is read from
 * the blocks the card painter renders.
 *
 * The law lines this row reads:
 * - Stored values: "Until an answer to that question has come, the box and the card show `…`."
 *   "The mark itself is never drawn: a mark inside a text is drawn as the text it names, in the
 *   box and in the card."
 * - Stored values: "the page asks for every value whose mark it draws and whose text it does
 *   not hold, wherever its line stands, also at or below the poll cursor N (RS4)."
 * - Stored values: "A value number counts within one program, so a mark always reaches the box
 *   and the card together with its program, and the text is looked up by both."
 * - Stored values: "Only a mark that the copy wrote is a mark: a product text, or an object of
 *   the product, that reads the same is drawn as it is, also inside a long stored text."
 * - Screen §7 point 6 and screen §11 point 9 for the box's cut line and the card's whole data.
 */

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_on_the_page_row_in_order = [
  "Before the answer that carries the text",
  "A mark at or below N is asked for",
  "The mark itself is never drawn",
  "After the answer that carries the text",
  "Each program's value 1",
  "A long text inside another value",
  "A product text and object that read like a mark",
];

/** Each drawn box's own face HTML, from the page's own painter, with its program. */
export function drawn_boxes_with_their_programs(): Array<{ program: string; box_html: string }> {
  const slices = read_last_run_slices();
  if (!slices.strip || !slices.map) {
    return [];
  }
  const contents = build_map_paint_contents_for_the_run_page(slices.strip, slices.map);
  return slices.map.layout.boxes.map((box) => ({
    program: box.program,
    box_html: box_face_html_for_a_machine_check(box, contents, "done"),
  }));
}

/** Each drawn card's own words, from the page's own card painter, with its box's program. */
export function drawn_cards_with_their_programs(): Array<{ program: string; card_words: string }> {
  const program_by_box_id = new Map(
    (read_last_run_slices().map?.layout.boxes ?? []).map((box) => [box.box_id, box.program]),
  );
  return card_html_the_page_paints_for_every_box().map(({ box_id, card_html }) => ({
    program: program_by_box_id.get(box_id) ?? "",
    card_words: words_of_the_pages_html(card_html),
  }));
}

/** Every drawn box's face HTML, from the page's own painter and the map it kept last. */
export function every_drawn_box_html(): string {
  return drawn_boxes_with_their_programs()
    .map((one) => one.box_html)
    .join("\n");
}

/**
 * The words of every card the page draws last, read from the HTML its own card painter writes
 * (the pinned card of each box), never from the layout's blocks.
 */
export function every_drawn_card_words(): string {
  return drawn_cards_with_their_programs()
    .map((one) => one.card_words)
    .join("\n");
}

export function assert_before_the_answer_the_box_and_card_show_only_waiting(drawn: {
  box: string;
  card: string;
}): void {
  for (const [where, html] of [
    ["box", drawn.box],
    ["card", drawn.card],
  ] as const) {
    if (html.includes("$stored_value")) {
      throw new Error(
        `Before the answer that carries the text: the drawn ${where} shows the mark, not …; got ${JSON.stringify(html.slice(0, 200))}.`,
      );
    }
    if (!html.includes("…")) {
      throw new Error(
        `Before the answer that carries the text: the drawn ${where} must show …; got ${JSON.stringify(html.slice(0, 200))}.`,
      );
    }
  }
}

export function assert_the_mark_itself_is_never_drawn(): void {
  const box = every_drawn_box_html();
  const card = every_drawn_card_words();
  for (const [where, html] of [
    ["box", box],
    ["card", card],
  ] as const) {
    if (html.includes("$stored_value")) {
      throw new Error(
        `The mark itself is never drawn: the drawn ${where} shows ${JSON.stringify(html.slice(0, 200))}.`,
      );
    }
  }
}

export function assert_after_the_answer_the_box_and_card_show(the_text: string): void {
  const box = every_drawn_box_html();
  const card = every_drawn_card_words();
  if (!card.includes(the_text)) {
    throw new Error(
      `After the answer that carries the text: the drawn card must show the whole text; got ${JSON.stringify(card.slice(0, 200))}.`,
    );
  }
  const start = the_text.slice(0, 40);
  if (!box.includes(start)) {
    throw new Error(
      `After the answer that carries the text: the drawn box must show the start of the text; got ${JSON.stringify(box.slice(0, 200))}.`,
    );
  }
}

/**
 * Each program's own text in its own box and card, and never the other program's: a product
 * that swaps the two texts fails. The box shows the start of a long text; the card shows all of it.
 */
export function assert_each_programs_value_shows_its_own_text(
  cases: ReadonlyArray<{ program: string; text: string; text_of_the_other_program: string }>,
): void {
  const boxes = drawn_boxes_with_their_programs();
  const cards = drawn_cards_with_their_programs();
  for (const { program, text, text_of_the_other_program } of cases) {
    const own_box = boxes
      .filter((one) => one.program === program)
      .map((one) => one.box_html)
      .join("\n");
    const own_card = cards
      .filter((one) => one.program === program)
      .map((one) => one.card_words)
      .join("\n");
    const start = text.slice(0, 40);
    const start_of_the_other = text_of_the_other_program.slice(0, 40);
    if (!own_box.includes(start) || !own_card.includes(text)) {
      throw new Error(
        `Each program's value 1 must show its own text: ${JSON.stringify(start)} is missing from program ${JSON.stringify(program)}'s own box or card; its card is ${JSON.stringify(own_card.slice(0, 240))}.`,
      );
    }
    if (own_box.includes(start_of_the_other) || own_card.includes(text_of_the_other_program)) {
      throw new Error(
        `Each program's value 1 must show its own text: program ${JSON.stringify(program)}'s own box or card shows the other program's ${JSON.stringify(start_of_the_other)}.`,
      );
    }
  }
}

export function assert_a_long_text_inside_another_value_is_shown_in_its_place(
  the_whole_long_text: string,
): void {
  const card = every_drawn_card_words();
  if (!card.includes(the_whole_long_text)) {
    throw new Error(
      `A long text inside another value must be shown in its place: the whole text is missing; the card is ${JSON.stringify(card.slice(0, 240))}.`,
    );
  }
}

export function assert_a_product_text_and_object_that_read_like_a_mark_are_drawn_as_they_are(
  the_copied_text: string,
  the_copied_object: string,
): void {
  const card = every_drawn_card_words();
  for (const [what, copied] of [
    ["text", the_copied_text],
    ["object", the_copied_object],
  ] as const) {
    if (!card.includes(copied)) {
      throw new Error(
        `A product text and object that read like a mark: the product ${what} ${JSON.stringify(copied)} is missing from ${JSON.stringify(card.slice(0, 240))}.`,
      );
    }
  }
}

export const broken_versions_of_the_on_the_page_row: BrokenVersionOfThisRow[] = [
  {
    name: "the mark is drawn as it came",
    broken_version: {
      file: "whiteboard/paint_run_map_from_layout_payload.ts",
      text: "escape_html(text_with_its_marks_drawn(line.text, box.program))",
      by: "escape_html(line.text)",
      piece: "expression",
    },
    the_words_the_row_fails_with: "Before the answer that carries the text",
  },
  {
    name: "the workbench program does not read the top-level list",
    broken_version: {
      file: "workbench_program/assemble_poll_tick_response_for_browser.ts",
      // The drawn tab's own read: the one hand-over that runs for these polls (the page polls
      // one tab, the tab being looked at). The indentation makes it this call site alone.
      text: "          body.value_numbers_the_page_does_not_hold",
      by: "undefined",
      piece: "expression",
    },
    the_words_the_row_fails_with: "After the answer that carries the text",
  },
  {
    name: "only lines after N are searched for marks",
    broken_version: {
      file: "whiteboard/apply_poll_tick_json_to_screen.ts",
      text: "remember_stored_value_marks_the_page_does_not_hold(stored_value_marks_the_page_draws(tick));",
      by: "void stored_value_marks_the_page_draws;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "A mark at or below N is asked for",
  },
  {
    // Case 1 fails first: its text is drawn as … for ever, because the lookup drops its program.
    name: "the text is looked up by number without its program",
    broken_version: {
      file: "whiteboard/paint_run_map_from_layout_payload.ts",
      text: "stored_value_text_held_by_the_page(program, value_number)",
      by: 'stored_value_text_held_by_the_page("", value_number)',
      piece: "expression",
    },
    the_words_the_row_fails_with: "After the answer that carries the text",
  },
];
