export const MOMENT_KIND = "moment_cap_reached";

/**
 * One line says a call reached its limit of lines made directly by it (DL29, DL40): what was
 * limited, the limit, and how many lines had been made when it was reached. After it the call
 * records only its own ending.
 */
export const WHAT_THIS_KIND_RECORDS =
  "A call reached a limit on the moments it records: what was limited, the limit, and how many were made.";
