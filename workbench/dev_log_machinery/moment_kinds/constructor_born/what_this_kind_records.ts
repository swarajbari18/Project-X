export const MOMENT_KIND = "constructor_born";

/**
 * One line is written when the outermost constructor of an object is done. It records the
 * object as a copy (table 1.3), every constructor's inputs in the order the constructors were
 * called, and, when they are known, the static method the `new` ran inside and the check that
 * ran before it.
 */
export const WHAT_THIS_KIND_RECORDS =
  "An object was made: the object as a copy, every constructor's inputs by name in chain order, the static method the new ran inside when there was one, and the check that ran before it.";
