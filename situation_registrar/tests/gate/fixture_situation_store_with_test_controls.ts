/**
 * Test-only fixture: the in-memory situation store and tip store with their
 * test controls (seed, set tip, fail next, counters, unavailable, staged reads).
 * Product code holds none of these (R96).
 */
import type { PendingNoticeRow } from "../../shapes/shapes_door";
import {
  create_pending_notice_row,
  pending_notice_row_uniqueness_key,
} from "../../shapes/shapes_door";
import {
  pending_notice_uniqueness_key_string,
} from "../../shapes/shapes_door";
import { HEARER_SITUATION_WORKER } from "../../situation_save/run_situation_save";
import type { AnOwedArrivalNoticeKind } from "../../situation_store/store_an_owed_arrival";
import type { CountASendAgainstTheBudgetOutcome } from "../../situation_store/count_a_send_against_the_budget";
import {
  the_most_sends_between_one_pair_in_a_day,
  the_send_budget_window_in_milliseconds,
} from "../../situation_store/count_a_send_against_the_budget";
import { create_refused_write_result_with_rule_id } from "../../shapes/shapes_door";
import type { RefusedOrFaultWriteResult } from "../../shapes/shapes_door";
import type { SituationVersionRow } from "../../shapes/shapes_door";
import type { SituationWaitRow } from "../../shapes/shapes_door";
import type { StoredOpenedFor, WhereTheWorkStands } from "../../shapes/shapes_door";
import {
  create_saved_change_entry,
  create_saved_change_record,
  saved_change_value_text,
  type SavedChangeEntry,
  type SavedChangeRecord,
} from "../../shapes/shapes_door";
import type {
  ProductEvidencePoint,
  ProductEvidenceRecord,
} from "../../review_evidence/product_review_recorder";
import type { TipReadOutcome, TipSnapshot } from "../../situation_store/tip_snapshot";
import { where_an_arrival_for_this_situation_should_go } from "../../situation_store/read_where_an_arrival_should_go";
import {
  copy_tip_snapshot,
  type SituationTipStoreDoor,
} from "../../situation_store/read_tip_snapshot_for_situation";


import type { BusinessRegisterDoor } from "../../save_path_freshness/business_register_door";
import type { PersonFileDoor } from "../../save_path_freshness/person_file_door";
import {
  check_a_stop_switch_throw,
  type StopSwitchName,
  type StopSwitchScope,
  type StopSwitchUse,
} from "../../stop_switches/the_two_stop_switches";


import {
  HEARER_MEMORY_AND_KNOWLEDGE,
} from "../../situation_save/change_kind_hearer_map";
import type {
  HearerDoor,
  HearerDoorRegistry,
  HearerStandInBindings,
  TypedNoticePayload,
} from "../../notice_delivery/hearer_door";
import type { DeliveryRetryAlarmDoor } from "../../notice_delivery/delivery_retry_alarm_door";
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
            !row.delivered &&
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
            !row.delivered &&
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
            // Stage the row before failing so a rollback that leaves staged
            // rows behind is visible to the caller's staged-pending count.
            staged_pending.push({ ...row });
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

export type InMemoryBusinessRegisterDoor = BusinessRegisterDoor & {
  write_attempt_count: () => number;
  fail_next_write: () => void;
  clear_fail_next_write: () => void;
  /** How many hearers this door invoked: it invokes none, so it stays 0. */
  hearer_invoke_count: () => number;
  /**
   * Seed other situations already listed under a number.
   */
  seed_situations_under_number: (
    number_kind: "order" | "incident",
    number: string,
    situation_ids: string[],
  ) => void;
  /** Note a situation as created in the register, for the opened-for check. */
  note_a_created_situation: (situation_id: string) => void;
  /** A number row as stored, marked wrong or not (R11’s read-back). */
  read_a_number_row: (
    number_kind: "order" | "incident",
    number: string,
    situation_id: string,
  ) =>
    | {
        situation_id: string;
        source: string;
        marked_wrong: boolean;
        marked_wrong_by: string;
        marked_wrong_at: string;
      }
    | undefined;
};

function number_key(
  number_kind: "order" | "incident",
  number: string,
): string {
  return `${number_kind}:${number}`;
}

/**
 * Local double that obeys Spec append / no-op / fail shapes for register freshness.
 */
