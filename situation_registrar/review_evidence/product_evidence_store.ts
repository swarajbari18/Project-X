import type { StoreSqlExecutor } from "../shapes/shapes_door";

/**
 * Level A: Tend’s permanent product evidence, rows in the situation’s own
 * SQLite beside its versions, waits and pending rows (R89). The table:
 *   product_evidence_points(
 *     sequence_number INTEGER PRIMARY KEY AUTOINCREMENT,
 *     point_kind TEXT NOT NULL,
 *     point_fields_json TEXT NOT NULL,
 *     recorded_at TEXT NOT NULL
 *   )
 */

export const PRODUCT_EVIDENCE_POINT_KINDS = [
  "A-version",
  "A-refuse",
  "A-notice",
  "A-owed-write",
] as const;

export type ProductEvidencePointKind =
  (typeof PRODUCT_EVIDENCE_POINT_KINDS)[number];

export type ProductEvidencePoint =
  | {
      kind: "A-version";
      situation_id: string;
      version_number: number;
      change_kind: string;
      written_by: string;
    }
  | {
      kind: "A-refuse";
      reason_kind: string;
      rule_id: string;
    }
  | {
      kind: "A-notice";
      situation_id: string;
      version_number: number;
      hearer: string;
      notice_kind: string;
      status: "delivered" | "still_pending";
      attempt_count?: number;
      last_try_time?: string;
      last_failure_reason?: string;
      next_delivery_try_time?: string;
    }
  | {
      kind: "A-owed-write";
      store: "person_file" | "business_register";
      version_number: number;
      tries: number;
      landed: boolean;
    };

export type ProductEvidenceRecord = {
  sequence_number: number;
  point: ProductEvidencePoint;
  recorded_at: string;
};

/** Append one Level A point to the situation’s own SQLite, in append order. */
export function append_product_evidence_point(
  executor: StoreSqlExecutor,
  point: ProductEvidencePoint,
  recorded_at: string,
): { sequence_number: number } {
  executor.run(
    `INSERT INTO product_evidence_points
       (point_kind, point_fields_json, recorded_at)
     VALUES (?, ?, ?)`,
    point.kind,
    JSON.stringify(point),
    recorded_at,
  );
  const inserted = executor.read_one<{ sequence_number: number }>(
    "SELECT last_insert_rowid() AS sequence_number",
  );
  return { sequence_number: inserted?.sequence_number ?? 0 };
}

/** Read every Level A point from the situation’s SQLite in append order. */
export function read_product_evidence_points(
  executor: StoreSqlExecutor,
): ProductEvidenceRecord[] {
  const rows = executor.read_all<{
    sequence_number: number;
    point_kind: string;
    point_fields_json: string;
    recorded_at: string;
  }>(
    `SELECT sequence_number, point_kind, point_fields_json, recorded_at
       FROM product_evidence_points
      ORDER BY sequence_number ASC`,
  );
  return rows.map((row) => {
    const parsed: unknown = JSON.parse(row.point_fields_json);
    if (
      parsed === null ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      throw new Error(
        `Level A point row ${row.sequence_number} does not hold a point object.`,
      );
    }
    return {
      sequence_number: row.sequence_number,
      point: parsed as ProductEvidencePoint,
      recorded_at: row.recorded_at,
    };
  });
}
