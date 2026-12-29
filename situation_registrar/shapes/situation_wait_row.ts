/**
 * A wait that may outlast a run, stored on this situation with the version.
 * `written_in_version` is the version that last wrote this row; `ended_in_version`
 * is the version that ended it, kept when it is ended.
 */
export type SituationWaitRow = {
  wait_id: string;
  situation_id: string;
  open_or_ended: "open" | "ended";
  what_it_waits_on: string;
  what_ends_it: string;
  due_time?: string;
  written_in_version: number;
  ended_in_version?: number;
};

export type WaitAddNamedOnWrite = {
  wait_id: string;
  what_it_waits_on: string;
  what_ends_it: string;
  due_time?: string;
};

export function create_situation_wait_row(
  fields: SituationWaitRow,
): SituationWaitRow {
  if (
    typeof fields.wait_id !== "string" ||
    fields.wait_id.length === 0 ||
    typeof fields.situation_id !== "string" ||
    fields.situation_id.length === 0
  ) {
    throw new Error(
      "Situation wait row must name wait_id and situation_id.",
    );
  }
  if (fields.open_or_ended !== "open" && fields.open_or_ended !== "ended") {
    throw new Error(
      "Situation wait row open_or_ended must be open or ended.",
    );
  }
  const row: SituationWaitRow = {
    wait_id: fields.wait_id,
    situation_id: fields.situation_id,
    open_or_ended: fields.open_or_ended,
    what_it_waits_on: fields.what_it_waits_on,
    what_ends_it: fields.what_ends_it,
    written_in_version: fields.written_in_version,
  };
  if (fields.due_time !== undefined) {
    row.due_time = fields.due_time;
  }
  if (fields.ended_in_version !== undefined) {
    row.ended_in_version = fields.ended_in_version;
  }
  return row;
}
