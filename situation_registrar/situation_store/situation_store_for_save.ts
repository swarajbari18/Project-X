import type { PendingNoticeRow } from "../shapes/shapes_door";
import {
  create_pending_notice_row,
  pending_notice_row_uniqueness_key,
} from "../shapes/shapes_door";
import {
  pending_notice_uniqueness_key_string,
} from "../shapes/shapes_door";
import { HEARER_SITUATION_WORKER } from "../situation_save/run_situation_save";
import type { AnOwedArrivalNoticeKind } from "./store_an_owed_arrival";
import type { CountASendAgainstTheBudgetOutcome } from "./count_a_send_against_the_budget";
import {
  the_most_sends_between_one_pair_in_a_day,
  the_send_budget_window_in_milliseconds,
} from "./count_a_send_against_the_budget";
import { create_refused_write_result_with_rule_id } from "../shapes/shapes_door";
import type { RefusedOrFaultWriteResult } from "../shapes/shapes_door";
import type { SituationVersionRow } from "../shapes/shapes_door";
import type { SituationWaitRow } from "../shapes/shapes_door";
import type { StoredOpenedFor, WhereTheWorkStands } from "../shapes/shapes_door";
import {
  create_saved_change_entry,
  create_saved_change_record,
  saved_change_value_text,
  type SavedChangeEntry,
  type SavedChangeRecord,
} from "../shapes/shapes_door";
import type {
  ProductEvidencePoint,
  ProductEvidenceRecord,
} from "../review_evidence/product_review_recorder";
import type { TipReadOutcome, TipSnapshot } from "./tip_snapshot";
import { where_an_arrival_for_this_situation_should_go } from "./read_where_an_arrival_should_go";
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
  /**
   * Commits the staging (R16): `count_the_send_before_the_rows` runs first;
   * when it answers a refusal, nothing staged is applied and only its stored
   * refusal row stays.
   */
  commit: (
    count_the_send_before_the_rows?: () => RefusedOrFaultWriteResult | undefined,
  ) => SavedChangeRecord;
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
  list_open_wait_ids_for_situation: (situation_id: string) => string[];
  where_an_arrival_for_this_situation_should_go: (situation_id: string) => string;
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
  /** The opened-for record fixed at version 1, or nothing (R46). */
  read_the_stored_opened_for: (
    situation_id: string,
  ) => StoredOpenedFor | undefined;
  /** The situation’s present person, or empty (R37). */
  read_present_person_for_situation: (
    situation_id: string,
  ) => string | Promise<string>;
  append_product_evidence_point: (
    point: ProductEvidencePoint,
    recorded_at: string,
  ) => { sequence_number: number };
  read_product_evidence_points: () =>
    | { ok: true; rows: ProductEvidenceRecord[] }
    | { ok: false; reason: "cannot_read"; detail: string };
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
  /** R104: the undelivered rows with their last-try fields, or a typed cannot-read. */
  read_undelivered_notice_rows: (situation_id: string) =>
    | { ok: true; rows: PendingNoticeRow[] }
    | { ok: false; reason: "cannot_read"; detail: string };
  /**
   * R80: the double keeps the old counting the gate names as its broken
   * version: a try is counted only when it succeeds, by the mark.
   */
  count_the_failed_try_on_a_pending_notice: (input: {
    situation_id: string;
    version_number: number;
    hearer: string;
    notice_kind: string;
    from_situation_id?: string;
    tried_at: string;
    failure_reason: string;
  }) => { ok: true; attempt_count: number } | { ok: false };
  keep_the_next_delivery_try_time: (input: {
    situation_id: string;
    next_try_time: string;
  }) => void;
  clear_the_next_delivery_try_time: (situation_id: string) => void;
  count_a_send_against_the_budget: (input: {
    receiving_situation_id: string;
    sending_situation_id: string;
    sent_at: string;
  }) => CountASendAgainstTheBudgetOutcome;
  store_an_owed_arrival: (input: {
    situation_id: string;
    from_situation_id: string;
    version_number: number;
    notice_kind: AnOwedArrivalNoticeKind;
  }) => { ok: true; already_stored: boolean };
  mark_pending_notice_delivered: (input: {
    situation_id: string;
    version_number: number;
    hearer: string;
    notice_kind: string;
    /** The fifth part of the row’s identity (R85); absent is the empty string. */
    from_situation_id?: string;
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
  const sends: {
    situation_id: string;
    from_situation_id: string;
    sent_at: string;
    outcome: string;
  }[] = [];
  const product_evidence: ProductEvidenceRecord[] = [];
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
        tip: { has_a_saved_version: false, newest_version: 0, idempotency_keys_recent: {} },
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
    where_an_arrival_for_this_situation_should_go(situation_id: string): string {
      return where_an_arrival_for_this_situation_should_go({
        situation_id,
        versions: door.list_version_rows(situation_id),
      });
    },
    list_open_wait_ids_for_situation(situation_id: string): string[] {
      const current = situations.get(situation_id);
      if (current === undefined) return [];
      return [...current.waits.values()]
        .filter((row) => row.open_or_ended === "open")
        .map((row) => row.wait_id);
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
      // The tip carries the person the saved version belongs to, as the real
      // store’s read does; a seed is a saved version.
      current.tip = {
        has_a_saved_version: true,
        newest_version: Math.max(current.tip.newest_version, row.version_number),
        where_the_work_stands: row.where_the_work_stands as WhereTheWorkStands,
        idempotency_keys_recent: {
          ...current.tip.idempotency_keys_recent,
          [row.idempotency_key]: row.version_number,
        },
        ...(row.belongs_to_person_id.length > 0 ||
        current.tip.belongs_to_person_id !== undefined
          ? {
              belongs_to_person_id:
                row.belongs_to_person_id.length > 0
                  ? row.belongs_to_person_id
                  : current.tip.belongs_to_person_id,
            }
          : {}),
      };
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
    read_the_stored_opened_for(situation_id) {
      const version_one = situations.get(situation_id)?.versions.get(1);
      if (version_one === undefined) {
        return undefined;
      }
      const partners = version_one.partners;
      const text = (field: string): string =>
        typeof partners[field] === "string" ? (partners[field] as string) : "";
      const opened_for: StoredOpenedFor = {
        opened_for_reason: text("opened_for_reason"),
        opened_for_situation_id: text("opened_for_situation_id"),
        opened_for_request_id: text("opened_for_request_id"),
        opened_for_question: text("opened_for_question"),
        opened_for_deadline: text("opened_for_deadline"),
      };
      const is_an_opened_for_situation =
        opened_for.opened_for_reason.length > 0 ||
        opened_for.opened_for_situation_id.length > 0;
      return is_an_opened_for_situation ? opened_for : undefined;
    },
    read_present_person_for_situation(situation_id) {
      return door.read_belongs_to_person_id(situation_id);
    },
    append_product_evidence_point(point, recorded_at) {
      const record: ProductEvidenceRecord = {
        sequence_number: product_evidence.length + 1,
        point: JSON.parse(JSON.stringify(point)) as ProductEvidencePoint,
        recorded_at,
      };
      product_evidence.push(record);
      return { sequence_number: record.sequence_number };
    },
    read_product_evidence_points() {
      return {
        ok: true,
        rows: product_evidence.map((record) => ({
          sequence_number: record.sequence_number,
          point: JSON.parse(JSON.stringify(record.point)) as ProductEvidencePoint,
          recorded_at: record.recorded_at,
        })),
      };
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
    read_undelivered_notice_rows(situation_id) {
      return {
        ok: true,
        rows: door.list_undelivered_pending_notice_rows(situation_id),
      };
    },
    count_the_failed_try_on_a_pending_notice(input) {
      // The double keeps the old counting the gate names as its broken
      // version: a failed try is not counted; only a successful mark counts.
      const row = ensure_situation(input.situation_id).pending.find(
        (pending) =>
          pending.version_number === input.version_number &&
          pending.hearer === input.hearer &&
          pending.notice_kind === input.notice_kind &&
          (pending.from_situation_id ?? "") ===
            (input.from_situation_id ?? ""),
      );
      if (row === undefined) return { ok: false };
      return { ok: true, attempt_count: row.attempt_count };
    },
    keep_the_next_delivery_try_time(input) {
      for (const row of ensure_situation(input.situation_id).pending) {
        if (!row.delivered) row.next_delivery_try_time = input.next_try_time;
      }
    },
    clear_the_next_delivery_try_time(situation_id) {
      for (const row of ensure_situation(situation_id).pending) {
        if (!row.delivered) delete row.next_delivery_try_time;
      }
    },
    count_a_send_against_the_budget(input) {
      const cutoff =
        Date.parse(input.sent_at) - the_send_budget_window_in_milliseconds;
      const counted_in_the_window = sends.filter(
        (send) =>
          send.situation_id === input.receiving_situation_id &&
          send.from_situation_id === input.sending_situation_id &&
          send.outcome === "counted" &&
          Date.parse(send.sent_at) >= cutoff &&
          Date.parse(send.sent_at) <= Date.parse(input.sent_at),
      );
      if (
        counted_in_the_window.length >=
        the_most_sends_between_one_pair_in_a_day
      ) {
        sends.push({
          situation_id: input.receiving_situation_id,
          from_situation_id: input.sending_situation_id,
          sent_at: input.sent_at,
          outcome: "refused_send_budget_spent",
        });
        return create_refused_write_result_with_rule_id(
          "send_budget_spent",
          "R16",
          `Situation ${input.sending_situation_id} already sent ${the_most_sends_between_one_pair_in_a_day} times to ${input.receiving_situation_id} in the 24 hours before ${input.sent_at}; this send is refused and stored as a refusal.`,
        );
      }
      sends.push({
        situation_id: input.receiving_situation_id,
        from_situation_id: input.sending_situation_id,
        sent_at: input.sent_at,
        outcome: "counted",
      });
      return { ok: true, counted: true };
    },
    store_an_owed_arrival(input) {
      const destination = ensure_situation(input.situation_id);
      const exists = destination.pending.some(
        (row) =>
          row.version_number === input.version_number &&
          row.hearer === HEARER_SITUATION_WORKER &&
          row.notice_kind === input.notice_kind &&
          (row.from_situation_id ?? "") === input.from_situation_id,
      );
      if (exists) {
        return { ok: true, already_stored: true };
      }
      destination.pending.push(
        create_pending_notice_row({
          situation_id: input.situation_id,
          version_number: input.version_number,
          hearer: HEARER_SITUATION_WORKER,
          notice_kind: input.notice_kind,
          from_situation_id: input.from_situation_id,
          delivered: false,
          attempt_count: 0,
        }),
      );
      return { ok: true, already_stored: false };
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
          pending.notice_kind === input.notice_kind &&
          // The fifth part of the row’s identity (R85): an owed arrival is
          // marked apart from another that differs only in origin.
          (pending.from_situation_id ?? "") === (input.from_situation_id ?? ""),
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
        commit(count_the_send_before_the_rows?): SavedChangeRecord {
          assert_active();
          if (count_the_send_before_the_rows !== undefined) {
            const refusal = count_the_send_before_the_rows();
            if (refusal !== undefined) {
              // R16: the count refused (its refusal row is already in this
              // store’s send rows); nothing staged is applied.
              note_save_step("commit");
              active = false;
              open_tx = null;
              return create_saved_change_record([]);
            }
          }
          const record: SavedChangeEntry[] = [];
          for (const [number, row] of staged_versions) {
            for (const [field, value] of Object.entries(row as Record<string, unknown>)) {
              record.push(
                create_saved_change_entry({
                  table: "version_rows",
                  row: `${row.situation_id}:${number}`,
                  field,
                  new: saved_change_value_text(value),
                }),
              );
            }
            committed.versions.set(number, structured_clone_version(row));
            committed.tip = {
              has_a_saved_version: true,
              newest_version: Math.max(committed.tip.newest_version, number),
              where_the_work_stands: row.where_the_work_stands as WhereTheWorkStands,
              idempotency_keys_recent: {
                ...committed.tip.idempotency_keys_recent,
                [row.idempotency_key]: number,
              },
              ...(row.belongs_to_person_id.length > 0 ||
              committed.tip.belongs_to_person_id !== undefined
                ? {
                    belongs_to_person_id:
                      row.belongs_to_person_id.length > 0
                        ? row.belongs_to_person_id
                        : committed.tip.belongs_to_person_id,
                  }
                : {}),
            };
          }
          for (const [wait_id, row] of staged_waits) {
            const before = committed.waits.get(wait_id);
            for (const [field, value] of Object.entries(row as Record<string, unknown>)) {
              if (before !== undefined && (before as Record<string, unknown>)[field] === value) {
                continue;
              }
              record.push(
                create_saved_change_entry({
                  table: "wait_rows",
                  row: wait_id,
                  field,
                  ...(before !== undefined
                    ? { old: saved_change_value_text((before as Record<string, unknown>)[field]) }
                    : {}),
                  new: saved_change_value_text(value),
                }),
              );
            }
            committed.waits.set(wait_id, { ...row });
          }
          for (const row of staged_pending) {
            for (const [field, value] of Object.entries(row as Record<string, unknown>)) {
              record.push(
                create_saved_change_entry({
                  table: "pending_notice_rows",
                  row: `${row.situation_id}:${row.version_number}:${row.hearer}:${row.notice_kind}`,
                  field,
                  new: saved_change_value_text(value),
                }),
              );
            }
            committed.pending.push({ ...row });
          }
          note_save_step("commit");
          active = false;
          open_tx = null;
          return create_saved_change_record(record);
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
