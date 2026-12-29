/**
 * This file is HEAD’s shape module content, unchanged, kept as a test fixture:
 * it is the old code the law names as a broken version for the shape rows
 * (“the shape-2 text … and a body with causer_person_id accepted”). It is test
 * code; no product file imports it.
 */
import {
  create_refused_write_result,
  type RefusedOrFaultWriteResult,
} from "../../shapes/refuse_and_fault_result";
import {
  CURRENT_SITUATION_WRITE_SHAPE_VERSION,
  situation_write_shape_version_is_accepted_by_new_code,
} from "../../shapes/write_shape_versions";

export type WrittenByPart =
  | "conversation_manager"
  | "situation_worker"
  | "memory_link_keeper"
  | "memory_cleaner";

export type WhereTheWorkStands =
  | "running"
  | "waiting"
  | "blocked"
  | "completed";

export type NumberFirstRecorded = {
  number_kind: "order" | "incident";
  number: string;
};

/**
 * One situation write body after it has passed the named create door.
 * Business is fixed by which Durable Object runs — no shop id in the body.
 */
export type SituationWriteRequest = {
  shape_version: number;
  situation_id: string;
  built_on_version: number;
  idempotency_key: string;
  written_by: WrittenByPart;
  change_kind: string;
  causer_person_id: string;
  numbers_first_recorded: NumberFirstRecorded[];
  why: string;
  where_the_work_stands_after?: WhereTheWorkStands;
  partners: Record<string, unknown>;
  payload: Record<string, unknown>;
};

const ALLOWED_WRITE_BODY_KEYS = new Set([
  "shape_version",
  "situation_id",
  "built_on_version",
  "idempotency_key",
  "written_by",
  "change_kind",
  "causer_person_id",
  "numbers_first_recorded",
  "why",
  "where_the_work_stands_after",
  "partners",
  "payload",
]);

const WRITTEN_BY_PARTS = new Set<string>([
  "conversation_manager",
  "situation_worker",
  "memory_link_keeper",
  "memory_cleaner",
]);

const WHERE_THE_WORK_STANDS_VALUES = new Set<string>([
  "running",
  "waiting",
  "blocked",
  "completed",
]);

export type CreateSituationWriteRequestResult =
  | { ok: true; write: SituationWriteRequest }
  | RefusedOrFaultWriteResult;

/**
 * Named create door for a situation write request.
 * Product code must not bypass this door with a raw object treated as valid.
 */
