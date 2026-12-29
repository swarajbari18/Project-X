/**
 * Top folders on the situation-write save call chain.
 * Tip / situation-store sits outside this map as a Repository door.
 */
export const SAVE_CALL_CHAIN_FOLDER_NAMES = [
  "write_checks",
  "situation_save",
  "save_path_freshness",
  "notice_delivery",
] as const;

export type SaveCallChainFolderName =
  (typeof SAVE_CALL_CHAIN_FOLDER_NAMES)[number];

/** Rejected as the top map for this Spec. */
export const REJECTED_TOP_MAP_LABELS = [
  "versions_folder_versus_notices_folder",
  "one_folder_per_durable_object_class_pulling_full_person_register_modules",
  "callers_stitching_the_four_folder_doors_themselves",
] as const;
