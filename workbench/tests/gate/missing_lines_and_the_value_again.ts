/**
 * Machinery shared by the T9 and T10 rows: a real watched run whose dev log service fails
 * chosen deliveries twice, the stored rows read back, the page drawn from one poll, and the
 * gap count the law's words are about.
 *
 * Law, low_level_spec.md:
 *  - DL39 (:279): "A line that could not be delivered is tried once more, then dropped. A
 *    delivery that is given up never stops the deliveries after it (T9). The reader counts the
 *    gaps in each program's numbers and says "N lines of this run were not saved"."
 *  - T9 (:1406): "The service fails twice for delivery 2 of 3 | Read stored rows and the page
 *    words | Deliveries 1 and 3 stored; the page names the exact number missing | Yes | Dropped
 *    silently".
 *  - T10 (:1407): "The delivery that carries value 7 is dropped; a later line uses the same
 *    value | Read the later delivery and the page | Value 7 is sent again and shown | Yes | The
 *    line points to nothing".
 *  - DL36 (:276): "A line holds a full copy of each value as it was at that moment (table 1.3).
 *    Each different value is stored once per program, not once per run. A line that holds a
 *    stored value's mark is sent only after every delivery that carries that value's text is
 *    settled: stored, or given up after its second try. This holds across pushes, not only
 *    inside one. A text in several pieces is in the store only when all its pieces are there."
 *  - table 1.2 (:298): "`number` | 1, 2, 3… for each program, with no gaps among the numbers
 *    made. A saved run can have gaps where a delivery was lost; DL39 counts them".
 *
 * Nothing here is read from what the code prints: the expected number is counted from the
 * stored rows' own numbers, and every expectation is written from the law.
 */
import {
  assemble_poll_tick_response_for_browser,
  type PollTickResponseBody,
} from "../../workbench_program/assemble_poll_tick_response_for_browser";
import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import {
  apply_poll_tick_json_to_screen,
  type PollTickJsonForScreen,
} from "../../whiteboard/apply_poll_tick_json_to_screen";
import {
  create_empty_whiteboard_client_session,
  open_tier_1_attempt_as_run_tab_on_whiteboard_session,
  snapshot_for_poll_request,
} from "../../whiteboard/hold_open_tabs_and_poll_cursor_state";
import {
  create_minimal_whiteboard_document,
  type MinimalDocument,
  type MinimalElement,
} from "../../whiteboard/minimal_dom_for_whiteboard_tests";
import { run_strip_html } from "../../whiteboard/render_run_strip_from_tick_payload";
import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";
import { one_open_tab } from "./poll_boxes_and_trigger";
import type { GateEnvForStoryOnHomeRows } from "./story_on_home_rows";

/** The gate pool's env as these rows use it. */
export type GateEnvForMissingLines = GateEnvForStoryOnHomeRows;

/* ---------------------------------------------------------------------------------------------
 * The dev log service with chosen deliveries failing, and what it received.
 * ------------------------------------------------------------------------------------------- */

/** One request the dev log service received, read from the delivery's own body. */
export type OneAttemptTheServiceSaw = {
  delivery_number: number;
  line_numbers: number[];
  moments: string[];
  value_numbers: number[];
  pieces_of_each_value: Array<{ value_number: number; piece: number; pieces: number; text: string }>;
  whether_accepted: boolean;
};

/**
 * The real dev log service binding, with the deliveries `whether_this_delivery_fails` names
 * failing twice and then passing again. The law's fault is the service failing, so the delivery
 * is answered with a refusal, exactly as a log service that cannot take it would.
 */
export function a_dev_log_service_that_fails_these_deliveries_twice(
  real: { fetch: typeof fetch },
  whether_this_delivery_fails: (delivery: DevLogBatchEnvelope) => boolean,
): { binding: { fetch: typeof fetch }; attempts: OneAttemptTheServiceSaw[] } {
  const attempts: OneAttemptTheServiceSaw[] = [];
  let failures = 0;
  const binding = {
    fetch: (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const request = input instanceof Request ? input : new Request(String(input), init);
      let delivery: DevLogBatchEnvelope | undefined;
      try {
        delivery = (await request.clone().json()) as DevLogBatchEnvelope;
      } catch {
        delivery = undefined;
      }
      if (!delivery || delivery.wire_version !== 2) {
        return real.fetch(request);
      }
      const seen: OneAttemptTheServiceSaw = {
        delivery_number: Number(delivery.delivery_number ?? 0),
        line_numbers: (delivery.lines ?? []).map((line) => Number(line.number)),
        moments: (delivery.lines ?? []).map((line) => String(line.moment)),
        value_numbers: (delivery.values ?? []).map((piece) => Number(piece.value_number)),
        pieces_of_each_value: (delivery.values ?? []).map((piece) => ({
          value_number: Number(piece.value_number),
          piece: Number(piece.piece),
          pieces: Number(piece.pieces),
          text: String(piece.text),
        })),
        whether_accepted: false,
      };
      attempts.push(seen);
      if (failures < 2 && whether_this_delivery_fails(delivery)) {
        failures += 1;
        return new Response("the dev log service failed this delivery on purpose for one gate row", {
          status: 503,
        });
      }
      const answer = await real.fetch(request);
      seen.whether_accepted = answer.ok;
      return answer;
    }) as typeof fetch,
  };
  return { binding: { fetch: binding.fetch }, attempts };
}

