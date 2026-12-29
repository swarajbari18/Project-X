import type { RegistrarClock } from "../../shapes/the_registrar_clock";

/**
 * A clock fixed at one moment, for gate rows. It is test code: the product
 * holds no test helper (R96), and only the object passes the real platform
 * clock.
 */
export function a_registrar_clock_fixed_at(when: string): RegistrarClock {
  return { now: () => when };
}
