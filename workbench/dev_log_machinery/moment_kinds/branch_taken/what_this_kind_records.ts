export const MOMENT_KIND = "branch_taken";

/**
 * One line is written when a switch or a conditional expression decides: the value it decided
 * on, and the way it took - the matched case, the default used, or the branch of `? :`.
 */
export const WHAT_THIS_KIND_RECORDS =
  "A branch was decided: the value it decided on, and the way it took, or the default it used.";
