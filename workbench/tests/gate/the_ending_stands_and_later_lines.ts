import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * S4 and S8 (low_level_spec.md :1424, :1428) of piece 10.7, Group X: the ending stands, and the
 * lines after it are counted.
 *
 * The law these rows read:
 * - RS10 (:438): "The run store accepts one `run ended` for each run. The first one stored
 *   stands. A second one is answered "already ended", with the stored outcome, and changes
 *   nothing. After it, later lines are answered 200 with `run_closed: true`, are not kept, and
 *   are counted."
 * - S4 (:1424): "Send `finished` and `stopped` at the same moment, 50 times | Read the store,
 *   the page and the terminal | Exactly one ending each time; page, terminal and store agree |
 *   Yes | The last one wins".
 * - S8 (:1428): "Deliver 12 lines after the ending | Read stored rows, the count, and the
 *   sender's answer | 0 stored; the count is 12; the sender gets 200 and does not retry | Yes |
 *   They are stored after the ending".
 * - The stop table (:419): "Lines that arrive later | Not kept. The page says "stopped · 12
 *   later lines were not kept". The program stops recording when it gets `run_closed`. The
 *   product code itself keeps running, because nothing can switch it off."
 * - DL18 (:254): "The first ending stands, and a later one is ignored. ... An attempt already
 *   listed as `finished` stays so, and nothing stored is rewritten."
 *
 * This helper holds the pure parts (the checks over what was read, the joints and the broken
 * versions), so `rows_that_have_a_broken_version.ts` can read them in plain Node. The two specs
 * run them in the Workers pool. Every expected answer here is written from the law, never from
 * what the code prints.
 */

/* ---------- S4: the ending stands ---------- */

/** The law's 50 times (S4). */
export const HOW_MANY_TIMES_THE_TWO_ENDINGS_RACE = 50;

/**
 * How many rounds are sent at once. Each round is one run of its own, and the stop route waits
 * one second before it writes its ending (:406); rounds at once never share a run, so they may
 * overlap, and the 50 races take about ten seconds instead of fifty.
 */
export const HOW_MANY_ROUNDS_OF_THE_RACE_AT_ONCE = 5;

/** What one round of the race left to read: the store, the two answers and the page. */
export type OneRoundOfTwoEndings = {
  round: number;
  recording_key: string;
  /** The outcomes of the stored `run ended` rows, in display order. */
  stored_endings: string[];
  /** The run store's answer to the `finished` ending: whether it said the run was already ended, and the stored outcome it named. */
  finished_answer: { run_closed: boolean; stored_outcome: string | null };
  /** The stop route's answer for `stopped`: whether this press stored it, and the outcome it named. */
  stop_answer: { stopped: boolean; outcome: string | null };
  /** The strip's one state word, as the page draws it (screen §6.1 item 1). */
  strip_state_word: string | null;
};

/**
 * S4's Then, for one round: exactly one ending is stored, and the store, the page (the strip's
 * state word) and the terminal (the stop answer's stored outcome) agree on which one.
 *
 * The two answers must also not BOTH claim their ending was stored: RS10 stores the first one
 * and answers the second "already ended", so two claims mean the second one replaced the first,
 * even when the final store, the page and the stop answer all show the second one.
 */
