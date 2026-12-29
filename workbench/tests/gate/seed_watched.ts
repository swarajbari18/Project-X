import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * 10.5-seed-watched (implementation_pieces.md:986): "The seed story's watched sample makes an
 * object and changes it, so the row is not vacuous and its broken version can be switched on.
 * Run one attempt of each seed story. Every stored change is a table 1.4 kind with the new
 * fields, every refusal is a mark on its line, and no moment is written by hand. Broken
 * version: the seed still writes a moment by hand."
 *
 * Law lines:
 * - Table 1.4 (:344-363): the kinds and the `data` each records. The five change kinds of this
 *   piece: `constructor_born` (`object`, `given`, `made_through`, `checked_by`), `getter_read`
 *   (`on`, `answer` or `left_by_error`), `setter_write` (`on`, `given`), `field_changed`
 *   (`on`, `old`, `new` or `deleted`), `local_changed` (`old` when not the first time, `new`,
 *   `belongs_to`).
 * - DL12 (:263): "`refused` is a mark on the line of an answer shaped
 *   `{ ok: false, outcome: "refused", reason_kind }`."
 * - `run ended` (table 1.4, :362): `outcome`, `error_message`.
 */

/** Every moment kind of table 1.4, by its name as a line writes it. */
export const TABLE_1_4_KINDS: ReadonlySet<string> = new Set([
  "function_went_in",
  "function_came_out",
  "outside_call_went_in",
  "outside_call_came_out",
  "constructor_born",
  "getter_read",
  "setter_write",
  "field_changed",
  "local_changed",
  "branch_taken",
  "loop_iteration",
  "loop_ended",
  "await_suspended",
  "await_resumed",
  "yield_suspended",
  "yield_resumed",
  "threw",
  "caught",
  "finally_ran",
  "run ended",
  "loop_iteration_capped",
  "moment_cap_reached",
]);

/** The five kinds this piece adds, whose data table 1.4 names. */
export const CHANGE_KINDS_OF_PIECE_10_5: ReadonlySet<string> = new Set([
  "constructor_born",
  "getter_read",
  "setter_write",
  "field_changed",
  "local_changed",
]);

type OneStoredLine = {
  program?: unknown;
  number?: unknown;
  moment?: unknown;
  data?: unknown;
};

function data_of(line: OneStoredLine): Record<string, unknown> {
  return line.data && typeof line.data === "object" ? (line.data as Record<string, unknown>) : {};
}

/** A text of one copied value, as the line holds it. */
function text_of_a_value(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value ?? null);
}

/**
 * The law's fields of one change kind, checked on one stored line. Each check throws with the
 * kind's own name and the law line it comes from.
 */
function assert_the_change_has_its_law_fields(line: OneStoredLine): void {
  const moment = String(line.moment ?? "");
  const data = data_of(line);
  const require_fields = (fields: string[]): void => {
    for (const field of fields) {
      if (data[field] === undefined) {
        throw new Error(
          `A table 1.4 kind: the ${moment} line must hold its ${field} (table 1.4, :344-363); it holds ${JSON.stringify(Object.keys(data))}.`,
        );
      }
    }
  };
  if (moment === "constructor_born") {
    require_fields(["object", "given"]);
  } else if (moment === "getter_read") {
    require_fields(["on"]);
    if (data.answer === undefined && data.left_by_error === undefined) {
      throw new Error(
        "A table 1.4 kind: a getter_read line ends with its answer, or by error with left_by_error (table 1.4, :349); it holds neither.",
      );
    }
  } else if (moment === "setter_write") {
    require_fields(["on", "given"]);
  } else if (moment === "field_changed") {
    require_fields(["on", "old"]);
    if (data.deleted === true) {
      if (data.new !== undefined) {
        throw new Error(
          "A table 1.4 kind: a deleted field_changed line has no new (table 1.4, :351).",
        );
      }
    } else if (data.new === undefined) {
      throw new Error(
        "A table 1.4 kind: a field_changed line that is not a delete holds new (table 1.4, :351).",
      );
    }
  } else if (moment === "local_changed") {
    require_fields(["new", "belongs_to"]);
  }
}

