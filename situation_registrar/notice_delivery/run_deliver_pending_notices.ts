import type { BusinessRegisterDoor } from "../save_path_freshness/run_save_path_freshness";
import type { PersonFileDoor } from "../save_path_freshness/run_save_path_freshness";
import type { RegistrarClock } from "../shapes/shapes_door";
import type { TheSituationStoreDoor } from "../situation_store/situation_store_sqlite";
import type { SituationStoreForSaveDoor } from "../situation_store/situation_store_sqlite";
import type { ProductReviewRecorder } from "../review_evidence/product_review_recorder";
import { arm_retry_alarm } from "./arm_retry_alarm";
import { deliver_one_pending_notice } from "./deliver_one_pending_notice";
import type { DeliveryRetryAlarmDoor } from "./delivery_retry_alarm_door";
import type { HearerDoorRegistry } from "./hearer_door";
import { mark_notice_delivered } from "./mark_notice_delivered";

export type RunDeliverPendingNoticesInput = {
  situation_id: string;
  situation_store: TheSituationStoreDoor;
  hearer_doors: HearerDoorRegistry;
  delivery_retry_alarm: DeliveryRetryAlarmDoor;
  person_file: PersonFileDoor;
  register: BusinessRegisterDoor;
  /**
   * Tend’s one clock, handed in at the object (R27). The drain never reads the
   * platform time itself: it stamps the try’s time from this, and hands it to
   * the retry schedule.
   */
  clock?: RegistrarClock;
  /** The random fraction in [0, 1) for R80’s gap; the product passes its generator. */
  random_fraction?: () => number;
  review?: ProductReviewRecorder;
};

export type RunDeliverPendingNoticesResult =
  | {
      ok: true;
      delivered_count: number;
      still_pending_count: number;
      retry_alarm_armed: boolean;
    }
  | {
      ok: false;
      reason: "situation_write_transaction_still_open";
      detail: string;
    }
  | {
      ok: false;
      reason: "store_unavailable";
      detail: string;
    };

/**
 * One door that drains pending notices for this situation.
 *
 * Load undelivered → deliver one → count the try → mark on success → arm a real
 * retry iff any remain (R71). A failed try is counted too, with when it ran and
 * why it failed, and its row stays pending (R72, R80). A failed mark leaves the
 * row pending and is not counted as delivered. Zero undelivered rows means no
 * deliver calls and no alarm (R71, R75).
 *
 * Each delivery is awaited in turn (R77): a hearer that answers late is heard,
 * not treated as failed. Does not rebuild the hearer table; does not append
 * versions; does not set wait time-signals. Must not run while a situation save
 * transaction is open.
 */