export function assert_one_ending_stands(round: OneRoundOfTwoEndings): void {
  const at = `round ${round.round} of ${HOW_MANY_TIMES_THE_TWO_ENDINGS_RACE} (${round.recording_key})`;
  if (round.stored_endings.length !== 1) {
    throw new Error(
      `S4: exactly one ending must be stored for each run (RS10: the run store accepts one \`run ended\` for each run); ${at} holds ${JSON.stringify(round.stored_endings)}.`,
    );
  }
  const stored = round.stored_endings[0]!;
  const the_finished_delivery_claims_it_was_stored = round.finished_answer.run_closed !== true;
  const the_stop_claims_it_was_stored = round.stop_answer.stopped === true;
  if (the_finished_delivery_claims_it_was_stored && the_stop_claims_it_was_stored) {
    throw new Error(
      `S4: exactly one of the two answers must claim its ending was stored (RS10: a second ending is answered "already ended", with the stored outcome, and changes nothing); ${at} both claim it: the finished delivery answered ${JSON.stringify(round.finished_answer)} and the stop answered ${JSON.stringify(round.stop_answer)}, while the store holds ${JSON.stringify(stored)}.`,
    );
  }
  if (!the_finished_delivery_claims_it_was_stored && !the_stop_claims_it_was_stored) {
    throw new Error(
      `S4: exactly one of the two answers must claim its ending was stored (RS10: the first one stored stands); ${at} neither claims it: the finished delivery answered ${JSON.stringify(round.finished_answer)} and the stop answered ${JSON.stringify(round.stop_answer)}.`,
    );
  }
  const outcome_the_storing_answer_names = the_finished_delivery_claims_it_was_stored
    ? round.finished_answer.stored_outcome
    : round.stop_answer.outcome;
  if (outcome_the_storing_answer_names !== stored) {
    throw new Error(
      `S4: the answer that stored the ending must name the ending the store holds; ${at} it names ${JSON.stringify(outcome_the_storing_answer_names)} and the store holds ${JSON.stringify(stored)}.`,
    );
  }
  if (round.stop_answer.outcome !== stored) {
    throw new Error(
      `S4: the stop answer's outcome must be the ending the run store holds (the terminal and the store agree); ${at} it says ${JSON.stringify(round.stop_answer.outcome)} and the store holds ${JSON.stringify(stored)}.`,
    );
  }
  if (round.strip_state_word !== stored) {
    throw new Error(
      `S4: the strip's state word must be the ending the run store holds (the page and the store agree); ${at} it says ${JSON.stringify(round.strip_state_word)} and the store holds ${JSON.stringify(stored)}.`,
    );
  }
}

/* ---------- S8: the later lines are counted ---------- */

/** The law's 12 later lines (S8). */
export const HOW_MANY_LATER_LINES = 12;

/**
 * The page's words after the later lines (:419), word for word. The strip shows the state word
 * and then this note; the middle dot and the count are the law's.
 */
export const THE_PAGES_WORDS_AFTER_THE_LATER_LINES = "stopped · 12 later lines were not kept";

/** The visible text of one drawn HTML piece: its tags taken out, its spaces made one. */
export function the_visible_text_of(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&middot;/g, "·")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** One key of one stored row: its program and its number, which together identify it (RS6). */
export type StoredRowKey = string;

/** What the run left to read after the 12 lines were delivered. */
export type OneRunWithLaterLines = {
  recording_key: string;
  /** Every stored row before the 12 lines, as (program, number), in display order. */
  stored_before: StoredRowKey[];
  /** The same after them. */
  stored_after: StoredRowKey[];
  /** The 12 lines' own (program, number), in the order they were sent. */
  the_twelve_lines: StoredRowKey[];
  /** How many times the delivery carrying the 12 lines was sent: one when the sender did not retry. */
  times_sent: number;
  /** The dev log service's answer to it. */
  sender_status: number;
  sender_answer: { run_closed: boolean; later_lines_not_kept: number | null };
  /** The lines the push says it accepted and gave up, as their numbers. */
  accepted_line_numbers: number[];
  given_up_line_numbers: number[];
  /** The visible text of the drawn strip after the 12 lines. */
  strip_text: string;
};

/**
 * S8's Then: 0 of the 12 later lines are stored; the sender's answer counts 12 and is 200 with
 * `run_closed: true`; the sender does not retry; the page says exactly
 * `stopped · 12 later lines were not kept`.
 */
