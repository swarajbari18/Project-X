/**
 * Named-clock alarm bridge: advancing the scheduled named clock fires the
 * Durable Object alarm handler exactly once; advancing a different clock does not.
 * Schedules must live in Durable Object storage, not only a Worker module array.
 */

export function assert_alarm_handler_ran_exactly_once(
  alarm_handler_run_count: number,
): void {
  if (alarm_handler_run_count !== 1) {
    throw new Error(
      `Named-clock alarm bridge must run the Durable Object alarm handler exactly once; got ${alarm_handler_run_count}.`,
    );
  }
}

/** Flip belief: zero runs still counts as success. */
export function zero_alarm_runs_wrongly_treated_as_success(
  alarm_handler_run_count: number,
): boolean {
  return alarm_handler_run_count === 0;
}

/**
 * After scheduling into Durable Object storage, an unfired row must still be
 * visible before the clock reaches the fire instant (survives "fresh load").
 */
export function assert_unfired_schedule_still_in_durable_ledger(
  unfired_schedule_count: number,
): void {
  if (unfired_schedule_count < 1) {
    throw new Error(
      "Named-clock alarm schedule must remain in Durable Object storage before fire; an empty ledger means the schedule was only in Worker memory.",
    );
  }
}

/** Flip belief: empty durable ledger still counts as a recorded schedule. */
export function empty_durable_schedule_ledger_wrongly_treated_as_recorded(
  unfired_schedule_count: number,
): boolean {
  return unfired_schedule_count === 0;
}
