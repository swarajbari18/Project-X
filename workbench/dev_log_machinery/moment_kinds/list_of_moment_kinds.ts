import type ts from "typescript";

import type { DevLogPlaceRow } from "../dev_log_runtime/types_for_dev_log_line_and_envelope";
import { mark_a_function_that_went_in } from "./function_went_in/mark_this_kind_in_source";
import { mark_a_function_that_came_out } from "./function_came_out/mark_this_kind_in_source";
import { mark_an_outside_call_that_went_in } from "./outside_call_went_in/mark_this_kind_in_source";
import { mark_an_outside_call_that_came_out } from "./outside_call_came_out/mark_this_kind_in_source";
import { mark_a_run_that_ended } from "./run_ended/mark_this_kind_in_source";
import { mark_a_constructor_that_was_born } from "./constructor_born/mark_this_kind_in_source";
import { mark_a_getter_that_was_read } from "./getter_read/mark_this_kind_in_source";
import { mark_a_setter_that_was_written } from "./setter_write/mark_this_kind_in_source";
import { mark_a_field_that_changed } from "./field_changed/mark_this_kind_in_source";
import { mark_a_local_that_changed } from "./local_changed/mark_this_kind_in_source";
import { mark_a_branch_that_was_taken } from "./branch_taken/mark_this_kind_in_source";
import { mark_a_loop_that_repeated } from "./loop_iteration/mark_this_kind_in_source";
import { mark_a_loop_that_ended } from "./loop_ended/mark_this_kind_in_source";
import { mark_a_wait_that_suspended } from "./await_suspended/mark_this_kind_in_source";
import { mark_a_wait_that_resumed } from "./await_resumed/mark_this_kind_in_source";
import { mark_a_yield_that_suspended } from "./yield_suspended/mark_this_kind_in_source";
import { mark_a_yield_that_resumed } from "./yield_resumed/mark_this_kind_in_source";
import { mark_a_throw } from "./threw/mark_this_kind_in_source";
import { mark_a_catch_that_caught } from "./caught/mark_this_kind_in_source";
import { mark_a_finally_that_ran } from "./finally_ran/mark_this_kind_in_source";
import { mark_a_round_that_was_capped } from "./loop_iteration_capped/mark_this_kind_in_source";
import { mark_a_moment_that_was_capped } from "./moment_cap_reached/mark_this_kind_in_source";

/**
 * The only list of moment kinds (DL41). Each entry says how deep a view must be to draw it, the
 * small lighter label of its box line, what it does to a call, and its own marker of the source.
 * Adding or changing a kind touches that kind's folder and one line of this list.
 *
 * This list is read by the running workbench program as well as the build step, so nothing it
 * imports may need the typescript package at run time: the markers take typescript from the
 * context they are handed, and import its types only.
 */
export type MomentKindEntry = {
  moment_kind: string;
  least_view_depth_that_draws_it: "surface" | "detail_1" | "detail_2";
  words_for_the_screen: string;
  what_it_does_to_a_call: "opens" | "closes" | "neither";
  mark_this_kind_in_source: (node: ts.Node, context: MarkingOneSourceFile) => ts.Node | undefined;
};

