/**
 * Delivery-retry alarm on this situation Durable Object.
 * Wakes the object to finish undelivered pending rows.
 * It is not a wait time-signal (those are set by the situation worker).
 */

export type DeliveryRetryAlarmDoor = {
  /**
   * Schedule a delivery-retry wake for undelivered rows on this situation.
   * `at` is the next-try time the stored row keeps (R80); a wake that only
   * re-arms a stored time passes that stored time. Arm-if-remain is locked.
   */
  schedule_delivery_retry_wake: (input: {
    situation_id: string;
    at?: string;
  }) => void;
  /** Clear any armed delivery-retry wake when nothing remains. */
  clear_delivery_retry_wake: (input: { situation_id: string }) => void;
  delivery_retry_wake_is_armed: () => boolean;
  /** Must stay zero — delivery must not set wait due-times. */
  wait_due_times_set_count: () => number;
};

export type InMemoryDeliveryRetryAlarmDoor = DeliveryRetryAlarmDoor & {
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

/**
 * The object’s own alarm slot, as the Situation object holds it: one alarm at a
 * time, kept as the saved rows keep times (an ISO text).
 */
export type TheObjectsOwnAlarmStorage = {
  set_alarm: (at: string) => void;
  read_alarm: () => string | undefined;
  delete_alarm: () => void;
};

/**
 * The real delivery-retry alarm door on the object (R73): it sets and clears
 * the Durable Object’s own alarm, never a Set in memory. `arm_retry_alarm` is
 * its only caller, so the object’s alarm is armed nowhere else.
 */
export function create_the_objects_own_alarm_door(
  storage: TheObjectsOwnAlarmStorage,
): DeliveryRetryAlarmDoor {
  return {
    schedule_delivery_retry_wake(input) {
      // A wake with no next-try time has no time to set; the object always
      // hands its clock, so the product path always has one.
      if (input.at === undefined) return;
      storage.set_alarm(input.at);
    },
    clear_delivery_retry_wake() {
      storage.delete_alarm();
    },
    delivery_retry_wake_is_armed() {
      return storage.read_alarm() !== undefined;
    },
    wait_due_times_set_count() {
      return 0;
    },
  };
}
