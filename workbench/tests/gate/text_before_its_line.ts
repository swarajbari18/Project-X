import type { DevLogBatchEnvelope } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * 10.2-text-before-its-line: many lines with long texts, in several deliveries and in two pushes
 * that overlap. The requests are read in the order the service received them, and no line may
 * arrive before the last piece of its text.
 *
 * The law lines this row reads:
 * - DL36: "A line that holds a stored value's mark is sent only after every delivery that
 *   carries that value's text is settled: stored, or given up after its second try. This holds
 *   across pushes, not only inside one. A text in several pieces is in the store only when all
 *   its pieces are there."
 * - Stored values: "A line that holds a mark is sent only after the deliveries that carry its
 *   text are settled (DL36, DL39), and a text in several pieces is in the store only when all
 *   its pieces are there: every piece from 0 to `pieces − 1`."
 */

const STORED_VALUE_MARK_IN_TEXT = /\{"\$stored_value":(\d+)\}/g;

/** Every mark in one line's data, as the program and the number it belongs to. */
function marks_of_one_line(
  program: string,
  data: unknown,
): Array<{ program: string; value_number: number }> {
  const found: Array<{ program: string; value_number: number }> = [];
  const look = (value: unknown): void => {
    if (typeof value === "string") {
      for (const match of value.matchAll(STORED_VALUE_MARK_IN_TEXT)) {
        found.push({ program, value_number: Number(match[1]) });
      }
      return;
    }
    if (!value || typeof value !== "object") {
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        look(item);
      }
      return;
    }
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length === 1 && keys[0] === "$stored_value" && typeof record.$stored_value === "number") {
      found.push({ program, value_number: record.$stored_value });
      return;
    }
    for (const item of Object.values(record)) {
      look(item);
    }
  };
  look(data);
  return found;
}

/**
 * Reads the requests in the order the service received them. A request's values count first,
 * so a line in the same request as its last piece did not arrive before it.
 */
export function assert_no_line_arrives_before_its_text(
  requests_in_order: readonly DevLogBatchEnvelope[],
): void {
  const pieces_seen = new Map<string, Set<number>>();
  const pieces_expected = new Map<string, number>();
  requests_in_order.forEach((request, index) => {
    for (const value of request.values ?? []) {
      const key = `${value.program}\u0000${value.value_number}`;
      const seen = pieces_seen.get(key) ?? new Set<number>();
      seen.add(value.piece);
      pieces_seen.set(key, seen);
      pieces_expected.set(key, value.pieces);
    }
    for (const line of request.lines ?? []) {
      for (const mark of marks_of_one_line(line.program, line.data)) {
        const key = `${mark.program}\u0000${mark.value_number}`;
        const seen = pieces_seen.get(key) ?? new Set<number>();
        const expected = pieces_expected.get(key) ?? 0;
        const whole = expected > 0 && Array.from({ length: expected }, (_, piece) => piece).every((piece) => seen.has(piece));
        if (!whole) {
          throw new Error(
            `Request ${index + 1}: line ${line.number} of program ${JSON.stringify(mark.program)} arrives before the last piece of its text ${mark.value_number} (pieces seen: ${[...seen].sort((a, b) => a - b).join(",")} of ${expected}).`,
          );
        }
      }
    }
  });
}

/** How many requests carry at least one line and at least one value: several deliveries were made. */
export function count_requests_that_carry_lines_and_texts(
  requests_in_order: readonly DevLogBatchEnvelope[],
): number {
  return requests_in_order.filter(
    (request) => (request.lines ?? []).length > 0 && (request.values ?? []).length > 0,
  ).length;
}

export const broken_versions_of_the_text_before_its_line_row: BrokenVersionOfThisRow[] = [
  {
    name: "lines first, texts after",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service.ts",
      text: "add_the_text_of(mark);",
      by: "void mark;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "Request 1:",
  },
];
