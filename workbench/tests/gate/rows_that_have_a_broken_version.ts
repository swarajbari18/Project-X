import {
  broken_versions_of_the_long_value_row,
  joints_of_the_long_value_row_in_order,
  type BrokenVersionOfThisRow,
} from "./long_value_the_whole_way";
import {
  broken_versions_of_the_error_row,
  joints_of_the_error_row_in_order,
} from "./error_the_whole_way";
import {
  broken_versions_of_the_came_out_row,
  joints_of_the_came_out_row_in_order,
} from "./came_out_the_whole_way";
import {
  broken_versions_of_the_on_the_page_row,
  joints_of_the_on_the_page_row_in_order,
} from "./long_value_on_the_page";
import { broken_versions_of_the_text_before_its_line_row } from "./text_before_its_line";
import { broken_versions_of_the_text_given_up_row } from "./text_given_up";
import { joints_of_the_empty_change_entry_row_in_order } from "./empty_change_entry_refused";
import { joints_of_the_refused_row_in_order } from "./refused_the_whole_way";
import {
  broken_versions_of_the_drawn_change_row,
  joints_of_the_drawn_change_row_in_order,
} from "./drawn_change_line";
import {
  broken_versions_of_the_changed_row,
  joints_of_the_changed_row_in_order,
} from "./changed_the_whole_way";
import {
  broken_versions_of_the_card_blocks_row,
  joints_of_the_card_blocks_row_in_order,
} from "./card_blocks_of_the_new_kinds";
import {
  broken_versions_of_the_seed_watched_row,
  joints_of_the_seed_watched_row_in_order,
} from "./seed_watched";
import {
  broken_versions_of_the_data_class_row,
  joints_of_the_data_class_row_in_order,
} from "./refuse_a_product_data_class_with_a_public_constructor";
import {
  broken_versions_of_the_walk_step_row,
  joints_of_the_walk_step_row_in_order,
} from "./walk_step_is_every_moment";
import {
  broken_versions_of_the_adding_a_kind_row,
  joints_of_the_adding_a_kind_row_in_order,
} from "./adding_a_kind_touches_one_folder_and_one_line";
import {
  broken_versions_of_the_missing_lines_row,
  broken_versions_of_the_value_again_row,
  joints_of_the_missing_lines_row_in_order,
  joints_of_the_value_again_row_in_order,
} from "./missing_lines_and_the_value_again";
import {
  broken_versions_of_the_temporary_memory_row,
  broken_versions_of_the_unsent_lines_row,
  joints_of_the_temporary_memory_row_in_order,
  joints_of_the_unsent_lines_row_in_order,
} from "./memory_full_and_the_unsent_lines";
import {
  broken_versions_of_the_watching_never_changes_row,
  joints_of_the_watching_never_changes_row_in_order,
} from "./watching_never_changes_the_product";
import {
  broken_versions_of_the_late_alarm_row,
  joints_of_the_late_alarm_row_in_order,
} from "./late_alarm_after_the_story_ended";
import {
  broken_versions_of_the_ending_stands_row,
  broken_versions_of_the_later_lines_row,
  joints_of_the_ending_stands_row_in_order,
  joints_of_the_later_lines_row_in_order,
} from "./the_ending_stands_and_later_lines";
import {
  joints_of_the_stage_row_in_order,
  the_copy_deployed_to_beta_broken_version,
} from "./stage_builds_use_the_right_sources";

export type OneRowThatHasABrokenVersion = {
  row_id: string;
  spec_relative_to_workbench: string;
  broken_versions: BrokenVersionOfThisRow[];
  /** The row's own checks in order: a broken version after today's first red proves nothing. */
  joints_in_order: string[];
  /**
   * The vitest test-name pattern of this row's case(s), passed as `-t` (escaped, so it is plain
   * text). One spec file may hold several rows' cases (T19 and T20 share one): without the
   * filter, a fault of one row also runs the other row's case, which then throws
   * BROKEN VERSION DID NOT FAIL THE ROW and makes the child red for a fault that is not its own.
   */
  test_name_pattern?: string;
};