export function assert_later_lines_were_not_kept(run: OneRunWithLaterLines): void {
  const mine = new Set(run.the_twelve_lines);
  const stored_of_mine = run.stored_after.filter((key) => mine.has(key));
  if (stored_of_mine.length !== 0) {
    throw new Error(
      `S8: 0 of the 12 later lines may be stored after the ending (RS10: after the first ending, later lines are not kept); ${stored_of_mine.length} of them are stored: ${JSON.stringify(stored_of_mine)}.`,
    );
  }
  if (run.stored_after.join("|") !== run.stored_before.join("|")) {
    throw new Error(
      `S8: 0 of the 12 later lines may be stored after the ending (RS10); nothing new may be stored, but the run held ${JSON.stringify(run.stored_before)} and now holds ${JSON.stringify(run.stored_after)}.`,
    );
  }
  if (run.sender_answer.later_lines_not_kept !== 12) {
    throw new Error(
      `S8: the sender's answer counts the later lines that were not kept, and the count is 12 (RS10: they are counted); it counts ${JSON.stringify(run.sender_answer.later_lines_not_kept)}.`,
    );
  }
  if (run.sender_status !== 200 || run.sender_answer.run_closed !== true) {
    throw new Error(
      `S8: the sender's answer is 200 with \`run_closed: true\` (RS10: later lines are answered 200 with run_closed: true); it was ${run.sender_status} with ${JSON.stringify(run.sender_answer)}.`,
    );
  }
  if (
    run.times_sent !== 1 ||
    run.given_up_line_numbers.length > 0 ||
    run.accepted_line_numbers.length !== HOW_MANY_LATER_LINES
  ) {
    throw new Error(
      `S8: the sender does not retry a delivery the service accepted (S8: "the sender gets 200 and does not retry"); the delivery of the 12 lines was sent ${run.times_sent} time(s), accepted ${JSON.stringify(run.accepted_line_numbers)}, gave up ${JSON.stringify(run.given_up_line_numbers)}.`,
    );
  }
  if (!run.strip_text.includes(THE_PAGES_WORDS_AFTER_THE_LATER_LINES)) {
    throw new Error(
      `S8: the page says exactly ${JSON.stringify(THE_PAGES_WORDS_AFTER_THE_LATER_LINES)} (:419); the drawn strip says ${JSON.stringify(run.strip_text)}.`,
    );
  }
}

/* ---------- joints and broken versions, for the gate's broken-version runner ---------- */

/** S4's checks in order: a broken version after today's first red proves nothing. */
export const joints_of_the_ending_stands_row_in_order = [
  "S4: exactly one ending",
  "S4: exactly one of the two answers",
  "S4: the answer that stored the ending",
  "S4: the stop answer's outcome",
  "S4: the strip's state word",
];

/**
 * S4's broken version (:1424): "The last one wins". The run store's existing gate fault
 * `keep_the_second_ending` (append_tier_1_line_rows_to_sqlite.ts) is switched on for the whole
 * run: a second ending replaces the first in the store.
 */
export const broken_versions_of_the_ending_stands_row: BrokenVersionOfThisRow[] = [
  {
    name: "the last one wins: the second ending replaces the first (the run store's gate fault keep_the_second_ending)",
    broken_version: {
      file: "run_store/append_tier_1_line_rows_to_sqlite.ts",
      text: 'run_store_ending_fault_for_one_gate_row === "keep_the_second_ending"',
      by: "true",
      piece: "expression",
    },
    the_words_the_row_fails_with: "S4: exactly one of the two answers",
  },
];

/** S8's checks in order: a broken version after today's first red proves nothing. */
export const joints_of_the_later_lines_row_in_order = [
  "S8: 0 of the 12 later lines",
  "S8: the sender's answer counts",
  "S8: the sender's answer is 200",
  "S8: the sender does not retry",
  "S8: the page says",
];

/**
 * S8's broken version (:1428): "They are stored after the ending". The run store stops returning
 * after it has answered a delivery that came after the ending, so those lines fall through to
 * the storing path.
 */
export const broken_versions_of_the_later_lines_row: BrokenVersionOfThisRow[] = [
  {
    name: "the later lines are stored after the ending",
    broken_version: {
      file: "run_store/append_tier_1_line_rows_to_sqlite.ts",
      text: `      later_lines_not_kept = delivery.lines.length;
      return;`,
      by: "      later_lines_not_kept = delivery.lines.length;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "S8: 0 of the 12 later lines",
  },
];
