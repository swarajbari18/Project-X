import type { DevLogPlaceRow, DevLogValuePiece } from "../../dev_log_machinery/dev_log_runtime/types_for_dev_log_line_and_envelope";
import {
  read_ephemeral_bucket_rows_internal,
  read_the_build_of_ephemeral_bucket,
  read_the_part_of_ephemeral_bucket,
  read_the_places_of_ephemeral_bucket,
  read_the_trigger_words_of_ephemeral_bucket,
  read_the_values_of_ephemeral_bucket,
  whether_the_ephemeral_bucket_keeps_the_code_record_of,
} from "./append_tier_2_line_rows_to_ephemeral_bucket";

export type ScratchReadQuestion = {
  after_display_number: number;
  call_id_whose_inside_is_open?: string;
  highest_display_line_number_page_holds_inside_the_open_call?: number;
  value_numbers_the_page_does_not_hold?: Array<{ program: string; value_number: number }>;
};

export type ScratchReadAnswer = {
  lines: ReturnType<typeof read_ephemeral_bucket_rows_internal>;
  places: DevLogPlaceRow[];
  trigger_words_for_temporary_run: string;
  part: string;
  values: DevLogValuePiece[];
  /** True when the bucket keeps the code record of its build (:738, :756). */
  code_record_of_this_build_is_kept?: boolean;
};

/**
 * Reads one bucket: the lines after a display number (or the lines inside one call after the
 * number the page holds for it), the places of the build its lines use, the temporary run's
 * trigger words, whether the build's code record is kept, and the value pieces the page asks
 * for. The places, the trigger words and the code record live and die with the bucket.
 */
export function read_ephemeral_scratch_lines_after_display_number(
  ephemeral_watch_key: string,
  question: ScratchReadQuestion,
): ScratchReadAnswer {
  const rows = read_ephemeral_bucket_rows_internal(ephemeral_watch_key);
  const inside_is_open =
    typeof question.call_id_whose_inside_is_open === "string" &&
    question.call_id_whose_inside_is_open !== "";
  const after = inside_is_open
    ? Number(question.highest_display_line_number_page_holds_inside_the_open_call ?? 0)
    : Number(question.after_display_number ?? 0);
  const lines = rows.filter(
    (row) =>
      row.display_line_number > after &&
      (!inside_is_open || row.call === question.call_id_whose_inside_is_open),
  );
  return {
    lines,
    places: read_the_places_of_ephemeral_bucket(ephemeral_watch_key),
    trigger_words_for_temporary_run: read_the_trigger_words_of_ephemeral_bucket(ephemeral_watch_key),
    part: read_the_part_of_ephemeral_bucket(ephemeral_watch_key),
    code_record_of_this_build_is_kept: whether_the_ephemeral_bucket_keeps_the_code_record_of(
      ephemeral_watch_key,
      read_the_build_of_ephemeral_bucket(ephemeral_watch_key),
    ),
    values: read_the_values_of_ephemeral_bucket(
      ephemeral_watch_key,
      question.value_numbers_the_page_does_not_hold ?? [],
    ),
  };
}
