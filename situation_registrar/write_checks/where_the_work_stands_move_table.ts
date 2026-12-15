import type {
  WhereTheWorkStands,
  WrittenByPart,
} from "../shapes/situation_write_request";

/**
 * State-machine table: tip × proposed × author → allow or deny.
 * No state change (omit where_the_work_stands_after) is always allowed here.
 */
export function state_move_is_allowed(args: {
  tip_where_the_work_stands: WhereTheWorkStands | undefined;
  proposed_where_the_work_stands: WhereTheWorkStands;
  written_by: WrittenByPart;
}): boolean {
  const { proposed_where_the_work_stands, written_by } = args;

  if (proposed_where_the_work_stands === "completed") {
    return written_by === "conversation_manager";
  }

  if (
    proposed_where_the_work_stands === "running" ||
    proposed_where_the_work_stands === "waiting" ||
    proposed_where_the_work_stands === "blocked"
  ) {
    return written_by === "situation_worker";
  }

  return false;
}
