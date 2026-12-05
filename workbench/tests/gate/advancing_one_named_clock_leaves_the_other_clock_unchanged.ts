import { advance_time_on_clock } from "../../clocks/advance_time_on_clock";
import { reset_all_movable_clocks_for_isolated_test_run } from "../../clocks/movable_clock_registry_for_tests_and_simulation";
import { read_time } from "../../clocks/read_time";
import { set_time_in_test } from "../../clocks/set_time_in_test";

/** Thursday 6 November 2025, all instants use offset +05:30 in this scenario. */
const CALENDAR_DATE_FOR_INDEPENDENT_TWO_CLOCK_SCENARIO = "2025-11-06";
const ZONE_OFFSET_FOR_INDEPENDENT_TWO_CLOCK_SCENARIO = "+05:30";

const INSTANT_THURSDAY_08_00 = `${CALENDAR_DATE_FOR_INDEPENDENT_TWO_CLOCK_SCENARIO}T08:00:00${ZONE_OFFSET_FOR_INDEPENDENT_TWO_CLOCK_SCENARIO}`;
const INSTANT_THURSDAY_09_00 = `${CALENDAR_DATE_FOR_INDEPENDENT_TWO_CLOCK_SCENARIO}T09:00:00${ZONE_OFFSET_FOR_INDEPENDENT_TWO_CLOCK_SCENARIO}`;
const INSTANT_THURSDAY_10_00 = `${CALENDAR_DATE_FOR_INDEPENDENT_TWO_CLOCK_SCENARIO}T10:00:00${ZONE_OFFSET_FOR_INDEPENDENT_TWO_CLOCK_SCENARIO}`;

const BUSINESS_CALENDAR_CLOCK_FOR_PRIYA = "business_calendar_clock_for_priya";
const WAIT_TIMER_CLOCK_FOR_SAME_SITUATION = "wait_timer_clock_for_same_situation";

export function assert_advancing_business_calendar_clock_for_priya_does_not_move_wait_timer_clock(): void {
  reset_all_movable_clocks_for_isolated_test_run();

  set_time_in_test(BUSINESS_CALENDAR_CLOCK_FOR_PRIYA, INSTANT_THURSDAY_09_00);
  set_time_in_test(WAIT_TIMER_CLOCK_FOR_SAME_SITUATION, INSTANT_THURSDAY_08_00);

  advance_time_on_clock(BUSINESS_CALENDAR_CLOCK_FOR_PRIYA, { hours: 1 });

  const priyaCalendar = read_time(BUSINESS_CALENDAR_CLOCK_FOR_PRIYA);
  const waitTimer = read_time(WAIT_TIMER_CLOCK_FOR_SAME_SITUATION);

  if (priyaCalendar !== new Date(INSTANT_THURSDAY_10_00).toISOString()) {
    throw new Error(
      `After advancing only ${BUSINESS_CALENDAR_CLOCK_FOR_PRIYA} by one hour from Thursday 09:00, it must read Thursday 10:00; got ${priyaCalendar}.`,
    );
  }
  if (waitTimer !== new Date(INSTANT_THURSDAY_08_00).toISOString()) {
    throw new Error(
      `After advancing only ${BUSINESS_CALENDAR_CLOCK_FOR_PRIYA}, ${WAIT_TIMER_CLOCK_FOR_SAME_SITUATION} must still read Thursday 08:00; got ${waitTimer}.`,
    );
  }
}

/** Anti-cheat: true when the wait timer wrongly moved with Priya's calendar clock. */
export function wait_timer_clock_reads_ten_when_only_business_calendar_was_advanced(): boolean {
  reset_all_movable_clocks_for_isolated_test_run();

  set_time_in_test(BUSINESS_CALENDAR_CLOCK_FOR_PRIYA, INSTANT_THURSDAY_09_00);
  set_time_in_test(WAIT_TIMER_CLOCK_FOR_SAME_SITUATION, INSTANT_THURSDAY_08_00);
  advance_time_on_clock(BUSINESS_CALENDAR_CLOCK_FOR_PRIYA, { hours: 1 });

  const waitTimer = read_time(WAIT_TIMER_CLOCK_FOR_SAME_SITUATION);
  const wrongBeliefTen = new Date(INSTANT_THURSDAY_10_00).toISOString();
  return waitTimer === wrongBeliefTen;
}