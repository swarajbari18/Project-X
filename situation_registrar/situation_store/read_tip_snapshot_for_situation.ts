import type { TipReadOutcome, TipSnapshot } from "./tip_snapshot";

/**
 * Only door write_checks uses to read tip. Checks never open SQLite.
 * The real store answers from the situation object’s own SQLite; the gate
 * fixture below is an in-process stand-in behind the same door.
 */
export type SituationTipStoreDoor = {
  read_tip_snapshot_for_situation: (situation_id: string) => TipReadOutcome;
  /**
   * The open wait ids on this situation, for the wait parts check (R50).
   * A store that holds waits answers it; a bare tip harness that models no
   * waits leaves it out, and the write checks then see no open waits.
   */
  list_open_wait_ids_for_situation?: (situation_id: string) => string[];
};

export function read_tip_snapshot_for_situation(
  door: SituationTipStoreDoor,
  situation_id: string,
): TipReadOutcome {
  return door.read_tip_snapshot_for_situation(situation_id);
}

export function copy_tip_snapshot(tip: TipSnapshot): TipSnapshot {
  const fields = {
    idempotency_keys_recent: { ...tip.idempotency_keys_recent },
    ...(tip.belongs_to_person_id !== undefined
      ? { belongs_to_person_id: tip.belongs_to_person_id }
      : {}),
    ...(tip.unfinished_owed_writes_by_key !== undefined
      ? {
          unfinished_owed_writes_by_key: {
            ...tip.unfinished_owed_writes_by_key,
          },
        }
      : {}),
    ...(tip.content_of_recent_keys !== undefined
      ? { content_of_recent_keys: { ...tip.content_of_recent_keys } }
      : {}),
  };
  return tip.has_a_saved_version
    ? {
        ...fields,
        has_a_saved_version: true,
        newest_version: tip.newest_version,
        where_the_work_stands: tip.where_the_work_stands,
      }
    : { ...fields, has_a_saved_version: false, newest_version: 0 };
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
            has_a_saved_version: false,
            newest_version: 0,
            idempotency_keys_recent: {},
          },
        };
      }
      return { ok: true, tip: copy_tip_snapshot(tip) };
    },
    list_open_wait_ids_for_situation(): string[] {
      return [];
    },
    set_tip(situation_id: string, tip: TipSnapshot): void {
      tips[situation_id] = copy_tip_snapshot(tip);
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
