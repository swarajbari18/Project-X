/**
 * Pending-notice uniqueness: one row per
 * (situation_id, version_number, hearer, notice_kind).
 * Insert behaviour is situation_save (piece 2); this is the contract.
 */
export type PendingNoticeUniquenessKey = {
  situation_id: string;
  version_number: number;
  hearer: string;
  notice_kind: string;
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
    !Number.isInteger(fields.version_number)
  ) {
    throw new Error(
      "Pending notice uniqueness key must name situation, version, hearer, and notice kind.",
    );
  }
  return {
    situation_id: fields.situation_id,
    version_number: fields.version_number,
    hearer: fields.hearer,
    notice_kind: fields.notice_kind,
  };
}

export function pending_notice_uniqueness_key_string(
  key: PendingNoticeUniquenessKey,
): string {
  return `${key.situation_id}\0${key.version_number}\0${key.hearer}\0${key.notice_kind}`;
}

/**
 * Contract check: a set of keys may hold at most one entry per four-tuple.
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
