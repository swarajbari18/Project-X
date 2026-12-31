/**
 * Level A = permanent product evidence (ledger, refuse, notice status).
 * Level B = temporary workbench microscope when recording is on; never the
 * business product database; stripped in beta/production builds.
 */

export const LEVEL_A_KINDS = ["A-version", "A-refuse", "A-notice"] as const;
export type LevelAKind = (typeof LEVEL_A_KINDS)[number];

export type LevelAPoint =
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
    }
  | {
      kind: "A-notice";
      situation_id: string;
      version_number: number;
      hearer: string;
      notice_kind: string;
      status: "delivered" | "still_pending";
    };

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

export type ProductReviewRecorder = {
  stage: ReviewStage;
  level_b_is_enabled: () => boolean;
  is_business_product_database: () => false;
  level_a_points: () => LevelAPoint[];
  level_b_points: () => LevelBPoint[];
  record_level_a: (point: LevelAPoint) => void;
  record_level_b: (point: LevelBPoint) => void;
  b_door: (door: string, moment: "went_in" | "came_out") => void;
  b_refuse: (reason_kind: string, rule_id?: string) => void;
  b_changed: (what: string) => void;
  b_cross: (input: {
    to_hearer: string;
    situation_id: string;
    version_number: number;
  }) => void;
};

export function create_product_review_recorder(options: {
  stage: ReviewStage;
  level_b_recording: boolean;
}): ProductReviewRecorder {
  const level_a: LevelAPoint[] = [];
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
    },
    record_level_b(point) {
      if (!level_b_enabled) return;
      level_b.push(point);
    },
    b_door(door, moment) {
      if (!level_b_enabled) return;
      level_b.push({ kind: "B-door", door, moment });
    },
    b_refuse(reason_kind, rule_id) {
      if (!level_b_enabled) return;
      level_b.push({ kind: "B-refuse", reason_kind, rule_id });
    },
    b_changed(what) {
      if (!level_b_enabled) return;
      level_b.push({ kind: "B-changed", what });
    },
    b_cross(input) {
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
