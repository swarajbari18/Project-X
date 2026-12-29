export const MOMENT_KIND = "getter_read";

/**
 * One line is written when a watched class's getter is read. It records the object the getter
 * ran on and the answer it gave, or the error it left by.
 */
export const WHAT_THIS_KIND_RECORDS =
  "A getter was read: the object it ran on, and the answer it gave, or the error it left by. One line.";
