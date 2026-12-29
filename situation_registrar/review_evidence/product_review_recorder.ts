/**
 * Level A = permanent product evidence (ledger, refusal, notice status, owed
 * write landing), stored beside the situation in its SQLite.
 * Level B = temporary workbench microscope when recording is on; never the
 * business product database; stripped in beta and production.
 */

import type {
  ProductEvidencePoint,
  ProductEvidencePointKind,
  ProductEvidenceRecord,
} from "./product_evidence_store";
import {
  PRODUCT_EVIDENCE_POINT_KINDS,
  append_product_evidence_point,
  read_product_evidence_points,
} from "./product_evidence_store";

export {
  PRODUCT_EVIDENCE_POINT_KINDS,
  append_product_evidence_point,
  read_product_evidence_points,
};
export type {
  ProductEvidencePoint,
  ProductEvidencePointKind,
  ProductEvidenceRecord,
};

/**
 * The A-notice Level A point: delivery status with the law’s fields
 * (attempt_count, last try time, last failure reason, next try time) when
 * available.
 */
export type LevelANoticePoint = Extract<
  ProductEvidencePoint,
  { kind: "A-notice" }
>;

/** Compatibility name for the Level A point union. */
export type LevelAPoint = ProductEvidencePoint;


export type LevelBPoint =
  | {
      kind: "B-door";
      door: string;
      moment: "went_in" | "came_out";
    }
  | {
      kind: "B-refuse";
      reason_kind: string;
      rule_id?: string;
    }
  | {
      kind: "B-changed";
      what: string;
    }
  | {
      kind: "B-cross";
      to_hearer: string;
      situation_id: string;
      version_number: number;
    };

export type ReviewStage = "local" | "simulation" | "beta" | "production";

/**
 * R90: the running stage comes from the run-time configuration variable
 * TEND_STAGE. Missing or unknown is treated as production, never local.
 */
export function stage_from_configuration(env: {
  TEND_STAGE?: unknown;
}): ReviewStage {
  const stage = env?.TEND_STAGE;
  if (
    stage === "local" ||
    stage === "simulation" ||
    stage === "beta" ||
    stage === "production"
  ) {
    return stage;
  }
  return "production";
}

export type ProductReviewRecorder = {
  stage: ReviewStage;
  level_b_is_enabled: () => boolean;
  is_business_product_database: () => false;
  level_a_points: () => ProductEvidencePoint[];
  level_b_points: () => LevelBPoint[];
  record_level_a: (point: ProductEvidencePoint) => void;
  record_level_b: (point: LevelBPoint) => void;
  record_builder_door: (door: string, moment: "went_in" | "came_out") => void;
  record_builder_refusal: (reason_kind: string, rule_id?: string) => void;
  record_builder_change: (what: string) => void;
  record_builder_crossing: (input: {
    to_hearer: string;
    situation_id: string;
    version_number: number;
  }) => void;
};

export function create_product_review_recorder(options: {
  stage: ReviewStage;
  level_b_recording: boolean;
  /** When given, each Level A point is also written beside the situation. */
  append_level_a?: (point: ProductEvidencePoint) => void;
}): ProductReviewRecorder {
  const level_a: ProductEvidencePoint[] = [];
  const level_b: LevelBPoint[] = [];
  const level_b_enabled =
    options.level_b_recording &&
    (options.stage === "local" || options.stage === "simulation");

  return {
    stage: options.stage,
    level_b_is_enabled: () => level_b_enabled,
    is_business_product_database: () => false,
    level_a_points: () => [...level_a],
    level_b_points: () => [...level_b],
    record_level_a(point) {
      level_a.push(point);
      options.append_level_a?.(point);
    },
    record_level_b(point) {
      if (!level_b_enabled) return;
      level_b.push(point);
    },
    record_builder_door(door, moment) {
      if (!level_b_enabled) return;
      level_b.push({ kind: "B-door", door, moment });
    },
    record_builder_refusal(reason_kind, rule_id) {
      if (!level_b_enabled) return;
      level_b.push({
        kind: "B-refuse",
        reason_kind,
        ...(rule_id !== undefined ? { rule_id } : {}),
      });
    },
    record_builder_change(what) {
      if (!level_b_enabled) return;
      level_b.push({ kind: "B-changed", what });
    },
    record_builder_crossing(input) {
      if (!level_b_enabled) return;
      level_b.push({
        kind: "B-cross",
        to_hearer: input.to_hearer,
        situation_id: input.situation_id,
        version_number: input.version_number,
      });
    },
  };
}
