import { copy_a_value_for_a_line } from "../../dev_log_runtime/copy_a_value_for_a_line";

/**
 * The fault a gate row switches on to prove its check: the line maker is the real one, with one
 * law broken on purpose. Only a gate row calls the switch; a watched run never does.
 */
export type FunctionWentInFaultForOneGateRow = "none" | "put_the_receiver_in_given";

let function_went_in_fault_for_the_gate_row: FunctionWentInFaultForOneGateRow = "none";

export function switch_the_function_went_in_fault_for_one_gate_row(fault: FunctionWentInFaultForOneGateRow): void {
  function_went_in_fault_for_the_gate_row = fault;
}

/**
 * The `data` of a function_went_in line (table 1.4): `given` holds each input by name as
 * `name value`, in the order the function declares them, joined by `, `, and is empty when the
 * call takes none; `on` holds the object a method was called on, and is written only for a
 * method, so the top-level `given` never holds the receiver; `level` is written only when the
 * call is inside itself, 2 or more.
 */
export function make_the_data_of_a_function_that_went_in(input: {
  function_name: string;
  whether_it_is_a_method: boolean;
  receiver: unknown;
  given_by_name: ReadonlyArray<readonly [string, unknown]>;
  level: number;
}): Record<string, unknown> {
  const data: Record<string, unknown> = {
    given: input.given_by_name
      .map(([name, value]) => `${name} ${copy_a_value_for_a_line(value, name)}`)
      .join(", "),
  };
  if (input.whether_it_is_a_method) {
    data.on = copy_a_value_for_a_line(input.receiver, "on");
    if (function_went_in_fault_for_the_gate_row === "put_the_receiver_in_given") {
      // The fault: the receiver is also put in given.
      data.given = `${data.given ? `${data.given}, ` : ""}this ${data.on}`;
    }
  }
  if (input.level >= 2) {
    data.level = input.level;
  }
  return data;
}
