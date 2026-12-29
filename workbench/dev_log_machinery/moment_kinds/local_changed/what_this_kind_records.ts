export const MOMENT_KIND = "local_changed";

/**
 * One line per write to a local variable, one state per open call per variable: the value it
 * was set to, later the old and the new value, and the call the variable belongs to.
 */
export const WHAT_THIS_KIND_RECORDS =
  "A local variable was written: the value it was given, later the value before and after, and the call that owns it.";
