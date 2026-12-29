export const MOMENT_KIND = "field_changed";

/**
 * One line is written for every write to a watched object's own data field, from any code. It
 * records the object, the old value, and the new one, or says the field was deleted.
 */
export const WHAT_THIS_KIND_RECORDS =
  "A field of a watched object changed: the object, the value it had, and the value it got, or that it was deleted.";
