import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The `data` of a function_came_out line (table 1.4): `answer` holds the settled value, or
 * `left_by_error` holds the error; `on` holds the object a method was called on; `refused` is
 * the reason kind when the answer was a refusal shaped
 * `{ ok: false, outcome: "refused", reason_kind }` (DL12, a mark on the line, not a kind).
 */
export function make_the_data_of_a_function_that_came_out(input: {
  settled_with:
    | { answer: unknown }
    | { left_by_error: unknown };
  whether_it_is_a_method: boolean;
  receiver: unknown;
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
  if (input.whether_it_is_a_method) {
    data.on = copy_a_value_for_a_line(input.receiver, "on");
  }
  return data;
}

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
