import type { PendingNoticeRow } from "../shapes/pending_notice_row";
import {
  pending_notice_row_uniqueness_key,
} from "../shapes/pending_notice_row";
import {
  pending_notice_uniqueness_key_string,
} from "../shapes/pending_notice_uniqueness_contract";
import type { SituationVersionRow } from "../shapes/version_row_contract";
import type { SituationWaitRow } from "../shapes/situation_wait_row";
import type { WhereTheWorkStands } from "../shapes/situation_write_request";
import type { TipReadOutcome, TipSnapshot } from "./tip_snapshot";
import {
  copy_tip_snapshot,
  type SituationTipStoreDoor,
} from "./read_tip_snapshot_for_situation";

export type SituationSaveStepName =
  | "begin_transaction"
  | "append_version_row"
  | "write_wait_rows_for_this_save"
  | "build_and_write_pending_notice_rows"
  | "commit"
  | "rollback";

/**
 * Open save transaction on one situation’s store.
 * Staging only lands on commit; abandon/rollback leaves tip unchanged.
 */
export type SituationSaveTransaction = {
  situation_id: string;
  append_version_row: (row: SituationVersionRow) => void;
  upsert_wait_row: (row: SituationWaitRow) => void;
  insert_pending_notice_row: (row: PendingNoticeRow) => void;
  commit: () => void;
  rollback: () => void;
  /** Crash-before-commit fixture: drop staging without commit. */
  abandon_without_commit: () => void;
  read_staged_version_numbers: () => number[];
  read_staged_pending_count: () => number;
};

export type SituationStoreForSaveDoor = SituationTipStoreDoor & {
  begin_situation_save_transaction: (
    situation_id: string,
  ) => SituationSaveTransaction;
  read_version_row: (
    situation_id: string,
    version_number: number,
  ) => SituationVersionRow | undefined;
  list_version_rows: (situation_id: string) => SituationVersionRow[];
  list_wait_rows: (situation_id: string) => SituationWaitRow[];
  list_open_wait_rows: (situation_id: string) => SituationWaitRow[];
  list_pending_notice_rows: (situation_id: string) => PendingNoticeRow[];
  read_current_understanding: (situation_id: string) => string;
  read_belongs_to_person_id: (situation_id: string) => string;
  list_pending_acting_hearers_for_version: (
    situation_id: string,
    version_number: number,
  ) => string[];
  list_pending_freshness_hearers_for_version: (
    situation_id: string,
    version_number: number,
  ) => string[];
  list_undelivered_pending_notice_rows: (
    situation_id: string,
  ) => PendingNoticeRow[];
  mark_pending_notice_delivered: (input: {
    situation_id: string;
    version_number: number;
    hearer: string;
    notice_kind: string;
  }) => { ok: true; already_marked: boolean } | { ok: false };
  has_open_situation_save_transaction: () => boolean;
  /** Gate / crash fixtures. */
  fail_next_pending_notice_insert: () => void;
  record_save_step: (step: SituationSaveStepName) => void;
  save_steps_recorded: () => SituationSaveStepName[];
  clear_save_steps_recorded: () => void;
  situation_save_call_count: () => number;
  record_that_situation_save_was_called: () => void;
  saved_version_count: () => number;
  set_tip: (situation_id: string, tip: TipSnapshot) => void;
  seed_version_row: (row: SituationVersionRow) => void;
  seed_wait_row: (row: SituationWaitRow) => void;
  mark_unavailable: () => void;
  mark_available: () => void;
  /** Rejected-strategy probes on the save path; deliver counter moves in notice_delivery. */
  person_file_write_count: () => number;
  register_write_count: () => number;
  notice_deliver_count: () => number;
  record_notice_deliver_attempt: () => void;
  ai_invoke_count: () => number;
  writer_hearer_invoke_count: () => number;
};

type CommittedSituation = {
  tip: TipSnapshot;
  versions: Map<number, SituationVersionRow>;
  waits: Map<string, SituationWaitRow>;
  pending: PendingNoticeRow[];
};

const FRESHNESS_HEARERS = new Set(["person_file", "register"]);

