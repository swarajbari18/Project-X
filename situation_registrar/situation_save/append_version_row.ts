import type { SituationWriteRequest, WhereTheWorkStands } from "../shapes/situation_write_request";
import {
  create_situation_version_row,
  type SituationVersionRow,
} from "../shapes/version_row_contract";
import type { SituationSaveTransaction } from "../situation_store/situation_store_sqlite";

export type AppendVersionRowInput = {
  checked_write: SituationWriteRequest;
  when: string;
  /** Tip's person when this write names none; the stored person is used. */
  tip_belongs_to_person_id?: string;
  transaction: SituationSaveTransaction;
} & (
  | {
      next_version_number: 1;
      /** A first version has no tip state; R51 fixes its state. */
      tip_where_the_work_stands?: WhereTheWorkStands;
    }
  | {
      next_version_number: number;
      /** A saved situation always has a state, so a later version is given it. */
      tip_where_the_work_stands: WhereTheWorkStands;
    }
);

/**
 * Insert version N+1 only. Never UPDATE an older version row.
 */
export function append_version_row(
  input: AppendVersionRowInput,
): SituationVersionRow {
  const write = input.checked_write;
  const where_the_work_stands =
    write.where_the_work_stands_after ??
    (input.tip_where_the_work_stands !== undefined
      ? input.tip_where_the_work_stands
      : // R51: only version 1 gets a default, and it is running. The union
        // above makes the tip state required for a later version, so this
        // branch is version 1's alone.
        "running");

  const row = create_situation_version_row({
    situation_id: write.situation_id,
    version_number: input.next_version_number,
    built_on_version: write.built_on_version,
    shape_version: write.shape_version,
    idempotency_key: write.idempotency_key,
    written_by: write.written_by,
    change_kind: write.change_kind,
    belongs_to_person_id:
      write.belongs_to_person_id ?? input.tip_belongs_to_person_id ?? "",
    caused_by: write.caused_by,
    numbers_first_recorded: write.numbers_first_recorded,
    why: write.why,
    when: input.when,
    where_the_work_stands,
    partners: write.partners,
    payload: write.payload,
    team: write.team,
  });

  input.transaction.append_version_row(row);
  return row;
}
