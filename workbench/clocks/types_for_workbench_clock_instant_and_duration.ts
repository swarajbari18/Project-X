/**
 * Public clock types for workbench movable clocks: named instants for laptop and simulation, not wall clock time.
 * Instants are ISO 8601 strings with an explicit offset; each test picks one zone and keeps it.
 */

export type WorkbenchClockIdentifier = string;

/** Single instant on a named clock; compare with strict string equality after normalization in helpers. */
export type WorkbenchClockInstant = string;

export type WorkbenchClockDuration = {
  hours?: number;
  minutes?: number;
  seconds?: number;
  milliseconds?: number;
};

export type SetOrAdvanceClockTimeOptions = {
  story_allows_backward_time_on_this_clock?: boolean;
  story_id_that_allows_backward_time?: string;
};

export class WorkbenchClockNotSetError extends Error {
  constructor(clockIdentifier: WorkbenchClockIdentifier) {
    super(
      `No instant is set on clock ${clockIdentifier}; the test Given must call set_time_in_test before read_time.`,
    );
    this.name = "WorkbenchClockNotSetError";
  }
}

export class WorkbenchClockBackwardStepRefusedError extends Error {
  constructor(
    clockIdentifier: WorkbenchClockIdentifier,
    currentInstant: WorkbenchClockInstant,
    requestedInstant: WorkbenchClockInstant,
  ) {
    super(
      `Clock ${clockIdentifier} refused a step backward from ${currentInstant} to ${requestedInstant} without a story flag that allows backward time on this clock.`,
    );
    this.name = "WorkbenchClockBackwardStepRefusedError";
  }
}

export class WorkbenchClockUnknownIdentifierError extends Error {
  constructor(clockIdentifier: WorkbenchClockIdentifier) {
    super(`Clock ${clockIdentifier} is not a registered movable clock identifier.`);
    this.name = "WorkbenchClockUnknownIdentifierError";
  }
}