export function create_in_memory_business_register_door(): InMemoryBusinessRegisterDoor {
  const listings = new Map<string, string[]>();
  const marked_wrong_rows: {
    number_kind: "order" | "incident";
    number: string;
    situation_id: string;
    source: string;
    marked_wrong: boolean;
    marked_wrong_by: string;
    marked_wrong_at: string;
  }[] = [];
  const created_rows_written = new Map<string, Record<string, unknown>>();
  const link_rows_written = new Map<string, Record<string, unknown>>();
  const stop_switch_states = new Map<string, boolean>();
  const stop_switch_uses: StopSwitchUse[] = [];
  let attempts = 0;
  let fail_once = false;

  const switch_flags = (): {
    stop_saving: boolean;
    pause_notice_delivery: boolean;
  } => {
    let stop_saving = false;
    let pause_notice_delivery = false;
    for (const [key, is_on] of stop_switch_states) {
      if (!is_on) continue;
      if (key.startsWith("stop_saving|")) stop_saving = true;
      if (key.startsWith("pause_notice_delivery|")) pause_notice_delivery = true;
    }
    return { stop_saving, pause_notice_delivery };
  };

  return {
    async list_this_situation_under_number(input) {
      attempts += 1;
      if (fail_once) {
        fail_once = false;
        return { ok: false, reason: "register_write_failed" };
      }
      const key = number_key(input.number_kind, input.number);
      const current = listings.get(key) ?? [];
      if (!marked_wrong_rows.some(
        (row) =>
          row.number_kind === input.number_kind &&
          row.number === input.number &&
          row.situation_id === input.situation_id,
      )) {
        marked_wrong_rows.push({
          number_kind: input.number_kind,
          number: input.number,
          situation_id: input.situation_id,
          source: input.source,
          marked_wrong: false,
          marked_wrong_by: "",
          marked_wrong_at: "",
        });
      }
      if (current.includes(input.situation_id)) {
        return { ok: true, already_listed: true };
      }
      listings.set(key, [...current, input.situation_id]);
      return { ok: true, already_listed: false };
    },
    async situations_listed_under_number(number_kind, number) {
      return [...(listings.get(number_key(number_kind, number)) ?? [])];
    },
    async situation_is_listed_in_the_created_rows(situation_id) {
      return {
        ok: true,
        listed: created_rows_written.has(`situation:${situation_id}`),
      };
    },
    async count_open_problems() {
      const open = [...created_rows_written.values()].filter(
        (row) =>
          row.created_kind === "situation" &&
          row.open === true &&
          row.opened_for_situation_id === "",
      );
      return { ok: true, value: open.length };
    },
    async mark_number_row_wrong(input) {
      const row = marked_wrong_rows.find(
        (row) =>
          row.number_kind === input.number_kind &&
          row.number === input.number &&
          row.situation_id === input.situation_id,
      );
      if (row === undefined) {
        return { ok: false };
      }
      row.marked_wrong = true;
      row.marked_wrong_by = input.marked_by;
      row.marked_wrong_at = input.marked_at;
      return { ok: true };
    },
    async write_a_created_row(row) {
      const key = `${row.created_kind}:${row.created_id}`;
      const existing = created_rows_written.get(key);
      created_rows_written.set(key, { ...row, created_time: existing?.created_time ?? row.created_time });
      return { ok: true, already_written: existing !== undefined };
    },
    async write_a_link_row(row) {
      const key = `${row.first_situation_id}|${row.second_situation_id}|${row.reason}`;
      const existing = link_rows_written.get(key);
      link_rows_written.set(key, { ...row });
      return { ok: true, already_written: existing !== undefined };
    },
    async read_a_situation_for_a_look(input_for_the_read) {
      const numbers = marked_wrong_rows
        .filter((row) => row.situation_id === input_for_the_read.situation_id)
        .map((row) => ({
          number_kind: row.number_kind,
          number: row.number,
          source: row.source,
        }));
      const link_partners = [...link_rows_written.values()]
        .filter(
          (row) =>
            row.first_situation_id === input_for_the_read.situation_id ||
            row.second_situation_id === input_for_the_read.situation_id,
        )
        .map((row) => ({
          other_situation_id: String(
            row.first_situation_id === input_for_the_read.situation_id
              ? row.second_situation_id
              : row.first_situation_id,
          ),
          reason: String(row.reason),
        }));
      return { ok: true, belongs_to_person_id: "", numbers, link_partners };
    },
    async read_stop_switches() {
      return { ok: true as const, ...switch_flags() };
    },
    async throw_stop_switch(input) {
      const checked = check_a_stop_switch_throw(input.settings, input);
      if (!checked.ok) return checked;
      stop_switch_states.set(
        `${checked.switch_name}|${checked.scope}`,
        checked.turned_on,
      );
      const use: StopSwitchUse = {
        use_number: stop_switch_uses.length + 1,
        switch_name: checked.switch_name as StopSwitchName,
        scope: checked.scope as StopSwitchScope,
        turned_on: checked.turned_on,
        thrown_by_person_id: input.settings.person_id,
        thrown_by_role: input.settings.role,
        second_person_id: checked.second_person_id ?? "",
        thrown_at: input.thrown_at,
      };
      stop_switch_uses.push(use);
      return {
        ok: true as const,
        switch_name: checked.switch_name,
        scope: checked.scope,
        turned_on: checked.turned_on,
        ...switch_flags(),
      };
    },
    hearer_invoke_count: () => 0,
    note_a_created_situation(situation_id) {
      created_rows_written.set(`situation:${situation_id}`, {
        created_kind: "situation",
        created_id: situation_id,
        created_time: "t1",
        team: "",
        unassigned_mark: false,
        opened_for_situation_id: "",
        open: true,
      });
    },
    read_a_number_row(number_kind, number, situation_id) {
      const row = marked_wrong_rows.find(
        (row) =>
          row.number_kind === number_kind &&
          row.number === number &&
          row.situation_id === situation_id,
      );
      return row === undefined ? undefined : { ...row };
    },
    write_attempt_count() {
      return attempts;
    },
    fail_next_write() {
      fail_once = true;
    },
    clear_fail_next_write() {
      fail_once = false;
    },
    seed_situations_under_number(number_kind, number, situation_ids) {
      listings.set(number_key(number_kind, number), [...situation_ids]);
    },
  };
}


