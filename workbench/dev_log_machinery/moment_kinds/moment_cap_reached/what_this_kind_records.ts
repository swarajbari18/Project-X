export const MOMENT_KIND = "moment_cap_reached";

/**
 * One line says a limit was reached (DL29, DL40): a call's limit of lines made directly by it,
 * or a program's cap on the unsent lines it holds. It says what was limited, the limit, and how
 * many lines had been made when it was reached. After it only the endings are recorded.
 */
export const WHAT_THIS_KIND_RECORDS =
  "A call reached a limit on the moments it records: what was limited, the limit, and how many were made.";
