/** Protocol versions this registrar code understands for a situation write body. */
export const CURRENT_SITUATION_WRITE_SHAPE_VERSION = 2;
export const PREVIOUS_SITUATION_WRITE_SHAPE_VERSION = 1;

export function situation_write_shape_version_is_accepted_by_new_code(
  shape_version: number,
): boolean {
  return (
    shape_version === CURRENT_SITUATION_WRITE_SHAPE_VERSION ||
    shape_version === PREVIOUS_SITUATION_WRITE_SHAPE_VERSION
  );
}

/** Old code that only understands shape versions up through previous. */
export function situation_write_shape_version_is_accepted_by_old_code(
  shape_version: number,
): boolean {
  return shape_version <= PREVIOUS_SITUATION_WRITE_SHAPE_VERSION;
}
