import type {
  CausedBy,
  NumberFirstRecorded,
  WrittenByPart,
} from "./situation_write_request";

/**
 * Minimum version-row fields required for a version to be readable alone.
 * Append / UPDATE behaviour is situation_save; this is the shape contract.
 * A version row is never updated after it is appended.
 */
export type SituationVersionRow = {
  situation_id: string;
  version_number: number;
  built_on_version: number;
  shape_version: number;
  idempotency_key: string;
  written_by: WrittenByPart;
  change_kind: string;
  /** The person the situation belonged to at save time, or empty while unassigned. */
  belongs_to_person_id: string;
  /** What caused this version: a person, an outside system, a time, a rule, or a claim. */
  caused_by: CausedBy;
  numbers_first_recorded: NumberFirstRecorded[];
  why: string;
  when: string;
  where_the_work_stands: string;
  partners: Record<string, unknown>;
  payload: Record<string, unknown>;
  /** The team that owned the situation while unassigned; set by its first version. */
  team?: string;
};

const REQUIRED_VERSION_ROW_KEYS = [
  "situation_id",
  "version_number",
  "built_on_version",
  "shape_version",
  "idempotency_key",
  "written_by",
  "change_kind",
  "belongs_to_person_id",
  "caused_by",
  "numbers_first_recorded",
  "why",
  "when",
  "where_the_work_stands",
  "partners",
  "payload",
] as const;

function deep_copy_json<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Named create door for a version-row contract value.
 * Does not append to storage; situation_save owns INSERT.
 * Nested content is a deep copy: changing the caller’s object after save
 * changes nothing stored.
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
  const row: SituationVersionRow = {
    situation_id: fields.situation_id,
    version_number: fields.version_number,
    built_on_version: fields.built_on_version,
    shape_version: fields.shape_version,
    idempotency_key: fields.idempotency_key,
    written_by: fields.written_by,
    change_kind: fields.change_kind,
    belongs_to_person_id: fields.belongs_to_person_id,
    caused_by: deep_copy_json(fields.caused_by),
    numbers_first_recorded: deep_copy_json(fields.numbers_first_recorded),
    why: fields.why,
    when: fields.when,
    where_the_work_stands: fields.where_the_work_stands,
    partners: deep_copy_json(fields.partners),
    payload: deep_copy_json(fields.payload),
  };
  if (fields.team !== undefined) {
    row.team = fields.team;
  }
  return row;
}

export function version_row_has_minimum_spec_fields(
  row: SituationVersionRow,
): boolean {
  return REQUIRED_VERSION_ROW_KEYS.every((key) => key in row);
}

/**
 * The content a retry must match (R44): what the write decided, not when it
 * landed or which version it built on. Two writes with the same key but a
 * different content are not one intent.
 */
export function the_content_of_a_write(write: {
  shape_version: number;
  written_by: string;
  change_kind: string;
  belongs_to_person_id: string;
  caused_by: unknown;
  numbers_first_recorded: unknown;
  why: string;
  partners: unknown;
  payload: unknown;
}): string {
  return JSON.stringify([
    write.shape_version,
    write.written_by,
    write.change_kind,
    write.belongs_to_person_id,
    write.caused_by,
    write.numbers_first_recorded,
    write.why,
    write.partners,
    write.payload,
  ]);
}

/** The same content, read from a stored version row. */
export function the_content_of_a_version_row(row: SituationVersionRow): string {
  return the_content_of_a_write({
    shape_version: row.shape_version,
    written_by: row.written_by,
    change_kind: row.change_kind,
    belongs_to_person_id: row.belongs_to_person_id,
    caused_by: row.caused_by,
    numbers_first_recorded: row.numbers_first_recorded,
    why: row.why,
    partners: row.partners,
    payload: row.payload,
  });
}
