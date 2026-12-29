export const MOMENT_KIND = "outside_call_went_in";

/**
 * One line is written when watched code calls code outside the watched program: a platform
 * function, a binding, a library. It records the object the call was made on, the inputs, and
 * whether the call crossed into another watched program.
 */
export const WHAT_THIS_KIND_RECORDS =
  "Watched code called outside code: the object it was made on, the inputs, and whether it crossed into another watched program.";
