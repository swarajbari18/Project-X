import { describe, it } from "vitest";

import { build_run_map_layout_from_recorded_run, read_recorded_run_from_dev_log_lines } from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import {
  follow_view_of_a_finished_run,
  opening_view_of_a_finished_run,
} from "../../whiteboard/paint_run_map_from_layout_payload";
import {
  assert_map3_holds,
  assert_the_box_shows_what_went_in_and_came_out,
  assert_follow_goes_to_step_one_at_one_hundred_percent,
  assert_the_run_opens_at_one_hundred_percent_on_step_one,
  assert_the_small_picture_is_wider_than_the_10_1_one,
  assert_two_calls_to_one_function_are_one_pile,
  layout_of_a_call_with_values,
  layout_of_a_wide_finished_run,
  lines_of_a_call_with_values,
  lines_of_one_caller_calling_one_function_twice,
  one_line_of_each_listed_kind,
} from "./map_readability_and_piles";
import { filter_dev_log_lines_for_whiteboard_view_depth } from "../../workbench_program/filter_dev_log_lines_for_whiteboard_view_depth";
import { count_the_broken_version_failed_only_by_the_rows_own_words } from "./count_the_broken_version_failed_only_by_the_rows_own_words";

/**
 * Runs one assertion, then the same assertion on the product switched into its fault: it must
 * fail by the row's own words. Any other error is thrown again raw, never counted as proof.
 */
function assert_it_holds_and_its_fault_fails(
  holds: () => void,
  withTheFault: () => void,
  words: string,
  first_words_of_the_rows_own_failures: readonly string[],
): void {
  holds();
  let theFaultyVersionFailed = false;
  try {
    withTheFault();
  } catch (error) {
    count_the_broken_version_failed_only_by_the_rows_own_words(error, first_words_of_the_rows_own_failures);
    theFaultyVersionFailed = true;
  }
  if (!theFaultyVersionFailed) {
    throw new Error(`${words}: the broken version passed, so the check proves nothing.`);
  }
}