/** One delivery the service saw, with all its attempts put together. */
export type OneDeliveryInOrder = {
  line_numbers: number[];
  moments: string[];
  attempts: number;
  whether_accepted: boolean;
};

/**
 * The deliveries that carried lines, in the order the service first saw them. A retry of the
 * same delivery (the same lines, in the same order) is one delivery with two attempts.
 */
export function deliveries_in_order(
  attempts: readonly OneAttemptTheServiceSaw[],
): OneDeliveryInOrder[] {
  const by_key = new Map<string, OneDeliveryInOrder>();
  const ordered: OneDeliveryInOrder[] = [];
  for (const attempt of attempts) {
    if (attempt.line_numbers.length === 0) {
      continue;
    }
    const key = attempt.line_numbers.join(",");
    const known = by_key.get(key);
    if (known) {
      known.attempts += 1;
      known.whether_accepted = known.whether_accepted || attempt.whether_accepted;
    } else {
      const one: OneDeliveryInOrder = {
        line_numbers: [...attempt.line_numbers],
        moments: [...attempt.moments],
        attempts: 1,
        whether_accepted: attempt.whether_accepted,
      };
      by_key.set(key, one);
      ordered.push(one);
    }
  }
  return ordered;
}

/* ---------------------------------------------------------------------------------------------
 * The gaps in the stored numbers, and the law's words for them.
 * ------------------------------------------------------------------------------------------- */

/**
 * The gaps in each program's numbers, counted from the stored rows alone: numbers run 1, 2, 3…
 * with no gaps among the lines made, so for each program the highest number minus how many are
 * stored is how many are missing (a dropped first delivery shows as numbers starting above 1).
 */
export function the_gaps_in_stored_lines(
  lines: ReadonlyArray<Record<string, unknown>>,
): { gaps: number; per_program: string[] } {
  const numbers_by_program = new Map<string, Set<number>>();
  for (const line of lines) {
    const number = Number(line.number);
    if (!Number.isFinite(number)) {
      continue;
    }
    const program = String(line.program ?? "");
    const numbers = numbers_by_program.get(program) ?? new Set<number>();
    numbers.add(number);
    numbers_by_program.set(program, numbers);
  }
  let gaps = 0;
  const per_program: string[] = [];
  for (const [program, numbers] of numbers_by_program) {
    const highest = Math.max(...numbers);
    const missing = highest - numbers.size;
    gaps += missing;
    per_program.push(
      `program ${JSON.stringify(program)}: highest number ${highest}, ${numbers.size} stored, ${missing} missing`,
    );
  }
  return { gaps, per_program };
}

/** DL39's locked words, with the number the gaps give. */
export function the_missing_lines_words(count: number): string {
  return `${count} lines of this run were not saved`;
}

/** Every "N lines of this run were not saved" in some text, with its number. */
export function every_missing_lines_sentence_in(
  text: string,
): Array<{ count: number; sentence: string }> {
  return [...text.matchAll(/(\d+) lines of this run were not saved/g)].map((match) => ({
    count: Number(match[1]),
    sentence: match[0],
  }));
}

/**
 * DL39's words, exactly: the page says "N lines of this run were not saved" with N the gaps in
 * the stored numbers, and no other number in those words.
 */
export function assert_the_page_names_exactly_the_missing_lines(
  page_words: string,
  gaps: number,
): void {
  const expected = the_missing_lines_words(gaps);
  const found = every_missing_lines_sentence_in(page_words);
  if (found.length === 0) {
    throw new Error(
      `The page's words: exactly ${JSON.stringify(expected)} must be on the page; it holds no such sentence.`,
    );
  }
  const numbers_said = [...new Set(found.map((one) => one.count))];
  if (numbers_said.length > 1) {
    throw new Error(
      `The page's words: it must name one number, ${gaps}; it names ${JSON.stringify(numbers_said)} (${JSON.stringify(found.map((one) => one.sentence))}).`,
    );
  }
  if (numbers_said[0] !== gaps) {
    throw new Error(
      `The page's words: it must name the exact number missing, ${gaps}; it says ${JSON.stringify(found[0]!.sentence)}.`,
    );
  }
}

/* ---------------------------------------------------------------------------------------------
 * The page: the run tab opened, one poll drawn, every word it drew.
 * ------------------------------------------------------------------------------------------- */