export const LIST_OF_MOMENT_KINDS: readonly MomentKindEntry[] = [
  {
    moment_kind: "function_went_in",
    least_view_depth_that_draws_it: "detail_1",
    words_for_the_screen: "went in",
    what_it_does_to_a_call: "opens",
    mark_this_kind_in_source: mark_a_function_that_went_in,
  },
  {
    moment_kind: "function_came_out",
    least_view_depth_that_draws_it: "detail_1",
    words_for_the_screen: "came out",
    what_it_does_to_a_call: "closes",
    mark_this_kind_in_source: mark_a_function_that_came_out,
  },
  {
    moment_kind: "outside_call_went_in",
    least_view_depth_that_draws_it: "detail_1",
    words_for_the_screen: "went in",
    what_it_does_to_a_call: "opens",
    mark_this_kind_in_source: mark_an_outside_call_that_went_in,
  },
  {
    moment_kind: "outside_call_came_out",
    least_view_depth_that_draws_it: "detail_1",
    words_for_the_screen: "came out",
    what_it_does_to_a_call: "closes",
    mark_this_kind_in_source: mark_an_outside_call_that_came_out,
  },
  {
    moment_kind: "run ended",
    least_view_depth_that_draws_it: "detail_1",
    words_for_the_screen: "run ended",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_run_that_ended,
  },
  {
    moment_kind: "constructor_born",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "object made",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_constructor_that_was_born,
  },
  {
    moment_kind: "getter_read",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "getter read",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_getter_that_was_read,
  },
  {
    moment_kind: "setter_write",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "setter wrote",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_setter_that_was_written,
  },
  {
    moment_kind: "field_changed",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "field changed",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_field_that_changed,
  },
  {
    moment_kind: "local_changed",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "local changed",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_local_that_changed,
  },
  {
    moment_kind: "branch_taken",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "branch taken",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_branch_that_was_taken,
  },
  {
    moment_kind: "loop_iteration",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "round",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_loop_that_repeated,
  },
  {
    moment_kind: "loop_ended",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "loop ended",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_loop_that_ended,
  },
  {
    moment_kind: "await_suspended",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "waited",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_wait_that_suspended,
  },
  {
    moment_kind: "await_resumed",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "wait answered",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_wait_that_resumed,
  },
  {
    moment_kind: "yield_suspended",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "gave out",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_yield_that_suspended,
  },
  {
    moment_kind: "yield_resumed",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "came back",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_yield_that_resumed,
  },
  {
    moment_kind: "threw",
    least_view_depth_that_draws_it: "detail_1",
    words_for_the_screen: "threw",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_throw,
  },
  {
    moment_kind: "caught",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "caught",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_catch_that_caught,
  },
  {
    moment_kind: "finally_ran",
    least_view_depth_that_draws_it: "detail_2",
    words_for_the_screen: "finally ran",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_finally_that_ran,
  },
  {
    moment_kind: "loop_iteration_capped",
    least_view_depth_that_draws_it: "detail_1",
    words_for_the_screen: "rounds capped",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_round_that_was_capped,
  },
  {
    moment_kind: "moment_cap_reached",
    least_view_depth_that_draws_it: "detail_1",
    words_for_the_screen: "limit reached",
    what_it_does_to_a_call: "neither",
    mark_this_kind_in_source: mark_a_moment_that_was_capped,
  },
];

export function moment_kind_entry(moment_kind: string): MomentKindEntry | undefined {
  return LIST_OF_MOMENT_KINDS.find((entry) => entry.moment_kind === moment_kind);
}

/**
 * What one kind sees while the mark step walks a source file. The mark step owns the walk and
 * the place table; a kind marks only its own syntax and asks for a place when it writes a mark.
 */
export type MarkingOneSourceFile = {
  relative_path: string;
  component_name: string;
  source_file: ts.SourceFile;
  factory: typeof ts.factory;
  typescript: typeof ts;
  where_line_of: (node: ts.Node) => string;
  /** Reserves the next place number of this build and keeps its row. */
  remember_place: (
    row: Omit<DevLogPlaceRow, "place_number">,
  ) => number;
  /** The import specifier the copy of this file reaches a runtime file by. */
  import_specifier_for_runtime_file: (file_without_extension: string) => string;
  /** Runtime helper names the marked file must import. */
  helper_names_used: Set<string>;
  /** A member a kind must add beside another one (a generator method that uses super keeps its body in the class). */
  remember_a_member_to_add_beside: (outer: ts.Node, inner: ts.Node) => void;
  read_a_member_to_add_beside: (outer: ts.Node) => ts.Node | undefined;
  /** Whether a call's target is watched code of this program (a function declared or imported here). */
  whether_a_callee_is_watched_code: (callee: ts.Expression) => boolean;
};

/** What one kind's example says: a small source, and what its mark must produce. */
export type MomentKindExampleAndCheck = {
  example_source: string;
  /** Whether the marked source is what this kind must produce; `why_not` says what failed. */
  check_marked_source: (marked_source: string) => {
    passed: boolean;
    why_not?: string;
  };
  /** The product's fault for this kind, made from the good marked source; the check must fail on it. */
  make_the_broken_marked_source: (marked_source: string) => string;
};
