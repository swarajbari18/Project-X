import type { DevLogPlaceRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * 10.5-card-blocks-of-the-new-kinds: one watched call makes a getter read, a setter write, a
 * field change and a local change (two writes of one variable), all through the runtime's own
 * helpers inside a real tier-1 recording. The card of that call is shown by a real poll, and
 * the row reads the card the page's own painter draws: one block per kind, headed by its
 * `words_for_the_screen`, holding every moment of the kind with its data; one band on each
 * moment's place row's line.
 *
 * Law, low_level_spec.md:
 * - Screen §11.9 (:1837): the card's data is "in blocks side by side under small headings ...
 *   Each block shows the whole of its data, with one key to a line."
 * - Screen §11.11 (:1839): "From piece 10.5 each new kind of piece 10.5 has one block of its
 *   own in the card, headed by its `words_for_the_screen`, and its band reads `◂ changed
 *   <field>` for `field_changed` and `◂ <words_for_the_screen> <name>` for the others, such as
 *   `◂ getter read total`."
 * - Screen §7.5 (:1715): the kinds' words, in the list's order: "object made", "getter read",
 *   "setter wrote", "field changed", "local changed".
 * - Table 1.4 (:348-352): each kind's data: `getter_read` is `on`, `answer`; `setter_write` is
 *   `on`, `given`; `field_changed` is `on`, `old`, `new` or `deleted`; `local_changed` is `old`
 *   (not the first time), `new`, `belongs_to`.
 * - The one text rule (:369): a text is JSON-quoted, a plain object is `{key:value}`.
 * - WB21 (:488): the card highlights lines tied to recorded kinds of table 1.4.
 *
 * Every expected word is the law's, never read from the product: the kinds' words are quoted
 * from :1715, and each copied value's text is written here by the one text rule.
 */

/* ---------- the call, its build and its places ------------------------------- */

/** The build the code record is kept for, and the part every line of it is written under. */
export const THE_BUILD = "build-of-the-card-blocks-row";
export const THE_PART = "Situation Registrar";

/** The one file of the build, relative to the workbench folder. */
export const THE_FILE = "tests/gate/card_blocks_of_the_new_kinds_sample.ts";
export const THE_FUNCTION = "handle_order_watched_request";
export const THE_FIRST_LINE = 100;
export const THE_LAST_LINE = 120;
export const THE_CALL_LINE = 101;

/** One place for the call's own line, and one for each moment, in the order they are made. */
export const THE_CALL_PLACE = 1;
export const THE_GETTER_PLACE = 2;
export const THE_SETTER_PLACE = 3;
export const THE_FIELD_PLACE = 4;
export const THE_LOCAL_PLACE = 5;
export const THE_LOCAL_WRITE_PLACE = 6;

/* ---------- the values the call makes, and their texts by the one text rule - */

/** The getter's receiver and answer: `on` copies `{total:1234}`; `answer` copies `5678`. */
export const THE_GETTER_RECEIVER = { total: 1234 };
export const THE_GETTER_ANSWER = 5678;

/** The setter's receiver and input: `on` copies `{total:99}`; `given` reads `value 789`. */
export const THE_SETTER_RECEIVER = { total: 99 };
export const THE_SETTER_GIVEN: ReadonlyArray<readonly [string, unknown]> = [["value", 789]];

/** The field write: `on` copies the object after the write, `old` is 3141, `new` is 5926. */
export const THE_FIELD_NAME = "count";
export const THE_FIELD_OLD_VALUE = 3141;
export const THE_FIELD_NEW_VALUE = 5926;
/** The object whose own data field is written: its copy after the write is `{count:5926}`. */
export const THE_FIELD_OBJECT_FOR_THE_WRITE = { count: THE_FIELD_OLD_VALUE };

/** The local's two writes: the first has no `old`; the second has `"red"` as its old. */
export const THE_LOCAL_FIRST_VALUE = "red";
export const THE_LOCAL_SECOND_VALUE = "red rose";
/** The declaration both writes are of: the runtime keeps one state per declaration per call. */
export const THE_DECLARATION_KEY = "shown@handle_order_watched_request";

/* ---------- the kinds of this row, and what their blocks must hold ---------- */

/**
 * The four kinds the call made, in the order the moments were made, with the law's words and
 * the block's data texts. The local changed twice: both moments are lines of the ONE local
 * block (:1839 "one block of its own", not one for each moment).
 */
export const THE_KINDS_OF_THIS_ROW: ReadonlyArray<{
  moment: string;
  words_for_the_screen: string;
  /** The place row's `name`: the field, or the variable, or the getter's name (:351-352). */
  name: string;
  moments: ReadonlyArray<{ place_line: number; data_texts: readonly string[] }>;
}> = [
  {
    moment: "getter_read",
    words_for_the_screen: "getter read",
    name: "total",
    moments: [{ place_line: 103, data_texts: ["{total:1234}", "5678"] }],
  },
  {
    moment: "setter_write",
    words_for_the_screen: "setter wrote",
    name: "total",
    moments: [{ place_line: 104, data_texts: ["{total:99}", "value 789"] }],
  },
  {
    moment: "field_changed",
    words_for_the_screen: "field changed",
    name: THE_FIELD_NAME,
    moments: [{ place_line: 105, data_texts: ["{count:5926}", "3141"] }],
  },
  {
    moment: "local_changed",
    words_for_the_screen: "local changed",
    name: "shown",
    moments: [
      { place_line: 106, data_texts: ['"red"'] },
      { place_line: 107, data_texts: ['"red"', '"red rose"'] },
    ],
  },
];

/** The words of the band each kind gets (:1839): `◂ changed <field>` for a field change, else the kind's words and the name. */
export function expected_band_words_of(kind: (typeof THE_KINDS_OF_THIS_ROW)[number]): string {
  return kind.moment === "field_changed"
    ? `◂ changed ${kind.name}`
    : `◂ ${kind.words_for_the_screen} ${kind.name}`;
}

/* ---------- the build's place table and stored code ------------------------- */

/** The stored code of the lines the bands sit on: one marker for each moment's place line. */
export const THE_CODE_LINES_OF_THIS_ROW: Readonly<Record<number, string>> = {
  103: "const total_read = order.total;",
  104: "order.total = 789;",
  105: "order.count = 5926;",
  106: 'let shown = "red";',
  107: 'shown = "red rose";',
};

function a_place(place_number: number, line: number, name: string, kind_word: string): DevLogPlaceRow {
  return {
    place_number,
    file: THE_FILE,
    line,
    function_name: THE_FUNCTION,
    class_name: "",
    name,
    kind_word,
    source_text_of_the_test: "",
    written_types: "",
    written_inside: "",
    asks_an_ai_model: false,
  };
}

/** The place table of this row's build: the call's line, then one place for each moment. */
export function THE_PLACES_OF_THIS_ROWS_BUILD(): DevLogPlaceRow[] {
  const places: DevLogPlaceRow[] = [
    a_place(THE_CALL_PLACE, THE_CALL_LINE, THE_FUNCTION, "function_went_in"),
  ];
  for (const kind of THE_KINDS_OF_THIS_ROW) {
    for (const moment of kind.moments) {
      places.push(a_place(places.length + 1, moment.place_line, kind.name, kind.moment));
    }
  }
  return places;
}

/** The file the build stored, with this row's markers on the lines the bands sit on. */
export function the_stored_file_text(): string {
  const lines = Array.from(
    { length: 140 },
    (_, index) => `export const line_${index + 1} = "the text of line ${index + 1}";`,
  );
  for (const [line_number, text] of Object.entries(THE_CODE_LINES_OF_THIS_ROW)) {
    lines[Number(line_number) - 1] = text;
  }
  return lines.join("\n") + "\n";
}

/* ---------- reading the drawn card ----------------------------------------- */

export type TraceOfTheCardBlocksAndBands = {
  /** The HTML of the pinned card, from the page's own card painter. */
  card_html: string;
};

/** The page's HTML as the person reads it: the escaped letters back. */
function unescape_the_pages_html(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function blocks_of_the_card_html(html: string): Array<{ heading: string; text: string }> {
  const blocks: Array<{ heading: string; text: string }> = [];
  const block_pattern =
    /<div class="card-block[^"]*"><p class="mini-heading">([\s\S]*?)<\/p><pre>([\s\S]*?)<\/pre><\/div>/g;
  for (const match of html.matchAll(block_pattern)) {
    blocks.push({
      heading: unescape_the_pages_html(match[1] ?? ""),
      text: unescape_the_pages_html(match[2] ?? ""),
    });
  }
  return blocks;
}

function code_lines_of_the_card_html(
  html: string,
): Array<{ line_number: number; text: string; band_words: string }> {
  const lines: Array<{ line_number: number; text: string; band_words: string }> = [];
  const line_pattern = /<span class="code-line[^"]*"><i>(\d+)<\/i>([\s\S]*?)<\/span>/g;
  for (const match of html.matchAll(line_pattern)) {
    const inner = match[2] ?? "";
    const band = /<b class="code-band-words">([\s\S]*?)<\/b>/.exec(inner);
    lines.push({
      line_number: Number(match[1]),
      text: unescape_the_pages_html(
        inner.replace(/<b class="code-band-words">[\s\S]*?<\/b>/, ""),
      ).trim(),
      band_words: band ? unescape_the_pages_html(band[1] ?? "") : "",
    });
  }
  return lines;
}

