import {
  create_fault_write_result,
  type WriteChecksResult,
} from "../shapes/shapes_door";
import type { WrittenByPart } from "../shapes/shapes_door";
import type { SituationTipStoreDoor } from "../situation_store/situation_store_sqlite";
import { read_tip_snapshot_for_situation } from "../situation_store/situation_store_sqlite";
import { check_base_version } from "./check_base_version";
import { check_idempotency_replay } from "./check_idempotency_replay";
import {
  check_parts_saved_together,
  type CheckPartsSavedTogetherReads,
} from "./check_parts_saved_together";
import { check_person_allowed } from "./check_person_allowed";
import { check_state_move_allowed } from "./check_state_move_allowed";
import { check_write_shape } from "./check_write_shape";
import { check_writer_allowed } from "./check_writer_allowed";

export type WriteCheckStepName =
  | "shape"
  | "parts"
  | "writer"
  | "tip"
  | "idempotency"
  | "person"
  | "state"
  | "base";

export type RunWriteChecksOptions = {
  tip_store: SituationTipStoreDoor;
  /**
   * R34: the author the private door settings name. The body never decides
   * it. The object passes its settings’ author; a bare check harness that
   * supplies none has no settings to compare against.
   */
  author_from_settings?: WrittenByPart;
  /**
   * Parts-check reads: the register listing and this situation’s open waits.
   * The product path supplies them from the store door; a bare tip store
   * (no register, no waits) supplies none.
   */
  parts_reads?: CheckPartsSavedTogetherReads;
  /** Gate probe: which check steps actually ran. */
  record_step?: (step: WriteCheckStepName) => void;
  /**
   * The check functions this run uses. The real ones are the defaults; a gate
   * row passes an old rule to prove the row catches it.
   */
  check_the_writer?: typeof check_writer_allowed;
  check_the_replay?: typeof check_idempotency_replay;
  /**
   * The state-move check this run uses. The real one is the default; a gate
   * row passes the table at HEAD to prove the row catches it.
   */
  check_the_state?: typeof check_state_move_allowed;
};

/** The situation id a raw write names, when it can be read. */
function situation_id_named_by_the_raw_write(raw: unknown): string {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return "";
  }
  const id = (raw as Record<string, unknown>).situation_id;
  return typeof id === "string" ? id : "";
}

/**
 * One door for write_checks/.
 * R42 order: shape → parts → writer → tip read → idempotency → person →
 * state → base. First refuse wins. An idempotency hit skips person, state,
 * base and save. This folder never saves and never calls AI.
 *
 * The parts check reads only what the object already settled: its parts_reads
 * supply the register listing and this situation’s open waits, so no check
 * opens a store or awaits a door.
 */
export function run_write_checks(
  raw_write: unknown,
  options: RunWriteChecksOptions,
): WriteChecksResult | Promise<WriteChecksResult>;
export function run_write_checks(
  raw_write: unknown,
  options: RunWriteChecksOptions,
): WriteChecksResult | Promise<WriteChecksResult> {
  const note = options.record_step ?? (() => {});

  note("shape");
  const shape = check_write_shape(raw_write);
  if (!shape.ok) {
    return shape;
  }
  const write = shape.write;

  note("parts");
  const situation_id = situation_id_named_by_the_raw_write(raw_write);
  const parts_reads: CheckPartsSavedTogetherReads =
    options.parts_reads ??
    ({
      // A bare tip-store harness has no register to list situations.
      situation_is_listed_in_the_register: () => false,
      open_wait_ids_for_this_situation: () =>
        typeof options.tip_store.list_open_wait_ids_for_situation === "function"
          ? options.tip_store.list_open_wait_ids_for_situation(situation_id)
          : [],
    } as CheckPartsSavedTogetherReads);
  const parts = check_parts_saved_together(write, parts_reads);
  if (!parts.ok) {
    return parts;
  }

  note("writer");
  const writer = (options.check_the_writer ?? check_writer_allowed)(
    write,
    options.author_from_settings ?? write.written_by,
  );
  if (!writer.ok) {
    return writer;
  }

  note("tip");
  const tip_read = read_tip_snapshot_for_situation(
    options.tip_store,
    write.situation_id,
  );
  if (!tip_read.ok) {
    return create_fault_write_result(
      "store_unavailable",
      "R37",
      "Tip read through the situation store door failed.",
    );
  }
  const tip = tip_read.tip;

  note("idempotency");
  const replay = (options.check_the_replay ?? check_idempotency_replay)(write, tip);
  if ("outcome" in replay && replay.outcome === "finish_owed_writes_first") {
    return {
      ok: true,
      outcome: "finish_owed_writes_first",
      version_number: replay.version_number,
    };
  }
  if (!("continue_pipeline" in replay)) {
    return replay;
  }
  note("person");
  const person = check_person_allowed(write, tip);
  if (!person.ok) {
    return person;
  }

  note("state");
  const state = (options.check_the_state ?? check_state_move_allowed)(write, tip);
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


export type { CheckPartsSavedTogetherReads } from "./check_parts_saved_together";
