/**
 * Tend’s one clock at the registrar (R27).
 *
 * The save’s `when` comes from this door, handed in at the object. A caller
 * never sets it: the request’s own time field is not read.
 *
 * This is the one place that reads the platform’s time by default. Every
 * other module takes the clock as a value it is handed, so a gate can pass a
 * fixed clock and the product still has exactly one reader of real time.
 */

export type RegistrarClock = {
  /** The current time as the saved rows store it: an ISO text. */
  now: () => string;
};

/** The one reader of the platform’s time. */
export const the_registrar_clock_reading_the_platform: RegistrarClock = {
  now: () => new Date().toISOString(),
};
