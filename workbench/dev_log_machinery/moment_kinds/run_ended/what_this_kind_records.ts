export const MOMENT_KIND = "run ended";

/**
 * One line closes a kept run with its outcome. `stopped` is written only when a person stops
 * the story; no clock ever writes it. The first ending stands.
 */
export const WHAT_THIS_KIND_RECORDS =
  "A kept run ended: its outcome (finished, error or stopped) and the error message when it failed.";
