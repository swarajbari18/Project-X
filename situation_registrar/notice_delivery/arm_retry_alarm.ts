import type { DeliveryRetryAlarmDoor } from "./delivery_retry_alarm_door";

export type ArmRetryAlarmInput = {
  situation_id: string;
  undelivered_remain: boolean;
  delivery_retry_alarm: DeliveryRetryAlarmDoor;
};

export type ArmRetryAlarmResult = { ok: true; armed: boolean };

/**
 * Ensure undelivered rows get another wake on this situation object.
 * If undelivered remain, schedule a delivery-retry wake (backoff numbers = OI2).
 * If none remain, do not leave a useless alarm.
 * Does not set wait due-time signals for people or dates.
 */
export function arm_retry_alarm(input: ArmRetryAlarmInput): ArmRetryAlarmResult {
  if (input.undelivered_remain) {
    input.delivery_retry_alarm.schedule_delivery_retry_wake({
      situation_id: input.situation_id,
    });
    return { ok: true, armed: true };
  }
  input.delivery_retry_alarm.clear_delivery_retry_wake({
    situation_id: input.situation_id,
  });
  return { ok: true, armed: false };
}
