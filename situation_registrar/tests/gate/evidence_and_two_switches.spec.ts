import { describe, it } from "vitest";

import {
  assert_level_a_refusal_delivery_and_owed_write_read_back_after_a_restart,
  assert_level_b_records_with_the_running_stage_and_is_stripped_in_beta,
  assert_tend_stage_missing_and_unknown_and_beta_record_no_level_b_and_local_does,
  assert_there_are_exactly_two_stop_switches_and_no_third,
  assert_who_may_throw_each_switch_and_each_use_is_recorded,
  assert_saving_stops_for_bloom_and_a_save_past_the_switch_finishes,
  assert_delivery_pause_keeps_rows_arms_no_alarm_and_saving_continues,
  assert_real_product_modules_pass_the_import_and_top_folder_check,
  assert_rejected_top_maps_are_refused_and_law_tables_match_code,
} from "./assert_evidence_and_two_switches_exact_rows";

describe("Situation Registrar piece 6.4 — evidence and the two stop switches", () => {
  it("EX-R89: refusal with its returned rule id, delivery status, owed-write landing and version ledger read back from Level A after a restart; the send-budget refusal R16 stays with its send row", async () => {
    await assert_level_a_refusal_delivery_and_owed_write_read_back_after_a_restart();
  });

  it("EX-R90: Level B records with the running stage from configuration, is stripped in beta and production, and each refusal line carries its rule id", async () => {
    await assert_level_b_records_with_the_running_stage_and_is_stripped_in_beta();
  });

  it("EX-R90b: TEND_STAGE missing, unknown and beta record no Level B; local records only; a fallback to local is refused", async () => {
    await assert_tend_stage_missing_and_unknown_and_beta_record_no_level_b_and_local_does();
  });

  it("EX-R91: there are exactly two stop switches; stop saving refuses writes while reads answer; pause keeps rows and arms no new alarm while saves continue; a third switch name and per-folder switch are refused", async () => {
    await assert_there_are_exactly_two_stop_switches_and_no_third();
  });

  it("EX-R92: configurator and owner throw one business; product team all businesses only with a different second product-team person; each use is recorded", async () => {
    await assert_who_may_throw_each_switch_and_each_use_is_recorded();
  });

  it("EX-R93: saving stopped for Bloom refuses stopped, reads answer, Bob saves, a save past the switch finishes, and an unreadable switch is never off", async () => {
    await assert_saving_stops_for_bloom_and_a_save_past_the_switch_finishes();
  });

  it("EX-R94: delivery paused keeps pending rows, the alarm delivers nothing and arms no alarm, saving continues, lifting arms nothing, and a drain after the lift arms again", async () => {
    await assert_delivery_pause_keeps_rows_arms_no_alarm_and_saving_continues();
  });

  it("EX-R31: product modules outside a folder import only named doors, internals stay inside, and only the law's top folders exist", async () => {
    await assert_real_product_modules_pass_the_import_and_top_folder_check();
  });

  it("EX-R32: a fixture caller stitching two folder doors and a fixture notices folder are refused, the real tree passes, and law tables equal code both ways", async () => {
    await assert_rejected_top_maps_are_refused_and_law_tables_match_code();
  });
});
