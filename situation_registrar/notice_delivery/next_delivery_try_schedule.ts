/**
 * The retry schedule the Situation object keeps for undelivered notices (R80).
 *
 * A try that fails does not drop the notice: the row stays pending, its try is
 * counted, and the next try is armed from this schedule. The gap before try k
 * is `min(300 000, 2 000 × 2^(k−1))` milliseconds times
 * `0.5 + 0.5 × a random fraction in [0, 1)`, where k is the highest
 * attempt_count among undelivered rows after that try. So the first gap is
 * about 2 seconds, each gap doubles, no gap exceeds 5 minutes, and half of each
 * gap is random so retries for many notices do not arrive together.
 *
 * The numbers are code constants, not configuration; no business chooses them.
 * The clock and the random fraction are handed in: this module reads no time
 * and no randomness itself.
 */

/** One try of a delivery waits at most this long for a hearer’s answer (R71). */
export const the_longest_wait_for_a_hearer_to_answer_one_try = 10_000;

/** The first retry gap: the same 2 seconds Cloudflare’s own alarm retry starts at. */
export const the_first_retry_gap_in_milliseconds = 2_000;

/** The cap: bounded backoff means the gap stops growing here, never that tries stop. */
export const the_retry_gap_cap_in_milliseconds = 300_000;

/**
 * The gap before the next try, in milliseconds, from the highest attempt_count
 * among undelivered rows after the try and the random fraction in [0, 1).
 */
export function the_gap_before_the_next_try(input: {
  attempt_count: number;
  random_fraction: number;
}): number {
  // k is at least 1: a try has just finished, so some row has one try.
  const k = Math.max(1, input.attempt_count);
  const doubling = the_first_retry_gap_in_milliseconds * 2 ** (k - 1);
  const capped = Math.min(the_retry_gap_cap_in_milliseconds, doubling);
  // Half the gap is fixed and half is random.
  return capped * (0.5 + 0.5 * input.random_fraction);
}

/**
 * The time of the next try: now plus the gap, as the saved rows keep it (an
 * ISO text). The clock’s reading is handed in; this module never reads it.
 */
export function the_next_delivery_try_time(input: {
  now: string;
  attempt_count: number;
  random_fraction: number;
}): string {
  const gap = the_gap_before_the_next_try({
    attempt_count: input.attempt_count,
    random_fraction: input.random_fraction,
  });
  return new Date(Date.parse(input.now) + gap).toISOString();
}