/** Opens the run tab of one attempt on a fresh page session. */
export function open_the_run_tab_on_the_page(recording_key: string): void {
  create_empty_whiteboard_client_session();
  open_tier_1_attempt_as_run_tab_on_whiteboard_session(recording_key);
}

/** The values the page has drawn a mark for and does not hold yet: what its next poll asks for. */
export function the_value_numbers_the_page_does_not_hold(): Array<{
  program: string;
  value_number: number;
}> {
  return (snapshot_for_poll_request().value_numbers_the_page_does_not_hold ?? []) as Array<{
    program: string;
    value_number: number;
  }>;
}

/** Every word a drawn node holds, its own HTML and its children's. */
function every_word_under(node: MinimalElement): string {
  const its_own = node.children.length === 0 ? [node.innerHTML, node.textContent] : [node.innerHTML];
  return [...its_own, ...node.children.map(every_word_under)].join("\n");
}

/** Every word the page drew into the document, whatever mount it is in. */
export function every_word_the_page_drew(document_stand_in: MinimalDocument): string {
  return every_word_under(document_stand_in.body);
}

/**
 * One real poll with the run tab open, applied to the page as the whiteboard applies it, and
 * every word the page then holds: the answer itself, the strip's drawn HTML, and every node of
 * the drawn document. A sentence drawn anywhere on the run page is in these words.
 */
export async function poll_and_draw_the_run_page(
  env: GateEnvForMissingLines,
  recording_key: string,
  value_numbers_the_page_does_not_hold: Array<{ program: string; value_number: number }> = [],
): Promise<{ answer: PollTickResponseBody; page_words: string }> {
  const body: Record<string, unknown> = {
    poll_client_request_version: 1,
    which_screen_is_visible: "run_tab",
    whether_home_rows_are_frozen: false,
    open_watch_tabs: [one_open_tab(recording_key)],
    laptop_time_zone_for_civil_day: "UTC",
    ...(value_numbers_the_page_does_not_hold.length > 0
      ? { value_numbers_the_page_does_not_hold }
      : {}),
  };
  const answer = await assemble_poll_tick_response_for_browser(env as never, body as never);
  const document_stand_in = create_minimal_whiteboard_document();
  apply_poll_tick_json_to_screen(
    document_stand_in,
    answer as unknown as PollTickJsonForScreen,
  );
  const strip_words = answer.run_strip_screen_slice
    ? run_strip_html(answer.run_strip_screen_slice, "")
    : "";
  return {
    answer,
    page_words: [
      JSON.stringify(answer),
      strip_words,
      every_word_the_page_drew(document_stand_in),
    ].join("\n"),
  };
}

/* ---------------------------------------------------------------------------------------------
 * The rows' own checks in order, and the broken versions each row names.
 * ------------------------------------------------------------------------------------------- */

/** T9's checks in order: the stored rows, then the page's words. */
export const joints_of_the_missing_lines_row_in_order = [
  "The stored rows:",
  "The page's words:",
];

/**
 * T9's broken version (:1406, "Dropped silently"): the reader answers a gap count of 0, so the
 * page composes no "N lines of this run were not saved" and the missing lines are dropped with
 * no words on the page.
 */
export const broken_versions_of_the_missing_lines_row: BrokenVersionOfThisRow[] = [
  {
    name: "the missing lines are dropped silently: the page says no words",
    broken_version: {
      file: "run_store/read_tier_1_lines_after_display_number.ts",
      text: `  const how_many_lines_of_the_run_were_not_saved = sql
    .exec(
      \`SELECT program, MAX(number) AS highest_number, MIN(number) AS lowest_number, COUNT(*) AS stored_line_count FROM lines GROUP BY program\`,
    )
    .toArray()
    .reduce(
      (missing, row) =>
        missing +
        Math.max(
          0,
          Number(row.highest_number ?? 0) -
            Number(row.lowest_number ?? 0) +
            1 -
            Number(row.stored_line_count ?? 0),
        ),
      0,
    );`,
      by: "  const how_many_lines_of_the_run_were_not_saved = 0;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The page's words:",
  },
];

/** T10's checks in order: the later delivery, then the page. */
export const joints_of_the_value_again_row_in_order = [
  "The later delivery:",
  "The page:",
];

/**
 * T10's broken version (:1407, "The line points to nothing"): a value of a given-up delivery is
 * marked sent anyway, so the later line that uses it makes no delivery carry its text again.
 */
export const broken_versions_of_the_value_again_row: BrokenVersionOfThisRow[] = [
  {
    name: "the value is not sent again, so the line points to nothing",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/hold_dev_log_lines_until_send.ts",
      text: `  mark_these_values_sent(
    values.value_numbers_sent.filter((value_number) =>
      pushed.value_numbers_whose_text_was_accepted.includes(value_number),
    ),
  );`,
      by: "  mark_these_values_sent(values.value_numbers_sent);",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The later delivery:",
  },
];
