import type { PendingNoticeRow } from "../shapes/shapes_door";
import type { SituationTipStoreDoor } from "./read_tip_snapshot_for_situation";

/**
 * The part of the Situation store door shared with notice_delivery. The
 * in-memory situation store and all test controls live in test code (R96).
 */
export type SituationStoreForSaveDoor = SituationTipStoreDoor & {
  list_pending_notice_rows: (situation_id: string) => PendingNoticeRow[];
  mark_pending_notice_delivered: (input: {
    situation_id: string;
    version_number: number;
    hearer: string;
    notice_kind: string;
    from_situation_id?: string;
  }) => { ok: true; already_marked: boolean } | { ok: false };
};
