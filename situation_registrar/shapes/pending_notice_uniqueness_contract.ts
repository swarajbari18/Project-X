/**
 * Pending-notice uniqueness: one row per
 * (situation_id, version_number, hearer, notice_kind, from_situation_id),
 * an absent from_situation_id being the empty string (R85).
 * Insert behaviour is situation_save (piece 2); this is the contract.
 */
export type PendingNoticeUniquenessKey = {
  situation_id: string;
  version_number: number;
  hearer: string;
  notice_kind: string;
  /** Present on an owed-arrival row: the situation the arrival came from. */
  from_situation_id?: string;
};

export function create_pending_notice_uniqueness_key(
  fields: PendingNoticeUniquenessKey,
): PendingNoticeUniquenessKey {
  if (
    typeof fields.situation_id !== "string" ||
    fields.situation_id.length === 0 ||
    typeof fields.hearer !== "string" ||
    fields.hearer.length === 0 ||
    typeof fields.notice_kind !== "string" ||
    fields.notice_kind.length === 0 ||
    typeof fields.version_number !== "number" ||
    !Number.isInteger(fields.version_number) ||
    (fields.from_situation_id !== undefined &&
      typeof fields.from_situation_id !== "string")
  ) {
    throw new Error(
      "Pending notice uniqueness key must name situation, version, hearer, notice kind, and from-situation (a string, empty or absent when the row is not an owed arrival).",
    );
  }
  return {
    situation_id: fields.situation_id,
    version_number: fields.version_number,
    hearer: fields.hearer,
    notice_kind: fields.notice_kind,
    from_situation_id: fields.from_situation_id ?? "",
  };
}

export function pending_notice_uniqueness_key_string(
  key: PendingNoticeUniquenessKey,
): string {
  return `${key.situation_id}\0${key.version_number}\0${key.hearer}\0${key.notice_kind}\0${key.from_situation_id ?? ""}`;
}

/**
 * Contract check: a set of keys may hold at most one entry per five-tuple.
 */
export function pending_notice_keys_preserve_uniqueness(
  keys: PendingNoticeUniquenessKey[],
): boolean {
  const seen = new Set<string>();
  for (const key of keys) {
    const token = pending_notice_uniqueness_key_string(key);
    if (seen.has(token)) {
      return false;
    }
    seen.add(token);
  }
  return true;
}