describe("map readability and piles", () => {
  it("MAP1: a finished run opens at 100 percent with step 1 at the top left", () => {
    const layout = layout_of_a_wide_finished_run();
    assert_it_holds_and_its_fault_fails(
      () => assert_the_run_opens_at_one_hundred_percent_on_step_one(layout),
      () =>
        assert_the_run_opens_at_one_hundred_percent_on_step_one(
          layout,
          opening_view_of_a_finished_run(layout, { whether_to_shrink_the_whole_run_instead: true }),
        ),
      "The run opens at 100 percent, not shrunk to fit",
      ["A finished run must open at scale 1", "Step 1's box must be at the top left"],
    );
  });

  it("MAP2: follow goes to step 1 at 100 percent zoom", () => {
    const layout = layout_of_a_wide_finished_run();
    assert_it_holds_and_its_fault_fails(
      () => assert_follow_goes_to_step_one_at_one_hundred_percent(layout),
      () =>
        assert_follow_goes_to_step_one_at_one_hundred_percent(
          layout,
          follow_view_of_a_finished_run(layout, { whether_to_keep_the_opening_zoom: true }),
        ),
      "Follow goes to step 1 at 100 percent",
      ["Follow must go to 100 percent zoom", "Follow must go to step 1's box"],
    );
  });

  it("MAP3: every box is 300 by 144 and tall enough for three lines of a name that wraps without being cut", () => {
    assert_map3_holds();
    // The broken versions, one product fault at a time: the old cutting rule, boxes that grow for
    // their own names, and a name too big for its box. Each must be refused by the same row.
    for (const { oneFault, firstWordsOfItsFailure } of [
      {
        oneFault: { whether_a_long_name_is_cut: true },
        firstWordsOfItsFailure: ["A function name must never be cut off", "A function name must wrap"],
      },
      {
        oneFault: { whether_a_box_grows_for_its_name: true },
        firstWordsOfItsFailure: ["Every box must have the same width and height"],
      },
      {
        oneFault: { whether_the_name_is_too_big_for_the_box: true },
        firstWordsOfItsFailure: ["A box must be tall enough for a name on three lines"],
      },
    ] as const) {
      let theBrokenVersionFailedWith: string | undefined;
      try {
        assert_map3_holds(oneFault);
      } catch (error) {
        count_the_broken_version_failed_only_by_the_rows_own_words(error, firstWordsOfItsFailure);
        theBrokenVersionFailedWith = error instanceof Error ? error.message : String(error);
      }
      if (theBrokenVersionFailedWith === undefined) {
        throw new Error(`The product with ${JSON.stringify(oneFault)} passed, so the check proves nothing.`);
      }
      console.log(`the broken version ${JSON.stringify(oneFault)} failed with: ${theBrokenVersionFailedWith}`);
    }
  });

  it("MAP4: the small whole-run picture is wider than the 10.1 one", () => {
    assert_it_holds_and_its_fault_fails(
      () => assert_the_small_picture_is_wider_than_the_10_1_one(2000, 300),
      () =>
        assert_the_small_picture_is_wider_than_the_10_1_one(2000, 300, {
          whether_to_keep_the_10_1_width: true,
        }),
      "The small picture is wider than the 10.1 one",
      ["The small whole-run picture must be wider than the 10.1 one", "The small whole-run picture must fit at most"],
    );
  });

  it("the drawn box and card show what the call was given and what it answered", () => {
    assert_the_box_shows_what_went_in_and_came_out(layout_of_a_call_with_values());
    // The broken version: the same lines with their values gone, so the box has nothing to draw.
    let theBrokenVersionFailed = false;
    try {
      const withoutValues = read_recorded_run_from_dev_log_lines(
        lines_of_a_call_with_values().map((entry) => ({ ...entry, data: {} })),
      );
      assert_the_box_shows_what_went_in_and_came_out(build_run_map_layout_from_recorded_run(withoutValues, { whether_live: false }));
    } catch (error) {
      count_the_broken_version_failed_only_by_the_rows_own_words(error, ["The box must show", "The card must hold"]);
      theBrokenVersionFailed = true;
    }
    if (!theBrokenVersionFailed) {
      throw new Error("A box with no stored values passed, so the check proves nothing.");
    }
  });

  it("the view depth filter draws what the kind list says each depth draws", () => {
    for (const { moment_kind, least_view_depth_that_draws_it, line } of one_line_of_each_listed_kind()) {
      const atDetail1 = filter_dev_log_lines_for_whiteboard_view_depth([line], "detail_1").length === 1;
      if (atDetail1 !== (least_view_depth_that_draws_it !== "detail_2")) {
        throw new Error(
          `At detail_1, ${moment_kind} (the list draws it at ${least_view_depth_that_draws_it}) is ${atDetail1 ? "drawn" : "dropped"}.`,
        );
      }
      const atSurface = filter_dev_log_lines_for_whiteboard_view_depth([line], "surface").length === 1;
      if (least_view_depth_that_draws_it === "detail_2" && atSurface) {
        throw new Error(`At surface, ${moment_kind} must be dropped.`);
      }
      const atDetail2 = filter_dev_log_lines_for_whiteboard_view_depth([line], "detail_2").length === 1;
      if (!atDetail2) {
        throw new Error(`At detail_2, ${moment_kind} must be drawn.`);
      }
    }
  });

  it("10.2-pile: two calls of one function by one caller are one pile", () => {
    const run = read_recorded_run_from_dev_log_lines(lines_of_one_caller_calling_one_function_twice());
    assert_it_holds_and_its_fault_fails(
      () => {
        const layout = build_run_map_layout_from_recorded_run(run, { whether_live: false });
        assert_two_calls_to_one_function_are_one_pile(layout);
      },
      () => {
        // The broken version: the product with the old threshold (a pile needs more than 5).
        const layoutWithTheOldThreshold = build_run_map_layout_from_recorded_run(run, {
          whether_live: false,
          pile_when_more_than: 5,
        });
        assert_two_calls_to_one_function_are_one_pile(layoutWithTheOldThreshold);
      },
      "Two calls of one function by one caller are one pile",
      ["Two calls of one function by one caller must be one pile"],
    );
  });
});
