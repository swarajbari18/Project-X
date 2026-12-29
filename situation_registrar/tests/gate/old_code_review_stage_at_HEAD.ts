/**
 * The stage resolver and review-recorder wiring at HEAD, kept as a test
 * fixture: both fix the running stage to "local" whatever TEND_STAGE says, so
 * beta records Level B and a missing or unknown TEND_STAGE falls back to local.
 * It is the old code the law names as a broken version for EX-R90 and EX-R90b.
 * It uses the real product review recorder and is test code; no product file
 * imports it.
 */
import {
  create_product_review_recorder,
  type ProductReviewRecorder,
  type ReviewStage,
} from "../../review_evidence/product_review_recorder";

/** The old resolver: fixed local stage regardless of the configuration. */
export function stage_from_configuration_at_HEAD(_env: {
  TEND_STAGE?: unknown;
}): "local" {
  return "local";
}

/**
 * The old composition wiring: read the stage through the old resolver and
 * build the real product review recorder from it, with builder recording on.
 */
export function create_the_review_recorder_from_configuration_at_HEAD(
  env: { TEND_STAGE?: unknown } = {},
): ProductReviewRecorder {
  const stage: ReviewStage = stage_from_configuration_at_HEAD(env);
  return create_product_review_recorder({
    stage,
    level_b_recording: true,
  });
}
