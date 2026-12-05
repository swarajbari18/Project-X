import type {
  WorkbenchClockDuration,
  WorkbenchClockIdentifier,
  WorkbenchClockInstant,
  SetOrAdvanceClockTimeOptions,
} from "./types_for_workbench_clock_instant_and_duration";
import {
  WorkbenchClockBackwardStepRefusedError,
  WorkbenchClockNotSetError,
  WorkbenchClockUnknownIdentifierError,
} from "./types_for_workbench_clock_instant_and_duration";

const KNOWN_MOVABLE_CLOCK_IDENTIFIERS: readonly WorkbenchClockIdentifier[] = [
  "business_calendar_clock_for_bloom",
  "business_calendar_clock_for_priya",
  "wait_timer_clock_for_situation_worker",
  "wait_timer_clock_for_same_situation",
  "outside_system_clock_for_payment_gateway_silence",
] as const;

const clockInstantByIdentifier = new Map<WorkbenchClockIdentifier, number>();

function assertKnownClockIdentifier(clockIdentifier: WorkbenchClockIdentifier): void {
  if (!KNOWN_MOVABLE_CLOCK_IDENTIFIERS.includes(clockIdentifier)) {
    throw new WorkbenchClockUnknownIdentifierError(clockIdentifier);
  }
}

function parseInstantToEpochMilliseconds(instant: WorkbenchClockInstant): number {
  const ms = Date.parse(instant);
  if (Number.isNaN(ms)) {
    throw new Error(
      `Workbench clock instant is not a valid ISO 8601 string with offset: ${instant}`,
    );
  }
  return ms;
}

function formatEpochMillisecondsAsInstant(epochMs: number): WorkbenchClockInstant {
  return new Date(epochMs).toISOString();
}

function durationToMilliseconds(duration: WorkbenchClockDuration): number {
  const hours = duration.hours ?? 0;
  const minutes = duration.minutes ?? 0;
  const seconds = duration.seconds ?? 0;
  const milliseconds = duration.milliseconds ?? 0;
  return (
    hours * 60 * 60 * 1000 +
    minutes * 60 * 1000 +
    seconds * 1000 +
    milliseconds
  );
}

function refuseBackwardUnlessStoryAllows(
  clockIdentifier: WorkbenchClockIdentifier,
  currentEpochMs: number,
  targetEpochMs: number,
  options: SetOrAdvanceClockTimeOptions | undefined,
): void {
  if (targetEpochMs >= currentEpochMs) {
    return;
  }
  if (options?.story_allows_backward_time_on_this_clock === true) {
    return;
  }
  throw new WorkbenchClockBackwardStepRefusedError(
    clockIdentifier,
    formatEpochMillisecondsAsInstant(currentEpochMs),
    formatEpochMillisecondsAsInstant(targetEpochMs),
  );
}

/** Clears all clock instants so each gate assertion starts from an empty registry. */
export function reset_all_movable_clocks_for_isolated_test_run(): void {
  clockInstantByIdentifier.clear();
}

export function read_time_from_registry(
  clockIdentifier: WorkbenchClockIdentifier,
): WorkbenchClockInstant {
  assertKnownClockIdentifier(clockIdentifier);
  const epochMs = clockInstantByIdentifier.get(clockIdentifier);
  if (epochMs === undefined) {
    throw new WorkbenchClockNotSetError(clockIdentifier);
  }
  return formatEpochMillisecondsAsInstant(epochMs);
}

export function set_time_in_registry(
  clockIdentifier: WorkbenchClockIdentifier,
  instant: WorkbenchClockInstant,
  options?: SetOrAdvanceClockTimeOptions,
): void {
  assertKnownClockIdentifier(clockIdentifier);
  const targetEpochMs = parseInstantToEpochMilliseconds(instant);
  const currentEpochMs = clockInstantByIdentifier.get(clockIdentifier);
  if (currentEpochMs !== undefined) {
    refuseBackwardUnlessStoryAllows(
      clockIdentifier,
      currentEpochMs,
      targetEpochMs,
      options,
    );
  }
  clockInstantByIdentifier.set(clockIdentifier, targetEpochMs);
}

export function advance_time_in_registry(
  clockIdentifier: WorkbenchClockIdentifier,
  duration: WorkbenchClockDuration,
  options?: SetOrAdvanceClockTimeOptions,
): void {
  assertKnownClockIdentifier(clockIdentifier);
  const currentEpochMs = clockInstantByIdentifier.get(clockIdentifier);
  if (currentEpochMs === undefined) {
    throw new WorkbenchClockNotSetError(clockIdentifier);
  }
  const deltaMs = durationToMilliseconds(duration);
  const targetEpochMs = currentEpochMs + deltaMs;
  refuseBackwardUnlessStoryAllows(
    clockIdentifier,
    currentEpochMs,
    targetEpochMs,
    options,
  );
  clockInstantByIdentifier.set(clockIdentifier, targetEpochMs);
}