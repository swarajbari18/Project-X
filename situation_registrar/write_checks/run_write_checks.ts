import {
  create_fault_write_result,
  type WriteChecksResult,
} from "../shapes/refuse_and_fault_result";
import type { SituationTipStoreDoor } from "../situation_store/read_tip_snapshot_for_situation";
import { read_tip_snapshot_for_situation } from "../situation_store/read_tip_snapshot_for_situation";
import { check_base_version } from "./check_base_version";
import { check_idempotency_replay } from "./check_idempotency_replay";
import { check_parts_saved_together } from "./check_parts_saved_together";
import { check_state_move_allowed } from "./check_state_move_allowed";
import { check_write_shape } from "./check_write_shape";
import { check_writer_allowed } from "./check_writer_allowed";

export type WriteCheckStepName =
  | "shape"
  | "writer"
  | "parts"
  | "tip"
  | "idempotency"
  | "state"
  | "base";

export type RunWriteChecksOptions = {
  tip_store: SituationTipStoreDoor;
  /** Gate probe: which check steps actually ran. */
  record_step?: (step: WriteCheckStepName) => void;
};

/**
 * One door for write_checks/.
 * Order: shape → writer → parts → tip → idempotency → state → base.
 * First refuse wins. Idempotency hit skips state, base, and save.
 * This folder never saves and never calls AI.
 */
export function run_write_checks(
  raw_write: unknown,
  options: RunWriteChecksOptions,
): WriteChecksResult {
  const note = options.record_step ?? (() => {});

  note("shape");
  const shape = check_write_shape(raw_write);
  if (!shape.ok) {
    return shape;
  }
  const write = shape.write;

  note("writer");
  const writer = check_writer_allowed(write);
  if (!writer.ok) {
    return writer;
  }

  note("parts");
  const parts = check_parts_saved_together(write);
  if (!parts.ok) {
    return parts;
  }

  note("tip");
  const tip_read = read_tip_snapshot_for_situation(
    options.tip_store,
    write.situation_id,
  );
  if (!tip_read.ok) {
    return create_fault_write_result(
      "store_unavailable",
      "Tip read through the situation store door failed.",
    );
  }
  const tip = tip_read.tip;

  note("idempotency");
  const replay = check_idempotency_replay(write, tip);
  if (!("continue_pipeline" in replay)) {
    return replay;
  }

  note("state");
  const state = check_state_move_allowed(write, tip);
  if (!state.ok) {
    return state;
  }

  note("base");
  const base = check_base_version(write, tip);
  if (!base.ok) {
    return base;
  }

  return {
    ok: true,
    outcome: "ready_for_save",
    write,
  };
}