export type InMemoryPersonFileDoor = PersonFileDoor & {
  situation_ids_written_for_person: (person_id: string) => Promise<string[]>;
  write_attempt_count: () => number;
  fail_next_write: () => void;
  clear_fail_next_write: () => void;
};

/**
 * Local double that obeys Spec no-op / fail shapes for person-file freshness.
 */
export function create_in_memory_person_file_door(): InMemoryPersonFileDoor {
  const held = new Map<string, Map<string, number>>();
  let attempts = 0;
  let fail_once = false;

  function person_map(person_id: string): Map<string, number> {
    let map = held.get(person_id);
    if (map === undefined) {
      map = new Map();
      held.set(person_id, map);
    }
    return map;
  }

  return {
    async write_taken_in_situation_version(input) {
      attempts += 1;
      if (fail_once) {
        fail_once = false;
        return { ok: false, reason: "person_file_write_failed" };
      }
      const map = person_map(input.person_id);
      const existing = map.get(input.situation_id);
      if (existing !== undefined && existing >= input.version_number) {
        return { ok: true, already_held: existing === input.version_number };
      }
      map.set(input.situation_id, input.version_number);
      return { ok: true, already_held: false };
    },
    async version_held_for_situation(person_id, situation_id) {
      return held.get(person_id)?.get(situation_id);
    },
    async situation_ids_written_for_person(person_id) {
      return [...(held.get(person_id)?.keys() ?? [])];
    },
    write_attempt_count() {
      return attempts;
    },
    fail_next_write() {
      fail_once = true;
    },
    clear_fail_next_write() {
      fail_once = false;
    },
  };
}




// ---------------------------------------------------------------------------
// Test-only hearer doors and delivery-retry alarm door (R96)
// ---------------------------------------------------------------------------

export type TestHearerDoorRegistry = HearerDoorRegistry & {
  conversation_manager_invoke_count_for: (person_id: string) => number;
  conversation_manager_payloads_for: (person_id: string) => TypedNoticePayload[];
  invoke_count_for: (hearer_name: string) => number;
  apply_count_for: (hearer_name: string) => number;
  effect_count_for: (hearer_name: string) => number;
  total_invoke_count: () => number;
  payloads_for: (hearer_name: string) => TypedNoticePayload[];
  fail_hearer_next: (hearer_name: string) => void;
  fail_hearer_always: (hearer_name: string) => void;
  clear_hearer_failures: (hearer_name: string) => void;
  direct_intake_to_worker_call_count: () => number;
  record_direct_intake_to_worker_call: () => void;
};

type FixtureHearerState = {
  door: HearerDoor;
  invoke_count: number;
  apply_count: number;
  effect_count: number;
  payloads: TypedNoticePayload[];
  next_apply_fails: boolean;
  fail_always: boolean;
  applied_keys: Set<string>;
};

function fixture_notice_key(payload: TypedNoticePayload): string {
  return `${payload.situation_id}|${payload.version_number}|${payload.hearer}|${payload.notice_kind}`;
}

