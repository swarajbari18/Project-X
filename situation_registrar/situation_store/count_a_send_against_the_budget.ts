import {
  create_refused_write_result_with_rule_id,
  type RefusedOrFaultWriteResult,
} from "../shapes/refuse_and_fault_result";
import type { StoreSqlExecutor } from "../shapes/store_sql_executor";

/**
 * The send budget (R16): sends between two situations are capped at three per
 * pair in 24 hours. The counter lives in the receiving situation’s own SQLite,
 * one row per arrival from another situation, written inside the receiving
 * object’s one-at-a-time line so two senders cannot race past the cap.
 *
 * This file is internal to `situation_store/`; outside it, the budget is
 * reached only through `situation_store_sqlite.ts`’s door.
 */

/** Three sends per pair in 24 hours (R16). */
export const the_most_sends_between_one_pair_in_a_day = 3;

/** The window the budget counts over: 24 hours (R16). */
export const the_send_budget_window_in_milliseconds = 24 * 60 * 60 * 1000;

export type CountASendAgainstTheBudgetInput = {
  executor: StoreSqlExecutor;
  /** The situation the arrival is written into: its SQLite holds the rows. */
  receiving_situation_id: string;
  /** The situation the arrival came from. */
  sending_situation_id: string;
  /** Tend’s one clock’s reading for this attempt (R27). */
  sent_at: string;
};

export type CountASendAgainstTheBudgetOutcome =
  | { ok: true; counted: true }
  | RefusedOrFaultWriteResult;

/**
 * Count one send from another situation, or refuse the fourth in the window
 * and store the refusal. One save counts as one send exactly when its
 * caused_by.kind is claim_from_another_situation; the caller decides that.
 */
export function count_a_send_against_the_budget(
  input: CountASendAgainstTheBudgetInput,
): CountASendAgainstTheBudgetOutcome {
  const window_start = new Date(
    Date.parse(input.sent_at) - the_send_budget_window_in_milliseconds,
  ).toISOString();
  const counted = input.executor.read_one<{ sends_in_the_window: number }>(
    `SELECT COUNT(*) AS sends_in_the_window FROM send_rows
      WHERE situation_id = ? AND from_situation_id = ? AND outcome = 'counted'
        AND sent_at >= ? AND sent_at <= ?`,
    input.receiving_situation_id,
    input.sending_situation_id,
    window_start,
    input.sent_at,
  );
  if (
    (counted?.sends_in_the_window ?? 0) >=
    the_most_sends_between_one_pair_in_a_day
  ) {
    input.executor.run(
      `INSERT INTO send_rows (situation_id, from_situation_id, sent_at, outcome)
       VALUES (?, ?, ?, 'refused_send_budget_spent')`,
      input.receiving_situation_id,
      input.sending_situation_id,
      input.sent_at,
    );
    return create_refused_write_result_with_rule_id(
      "send_budget_spent",
      "R16",
      `Situation ${input.sending_situation_id} already sent ${the_most_sends_between_one_pair_in_a_day} times to ${input.receiving_situation_id} in the 24 hours before ${input.sent_at}; this send is refused and stored as a refusal.`,
    );
  }
  input.executor.run(
    `INSERT INTO send_rows (situation_id, from_situation_id, sent_at, outcome)
     VALUES (?, ?, ?, 'counted')`,
    input.receiving_situation_id,
    input.sending_situation_id,
    input.sent_at,
  );
  return { ok: true, counted: true };
}
