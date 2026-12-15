/**
 * Delivery-retry alarm on this situation Durable Object.
 * Wakes the object to finish undelivered pending rows.
 * It is not a wait time-signal (those are set by the situation worker).
 */

export type DeliveryRetryAlarmDoor = {
  /**
   * Schedule a delivery-retry wake for undelivered rows on this situation.
   * Backoff numbers remain open (OI2); arm-if-remain is locked.
   */
  schedule_delivery_retry_wake: (input: { situation_id: string }) => void;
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
