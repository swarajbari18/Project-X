import {
  create_situation_write_request,
  type CreateSituationWriteRequestResult,
  type SituationWriteRequest,
} from "../shapes/shapes_door";
import type { RefusedOrFaultWriteResult } from "../shapes/shapes_door";

export type CheckWriteShapeResult =
  | { ok: true; write: SituationWriteRequest }
  | RefusedOrFaultWriteResult;

/**
 * Refuse when the write’s shape is wrong. Uses the named create door —
 * handwritten runtime checks, no Zod.
 */
export function check_write_shape(raw: unknown): CheckWriteShapeResult {
  const created: CreateSituationWriteRequestResult =
    create_situation_write_request(raw);
  if (!created.ok) {
    return created;
  }
  return { ok: true, write: created.write };
}
