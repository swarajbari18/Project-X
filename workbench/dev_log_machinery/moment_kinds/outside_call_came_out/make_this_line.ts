import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of an outside_call_came_out line (table 1.4): `answer` or `left_by_error`;
 * `on_after` when the receiver changed; `refused` is the reason kind when the answer was a
 * refusal shaped `{ ok: false, outcome: "refused", reason_kind }` (DL12: a mark on the line of
 * an answer, and an outside call's answer line carries an answer too).
 *
 * `on_after` (:371): the receiver's text after the call is copied by the same copy code as its
 * text before the call, and written only when the two texts differ. Object identity never
 * decides it: a map or set changes in place and keeps its identity.
 */
export function make_the_data_of_an_outside_call_that_came_out(input: {
  settled_with: { answer: unknown } | { left_by_error: unknown };
  /** The object the call was made on, when the caller has it. */
  receiver?: unknown;
  /** The receiver's text copied before the call; absent only when no before text was taken. */
  receiver_text_before?: string;
}): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  if ("answer" in input.settled_with) {
    const answer = input.settled_with.answer;
    data.answer = copy_a_value_for_a_line(answer, "answer");
    const reason_kind = refusal_reason_kind_of_an_answer(answer);
    if (reason_kind !== undefined) {
      data.refused = reason_kind;
    }
  } else {
    data.left_by_error = copy_a_value_for_a_line(input.settled_with.left_by_error, "left_by_error");
  }
  if (input.receiver_text_before !== undefined) {
    const receiver_text_after = copy_a_value_for_a_line(input.receiver, "on");
    if (receiver_text_after !== input.receiver_text_before) {
      data.on_after = receiver_text_after;
    }
  }
  return data;
}

/**
 * The reason kind of a refusal shaped `{ ok: false, outcome: "refused", reason_kind }` (DL12).
 * The same rule the function_came_out line keeps in its own folder (DL41): an answer line is
 * marked wherever the answer is written.
 */
function refusal_reason_kind_of_an_answer(answer: unknown): string | undefined {
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) {
    return undefined;
  }
  const record = answer as Record<string, unknown>;
  if (record.ok !== false || record.outcome !== "refused") {
    return undefined;
  }
  return typeof record.reason_kind === "string" ? record.reason_kind : "refused";
}
