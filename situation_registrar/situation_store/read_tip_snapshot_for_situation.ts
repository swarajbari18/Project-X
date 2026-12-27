import type { TipReadOutcome, TipSnapshot } from "./tip_snapshot";

/**
 * Only door write_checks uses to read tip. Checks never open SQLite.
 * Real Durable Object storage is later; gate uses an in-memory fixture behind this door.
 */
export type SituationTipStoreDoor = {
  read_tip_snapshot_for_situation: (situation_id: string) => TipReadOutcome;
};

export function read_tip_snapshot_for_situation(
  door: SituationTipStoreDoor,
  situation_id: string,
): TipReadOutcome {
  return door.read_tip_snapshot_for_situation(situation_id);
}

export function create_in_memory_situation_tip_store(options?: {
  unavailable?: boolean;
  tips_by_situation_id?: Record<string, TipSnapshot>;
}): SituationTipStoreDoor & {
  set_tip: (situation_id: string, tip: TipSnapshot) => void;
  mark_unavailable: () => void;
  mark_available: () => void;
  saved_version_count: () => number;
  record_that_situation_save_was_called: () => void;
  situation_save_call_count: () => number;
} {
  const tips: Record<string, TipSnapshot> = {
    ...(options?.tips_by_situation_id ?? {}),
  };
  let unavailable = options?.unavailable === true;
  let save_calls = 0;

  return {
    read_tip_snapshot_for_situation(situation_id: string): TipReadOutcome {
      if (unavailable) {
        return { ok: false, reason: "store_unavailable" };
      }
      const tip = tips[situation_id];
      if (tip === undefined) {
        return {
          ok: true,
          tip: {
            newest_version: 0,
            idempotency_keys_recent: {},
          },
        };
      }
      const copy: TipSnapshot = {
        newest_version: tip.newest_version,
        idempotency_keys_recent: { ...tip.idempotency_keys_recent },
      };
      if (tip.where_the_work_stands !== undefined) {
        copy.where_the_work_stands = tip.where_the_work_stands;
      }
      return { ok: true, tip: copy };
    },
    set_tip(situation_id: string, tip: TipSnapshot): void {
      const copy: TipSnapshot = {
        newest_version: tip.newest_version,
        idempotency_keys_recent: { ...tip.idempotency_keys_recent },
      };
      if (tip.where_the_work_stands !== undefined) {
        copy.where_the_work_stands = tip.where_the_work_stands;
      }
      tips[situation_id] = copy;
    },
    mark_unavailable(): void {
      unavailable = true;
    },
    mark_available(): void {
      unavailable = false;
    },
    saved_version_count(): number {
      return Object.values(tips).reduce(
        (sum, tip) => sum + tip.newest_version,
        0,
      );
    },
    record_that_situation_save_was_called(): void {
      save_calls += 1;
    },
    situation_save_call_count(): number {
      return save_calls;
    },
  };
}