export function create_in_memory_situation_store_for_save(options?: {
  unavailable?: boolean;
  tips_by_situation_id?: Record<string, TipSnapshot>;
}): SituationStoreForSaveDoor {
  const situations = new Map<string, CommittedSituation>();
  let unavailable = options?.unavailable === true;
  let save_calls = 0;
  let notice_delivers = 0;
  let fail_pending_once = false;
  const save_steps: SituationSaveStepName[] = [];
  let open_tx: SituationSaveTransaction | null = null;

  function note_save_step(step: SituationSaveStepName): void {
    if (save_steps[save_steps.length - 1] !== step) {
      save_steps.push(step);
    }
  }

  for (const [situation_id, tip] of Object.entries(
    options?.tips_by_situation_id ?? {},
  )) {
    situations.set(situation_id, {
      tip: copy_tip_snapshot(tip),
      versions: new Map(),
      waits: new Map(),
      pending: [],
    });
  }

  function ensure_situation(situation_id: string): CommittedSituation {
    let current = situations.get(situation_id);
    if (current === undefined) {
      current = {
        tip: { newest_version: 0, idempotency_keys_recent: {} },
        versions: new Map(),
        waits: new Map(),
        pending: [],
      };
      situations.set(situation_id, current);
    }
    return current;
  }

  const door: SituationStoreForSaveDoor = {
    read_tip_snapshot_for_situation(situation_id: string): TipReadOutcome {
      if (unavailable) {
        return { ok: false, reason: "store_unavailable" };
      }
      return { ok: true, tip: copy_tip_snapshot(ensure_situation(situation_id).tip) };
    },
    set_tip(situation_id: string, tip: TipSnapshot): void {
      const current = ensure_situation(situation_id);
      current.tip = copy_tip_snapshot(tip);
    },
    mark_unavailable(): void {
      unavailable = true;
    },
    mark_available(): void {
      unavailable = false;
    },
    saved_version_count(): number {
      let sum = 0;
      for (const situation of situations.values()) {
        sum += situation.tip.newest_version;
      }
      return sum;
    },
    record_that_situation_save_was_called(): void {
      save_calls += 1;
    },
    situation_save_call_count(): number {
      return save_calls;
    },
    fail_next_pending_notice_insert(): void {
      fail_pending_once = true;
    },
    record_save_step(step: SituationSaveStepName): void {
      save_steps.push(step);
    },
    save_steps_recorded(): SituationSaveStepName[] {
      return [...save_steps];
    },
    clear_save_steps_recorded(): void {
      save_steps.length = 0;
    },
    seed_version_row(row: SituationVersionRow): void {
      const current = ensure_situation(row.situation_id);
      if (current.versions.has(row.version_number)) {
        throw new Error(
          `Cannot seed version ${row.version_number} for ${row.situation_id}: that version row already exists and must never be rewritten.`,
        );
      }
      current.versions.set(row.version_number, structured_clone_version(row));
      if (row.version_number > current.tip.newest_version) {
        current.tip.newest_version = row.version_number;
      }
      current.tip.idempotency_keys_recent[row.idempotency_key] =
        row.version_number;
      current.tip.where_the_work_stands =
        row.where_the_work_stands as WhereTheWorkStands;
    },
    seed_wait_row(row: SituationWaitRow): void {
      ensure_situation(row.situation_id).waits.set(row.wait_id, { ...row });
    },
    read_version_row(situation_id, version_number) {
      const row = situations.get(situation_id)?.versions.get(version_number);
      return row === undefined ? undefined : structured_clone_version(row);
    },
    list_version_rows(situation_id) {
      const current = situations.get(situation_id);
      if (current === undefined) return [];
      return [...current.versions.values()]
        .sort((a, b) => a.version_number - b.version_number)
        .map(structured_clone_version);
    },
    list_wait_rows(situation_id) {
      const current = situations.get(situation_id);
      if (current === undefined) return [];
      return [...current.waits.values()].map((row) => ({ ...row }));
    },
    list_open_wait_rows(situation_id) {
      return door
        .list_wait_rows(situation_id)
        .filter((row) => row.open_or_ended === "open");
    },
    read_current_understanding(situation_id) {
      const current = situations.get(situation_id);
      if (current === undefined) return "";
      let understanding = "";
      for (const row of [...current.versions.values()].sort(
        (a, b) => a.version_number - b.version_number,
      )) {
        const value = row.payload.current_understanding;
        if (typeof value === "string") understanding = value;
      }
      return understanding;
    },
    read_belongs_to_person_id(situation_id) {
      return ensure_situation(situation_id).tip.belongs_to_person_id ?? "";
    },
    list_pending_notice_rows(situation_id) {
      const current = situations.get(situation_id);
      if (current === undefined) return [];
      return current.pending.map((row) => ({ ...row }));
    },
    list_pending_acting_hearers_for_version(situation_id, version_number) {
      return door
        .list_pending_notice_rows(situation_id)
        .filter(
          (row) =>
            row.version_number === version_number &&
            !FRESHNESS_HEARERS.has(row.hearer),
        )
        .map((row) => row.hearer);
    },
    list_pending_freshness_hearers_for_version(situation_id, version_number) {
      return door
        .list_pending_notice_rows(situation_id)
        .filter(
          (row) =>
            row.version_number === version_number &&
            FRESHNESS_HEARERS.has(row.hearer),
        )
        .map((row) => row.hearer);
    },
    list_undelivered_pending_notice_rows(situation_id) {
      return door
        .list_pending_notice_rows(situation_id)
        .filter((row) => row.delivered === false);
    },
    mark_pending_notice_delivered(input) {
      const current = situations.get(input.situation_id);
      if (current === undefined) {
        return { ok: false };
      }
      const row = current.pending.find(
        (pending) =>
          pending.version_number === input.version_number &&
          pending.hearer === input.hearer &&
          pending.notice_kind === input.notice_kind,
      );
      if (row === undefined) {
        return { ok: false };
      }
      if (row.delivered) {
        return { ok: true, already_marked: true };
      }
      row.delivered = true;
      row.attempt_count += 1;
      return { ok: true, already_marked: false };
    },
    has_open_situation_save_transaction() {
      return open_tx !== null;
    },
    person_file_write_count: () => 0,
    register_write_count: () => 0,
    notice_deliver_count: () => notice_delivers,
    record_notice_deliver_attempt() {
      notice_delivers += 1;
    },
    ai_invoke_count: () => 0,
    writer_hearer_invoke_count: () => 0,
    begin_situation_save_transaction(
      situation_id: string,
    ): SituationSaveTransaction {
      if (open_tx !== null) {
        throw new Error(
          `A situation save transaction is already open for ${open_tx.situation_id}; one situation store handles one save at a time.`,
        );
      }
      if (unavailable) {
        throw new Error(
          `Situation store is unavailable; cannot begin save for ${situation_id}.`,
        );
      }

      const committed = ensure_situation(situation_id);
      const staged_versions = new Map<number, SituationVersionRow>();
      const staged_waits = new Map<string, SituationWaitRow>();
      const staged_pending: PendingNoticeRow[] = [];
      let active = true;

      door.record_that_situation_save_was_called();
      note_save_step("begin_transaction");

      const tx: SituationSaveTransaction = {
        situation_id,
        append_version_row(row: SituationVersionRow): void {
          assert_active();
          note_save_step("append_version_row");
          if (row.situation_id !== situation_id) {
            throw new Error(
              `Append version refused: row situation ${row.situation_id} does not match open transaction ${situation_id}.`,
            );
          }
          if (
            committed.versions.has(row.version_number) ||
            staged_versions.has(row.version_number)
          ) {
            throw new Error(
              `Append version refused: version ${row.version_number} already exists for ${situation_id}; old versions must never be rewritten.`,
            );
          }
          if (row.version_number !== committed.tip.newest_version + 1) {
            throw new Error(
              `Append version refused: expected version ${committed.tip.newest_version + 1} after tip ${committed.tip.newest_version}, got ${row.version_number}.`,
            );
          }
          staged_versions.set(
            row.version_number,
            structured_clone_version(row),
          );
        },
        upsert_wait_row(row: SituationWaitRow): void {
          assert_active();
          note_save_step("write_wait_rows_for_this_save");
          if (row.situation_id !== situation_id) {
            throw new Error(
              `Wait row refused: situation ${row.situation_id} does not match open transaction ${situation_id}.`,
            );
          }
          staged_waits.set(row.wait_id, { ...row });
        },
        insert_pending_notice_row(row: PendingNoticeRow): void {
          assert_active();
          note_save_step("build_and_write_pending_notice_rows");
          if (fail_pending_once) {
            fail_pending_once = false;
            throw new Error(
              `Pending notice insert failed mid-transaction for situation ${situation_id} version ${row.version_number} hearer ${row.hearer}.`,
            );
          }
          if (row.situation_id !== situation_id) {
            throw new Error(
              `Pending notice refused: situation ${row.situation_id} does not match open transaction ${situation_id}.`,
            );
          }
          const key = pending_notice_uniqueness_key_string(
            pending_notice_row_uniqueness_key(row),
          );
          const exists_committed = committed.pending.some(
            (existing) =>
              pending_notice_uniqueness_key_string(
                pending_notice_row_uniqueness_key(existing),
              ) === key,
          );
          const exists_staged = staged_pending.some(
            (existing) =>
              pending_notice_uniqueness_key_string(
                pending_notice_row_uniqueness_key(existing),
              ) === key,
          );
          if (exists_committed || exists_staged) {
            throw new Error(
              `Pending notice uniqueness violated for (${row.situation_id}, ${row.version_number}, ${row.hearer}, ${row.notice_kind}).`,
            );
          }
          staged_pending.push({ ...row });
        },
        commit(): void {
          assert_active();
          for (const [number, row] of staged_versions) {
            committed.versions.set(number, structured_clone_version(row));
            committed.tip.newest_version = Math.max(
              committed.tip.newest_version,
              number,
            );
            committed.tip.idempotency_keys_recent[row.idempotency_key] = number;
            committed.tip.where_the_work_stands =
              row.where_the_work_stands as WhereTheWorkStands;
            if (row.belongs_to_person_id.length > 0) {
              committed.tip.belongs_to_person_id = row.belongs_to_person_id;
            }
          }
          for (const [wait_id, row] of staged_waits) {
            committed.waits.set(wait_id, { ...row });
          }
          for (const row of staged_pending) {
            committed.pending.push({ ...row });
          }
          note_save_step("commit");
          active = false;
          open_tx = null;
        },
        rollback(): void {
          if (!active) return;
          note_save_step("rollback");
          active = false;
          open_tx = null;
          staged_versions.clear();
          staged_waits.clear();
          staged_pending.length = 0;
        },
        abandon_without_commit(): void {
          tx.rollback();
        },
        read_staged_version_numbers(): number[] {
          return [...staged_versions.keys()];
        },
        read_staged_pending_count(): number {
          return staged_pending.length;
        },
      };

      function assert_active(): void {
        if (!active) {
          throw new Error(
            `Situation save transaction for ${situation_id} is no longer open.`,
          );
        }
      }

      open_tx = tx;
      return tx;
    },
  };

  return door;
}

function structured_clone_version(
  row: SituationVersionRow,
): SituationVersionRow {
  return {
    situation_id: row.situation_id,
    version_number: row.version_number,
    built_on_version: row.built_on_version,
    shape_version: row.shape_version,
    idempotency_key: row.idempotency_key,
    written_by: row.written_by,
    change_kind: row.change_kind,
    belongs_to_person_id: row.belongs_to_person_id,
    caused_by: JSON.parse(JSON.stringify(row.caused_by)),
    numbers_first_recorded: row.numbers_first_recorded.map((entry) => ({
      ...entry,
    })),
    why: row.why,
    when: row.when,
    where_the_work_stands: row.where_the_work_stands,
    partners: JSON.parse(JSON.stringify(row.partners)),
    payload: JSON.parse(JSON.stringify(row.payload)),
    ...(row.team !== undefined ? { team: row.team } : {}),
  };
}
