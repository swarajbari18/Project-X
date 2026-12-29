export const MOMENT_KIND = "outside_call_came_out";

/**
 * One line is written when an outside call returns or throws: the answer, or the error it left
 * by, with the reason kind when the answer was a refusal; and the object after the call when it
 * changed. The saved mark belongs to the function_came_out line of the product function whose
 * answer carries the change record (DL12), never to this kind.
 */
export const WHAT_THIS_KIND_RECORDS =
  "An outside call came out: its answer or the error it left by, with the reason kind when the answer was a refusal, and the object after the call when it changed.";