function fixture_memory_stand_in_door(binding: {
  fetch: (request: Request) => Promise<Response>;
}): HearerDoor {
  return {
    async apply_pending_notice(payload) {
      let answer: Response;
      try {
        answer = await binding.fetch(
          new Request("https://hearer-stand-in-program/apply_pending_notice", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
          }),
        );
      } catch {
        return { ok: false, reason: "hearer_apply_failed" };
      }
      if (!answer.ok) return { ok: false, reason: "hearer_apply_failed" };
      let body: { ok?: boolean; already_applied?: boolean };
      try {
        body = (await answer.json()) as { ok?: boolean; already_applied?: boolean };
      } catch {
        return { ok: false, reason: "hearer_apply_failed" };
      }
      if (body.ok !== true) return { ok: false, reason: "hearer_apply_failed" };
      return { ok: true, already_applied: body.already_applied === true };
    },
  };
}

export function create_in_memory_hearer_door_registry(
  bindings?: HearerStandInBindings,
): TestHearerDoorRegistry {
  const by_name = new Map<string, FixtureHearerState>();
  const by_person = new Map<string, FixtureHearerState>();
  let direct_intake_to_worker = 0;

  function make_state(): FixtureHearerState {
    const self: FixtureHearerState = {
      door: {
        async apply_pending_notice(payload) {
          self.invoke_count += 1;
          self.apply_count += 1;
          self.payloads.push({ ...payload });
          if (self.fail_always || self.next_apply_fails) {
            self.next_apply_fails = false;
            return { ok: false, reason: "hearer_apply_failed" };
          }
          const key = fixture_notice_key(payload);
          if (self.applied_keys.has(key)) {
            return { ok: true, already_applied: true };
          }
          self.applied_keys.add(key);
          self.effect_count += 1;
          return { ok: true, already_applied: false };
        },
      },
      invoke_count: 0,
      apply_count: 0,
      effect_count: 0,
      payloads: [],
      next_apply_fails: false,
      fail_always: false,
      applied_keys: new Set(),
    };
    return self;
  }

  function ensure(hearer_name: string): FixtureHearerState {
    let state = by_name.get(hearer_name);
    if (state !== undefined) return state;
    state = make_state();
    by_name.set(hearer_name, state);
    return state;
  }

  function ensure_person(person_id: string): FixtureHearerState {
    let state = by_person.get(person_id);
    if (state !== undefined) return state;
    state = make_state();
    by_person.set(person_id, state);
    return state;
  }

  return {
    get_hearer(hearer_name) {
      if (
        hearer_name === HEARER_MEMORY_AND_KNOWLEDGE &&
        bindings?.HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN !== undefined
      ) {
        return fixture_memory_stand_in_door(
          bindings.HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN,
        );
      }
      return ensure(hearer_name).door;
    },
    get_conversation_manager_door(person_id) {
      return person_id.length === 0 ? undefined : ensure_person(person_id).door;
    },
    conversation_manager_invoke_count_for(person_id) {
      return by_person.get(person_id)?.invoke_count ?? 0;
    },
    conversation_manager_payloads_for(person_id) {
      return [...(by_person.get(person_id)?.payloads ?? [])];
    },
    invoke_count_for(hearer_name) {
      return by_name.get(hearer_name)?.invoke_count ?? 0;
    },
    apply_count_for(hearer_name) {
      return by_name.get(hearer_name)?.apply_count ?? 0;
    },
    effect_count_for(hearer_name) {
      return by_name.get(hearer_name)?.effect_count ?? 0;
    },
    total_invoke_count() {
      let sum = 0;
      for (const state of by_name.values()) {
        sum += state.invoke_count;
      }
      return sum;
    },
    payloads_for(hearer_name) {
      return [...(by_name.get(hearer_name)?.payloads ?? [])];
    },
    fail_hearer_next(hearer_name) {
      ensure(hearer_name).next_apply_fails = true;
    },
    fail_hearer_always(hearer_name) {
      ensure(hearer_name).fail_always = true;
    },
    clear_hearer_failures(hearer_name) {
      const state = ensure(hearer_name);
      state.next_apply_fails = false;
      state.fail_always = false;
    },
    direct_intake_to_worker_call_count: () => direct_intake_to_worker,
    record_direct_intake_to_worker_call() {
      direct_intake_to_worker += 1;
    },
  };
}

export type InMemoryDeliveryRetryAlarmDoor = DeliveryRetryAlarmDoor & {
  wait_due_times_set_count: () => number;
  armed_situation_ids: () => string[];
};

export function create_in_memory_delivery_retry_alarm_door(): InMemoryDeliveryRetryAlarmDoor {
  const armed = new Set<string>();
  let wait_due_times = 0;
  return {
    schedule_delivery_retry_wake(input) {
      armed.add(input.situation_id);
    },
    clear_delivery_retry_wake(input) {
      armed.delete(input.situation_id);
    },
    delivery_retry_wake_is_armed() {
      return armed.size > 0;
    },
    wait_due_times_set_count() {
      return wait_due_times;
    },
    armed_situation_ids() {
      return [...armed];
    },
  };
}
