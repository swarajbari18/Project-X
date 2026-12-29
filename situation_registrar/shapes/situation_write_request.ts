import {
  create_refused_write_result,
  create_refused_write_result_with_rule_id,
} from "./refuse_and_fault_result";
import type { RefusedOrFaultWriteResult } from "./refuse_and_fault_result";
import {
  CURRENT_SITUATION_WRITE_SHAPE_VERSION,
  situation_write_shape_version_is_accepted_by_new_code,
  situation_write_shape_version_is_accepted_by_old_code,
} from "./write_shape_versions";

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

/** How strong a recorded number is; a better source raises an existing row. */
export type NumberSource = "business_system" | "person_confirmed" | "typed_only";

/**
 * The opened-for record a situation was opened with. It is fixed at version 1:
 * a later write cannot change it (R46). The reason is one of “opened for”,
 * “handed on from” or “central”.
 */
export type StoredOpenedFor = {
  opened_for_reason: string;
  opened_for_situation_id: string;
  opened_for_request_id: string;
  opened_for_question: string;
  opened_for_deadline: string;
};

export type NumberFirstRecorded = {
  number_kind: "order" | "incident";
  number: string;
  source: NumberSource;
};

/** What caused a version: a person, an outside system, a time, a rule, or a claim. */
export type CausedBy = {
  kind:
    | "person"
    | "outside_system"
    | "time"
    | "rule"
    | "claim_from_another_situation";
  person_id?: string;
  situation_id?: string;
  request_id?: string;
  detail?: string;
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
  caused_by: CausedBy;
  belongs_to_person_id?: string;
  team?: string;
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
  "caused_by",
  "belongs_to_person_id",
  "team",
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

const CAUSED_BY_KINDS = new Set<string>([
  "person",
  "outside_system",
  "time",
  "rule",
  "claim_from_another_situation",
]);

export type CreateSituationWriteRequestResult =
  | { ok: true; write: SituationWriteRequest }
  | RefusedOrFaultWriteResult;

function read_optional_non_empty_string(
  record: Record<string, unknown>,
  field: string,
): { ok: true; value: string | undefined } | { ok: false } {
  if (!(field in record)) {
    return { ok: true, value: undefined };
  }
  const value = record[field];
  if (typeof value !== "string" || value.length === 0) {
    return { ok: false };
  }
  return { ok: true, value };
}

function read_caused_by(
  raw: unknown,
): { ok: true; caused_by: CausedBy } | { ok: false; detail: string } {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, detail: "caused_by must be an object naming a kind." };
  }
  const record = raw as Record<string, unknown>;
  if (typeof record.kind !== "string" || !CAUSED_BY_KINDS.has(record.kind)) {
    return {
      ok: false,
      detail:
        "caused_by.kind must be person, outside_system, time, rule, or claim_from_another_situation.",
    };
  }
  const caused_by: CausedBy = { kind: record.kind as CausedBy["kind"] };
  for (const field of ["person_id", "situation_id", "request_id", "detail"] as const) {
    if (field in record) {
      const value = record[field];
      if (typeof value !== "string" || value.length === 0) {
        return {
          ok: false,
          detail: `caused_by.${field} must be a non-empty string when present.`,
        };
      }
      caused_by[field] = value;
    }
  }
  if (caused_by.kind === "claim_from_another_situation" && caused_by.situation_id === undefined) {
    return {
      ok: false,
      detail:
        "caused_by of kind claim_from_another_situation must name the sending situation_id.",
    };
  }
  return { ok: true, caused_by };
}

/**
 * Named create door for a situation write request.
 * Product code must not bypass this door with a raw object treated as valid.
 */