/* ---------- the row's checks ------------------------------------------------ */

/**
 * Every check of the row, in order. Each kind draws one block and one band; a kind drawn only
 * in the card, or only in the bands, is a failure of the last check.
 */
export function assert_the_card_blocks_and_bands_of_the_new_kinds(
  trace: TraceOfTheCardBlocksAndBands,
): void {
  const blocks = blocks_of_the_card_html(trace.card_html);
  const code_lines = code_lines_of_the_card_html(trace.card_html);
  for (const kind of THE_KINDS_OF_THIS_ROW) {
    const named_blocks = blocks.filter((block) => block.heading === kind.words_for_the_screen);
    if (named_blocks.length !== 1) {
      throw new Error(
        `The ${kind.words_for_the_screen} block: the card must have exactly one block headed ${JSON.stringify(kind.words_for_the_screen)}, one for the kind and not one for each moment (:1839); it has ${named_blocks.length}, and its headings are ${JSON.stringify(blocks.map((block) => block.heading))}.`,
      );
    }
    const block = named_blocks[0]!;
    for (const moment of kind.moments) {
      for (const expected of moment.data_texts) {
        if (!block.text.includes(expected)) {
          throw new Error(
            `The ${kind.words_for_the_screen} block data: the block must show the whole of its data, so it must hold ${JSON.stringify(expected)} (:1837, table 1.4), written by the one text rule (:369); its text is ${JSON.stringify(block.text.slice(0, 240))}.`,
          );
        }
      }
    }
    for (const moment of kind.moments) {
      const band_at_the_line = code_lines.find((line) => line.line_number === moment.place_line);
      if (!band_at_the_line || !band_at_the_line.band_words) {
        throw new Error(
          `The ${kind.words_for_the_screen} band: one band must sit on the moment's place row's line ${moment.place_line} (:1839); the card's bands are on ${JSON.stringify(code_lines.filter((line) => line.band_words).map((line) => line.line_number))}.`,
        );
      }
      const stored_line = THE_CODE_LINES_OF_THIS_ROW[moment.place_line] ?? "";
      if (band_at_the_line.text !== stored_line) {
        throw new Error(
          `The ${kind.words_for_the_screen} band: the band at line ${moment.place_line} must sit on the stored line ${JSON.stringify(stored_line)}; the card draws ${JSON.stringify(band_at_the_line.text)} there.`,
        );
      }
      const expected_words = expected_band_words_of(kind);
      if (band_at_the_line.band_words !== expected_words) {
        throw new Error(
          `The ${kind.words_for_the_screen} band words: the band must read ${JSON.stringify(expected_words)} (:1839); it reads ${JSON.stringify(band_at_the_line.band_words)}.`,
        );
      }
    }
  }
  const kinds_drawn_in_the_card = new Set(
    THE_KINDS_OF_THIS_ROW.filter((kind) =>
      blocks.some((block) => block.heading === kind.words_for_the_screen),
    ).map((kind) => kind.moment),
  );
  const kinds_drawn_in_the_bands = new Set(
    THE_KINDS_OF_THIS_ROW.filter((kind) =>
      code_lines.some((line) => line.band_words === expected_band_words_of(kind)),
    ).map((kind) => kind.moment),
  );
  for (const kind of THE_KINDS_OF_THIS_ROW) {
    const in_the_card = kinds_drawn_in_the_card.has(kind.moment);
    const in_the_bands = kinds_drawn_in_the_bands.has(kind.moment);
    if (in_the_card !== in_the_bands) {
      throw new Error(
        `The kinds drawn in the card and in its bands: ${kind.moment} is drawn ${in_the_card ? "in the card only, with no band" : "in the bands only, with no block"}; a kind drawn in one must be drawn in the other (:1839).`,
      );
    }
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_card_blocks_row_in_order = [
  "The getter read block:",
  "The getter read block data:",
  "The getter read band:",
  "The getter read band words:",
  "The setter wrote block:",
  "The setter wrote block data:",
  "The setter wrote band:",
  "The setter wrote band words:",
  "The field changed block:",
  "The field changed block data:",
  "The field changed band:",
  "The field changed band words:",
  "The local changed block:",
  "The local changed block data:",
  "The local changed band:",
  "The local changed band words:",
  "The kinds drawn in the card and in its bands:",
];

/* ---------- the broken versions, each alone -------------------------------- */

/**
 * One broken version for each joint of the row, made in memory (GT3): no fault switch is added
 * to the product for them (the piece forbids it). The card block and band code of the new
 * kinds is the code these break: the moments reaching the card, the data they carry, the
 * bands' return, and the bands' words.
 */
export const broken_versions_of_the_card_blocks_row: BrokenVersionOfThisRow[] = [
  {
    name: "the moments never reach the card, so its blocks are dropped",
    broken_version: {
      file: "workbench_program/build_call_tree_layout_from_dev_log_lines.ts",
      text: '    if (kind_entry && kind_entry.what_it_does_to_a_call === "neither") {',
      by: "    if (false) {",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The getter read block:",
  },
  {
    name: "the moment's data is dropped from its block",
    broken_version: {
      file: "workbench_program/build_call_tree_layout_from_dev_log_lines.ts",
      text: "lines_of_data_for_a_card(one.data)",
      by: '""',
      piece: "expression",
    },
    the_words_the_row_fails_with: "The getter read block data:",
  },
  {
    name: "the card's bands are never returned",
    broken_version: {
      file: "workbench_program/build_call_tree_layout_from_dev_log_lines.ts",
      text: "  return [...by_line.entries()]",
      by: "  return []",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The getter read band:",
  },
  {
    name: "every band's words are replaced by one wrong word",
    broken_version: {
      file: "workbench_program/build_call_tree_layout_from_dev_log_lines.ts",
      text: "    by_line.set(line, [...(by_line.get(line) ?? []), words]);",
      by: '    by_line.set(line, [...(by_line.get(line) ?? []), "◂ wrong"]);',
      piece: "statement",
    },
    the_words_the_row_fails_with: "The getter read band words:",
  },
];
