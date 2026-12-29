import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * 10.5-drawn-change-line (implementation_pieces.md:989): a watched save changes one row's
 * `price` from 10 to 12, and the box of that call is drawn. The drawn box line for the change
 * reads `price: 10 → 12`: the field, the old value, an arrow and the new value.
 *
 * Law lines:
 * - Screen §7 point 5 (:1713): "changed": what the call saved, written as the field, what it
 *   was, an arrow, and what it became, such as `businesses_loaded: [] → ["bloom","bob"]`. This
 *   line is present only when the call saved a change.
 * - Screen §7 point 6 (:1717): "In a box, each moment takes one line. Data too long for the
 *   line is cut at its end with "…". The whole of it is in the card of part 11."
 * - The `saved` mark (:381): "Each entry is `{ table, row, field, old, new }` ... `old` is
 *   absent for a new row, `new` is absent for a deleted row, and both are present for a
 *   change."
 *
 * The box is read as the page paints it, from the HTML of its own box painter, never from a
 * label the code reports.
 */

/** The one change this row's watched save wrote. */
export const THE_FIELD = "price";
export const THE_OLD_VALUE = 10;
export const THE_NEW_VALUE = 12;

/** The line screen §7.5 says the box draws for that change. */
export function the_expected_box_line(): string {
  return `${THE_FIELD}: ${THE_OLD_VALUE} → ${THE_NEW_VALUE}`;
}

export type TraceOfOneDrawnChange = {
  /** The saved entry the run store kept, as the mark holds it. */
  the_stored_entry: Record<string, unknown> | undefined;
  /** The words of the box's own `changed` line, from the page's box painter. */
  the_box_changed_line: string;
};

/**
 * The words of the box's `changed` line, read by its own label `<dt>changed</dt>`: the box
 * also draws its went-in and came-out lines, and the came-out line holds the change record
 * too, so a plain search of the whole box could not tell the lines apart.
 */
export function changed_line_words_of_the_box_html(box_html: string): string {
  const match = /<dt>changed<\/dt><dd[^>]*>([\s\S]*?)<\/dd>/.exec(box_html);
  if (!match) {
    return "";
  }
  return match[1]!
    .replace(/<[^>]*>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

export function assert_the_change_is_drawn_with_both_values(trace: TraceOfOneDrawnChange): void {
  const entry = trace.the_stored_entry;
  if (!entry) {
    throw new Error(
      "The saved mark: the watched save wrote one row, so its came-out line must carry a saved entry; the run store kept none.",
    );
  }
  if (String(entry.field ?? "") !== THE_FIELD) {
    throw new Error(
      `The saved mark: the entry must name the field ${JSON.stringify(THE_FIELD)}; it names ${JSON.stringify(entry.field ?? null)}.`,
    );
  }
  if (String(entry.old ?? "") !== String(THE_OLD_VALUE)) {
    throw new Error(
      `The saved mark: the entry's old must be ${THE_OLD_VALUE}, the value before the save; got ${JSON.stringify(entry.old ?? null)}.`,
    );
  }
  if (String(entry.new ?? "") !== String(THE_NEW_VALUE)) {
    throw new Error(
      `The saved mark: the entry's new must be ${THE_NEW_VALUE}, the value the save wrote; got ${JSON.stringify(entry.new ?? null)}.`,
    );
  }
  const expected = the_expected_box_line();
  const line = trace.the_box_changed_line;
  if (line !== expected) {
    throw new Error(
      `The box line: the drawn line for the change must read ${JSON.stringify(expected)} - the field, the old value, an arrow and the new value (screen §7.5, :1713); got ${JSON.stringify(line)}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_drawn_change_row_in_order = ["The saved mark:", "The box line:"];

/**
 * The piece's broken version (:989): "the box line shows only the new value (the old-value copy
 * is switched off in the product)". The box painter's old-value copy is switched off, so the
 * line reads `price: → 12`.
 */
export const broken_versions_of_the_drawn_change_row: BrokenVersionOfThisRow[] = [
  {
    name: "the box line shows only the new value",
    broken_version: {
      file: "workbench_program/build_call_tree_layout_from_dev_log_lines.ts",
      text: "  const before = entry.old === undefined ? \"\" : `${text_of_a_data_value(entry.old)} `;",
      by: "  const before = \"\";",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The box line:",
  },
];
