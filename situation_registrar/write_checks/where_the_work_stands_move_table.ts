import type {
  WhereTheWorkStands,
  WrittenByPart,
} from "../shapes/situation_write_request";

/**
 * State-machine table: tip × proposed × author → allow or deny (R47).
 * Values are running, waiting, blocked, completed.
 * No state change (omit where_the_work_stands_after) is always allowed here.
 */
export function state_move_is_allowed(args: {
  tip_where_the_work_stands: WhereTheWorkStands | undefined;
  proposed_where_the_work_stands: WhereTheWorkStands;
  written_by: WrittenByPart;
  carries_the_reopened_mark: boolean;
  /** 0 means this is version 1 (the first version of the situation). */
  built_on_version: number;
}): boolean {
  const {
    tip_where_the_work_stands,
    proposed_where_the_work_stands,
    written_by,
    carries_the_reopened_mark,
    built_on_version,
  } = args;

  // R51: version 1 is the conversation manager's and its state is running
  // (the state half of that refusal carries R47). No other row applies to
  // version 1. Keyed on the version, not on the tip.
  if (built_on_version === 0) {
    return written_by === "conversation_manager" && proposed_where_the_work_stands === "running";
  }

  // R47: a situation leaves completed only with the reopened mark.
  if (tip_where_the_work_stands === "completed") {
    if (!carries_the_reopened_mark) {
      return false;
    }
  }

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