export function create_situation_write_request(
  raw: unknown,
): CreateSituationWriteRequestResult {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return create_refused_write_result_with_rule_id(
      "shape_wrong",
      "R36",
      "Situation write body must be a plain object.",
    );
  }

  const record = raw as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!ALLOWED_WRITE_BODY_KEYS.has(key)) {
      return create_refused_write_result_with_rule_id(
        "shape_wrong",
        "R81",
        key === "causer_person_id"
          ? "Situation write body carries causer_person_id; the shape has caused_by and belongs_to_person_id instead."
          : `Situation write body carries unknown field ${key}.`,
      );
    }
  }

  if ("shop_id" in record || "business_id" in record) {
    return create_refused_write_result_with_rule_id(
      "shape_wrong",
      "R81",
      "Situation write body must not carry a shop or business id.",
    );
  }

  const shape_version = record.shape_version;
  if (typeof shape_version !== "number" || !Number.isInteger(shape_version)) {
    return create_refused_write_result_with_rule_id(
      "shape_wrong",
      "R82",
      "shape_version must be an integer.",
    );
  }
  if (!situation_write_shape_version_is_accepted_by_new_code(shape_version)) {
    return create_refused_write_result_with_rule_id(
      shape_version > CURRENT_SITUATION_WRITE_SHAPE_VERSION
        ? "unknown_shape_version"
        : "shape_wrong",
      "R82",
      `shape_version ${shape_version} is not accepted by this registrar code.`,
    );
  }

  if (typeof record.situation_id !== "string" || record.situation_id.length === 0) {
    return create_refused_write_result_with_rule_id(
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
    return create_refused_write_result_with_rule_id(
      "shape_wrong",
      "R81",
      "built_on_version must be a non-negative integer.",
    );
  }
  if (
    typeof record.idempotency_key !== "string" ||
    record.idempotency_key.length === 0
  ) {
    return create_refused_write_result_with_rule_id(
      "shape_wrong",
      "R81",
      "idempotency_key must be a non-empty string.",
    );
  }
  if (
    typeof record.written_by !== "string" ||
    !WRITTEN_BY_PARTS.has(record.written_by)
  ) {
    return create_refused_write_result_with_rule_id(
      "shape_wrong",
      "R81",
      "written_by must name a Tend part that may author a situation write.",
    );
  }
  if (typeof record.change_kind !== "string" || record.change_kind.length === 0) {
    return create_refused_write_result_with_rule_id(
      "shape_wrong",
      "R81",
      "change_kind must be a non-empty string.",
    );
  }

  const caused = read_caused_by(record.caused_by);
  if (!caused.ok) {
    return create_refused_write_result_with_rule_id(
      "shape_wrong",
      "R81",
      caused.detail,
    );
  }

  const person = read_optional_non_empty_string(record, "belongs_to_person_id");
  if (!person.ok) {
    return create_refused_write_result_with_rule_id(
      "shape_wrong",
      "R81",
      "belongs_to_person_id must be a non-empty string when present.",
    );
  }
  const team = read_optional_non_empty_string(record, "team");
  if (!team.ok) {
    return create_refused_write_result_with_rule_id(
      "shape_wrong",
      "R5",
      "team must be a non-empty string when present.",
    );
  }
  if (record.built_on_version === 0) {
    if (team.value === undefined && person.value === undefined) {
      return create_refused_write_result_with_rule_id(
        "shape_wrong",
        "R5",
        "A first version must carry the person it belongs to or the team that owns it while unassigned.",
      );
    }
  } else if (team.value !== undefined) {
    return create_refused_write_result_with_rule_id(
      "shape_wrong",
      "R5",
      `A later version (built on ${record.built_on_version}) must not carry a team; the team is set by the first version and never changes.`,
    );
  }

  if (!Array.isArray(record.numbers_first_recorded)) {
    return create_refused_write_result_with_rule_id(
      "shape_wrong",
      "R81",
      "numbers_first_recorded must be a list (empty when none).",
    );
  }
  const numbers_first_recorded: NumberFirstRecorded[] = [];
  for (const entry of record.numbers_first_recorded) {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      return create_refused_write_result_with_rule_id(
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
      return create_refused_write_result_with_rule_id(
        "shape_wrong",
        "R81",
        "numbers_first_recorded.number_kind must be order or incident.",
      );
    }
    if (typeof number_entry.number !== "string" || number_entry.number.length === 0) {
      return create_refused_write_result_with_rule_id(
        "shape_wrong",
        "R81",
        "numbers_first_recorded.number must be a non-empty string.",
      );
    }
    if (
      "source" in number_entry &&
      number_entry.source !== "business_system" &&
      number_entry.source !== "person_confirmed" &&
      number_entry.source !== "typed_only"
    ) {
      // A present source of any other value, including a non-string, is the
      // shape check’s refuse; a missing or empty one is the parts check’s.
      if (
        number_entry.source !== undefined &&
        number_entry.source !== ""
      ) {
        return create_refused_write_result_with_rule_id(
          "shape_wrong",
          "R81",
          "numbers_first_recorded.source must be business_system, person_confirmed, or typed_only.",
        );
      }
    }
    numbers_first_recorded.push({
      number_kind: number_entry.number_kind,
      number: number_entry.number,
      // A missing or empty source is left to the parts check (R12).
      source: (number_entry.source ?? "") as NumberFirstRecorded["source"],
    });
  }
  if (typeof record.why !== "string" || record.why.length === 0) {
    return create_refused_write_result_with_rule_id(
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
    return create_refused_write_result_with_rule_id(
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
    return create_refused_write_result_with_rule_id(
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
      return create_refused_write_result_with_rule_id(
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
    caused_by: caused.caused_by,
    numbers_first_recorded,
    why: record.why,
    partners: JSON.parse(JSON.stringify(record.partners)) as Record<string, unknown>,
    payload: JSON.parse(JSON.stringify(record.payload)) as Record<string, unknown>,
  };
  if (person.value !== undefined) {
    write.belongs_to_person_id = person.value;
  }
  if (team.value !== undefined) {
    write.team = team.value;
  }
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
    return create_refused_write_result(
      "shape_wrong",
      "R36",
      "Situation write body must be a plain object.",
    );
  }
  const record = raw as Record<string, unknown>;
  const shape_version = record.shape_version;
  if (typeof shape_version !== "number" || !Number.isInteger(shape_version)) {
    return create_refused_write_result(
      "shape_wrong",
      "R82",
      "shape_version must be an integer.",
    );
  }
  if (!situation_write_shape_version_is_accepted_by_old_code(shape_version)) {
    return create_refused_write_result(
      "unknown_shape_version",
      "R82",
      "Old registrar code refuses a newer shape_version.",
    );
  }
  return create_situation_write_request(raw);
}
