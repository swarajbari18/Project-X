import type { BusinessRegisterDoor } from "../save_path_freshness/business_register_door";
import type { PersonFileDoor } from "../save_path_freshness/person_file_door";
import type { RegistrarClock } from "../shapes/the_registrar_clock";
import type { TheSituationStoreDoor } from "../situation_store/situation_store_sqlite";
import type { SituationStoreForSaveDoor } from "../situation_store/situation_store_for_save";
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
  input.review?.b_door("run_deliver_pending_notices", "went_in");

  if (input.situation_store.has_open_situation_save_transaction()) {
    input.review?.b_door("run_deliver_pending_notices", "came_out");
    return {
      ok: false,
      reason: "situation_write_transaction_still_open",
      detail: `Deliver must not run for situation ${input.situation_id} while a situation write transaction is still open.`,
    };
  }

  const undelivered = input.situation_store.list_undelivered_pending_notice_rows(
    input.situation_id,
  );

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
      input.situation_store.count_the_failed_try_on_a_pending_notice({
        situation_id: row.situation_id,
        version_number: row.version_number,
        hearer: row.hearer,
        notice_kind: row.notice_kind,
        from_situation_id: row.from_situation_id ?? "",
        tried_at: input.clock?.now() ?? "",
        failure_reason: delivered.reason,
      });
      input.review?.record_level_a({
        kind: "A-notice",
        situation_id: row.situation_id,
        version_number: row.version_number,
        hearer: row.hearer,
        notice_kind: row.notice_kind,
        status: "still_pending",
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

  input.review?.b_door("run_deliver_pending_notices", "came_out");
  return {
    ok: true,
    delivered_count,
    still_pending_count: still_pending.length,
    retry_alarm_armed: arm.armed,
  };
}