export function create_situation_write_request(
  raw: unknown,
): CreateSituationWriteRequestResult {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return create_refused_write_result(
      "shape_wrong",
      "R36",
      "Situation write body must be a plain object.",
    );
  }

  const record = raw as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!ALLOWED_WRITE_BODY_KEYS.has(key)) {
      return create_refused_write_result(
        "shape_wrong",
        "R81",
        `Situation write body carries unknown field ${key}.`,
      );
    }
  }

  if ("shop_id" in record || "business_id" in record) {
    return create_refused_write_result(
      "shape_wrong",
      "R81",
      "Situation write body must not carry a shop or business id.",
    );
  }

  const shape_version = record.shape_version;
  if (typeof shape_version !== "number" || !Number.isInteger(shape_version)) {
    return create_refused_write_result(
      "shape_wrong",
      "R82",
      "shape_version must be an integer.",
    );
  }
  if (!situation_write_shape_version_is_accepted_by_new_code(shape_version)) {
    return create_refused_write_result(
      shape_version > CURRENT_SITUATION_WRITE_SHAPE_VERSION
        ? "unknown_shape_version"
        : "shape_wrong",
      "R82",
      `shape_version ${shape_version} is not accepted by this registrar code.`,
    );
  }

  if (typeof record.situation_id !== "string" || record.situation_id.length === 0) {
    return create_refused_write_result(
      "shape_wrong",
      "R81",
      "situation_id must be a non-empty string.",
    );
  }
  if (
    typeof record.built_on_version !== "number" ||
    !Number.isInteger(record.built_on_version) ||
    record.built_on_version < 0
  ) {
    return create_refused_write_result(
      "shape_wrong",
      "R81",
      "built_on_version must be a non-negative integer.",
    );
  }
  if (
    typeof record.idempotency_key !== "string" ||
    record.idempotency_key.length === 0
  ) {
    return create_refused_write_result(
      "shape_wrong",
      "R81",
      "idempotency_key must be a non-empty string.",
    );
  }
  if (
    typeof record.written_by !== "string" ||
    !WRITTEN_BY_PARTS.has(record.written_by)
  ) {
    return create_refused_write_result(
      "shape_wrong",
      "R81",
      "written_by must name a Tend part that may author a situation write.",
    );
  }
  if (typeof record.change_kind !== "string" || record.change_kind.length === 0) {
    return create_refused_write_result(
      "shape_wrong",
      "R81",
      "change_kind must be a non-empty string.",
    );
  }
  if (
    typeof record.causer_person_id !== "string" ||
    record.causer_person_id.length === 0
  ) {
    return create_refused_write_result(
      "shape_wrong",
      "R81",
      "causer_person_id is required on every situation write.",
    );
  }
  if (!Array.isArray(record.numbers_first_recorded)) {
    return create_refused_write_result(
      "shape_wrong",
      "R81",
      "numbers_first_recorded must be a list (empty when none).",
    );
  }
  const numbers_first_recorded: NumberFirstRecorded[] = [];
  for (const entry of record.numbers_first_recorded) {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      return create_refused_write_result(
        "shape_wrong",
        "R81",
        "Each numbers_first_recorded entry must be an object.",
      );
    }
    const number_entry = entry as Record<string, unknown>;
    if (
      number_entry.number_kind !== "order" &&
      number_entry.number_kind !== "incident"
    ) {
      return create_refused_write_result(
        "shape_wrong",
        "R81",
        "numbers_first_recorded.number_kind must be order or incident.",
      );
    }
    if (typeof number_entry.number !== "string" || number_entry.number.length === 0) {
      return create_refused_write_result(
        "shape_wrong",
        "R81",
        "numbers_first_recorded.number must be a non-empty string.",
      );
    }
    numbers_first_recorded.push({
      number_kind: number_entry.number_kind,
      number: number_entry.number,
    });
  }
  if (typeof record.why !== "string" || record.why.length === 0) {
    return create_refused_write_result(
      "shape_wrong",
      "R81",
      "why must be a non-empty reason tag.",
    );
  }
  if (
    record.partners === null ||
    typeof record.partners !== "object" ||
    Array.isArray(record.partners)
  ) {
    return create_refused_write_result(
      "shape_wrong",
      "R81",
      "partners must be an object.",
    );
  }
  if (
    record.payload === null ||
    typeof record.payload !== "object" ||
    Array.isArray(record.payload)
  ) {
    return create_refused_write_result(
      "shape_wrong",
      "R81",
      "payload must be an object.",
    );
  }

  let where_the_work_stands_after: WhereTheWorkStands | undefined;
  if ("where_the_work_stands_after" in record) {
    if (
      typeof record.where_the_work_stands_after !== "string" ||
      !WHERE_THE_WORK_STANDS_VALUES.has(record.where_the_work_stands_after)
    ) {
      return create_refused_write_result(
        "shape_wrong",
        "R81",
        "where_the_work_stands_after must be running, waiting, blocked, or completed.",
      );
    }
    where_the_work_stands_after =
      record.where_the_work_stands_after as WhereTheWorkStands;
  }

  const write: SituationWriteRequest = {
    shape_version,
    situation_id: record.situation_id,
    built_on_version: record.built_on_version,
    idempotency_key: record.idempotency_key,
    written_by: record.written_by as WrittenByPart,
    change_kind: record.change_kind,
    causer_person_id: record.causer_person_id,
    numbers_first_recorded,
    why: record.why,
    partners: { ...(record.partners as Record<string, unknown>) },
    payload: { ...(record.payload as Record<string, unknown>) },
  };
  if (where_the_work_stands_after !== undefined) {
    write.where_the_work_stands_after = where_the_work_stands_after;
  }
  return { ok: true, write };
}

/** Old-code shape path for Exact: code that only accepts up through previous. */
export function create_situation_write_request_as_old_code(
  raw: unknown,
): CreateSituationWriteRequestResult {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return create_refused_write_result("shape_wrong", "R36");
  }
  const record = raw as Record<string, unknown>;
  const shape_version = record.shape_version;
  if (typeof shape_version !== "number" || !Number.isInteger(shape_version)) {
    return create_refused_write_result("shape_wrong", "R82");
  }
  if (shape_version > PREVIOUS_FOR_OLD_CODE) {
    return create_refused_write_result(
      "unknown_shape_version",
      "R82",
      "Old registrar code refuses a newer shape_version.",
    );
  }
  return create_situation_write_request(raw);
}

const PREVIOUS_FOR_OLD_CODE = 1;