/**
 * 10.5-empty-change-entry-refused's broken version (:988): "the entry is dropped silently". The
 * refused mark of the empty entry is left out: its assignment in `run_call_inside_its_frame.ts`
 * is dropped, so nothing records the fault.
 */
const broken_versions_of_the_empty_change_entry_row: BrokenVersionOfThisRow[] = [
  {
    name: "the entry is dropped silently",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/run_call_inside_its_frame.ts",
      text: "    data.refused = REASON_KIND_OF_AN_EMPTY_CHANGE_ENTRY;",
      by: "    void REASON_KIND_OF_AN_EMPTY_CHANGE_ENTRY;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The stored mark:",
  },
];

/**
 * 10.5-refused-the-whole-way's broken versions (:991), one for each joint the row can really
 * switch, each alone: the refused mark, the refusal kind, the copy, the delivery, the store, the
 * poll answer, the page's state, the box and the card.
 */
const broken_versions_of_the_refused_row: BrokenVersionOfThisRow[] = [
  {
    name: "the refused mark is missing",
    broken_version: {
      file: "dev_log_machinery/moment_kinds/outside_call_came_out/make_this_line.ts",
      text: "      data.refused = reason_kind;",
      by: "      void reason_kind;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The refused mark:",
  },
  {
    name: "the refusal kind is wrong",
    broken_version: {
      file: "dev_log_machinery/moment_kinds/outside_call_came_out/make_this_line.ts",
      text: '  return typeof record.reason_kind === "string" ? record.reason_kind : "refused";',
      by: '  return "refused";',
      piece: "statement",
    },
    the_words_the_row_fails_with: "The refusal kind:",
  },
  {
    name: "the copy drops the answer's fields",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/copy_a_value_for_a_line.ts",
      text: "`${plain_name(key) ? key : JSON.stringify(key)}:${copy_one_value(value, key, state, objects_on_the_way)}`",
      by: "`${plain_name(key) ? key : JSON.stringify(key)}:`",
      piece: "expression",
    },
    the_words_the_row_fails_with: "The copy:",
  },
  {
    name: "the delivery drops the lines",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/push_dev_log_batch_to_dev_log_service.ts",
      text: "current.lines.push(cut.line);",
      by: "void cut.line;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The delivery:",
  },
  {
    name: "the store keeps no data",
    broken_version: {
      file: "run_store/append_tier_1_line_rows_to_sqlite.ts",
      text: "JSON.stringify(row.data ?? {})",
      by: '"{}"',
      piece: "expression",
    },
    the_words_the_row_fails_with: "The store:",
  },
  {
    name: "the poll answer drops the new lines",
    broken_version: {
      file: "workbench_program/read_tier_1_or_tier_2_watch_lines_for_page.ts",
      text: `  const new_dev_log_lines = dedupe_watch_line_fragments_after_display_shift(
    whole_lines as Array<WatchLineIdentity & Record<string, unknown>>,
    known,
  ).sort((a, b) => Number(a.display_line_number ?? 0) - Number(b.display_line_number ?? 0)) as WatchLineRowForPage[];`,
      by: "  const new_dev_log_lines: WatchLineRowForPage[] = [];",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The poll answer:",
  },
  {
    name: "the page's state keeps no map",
    broken_version: {
      file: "whiteboard/apply_poll_tick_json_to_screen.ts",
      text: "last_run_map = tick.run_map_layout_slice;",
      by: "last_run_map = null;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The page's state:",
  },
  {
    name: "the box draws no refusal words",
    broken_version: {
      file: "workbench_program/build_call_tree_layout_from_dev_log_lines.ts",
      text: "refusal_line_words(call.refusal)",
      by: '""',
      piece: "expression",
    },
    the_words_the_row_fails_with: "The box:",
  },
  {
    name: "the card draws no refusal block",
    broken_version: {
      file: "workbench_program/build_call_tree_layout_from_dev_log_lines.ts",
      text: "        call.refusal.rule === call.refusal.words\n          ? call.refusal.rule\n          : `${call.refusal.rule}\\n${call.refusal.words}`",
      by: '""',
      piece: "expression",
    },
    the_words_the_row_fails_with: "The card:",
  },
];

/**
 * 10.3-both-down's broken version for the cached ended attempt: the live run-store check of the
 * reused answer is skipped, so the poll trusts the cached answer and reports the run store
 * reachable while it is unreachable.
 */
const broken_versions_of_the_both_down_row: BrokenVersionOfThisRow[] = [
  {
    name: "the cached ended attempt answer skips the live run store check",
    broken_version: {
      file: "workbench_program/assemble_poll_tick_response_for_browser.ts",
      text: "await check_the_chosen_run_store_is_reachable(env, tile.recording_key, kept_answer.which_run_store_keeps_the_attempt)",
      by: "true",
      piece: "expression",
    },
    the_words_the_row_fails_with:
      "When the ended attempt answer is reused from cache and the run store is unreachable",
  },
];

/**
 * GT3: every row here is run once as it is, and once for each broken version it names, each
 * alone, by `scripts/run_gate_rows_with_their_broken_versions.ts`. A broken version that waits
 * for product code is listed with its joint and is not run until that code exists.
 */

/* ---------- feedback fixes rows (24 Dec 2026) ---------- */

const broken_versions_of_the_retry_trigger_row: BrokenVersionOfThisRow[] = [
  {
    name: "the alarm origin renders no trigger words",
    broken_version: {
      file: "starters/run_a_late_alarm_with_its_own_kept_run.ts",
      text: "return situation_id ? `${component_words} · ${situation_id}` : component_words;",
      by: "return \"\";",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The retry alarm trigger must be",
  },
];

const broken_versions_of_the_first_tick_trigger_row: BrokenVersionOfThisRow[] = [
  {
    name: "the discovery list drops trigger words",
    broken_version: {
      file: "dev_log_service/record_ephemeral_watch_key_for_poll_discovery.ts",
      text: "list.trigger_words_given_to_each_listed_key.get(ephemeral_watch_key) ?? \"\"",
      by: '""',
      piece: "expression",
    },
    the_words_the_row_fails_with: "The new-key list must carry",
  },
];

const broken_versions_of_the_box_overflow_row: BrokenVersionOfThisRow[] = [
  {
    name: "no box ever reports overflow",
    broken_version: {
      file: "whiteboard/paint_run_map_from_layout_payload.ts",
      text: "  const overflows = scroll_height > client_height + 1;",
      by: "  const overflows = false;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "Only the box whose painted moments overflow",
  },
];

const broken_versions_of_the_card_readability_row: BrokenVersionOfThisRow[] = [
  {
    name: "card blocks stay compact",
    broken_version: {
      file: "workbench_program/build_call_tree_layout_from_dev_log_lines.ts",
      text: "json_with_stored_value_marks_kept(value, 2)",
      by: "json_with_stored_value_marks_kept(value)",
      piece: "expression",
    },
    the_words_the_row_fails_with: "Nested card data must be indented",
  },
];

const broken_versions_of_the_card_follow_pin_row: BrokenVersionOfThisRow[] = [
  {
    name: "a box click pins nothing and opens no following card",
    broken_version: {
      file: "whiteboard/paint_run_map_from_layout_payload.ts",
      text: "        open_following_for(inst, { kind: \"box\", box_id });",
      by: "        close_pinned_card(inst);",
      piece: "statement",
    },
    the_words_the_row_fails_with: "Clicking a box must open an unpinned following card",
  },
];

const broken_versions_of_the_follow_sets_step_one_row: BrokenVersionOfThisRow[] = [
  {
    name: "follow only moves the viewport",
    broken_version: {
      file: "whiteboard/paint_run_map_from_layout_payload.ts",
      text: "      inst.callbacks.go_to_step?.(0);",
      by: "      void 0;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "Clicking follow on a finished run must set the walk to step 1",
  },
];

const broken_versions_of_the_missing_lines_baseline_row: BrokenVersionOfThisRow[] = [
  {
    name: "the count still assumes numbering starts at 1",
    broken_version: {
      file: "run_store/read_tier_1_lines_after_display_number.ts",
      text: `Math.max(
          0,
          Number(row.highest_number ?? 0) -
            Number(row.lowest_number ?? 0) +
            1 -
            Number(row.stored_line_count ?? 0),
        )`,
      by: "Number(row.highest_number ?? 0) - Number(row.stored_line_count ?? 0)",
      piece: "expression",
    },
    the_words_the_row_fails_with: "A contiguous run numbered 80 and 81 in one alive worker has 0 missing lines",
  },
];

const broken_versions_of_the_unchanged_poll_skip_row: BrokenVersionOfThisRow[] = [
  {
    name: "every poll repaints",
    broken_version: {
      file: "whiteboard/apply_poll_tick_json_to_screen.ts",
      text: "  const unchanged = previous_signature === signature && !repaint_needed;",
      by: "  const unchanged = false;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "An unchanged poll answer must not replace the kept map slice",
  },
];


const broken_versions_of_the_arrow_repeat_row: BrokenVersionOfThisRow[] = [
  {
    name: "a held arrow key repeats the step",
    broken_version: {
      file: "whiteboard/handle_walk_and_map_keyboard.ts",
      text: '    if (event.repeat && (key === "ArrowRight" || key === "ArrowLeft")) {\n      return;\n    }',
      by: "    void event.repeat;",
      piece: "statement",
    },
    the_words_the_row_fails_with: "A held ArrowRight key repeat must not run through steps",
  },
];

export const rows_that_have_a_broken_version: OneRowThatHasABrokenVersion[] = [

  {
    row_id: "10.2-came-out-the-whole-way",
    spec_relative_to_workbench: "tests/gate/came_out_the_whole_way.spec.ts",
    joints_in_order: joints_of_the_came_out_row_in_order,
    broken_versions: broken_versions_of_the_came_out_row,
  },
  {
    row_id: "10.2-error-the-whole-way",
    spec_relative_to_workbench: "tests/gate/error_the_whole_way.spec.ts",
    joints_in_order: joints_of_the_error_row_in_order,
    broken_versions: broken_versions_of_the_error_row,
  },
  {
    row_id: "10.2-long-value-on-the-page",
    spec_relative_to_workbench: "tests/gate/long_value_on_the_page.spec.ts",
    joints_in_order: joints_of_the_on_the_page_row_in_order,
    broken_versions: broken_versions_of_the_on_the_page_row,
  },
  {
    row_id: "10.2-text-before-its-line",
    spec_relative_to_workbench: "tests/gate/text_before_its_line.spec.ts",
    joints_in_order: ["Request "],
    broken_versions: broken_versions_of_the_text_before_its_line_row,
  },
  {
    row_id: "10.2-text-given-up",
    spec_relative_to_workbench: "tests/gate/text_given_up.spec.ts",
    joints_in_order: [
      "The line that points",
      "The later lines",
      "The box and card say",
      "Until the answer",
      "After the answer comes",
      "A text with a piece missing",
    ],
    broken_versions: broken_versions_of_the_text_given_up_row,
  },
  {
    row_id: "10.2-long-value-the-whole-way",
    spec_relative_to_workbench: "tests/gate/long_value_the_whole_way.spec.ts",
    broken_versions: broken_versions_of_the_long_value_row,
    joints_in_order: joints_of_the_long_value_row_in_order,
  },
  {
    row_id: "10.5-empty-change-entry-refused",
    spec_relative_to_workbench: "tests/gate/empty_change_entry_refused.spec.ts",
    joints_in_order: joints_of_the_empty_change_entry_row_in_order,
    broken_versions: broken_versions_of_the_empty_change_entry_row,
  },
  {
    row_id: "10.5-refused-the-whole-way",
    spec_relative_to_workbench: "tests/gate/refused_the_whole_way.spec.ts",
    joints_in_order: joints_of_the_refused_row_in_order,
    broken_versions: broken_versions_of_the_refused_row,
  },
  {
    row_id: "10.5-drawn-change-line",
    spec_relative_to_workbench: "tests/gate/drawn_change_line.spec.ts",
    joints_in_order: joints_of_the_drawn_change_row_in_order,
    broken_versions: broken_versions_of_the_drawn_change_row,
  },
  {
    row_id: "10.5-changed-the-whole-way",
    spec_relative_to_workbench: "tests/gate/changed_the_whole_way.spec.ts",
    joints_in_order: joints_of_the_changed_row_in_order,
    broken_versions: broken_versions_of_the_changed_row,
  },
  {
    row_id: "10.5-seed-watched",
    spec_relative_to_workbench: "tests/gate/seed_watched.spec.ts",
    joints_in_order: joints_of_the_seed_watched_row_in_order,
    broken_versions: broken_versions_of_the_seed_watched_row,
  },
  {
    row_id: "10.5-card-blocks-of-the-new-kinds",
    spec_relative_to_workbench: "tests/gate/card_blocks_of_the_new_kinds.spec.ts",
    joints_in_order: joints_of_the_card_blocks_row_in_order,
    broken_versions: broken_versions_of_the_card_blocks_row,
  },
  {
    row_id: "10.3-both-down",
    spec_relative_to_workbench: "tests/gate/story_lines_from_the_right_store.spec.ts",
    joints_in_order: [
      "When both stores are down",
      "When the ended attempt answer is reused from cache and the run store is unreachable",
    ],
    broken_versions: broken_versions_of_the_both_down_row,
    test_name_pattern: "10.3-both-down:",
  },
  {
    row_id: "T22",
    spec_relative_to_workbench: "tests/gate/refuse_a_product_data_class_with_a_public_constructor.spec.ts",
    joints_in_order: joints_of_the_data_class_row_in_order,
    broken_versions: broken_versions_of_the_data_class_row,
  },
  {
    row_id: "10.6-walk-step-is-every-moment",
    spec_relative_to_workbench: "tests/gate/walk_step_is_every_moment.spec.ts",
    joints_in_order: joints_of_the_walk_step_row_in_order,
    broken_versions: broken_versions_of_the_walk_step_row,
  },
  {
    row_id: "T18",
    spec_relative_to_workbench:
      "tests/gate/adding_a_kind_touches_one_folder_and_one_line.spec.ts",
    joints_in_order: joints_of_the_adding_a_kind_row_in_order,
    broken_versions: broken_versions_of_the_adding_a_kind_row,
  },
  {
    row_id: "T9",
    spec_relative_to_workbench: "tests/gate/missing_lines_are_named.spec.ts",
    joints_in_order: joints_of_the_missing_lines_row_in_order,
    broken_versions: broken_versions_of_the_missing_lines_row,
  },
  {
    row_id: "T10",
    spec_relative_to_workbench: "tests/gate/the_value_is_sent_again.spec.ts",
    joints_in_order: joints_of_the_value_again_row_in_order,
    broken_versions: broken_versions_of_the_value_again_row,
  },
  {
    row_id: "T19",
    spec_relative_to_workbench: "tests/gate/memory_full_and_the_unsent_lines.spec.ts",
    joints_in_order: joints_of_the_unsent_lines_row_in_order,
    broken_versions: broken_versions_of_the_unsent_lines_row,
    test_name_pattern: "T19:",
  },
  {
    row_id: "T20",
    spec_relative_to_workbench: "tests/gate/memory_full_and_the_unsent_lines.spec.ts",
    joints_in_order: joints_of_the_temporary_memory_row_in_order,
    broken_versions: broken_versions_of_the_temporary_memory_row,
    test_name_pattern: "T20:",
  },
  {
    row_id: "T13",
    spec_relative_to_workbench: "tests/gate/watching_never_changes_the_product.spec.ts",
    joints_in_order: joints_of_the_watching_never_changes_row_in_order,
    broken_versions: broken_versions_of_the_watching_never_changes_row,
  },
  {
    row_id: "T23",
    spec_relative_to_workbench: "tests/gate/late_alarm_after_the_story_ended.spec.ts",
    joints_in_order: joints_of_the_late_alarm_row_in_order,
    broken_versions: broken_versions_of_the_late_alarm_row,
  },
  {
    row_id: "S4",
    spec_relative_to_workbench: "tests/gate/the_ending_stands.spec.ts",
    joints_in_order: joints_of_the_ending_stands_row_in_order,
    broken_versions: broken_versions_of_the_ending_stands_row,
  },
  {
    row_id: "S8",
    spec_relative_to_workbench: "tests/gate/later_lines_after_the_ending.spec.ts",
    joints_in_order: joints_of_the_later_lines_row_in_order,
    broken_versions: broken_versions_of_the_later_lines_row,
  },
  {
    row_id: "10.7-retry-trigger",
    spec_relative_to_workbench: "tests/gate/feedback_fixes.spec.ts",
    joints_in_order: ["The retry alarm trigger must be", "A retry alarm with no object name uses", "An alarm with no declared words"],
    broken_versions: broken_versions_of_the_retry_trigger_row,
    test_name_pattern: "10.7-retry-trigger:",
  },
  {
    row_id: "10.2-first-tick-trigger",
    spec_relative_to_workbench: "tests/gate/feedback_fixes.spec.ts",
    joints_in_order: ["The newly recorded scratch key must appear", "The new-key list must carry", "The first paint of the new scratch tab must show"],
    broken_versions: broken_versions_of_the_first_tick_trigger_row,
    test_name_pattern: "10.2-first-tick-trigger:",
  },
  {
    row_id: "MAP5-box-overflow-hint",
    spec_relative_to_workbench: "tests/gate/feedback_fixes.spec.ts",
    joints_in_order: ["Moments must be clipped", "Moment labels must stay", "A box face must hold", "A box whose moments fit", "Only the box whose painted moments overflow", "A box whose moments overflow must show the more hint"],
    broken_versions: broken_versions_of_the_box_overflow_row,
    test_name_pattern: "MAP5-box-overflow-hint:",
  },
  {
    row_id: "10.5-card-readability",
    spec_relative_to_workbench: "tests/gate/feedback_fixes.spec.ts",
    joints_in_order: ["Nested card data must be indented", "A stored-value mark must not be drawn escaped", "The saved-change mark must stay whole"],
    broken_versions: broken_versions_of_the_card_readability_row,
    test_name_pattern: "10.5-card-readability:",
  },
  {
    row_id: "10.6-card-follow-pin-step",
    spec_relative_to_workbench: "tests/gate/feedback_fixes.spec.ts",
    joints_in_order: ["Clicking a box must open an unpinned following card", "The following card must carry", "Pin must move the card", "The pinned card must stay", "The pinned card must remain", "Minimizing must keep", "Restoring must bring", "A step repaint must keep the pinned card", "Escape must close", "A second Escape must close"],
    broken_versions: broken_versions_of_the_card_follow_pin_row,
    test_name_pattern: "10.6-card-follow-pin-step:",
  },
  {
    row_id: "10.6-follow-sets-step-one",
    spec_relative_to_workbench: "tests/gate/feedback_fixes.spec.ts",
    joints_in_order: ["Clicking follow on a finished run must set the walk to step 1", "Follow must hide its button", "Pressing F on a finished run must also set the walk to step 1"],
    broken_versions: broken_versions_of_the_follow_sets_step_one_row,
    test_name_pattern: "10.6-follow-sets-step-one:",
  },
  {
    row_id: "10.7-missing-lines-baseline",
    spec_relative_to_workbench: "tests/gate/feedback_fixes.spec.ts",
    joints_in_order: ["A contiguous run numbered 80 and 81 in one alive worker has 0 missing lines", "Numbers 80 and 82 have 1 gap"],
    broken_versions: broken_versions_of_the_missing_lines_baseline_row,
    test_name_pattern: "10.7-missing-lines-baseline:",
  },
  {
    row_id: "10.6-unchanged-poll-skip",
    spec_relative_to_workbench: "tests/gate/feedback_fixes.spec.ts",
    joints_in_order: ["An unchanged poll answer must not replace", "A poll whose strip content changed must repaint"],
    broken_versions: broken_versions_of_the_unchanged_poll_skip_row,
    test_name_pattern: "10.6-unchanged-poll-skip:",
  },
  {
    row_id: "10.6-arrow-repeat-guard",
    spec_relative_to_workbench: "tests/gate/feedback_fixes.spec.ts",
    joints_in_order: ["One real ArrowRight press must advance one step", "A held ArrowRight key repeat must not run through steps", "One real ArrowLeft press must go back one step"],
    broken_versions: broken_versions_of_the_arrow_repeat_row,
    test_name_pattern: "10.6-arrow-repeat-guard:",
  },
];

export type OneRowThatWaitsForItsKind = {
  row_id: string;
  /** The Node runner that runs this row: the mark step cannot run in the Workers pool. */
  run_by: string;
  broken_versions: BrokenVersionOfThisRow[];
  joints_in_order: string[];
};

/**
 * Rows run by a Node runner, not by a Vitest spec, cannot go in the list above:
 * `scripts/run_gate_rows_with_their_broken_versions.ts` runs every row in it through Vitest, and
 * Vitest would find no test file. A Node-run row whose broken version is proved by its runner's
 * own child run does not wait here (MK6-MK14 are proved that way); a Node-run row whose fault
 * text waits goes in this list with its joint until its product text exists.
 */
export const rows_whose_broken_versions_wait_for_their_kind: OneRowThatWaitsForItsKind[] = [
  {
    // T21 is run by its own Node runner, because the build step is a child process the Workers
    // pool cannot start. The runner proves the narrowed beta condition today; the law's own
    // broken version (:1418) waits here until the beta deploy fails.
    row_id: "T21",
    run_by: "scripts/run_gate_row_for_the_build_step_stage_sources.ts",
    joints_in_order: [...joints_of_the_stage_row_in_order],
    broken_versions: [the_copy_deployed_to_beta_broken_version],
  },
];

export type OneRowWhoseBrokenVersionsItsOwnRunnerProves = {
  row_id: string;
  /** The Node runner that runs this row and its broken versions itself. */
  run_by: string;
  broken_versions: { name: string; the_words_the_row_fails_with: string }[];
};

/**
 * Node-run rows whose broken versions their own runner proves by its own runs, so they never
 * wait: T1 and T2 are run (with their broken versions) by
 * `scripts/run_gate_production_bundle_has_no_dev_log_runtime_symbols.ts`, which builds the real
 * registrar and a deliberately broken temporary copy of it, and prints one PASS line per row and
 * broken version. The rows' checks live in `tests/gate/production_bundle_has_no_dev_log_code.ts`.
 */
export const rows_whose_broken_versions_are_proved_by_their_own_node_runner: OneRowWhoseBrokenVersionsItsOwnRunnerProves[] =
  [
    {
      row_id: "T1",
      run_by: "scripts/run_gate_production_bundle_has_no_dev_log_runtime_symbols.ts",
      broken_versions: [
        {
          name: "Today's entry file",
          the_words_the_row_fails_with: "0 workbench files among its sources:",
        },
      ],
    },
    {
      row_id: "T2",
      run_by: "scripts/run_gate_production_bundle_has_no_dev_log_runtime_symbols.ts",
      broken_versions: [
        {
          name: "A product file imports a workbench module",
          the_words_the_row_fails_with: "The log service:",
        },
      ],
    },
  ];
