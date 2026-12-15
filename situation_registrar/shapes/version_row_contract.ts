import type { NumberFirstRecorded, WrittenByPart } from "./situation_write_request";

/**
 * Minimum version-row fields required for a version to be readable alone.
 * Append / UPDATE behaviour is situation_save (piece 2); this is the shape contract.
 */
export type SituationVersionRow = {
  situation_id: string;
  version_number: number;
  built_on_version: number;
  shape_version: number;
  idempotency_key: string;
  written_by: WrittenByPart;
  change_kind: string;
  causer_person_id: string;
  numbers_first_recorded: NumberFirstRecorded[];
  why: string;
  when: string;
  where_the_work_stands: string;
  partners: Record<string, unknown>;
  payload: Record<string, unknown>;
};

const REQUIRED_VERSION_ROW_KEYS = [
  "situation_id",
  "version_number",
  "built_on_version",
  "shape_version",
  "idempotency_key",
  "written_by",
  "change_kind",
  "causer_person_id",
  "numbers_first_recorded",
  "why",
  "when",
  "where_the_work_stands",
  "partners",
  "payload",
] as const;

/**
 * Named create door for a version-row contract value.
 * Does not append to storage; piece 2 owns INSERT.
 */
export function create_situation_version_row(
  fields: SituationVersionRow,
): SituationVersionRow {
  for (const key of REQUIRED_VERSION_ROW_KEYS) {
    if (!(key in fields)) {
      throw new Error(
        `Situation version row is missing required field ${key}; create door refuses an incomplete row.`,
      );
    }
  }
  return {
    situation_id: fields.situation_id,
    version_number: fields.version_number,
    built_on_version: fields.built_on_version,
    shape_version: fields.shape_version,
    idempotency_key: fields.idempotency_key,
    written_by: fields.written_by,
    change_kind: fields.change_kind,
    causer_person_id: fields.causer_person_id,
    numbers_first_recorded: [...fields.numbers_first_recorded],
    why: fields.why,
    when: fields.when,
    where_the_work_stands: fields.where_the_work_stands,
    partners: { ...fields.partners },
    payload: { ...fields.payload },
  };
}

export function version_row_has_minimum_spec_fields(
  row: SituationVersionRow,
): boolean {
  return REQUIRED_VERSION_ROW_KEYS.every((key) => key in row);
}
