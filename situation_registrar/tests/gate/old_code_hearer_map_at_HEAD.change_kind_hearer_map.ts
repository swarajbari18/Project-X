/**
 * This file is the hearer map at HEAD, kept as a test fixture: it wakes the
 * situation worker for an answered-from-holds save and sends every update
 * worth telling to memory instead of the person’s communication layer. It is
 * the old code the law names as a broken version for the hearer rows
 * (“a map that wakes the situation worker for answered-from-holds and sends
 * every update to memory”). It is test code; no product file imports it.
 */
import type { SituationWriteRequest } from "../../shapes/situation_write_request";

export function acting_hearers_at_HEAD(write: SituationWriteRequest): string[] | null {
  const kind = write.change_kind;
  if (kind === "answered_from_holds") {
    return ["situation_worker", "memory_and_knowledge"];
  }
  if (kind === "update_worth_telling") {
    return ["memory_and_knowledge"];
  }
  return null;
}
