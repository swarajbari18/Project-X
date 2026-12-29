import type { DevLogLineRow } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import { a_line } from "./harness_for_run_store_rows";

export const ROUNDS_OF_THE_HUGE_RUN = 3_469;

/**
 * The 13,879 lines of T7: a driver loop (not watched) runs 3,469 rounds; each round calls one
 * watched function t7_middle, which calls one watched function t7_inner, and each call makes
 * exactly its went-in and came-out. Then watched t7_last makes its two lines and calls
 * nothing, and the starter writes `run ended`.
 */
export function the_13879_lines_of_the_huge_run(): DevLogLineRow[] {
  const lines: DevLogLineRow[] = [];
  let number = 1;
  for (let round = 1; round <= ROUNDS_OF_THE_HUGE_RUN; round += 1) {
    const middle = `m${round}`;
    const inner = `i${round}`;
    lines.push(a_line({ number: number++, moment: "function_went_in", call: middle, called_by: "0", position: String(round) }));
    lines.push(a_line({ number: number++, moment: "function_went_in", call: inner, called_by: middle, position: "1" }));
    lines.push(a_line({ number: number++, moment: "function_came_out", call: inner, called_by: middle, position: "1" }));
    lines.push(a_line({ number: number++, moment: "function_came_out", call: middle, called_by: "0", position: "2" }));
  }
  lines.push(a_line({ number: number++, moment: "function_went_in", call: "last", called_by: "0", position: String(ROUNDS_OF_THE_HUGE_RUN + 1) }));
  lines.push(a_line({ number: number++, moment: "function_came_out", call: "last", called_by: "0", position: "2" }));
  lines.push(a_line({ number: number++, moment: "run ended", call: "0", called_by: "0", position: "0", data: { outcome: "finished" } }));
  return lines;
}

/** The order as made: each round's four lines, then t7_last in and out, then run ended. */
export function assert_display_order_is_the_order_made(
  lines: Array<{ number: number; moment: string; call: string }>,
): void {
  if (lines.length !== 13_879) {
    throw new Error(`13,879 lines expected; got ${lines.length}.`);
  }
  const numbers = lines.map((line) => line.number);
  for (let index = 0; index < numbers.length; index += 1) {
    if (numbers[index] !== index + 1) {
      throw new Error(`A round's lines must keep their made order at display ${index + 1}; got line ${numbers[index]}.`);
    }
  }
  const momentsOfOneRound = lines.slice(0, 4).map((line) => `${line.call}:${line.moment}`);
  if (momentsOfOneRound.join("|") !== "m1:function_went_in|i1:function_went_in|i1:function_came_out|m1:function_came_out") {
    throw new Error(`One round must be middle in, inner in, inner out, middle out; got ${momentsOfOneRound.join("|")}.`);
  }
  if (lines[lines.length - 1]!.moment !== "run ended") {
    throw new Error("run ended must be the last line.");
  }
}
