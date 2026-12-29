import type { RegistrarClock } from "../shapes/shapes_door";
import type { TheSituationStoreDoor } from "../situation_store/situation_store_sqlite";
import type { DeliveryRetryAlarmDoor } from "./delivery_retry_alarm_door";
import { the_next_delivery_try_time } from "./next_delivery_try_schedule";

export type ArmRetryAlarmInput = {
  situation_id: string;
  undelivered_remain: boolean;
  delivery_retry_alarm: DeliveryRetryAlarmDoor;
  /**
   * The situation’s own store, where the next-try time is kept in the stored
   * rows (R80). The drain hands it; the save path’s arm hands it too.
   */
  situation_store?: TheSituationStoreDoor;
  /** Tend’s one clock, handed in at the object (R27). */
  clock?: RegistrarClock;
  /** The random fraction in [0, 1) for R80’s gap; the product passes its generator. */
  random_fraction?: () => number;
  /**
   * Which moment this arm is for, told from the caller:
   * - a try has just finished (the drain): R80’s gap applies, so the next time
   *   is now plus the gap for k, the highest attempt_count among the
   *   undelivered rows after that try;
   * - no try has happened yet (the write path): the alarm is for the current
   *   time itself, because the drain it wakes has not run.
   * When no clock is handed the object is waking, and the stored time is
   * re-armed exactly (R74).
   */
  a_try_has_just_finished?: boolean;
  /**
   * R94: delivery is paused. Nothing is armed or cleared and the stored
   * next-try time stays as it is.
   */
  pause_notice_delivery_is_on?: boolean;
};

export type ArmRetryAlarmResult = { ok: true; armed: boolean };

/** The stored next-try time of this situation’s undelivered rows, if one is kept. */
function the_stored_next_try_time(
  situation_store: TheSituationStoreDoor | undefined,
  situation_id: string,
): string | undefined {
  if (situation_store === undefined) return undefined;
  for (const row of situation_store.list_undelivered_pending_notice_rows(
    situation_id,
  )) {
    if (row.next_delivery_try_time !== undefined) {
      return row.next_delivery_try_time;
    }
  }
  return undefined;
}

/**
 * Ensure undelivered rows get another wake on this situation object (R73).
 *
 * With undelivered rows remaining, it keeps the next-try time in the stored
 * rows and sets the object’s alarm for it. How it tells the three moments
 * apart, from its inputs only:
 * - no clock handed: the object is waking, so the stored time is re-armed
 *   exactly (R74);
 * - clock handed and a_try_has_just_finished: R80’s gap applies - "The gap
 *   before try k is min(300 000, 2 000 × 2^(k−1)) milliseconds times
 *   0.5 + 0.5 × a random fraction …, where k is the highest attempt_count
 *   among undelivered rows after that try … The next-try time is now plus
 *   that gap";
 * - clock handed and no try finished yet: the write path, after its commit,
 *   and low_level_spec.md:439 says "the write path calls arm_retry_alarm for
 *   the current time and returns; it never runs the drain inside the writer’s
 *   request" - the alarm is set for now, so the object wakes at once and its
 *   alarm handler drains.
 *
 * With none remaining it clears the stored time and leaves no useless alarm
 * (R75). This is the only caller of the object’s alarm. It does not set wait
 * due-time signals for people or dates.
 */
export function arm_retry_alarm(input: ArmRetryAlarmInput): ArmRetryAlarmResult {
  if (input.pause_notice_delivery_is_on === true) {
    return { ok: true, armed: false };
  }
  if (!input.undelivered_remain) {
    input.situation_store?.clear_the_next_delivery_try_time(input.situation_id);
    input.delivery_retry_alarm.clear_delivery_retry_wake({
      situation_id: input.situation_id,
    });
    return { ok: true, armed: false };
  }

  let next_try_time = the_stored_next_try_time(
    input.situation_store,
    input.situation_id,
  );
  if (input.clock !== undefined) {
    const now = input.clock.now();
    if (input.a_try_has_just_finished === true) {
      const undelivered =
        input.situation_store?.list_undelivered_pending_notice_rows(
          input.situation_id,
        ) ?? [];
      const highest_attempt_count = undelivered.reduce(
        (highest, row) => Math.max(highest, row.attempt_count),
        0,
      );
      next_try_time = the_next_delivery_try_time({
        now,
        attempt_count: highest_attempt_count,
        random_fraction: input.random_fraction?.() ?? 0,
      });
    } else {
      // The write path: no try yet, so no gap - the alarm is for now (:439).
      next_try_time = now;
    }
  }
  if (next_try_time !== undefined) {
    input.situation_store?.keep_the_next_delivery_try_time({
      situation_id: input.situation_id,
      next_try_time,
    });
  }
  input.delivery_retry_alarm.schedule_delivery_retry_wake({
    situation_id: input.situation_id,
    ...(next_try_time !== undefined ? { at: next_try_time } : {}),
  });
  return { ok: true, armed: true };
}