/**
 * One seed attempt's stored lines, checked against the law.
 *
 * - Written by hand: every stored line must be one the product delivered through the dev log
 *   service; a line in the run store that no delivery carried was written by hand.
 * - The watched sample: the seed makes an object and changes it, so at least one line of a
 *   change kind is stored (the row is not vacuous).
 * - A table 1.4 kind: every stored line is a kind of table 1.4, and every change carries its
 *   law fields.
 * - The refusal: a refusal in a line's answer is a `refused` mark on that same line.
 */
export function assert_one_seed_attempt_is_watched(
  story_name: string,
  stored_lines: readonly OneStoredLine[],
  delivered_line_identities: ReadonlySet<string>,
): void {
  // Written by hand: the lines must come through the product's delivery.
  const written_by_hand = stored_lines
    .filter((line) => !delivered_line_identities.has(`${String(line.program ?? "")}\u0000${String(line.number ?? "")}`))
    .map((line) => `${String(line.program ?? "")}:${String(line.number ?? "")} ${String(line.moment ?? "")}`);
  if (written_by_hand.length > 0) {
    throw new Error(
      `Written by hand: every moment must travel through the product's own delivery, so no moment is written by hand; these stored line(s) of ${story_name} were never delivered: ${written_by_hand.slice(0, 8).join(", ")}.`,
    );
  }
  // The watched sample: not vacuous.
  const change_lines = stored_lines.filter((line) =>
    CHANGE_KINDS_OF_PIECE_10_5.has(String(line.moment ?? "")),
  );
  if (change_lines.length === 0) {
    throw new Error(
      `The watched sample: the seed story's watched sample must make an object and change it; the stored lines of ${story_name} hold no change kind (${[...CHANGE_KINDS_OF_PIECE_10_5].join(", ")}).`,
    );
  }
  // A table 1.4 kind, with its fields.
  for (const line of stored_lines) {
    if (!TABLE_1_4_KINDS.has(String(line.moment ?? ""))) {
      throw new Error(
        `A table 1.4 kind: every stored moment is a kind of table 1.4; ${story_name} stored ${JSON.stringify(String(line.moment ?? ""))}, which is none.`,
      );
    }
    if (CHANGE_KINDS_OF_PIECE_10_5.has(String(line.moment ?? ""))) {
      assert_the_change_has_its_law_fields(line);
    }
  }
  // The refusal: a refusal is a mark on its line.
  for (const line of stored_lines) {
    const data = data_of(line);
    const answer_text = `${text_of_a_value(data.answer)} ${text_of_a_value(data.left_by_error)}`;
    const holds_a_refusal =
      data.refused !== undefined || /"outcome"\s*:\s*"refused"/.test(answer_text);
    if (holds_a_refusal && data.refused === undefined) {
      throw new Error(
        `The refusal: a refusal is a \`refused\` mark on the line of the answer (DL12, :263); ${story_name}'s ${String(line.moment ?? "")} line holds a refusal with no mark.`,
      );
    }
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_seed_watched_row_in_order = [
  "Written by hand:",
  "The watched sample:",
  "A table 1.4 kind:",
  "The refusal:",
];

/**
 * The piece's broken version (:986): "the seed still writes a moment by hand". The seed's lines
 * are appended to the run store by the seed itself instead of being sent through the dev log
 * service: the ceremony's own binding is always the direct append door, so the stored lines
 * were never delivered.
 */
export const broken_versions_of_the_seed_watched_row: BrokenVersionOfThisRow[] = [
  {
    name: "the seed still writes a moment by hand",
    broken_version: {
      file: "workbench_program/seed_one_finished_tier_1_attempt_for_laptop_home_visual.ts",
      text: 'seed_fault_for_one_gate_row === "append_to_the_run_store_directly"\n      ? { DEV_LOG_SERVICE: run_store_append_dev_log_binding_for_laptop_visual_seed(env) }\n      : {}',
      by: "{ DEV_LOG_SERVICE: run_store_append_dev_log_binding_for_laptop_visual_seed(env) }",
      piece: "expression",
    },
    the_words_the_row_fails_with: "Written by hand:",
  },
];
