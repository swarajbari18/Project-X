import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * 10.5-empty-change-entry-refused (implementation_pieces.md:988): a watched save returns
 * `changes_saved` holding one entry with neither `old` nor `new`. The stored mark's
 * `reason_kind` is `change_entry_has_neither_old_nor_new`, and the drawn words are
 * "a saved change had no old or new value".
 *
 * The `saved` mark (:381): "Each entry is `{ table, row, field, old, new }`. ... An entry
 * carrying neither is a fault, and the runtime records it as a refused mark with `reason_kind`
 * `change_entry_has_neither_old_nor_new`, never silently. Its screen words, drawn for the owner
 * like every refused mark's, are \"a saved change had no old or new value\"."
 *
 * The spec runs the watched call in a real tier-1 recording, then reads the line the run store
 * kept and the box the page's own painter draws, never a label the code reports.
 */

/** The reason kind the law gives the empty entry's refused mark. */
export const THE_EMPTY_ENTRY_REASON_KIND = "change_entry_has_neither_old_nor_new";

/** The words the law draws for the owner. */
export const THE_EMPTY_ENTRY_SCREEN_WORDS = "a saved change had no old or new value";

export type TraceOfOneEmptyEntry = {
  /** The reason kind of the refused mark, read from the line the run store kept. */
  the_stored_mark_reason: unknown;
  /** The words of the drawn box, from the page's own box painter. */
  the_drawn_box_words: string;
};

export function assert_an_empty_change_entry_is_refused(trace: TraceOfOneEmptyEntry): void {
  if (String(trace.the_stored_mark_reason ?? "") !== THE_EMPTY_ENTRY_REASON_KIND) {
    throw new Error(
      `The stored mark: an entry with neither old nor new is a fault, recorded as a refused mark with reason_kind ${THE_EMPTY_ENTRY_REASON_KIND}, never silently; got ${JSON.stringify(trace.the_stored_mark_reason ?? null)}.`,
    );
  }
  if (!trace.the_drawn_box_words.includes(THE_EMPTY_ENTRY_SCREEN_WORDS)) {
    throw new Error(
      `The drawn words: the box must draw the fault for the owner as ${JSON.stringify(THE_EMPTY_ENTRY_SCREEN_WORDS)}; got ${JSON.stringify(trace.the_drawn_box_words.slice(0, 240))}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_empty_change_entry_row_in_order = [
  "The stored mark:",
  "The drawn words:",
];

/**
 * The piece's broken version (:988): "the entry is dropped silently". The code that reads
 * `changes_saved` does not exist yet, so the entry waits for the marks round.
 */
export const broken_versions_of_the_empty_change_entry_row: BrokenVersionOfThisRow[] = [
  {
    name: "the entry is dropped silently",
    the_words_the_row_fails_with: "The stored mark:",
    waiting_because:
      "the code that reads changes_saved does not exist yet, so there is no product text to switch",
  },
];
