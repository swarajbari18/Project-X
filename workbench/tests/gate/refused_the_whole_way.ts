import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";
import { words_of_the_pages_html } from "./a_page_stand_in_for_the_map_painters";

/**
 * 10.5-refused-the-whole-way (implementation_pieces.md:991): one watched call answers with a
 * refusal. The refusal kind is followed through the refused mark, the copy, the delivery, the
 * store, the poll answer and the page's state to the words of the drawn card and the drawn box,
 * every step made by the product.
 *
 * DL12 (:263): "`refused` is a mark on the line of an answer shaped
 * `{ ok: false, outcome: "refused", reason_kind }`." The answer is the outside call's: an
 * unwatched storage call refuses, and the watched save passes its answer on. Screen §7 point 2
 * (:1786): "A call that refused on purpose shows the word \"refused\" and the rule it refused
 * by." The card is read from the HTML its own painter writes.
 */

/** The reason kind the sample's refusal carries. */
export const THE_REFUSAL_REASON = "built_on_old_version";

export type TraceOfOneRefusal = {
  /** The refused mark on the answer line, as the delivery carries it. */
  the_refused_mark: unknown;
  /** The reason kind the mark holds. */
  the_refusal_kind: unknown;
  /** The line's copied answer: the copy must hold the reason kind too. */
  the_answer_as_copied: string;
  /** Whether a delivery reached the service carrying the answer line at all. */
  the_delivery_holds_the_line: boolean;
  /** The refused mark on the line the run store kept. */
  the_store_refused: unknown;
  /** The refused mark on the line the poll answer carries. */
  the_poll_refused: unknown;
  /** Whether the map the page kept shows the call as refused. */
  the_page_box_whether_refused: boolean;
  /** The words of the refusal line the page's box painter draws, read by its own label. */
  the_box_refused_line: string;
  /** The words of the refusal block the page's card painter draws, read by its own heading. */
  the_card_refused_block: string;
};

function must_hold_the_reason_kind(where: string, value: unknown): void {
  if (String(value ?? "") !== THE_REFUSAL_REASON) {
    throw new Error(
      `${where}: the mark must hold the refusal's reason kind ${JSON.stringify(THE_REFUSAL_REASON)}; got ${JSON.stringify(value ?? null)}.`,
    );
  }
}

/**
 * The words of the refusal line of a drawn box. The box is searched for the refusal line by its
 * own label, `<dt>refused</dt>`, not by the reason kind alone: the came-out line draws the
 * answer's text, which holds the same reason kind, so a plain search could not tell the two
 * apart and would pass with no refusal line drawn at all.
 */
export function refused_line_words_of_the_box_html(box_html: string): string {
  const match = /<dt>refused<\/dt><dd[^>]*>([\s\S]*?)<\/dd>/.exec(box_html);
  return match ? words_of_the_pages_html(match[1]!).trim() : "";
}

/** The words of the refusal block of a drawn card, read by its own heading, for the same reason. */
export function refused_block_words_of_the_card_html(card_html: string): string {
  const match = /<p class="mini-heading">refused<\/p>([\s\S]*?)<\/div>/.exec(card_html);
  return match ? words_of_the_pages_html(match[1]!).trim() : "";
}

export function assert_the_one_refusal_went_the_whole_way(trace: TraceOfOneRefusal): void {
  if (trace.the_refused_mark === undefined || trace.the_refused_mark === null) {
    throw new Error(
      `The refused mark: the answer line must carry it; got ${JSON.stringify(trace.the_refused_mark ?? null)}.`,
    );
  }
  must_hold_the_reason_kind("The refusal kind", trace.the_refusal_kind);
  if (!trace.the_answer_as_copied.includes(THE_REFUSAL_REASON)) {
    throw new Error(
      `The copy: the line's copied answer must hold the reason kind; got ${JSON.stringify(trace.the_answer_as_copied.slice(0, 160))}.`,
    );
  }
  if (!trace.the_delivery_holds_the_line) {
    throw new Error("The delivery: no delivery reached the service with the answer line.");
  }
  must_hold_the_reason_kind("The store", trace.the_store_refused);
  must_hold_the_reason_kind("The poll answer", trace.the_poll_refused);
  if (!trace.the_page_box_whether_refused) {
    throw new Error("The page's state: the map the page kept must show the call as refused.");
  }
  if (!trace.the_box_refused_line.includes(THE_REFUSAL_REASON)) {
    throw new Error(
      `The box: it must show the word refused and the rule it refused by; got ${JSON.stringify(trace.the_box_refused_line.slice(0, 240))}.`,
    );
  }
  if (!trace.the_card_refused_block.includes(THE_REFUSAL_REASON)) {
    throw new Error(
      `The card: it must show the refusal and the rule it refused by; got ${JSON.stringify(trace.the_card_refused_block.slice(0, 240))}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_refused_row_in_order = [
  "The refused mark:",
  "The refusal kind:",
  "The copy:",
  "The delivery:",
  "The store:",
  "The poll answer:",
  "The page's state:",
  "The box:",
  "The card:",
];

/**
 * The piece's broken versions (:991), one for each joint, each alone. The first two wait for
 * the marks round: the outside call's answer line writes no refused mark yet, so there is no
 * product text for them to switch off. The rest name the joints after it and wait until the
 * row is green.
 */
export const broken_versions_of_the_refused_row: BrokenVersionOfThisRow[] = [
  {
    name: "the refused mark is missing",
    the_words_the_row_fails_with: "The refused mark:",
    waiting_because:
      "the outside call's came-out line does not write a refused mark yet, so there is no product text to switch off",
  },
  {
    name: "the refusal kind is wrong",
    the_words_the_row_fails_with: "The refusal kind:",
    waiting_because:
      "the code that reads the reason kind of an outside call's answer does not exist yet",
  },
  {
    name: "the copy drops the reason kind",
    the_words_the_row_fails_with: "The copy:",
    waiting_because: "the row is red at an earlier joint today, so this fault cannot be told apart from it",
  },
  {
    name: "the delivery drops the lines",
    the_words_the_row_fails_with: "The delivery:",
    waiting_because: "the row is red at an earlier joint today, so this fault cannot be told apart from it",
  },
  {
    name: "the store keeps no data",
    the_words_the_row_fails_with: "The store:",
    waiting_because: "the row is red at an earlier joint today, so this fault cannot be told apart from it",
  },
  {
    name: "the poll answer drops the new lines",
    the_words_the_row_fails_with: "The poll answer:",
    waiting_because: "the row is red at an earlier joint today, so this fault cannot be told apart from it",
  },
  {
    name: "the page's state keeps no map",
    the_words_the_row_fails_with: "The page's state:",
    waiting_because: "the row is red at an earlier joint today, so this fault cannot be told apart from it",
  },
  {
    name: "the box draws no moments",
    the_words_the_row_fails_with: "The box:",
    waiting_because: "the row is red at an earlier joint today, so this fault cannot be told apart from it",
  },
  {
    name: "the card draws no blocks",
    the_words_the_row_fails_with: "The card:",
    waiting_because: "the row is red at an earlier joint today, so this fault cannot be told apart from it",
  },
];