export async function run_deliver_pending_notices(
  input: RunDeliverPendingNoticesInput,
): Promise<RunDeliverPendingNoticesResult> {
  input.review?.record_builder_door("run_deliver_pending_notices", "went_in");

  if (input.situation_store.has_open_situation_save_transaction()) {
    input.review?.record_builder_door(
      "run_deliver_pending_notices",
      "came_out",
    );
    return {
      ok: false,
      reason: "situation_write_transaction_still_open",
      detail: `Deliver must not run for situation ${input.situation_id} while a situation write transaction is still open.`,
    };
  }

  // R93, R94: the delivery start reads the switches once. An unreadable
  // switch (including a door without the method) is never off: deliver
  // nothing and arm nothing. Paused: the pending rows stay, deliver nothing
  // and arm nothing.
  let switches:
    | {
        ok: true;
        stop_saving: boolean;
        pause_notice_delivery: boolean;
      }
    | { ok: false; reason: "cannot_read" };
  if (typeof input.register.read_stop_switches !== "function") {
    switches = { ok: false, reason: "cannot_read" };
  } else {
    try {
      switches = await input.register.read_stop_switches();
    } catch {
      switches = { ok: false, reason: "cannot_read" };
    }
  }
  if (!switches.ok) {
    input.review?.record_builder_door(
      "run_deliver_pending_notices",
      "came_out",
    );
    return {
      ok: false,
      reason: "store_unavailable",
      detail: `The stop switches could not be read for situation ${input.situation_id}; delivery delivered nothing and armed nothing.`,
    };
  }
  if (switches.pause_notice_delivery === true) {
    const pending = input.situation_store
      .list_undelivered_pending_notice_rows(input.situation_id).length;
    input.review?.record_builder_door(
      "run_deliver_pending_notices",
      "came_out",
    );
    return {
      ok: true,
      delivered_count: 0,
      still_pending_count: pending,
      retry_alarm_armed: false,
    };
  }

  const undelivered = input.situation_store.list_undelivered_pending_notice_rows(
    input.situation_id,
  );

  const row_identity = (row: {
    situation_id: string;
    version_number: number;
    hearer: string;
    notice_kind: string;
    from_situation_id?: string;
  }): string =>
    `${row.situation_id}\u0000${row.version_number}\u0000${row.hearer}\u0000${row.notice_kind}\u0000${row.from_situation_id ?? ""}`;

  const failed_tries_by_row = new Map<
    string,
    { tried_at: string; failure_reason: string; attempt_count: number }
  >();

  let delivered_count = 0;
  for (const row of undelivered) {
    const delivered = await deliver_one_pending_notice({
      pending_row: row,
      hearer_doors: input.hearer_doors,
      person_file: input.person_file,
      register: input.register,
      situation_store: input.situation_store,
      review: input.review,
    });
    if (!delivered.ok) {
      // The try failed: count it, keeping when it ran and why it failed
      // (R80, R104). Its row stays pending and the retry is armed below.
      const tried_at = input.clock?.now() ?? "";
      const counted = input.situation_store.count_the_failed_try_on_a_pending_notice({
        situation_id: row.situation_id,
        version_number: row.version_number,
        hearer: row.hearer,
        notice_kind: row.notice_kind,
        from_situation_id: row.from_situation_id ?? "",
        tried_at,
        failure_reason: delivered.reason,
      });
      failed_tries_by_row.set(row_identity(row), {
        tried_at,
        failure_reason: delivered.reason,
        attempt_count: counted.ok
          ? counted.attempt_count
          : row.attempt_count + 1,
      });
      continue;
    }
    const marked = mark_notice_delivered({
      // Phase-1 bridge: mark_notice_delivered is shared and keeps its old
      // store type until the lead rules on its phase-2 change. It uses only
      // mark_pending_notice_delivered, which both store doors have.
      situation_store:
        input.situation_store as unknown as SituationStoreForSaveDoor,
      situation_id: row.situation_id,
      version_number: row.version_number,
      hearer: row.hearer,
      notice_kind: row.notice_kind,
      from_situation_id: row.from_situation_id,
      review: input.review,
    });
    if (!marked.ok) {
      // A failed mark leaves the row pending (R72); the retry below carries it.
      continue;
    }
    delivered_count += 1;
  }

  const still_pending = input.situation_store.list_undelivered_pending_notice_rows(
    input.situation_id,
  );
  const arm = arm_retry_alarm({
    situation_id: input.situation_id,
    undelivered_remain: still_pending.length > 0,
    delivery_retry_alarm: input.delivery_retry_alarm,
    situation_store: input.situation_store,
    // Tries have just run: R80’s gap applies from their attempt counts.
    a_try_has_just_finished: true,
    ...(input.clock !== undefined ? { clock: input.clock } : {}),
    ...(input.random_fraction !== undefined
      ? { random_fraction: input.random_fraction }
      : {}),
  });

  // R89 / :1105: each still-pending notice is recorded with the stored fields
  // after arming stored the next-try time (attempt_count, last try time, last
  // failure reason, next try time). Re-read after arming so the point carries
  // the stored next_delivery_try_time.
  const pending_after_arming =
    input.situation_store.list_undelivered_pending_notice_rows(
      input.situation_id,
    );
  for (const row of pending_after_arming) {
    const failed = failed_tries_by_row.get(row_identity(row));
    const attempt_count =
      failed !== undefined
        ? Math.max(1, row.attempt_count, failed.attempt_count)
        : row.attempt_count;
    const last_try_time =
      row.last_try_time !== undefined && row.last_try_time.length > 0
        ? row.last_try_time
        : failed !== undefined && failed.tried_at.length > 0
          ? failed.tried_at
          : undefined;
    const last_failure_reason =
      row.last_failure_reason !== undefined &&
      row.last_failure_reason.length > 0
        ? row.last_failure_reason
        : failed?.failure_reason;
    input.review?.record_level_a({
      kind: "A-notice",
      situation_id: row.situation_id,
      version_number: row.version_number,
      hearer: row.hearer,
      notice_kind: row.notice_kind,
      status: "still_pending",
      attempt_count,
      ...(last_try_time !== undefined ? { last_try_time } : {}),
      ...(last_failure_reason !== undefined
        ? { last_failure_reason }
        : {}),
      ...(row.next_delivery_try_time !== undefined &&
      row.next_delivery_try_time.length > 0
        ? { next_delivery_try_time: row.next_delivery_try_time }
        : {}),
    });
  }

  input.review?.record_builder_door(
    "run_deliver_pending_notices",
    "came_out",
  );
  return {
    ok: true,
    delivered_count,
    still_pending_count: pending_after_arming.length,
    retry_alarm_armed: arm.armed,
  };
}

export * from "./arm_retry_alarm";
export * from "./deliver_one_pending_notice";
export * from "./delivery_retry_alarm_door";
export * from "./hearer_door";
export * from "./mark_notice_delivered";
export * from "./next_delivery_try_schedule";
