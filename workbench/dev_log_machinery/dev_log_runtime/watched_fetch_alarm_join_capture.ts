import { AsyncLocalStorage } from "async_hooks";

/**
 * DL42 (:282), the alarm paragraph (:422), CL4 (:203): the race between a story setting a
 * Durable Object alarm and the alarm ringing. While a watched product `fetch` runs, every
 * `storage.setAlarm` call is pre-recorded as a pending join BEFORE the platform alarm is
 * really set, so an alarm armed for "now" cannot ring before its join exists. The capture is
 * scoped to that one fetch; outside it the storage proxy only reads the real-clock set moment
 * and calls the real `setAlarm` as before.
 */

/** What one setAlarm call needs to write a pending join before the real alarm is set. */
export type LateAlarmJoinPreRecordFields = {
  alarm_object_id: string;
  alarm_object_name: string;
  alarm_fire_at_epoch_ms: number;
  joined_to_recording_key: string;
  joined_to_attempt_number: number;
  set_at: string;
  thing_name: string;
};

export type LateAlarmJoinTransportBindings = {
  WORKBENCH_HOME_CATALOG?: DurableObjectNamespace;
  DEV_LOG_SERVICE?: { fetch: typeof fetch };
};

export type WatchedFetchAlarmJoinCapture = {
  record_pending_join_before_set_alarm: (
    env: LateAlarmJoinTransportBindings | undefined,
    fields: LateAlarmJoinPreRecordFields,
  ) => Promise<void>;
  track: (promise: Promise<unknown>) => void;
  wait_for_tracked_promises: () => Promise<void>;
  last_pre_recorded_fire_at_epoch_ms: () => number | null;
};

const captureStorage = new AsyncLocalStorage<WatchedFetchAlarmJoinCapture>();

export function read_the_watched_fetch_alarm_join_capture():
  | WatchedFetchAlarmJoinCapture
  | undefined {
  return captureStorage.getStore();
}

export function run_with_watched_fetch_alarm_join_capture<T>(
  capture: WatchedFetchAlarmJoinCapture,
  work: () => T,
): T {
  return captureStorage.run(capture, work);
}

export function create_watched_fetch_alarm_join_capture(
  record: (
    env: LateAlarmJoinTransportBindings | undefined,
    fields: LateAlarmJoinPreRecordFields,
  ) => Promise<void>,
): WatchedFetchAlarmJoinCapture {
  let last_pre_recorded_fire_at_epoch_ms: number | null = null;
  const tracked_promises: Promise<unknown>[] = [];
  return {
    async record_pending_join_before_set_alarm(env, fields) {
      try {
        await record(env, fields);
        last_pre_recorded_fire_at_epoch_ms = fields.alarm_fire_at_epoch_ms;
      } catch {
        // Pre-record failures are swallowed and never change the product's setAlarm (DL4).
      }
    },
    track(promise) {
      tracked_promises.push(promise.then(() => undefined, () => undefined));
    },
    async wait_for_tracked_promises() {
      await Promise.all(tracked_promises);
    },
    last_pre_recorded_fire_at_epoch_ms() {
      return last_pre_recorded_fire_at_epoch_ms;
    },
  };
}
