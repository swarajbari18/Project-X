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

export type OneRowThatHasABrokenVersion = {
  row_id: string;
  spec_relative_to_workbench: string;
  broken_versions: BrokenVersionOfThisRow[];
  /** The row's own checks in order: a broken version after today's first red proves nothing. */
  joints_in_order: string[];
};

/**
 * GT3: every row here is run once as it is, and once for each broken version it names, each
 * alone, by `scripts/run_gate_rows_with_their_broken_versions.ts`. A broken version that waits
 * for product code is listed with its joint and is not run until that code exists.
 */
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
];
