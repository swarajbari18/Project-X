import path from "node:path";
import { fileURLToPath } from "node:url";

import { register_the_one_broken_version_hooks_for_plain_tsx } from "./load_one_broken_version_in_memory";
import {
  assert_the_replaced_code_ran_in_this_thread,
  read_the_one_broken_version_from_environment,
  run_one_row_with_its_broken_version,
} from "./one_broken_version_in_memory";
import type { OneBrokenVersionInMemory } from "./one_broken_version_in_memory";

/**
 * 10.5-one-mark-per-record (implementation_pieces.md:987): a watched save returns
 * `changes_saved`, and its caller returns the same answer on. Exactly one `saved` mark is
 * stored, on the innermost function's `function_came_out` line.
 *
 * The `saved` mark (:379): "One mark per record. The `saved` mark goes only on the line of the
 * innermost function whose answer first carries that `changes_saved` list. A caller that
 * passes the same answer on shows it in its own copied answer, but gets no second mark. The
 * runtime remembers records it has already marked with a `WeakSet` keyed by the list object."
 *
 * Run directly (`npx tsx tests/gate/one_mark_per_record.ts`) with the broken version in
 * `WB_ONE_BROKEN_VERSION_IN_MEMORY`, this file is the child that loads the product with one
 * named piece of its text replaced, and prints what the row proved.
 */

/** One stored line of table 1.2, as the dev log service stored it. */
export type StoredRow = {
  number: number;
  moment: string;
  call: string;
  called_by: string;
  place: number;
  data: Record<string, unknown>;
};

/**
 * The sample: the save makes the change record and answers it; the caller answers the very
 * same object on. Both lines' answers carry the record, so only the innermost may be marked.
 */
export const ONE_MARK_PER_RECORD_SAMPLE_SOURCE = `
type ChangeEntry = { table: string; row: string; field: string; old?: unknown; new?: unknown };
type SaveAnswer = { ok: boolean; changes_saved: ChangeEntry[] };
function save_order(): SaveAnswer {
  return { ok: true, changes_saved: [{ table: "orders", row: "1", field: "status", old: "new", new: "paid" }] };
}
export function handle_save(): SaveAnswer {
  return save_order();
}
`;

/** The place rows of the sample, so a stored call is named by what it ran, never by a number. */
export type PlaceNames = (placeNumber: number) => string;

/** The row's own checks, in order: each failure starts with its joint's words. */
export function assert_one_mark_per_record(rows: StoredRow[], name_of_place: PlaceNames): void {
  const marked_lines = rows.filter((row) => row.data.saved !== undefined && row.data.saved !== null);
  if (marked_lines.length !== 1) {
    throw new Error(
      `The saved mark: exactly one stored line may carry it, and got ${marked_lines.length}.`,
    );
  }
  const marked = marked_lines[0]!;
  if (marked.moment !== "function_came_out") {
    throw new Error(
      `The innermost line: the saved mark belongs on a function_came_out line; got ${marked.moment}.`,
    );
  }
  const marked_name = name_of_place(marked.place);
  if (marked_name !== "save_order") {
    throw new Error(
      `The innermost line: the mark belongs to save_order, whose answer first carries the record; got ${JSON.stringify(marked_name)}.`,
    );
  }
  const caller_line = rows.find(
    (row) => row.moment === "function_came_out" && name_of_place(row.place) === "handle_save",
  );
  if (!caller_line) {
    throw new Error("The caller's line: handle_save's came-out line must be stored.");
  }
  if (caller_line.data.saved !== undefined && caller_line.data.saved !== null) {
    throw new Error(
      `The caller's line: it passes the same answer on, so it shows the record but gets no second mark; got ${JSON.stringify(caller_line.data.saved)}.`,
    );
  }
  if (!String(caller_line.data.answer ?? "").includes("changes_saved")) {
    throw new Error(
      `The caller's answer: it must still show the change record it passed on; got ${JSON.stringify(String(caller_line.data.answer ?? "").slice(0, 160))}.`,
    );
  }
}

/** The row's own checks in order, by the words each failure starts with. */
export const joints_of_the_one_mark_row_in_order = [
  "The saved mark:",
  "The innermost line:",
  "The caller's line:",
  "The caller's answer:",
];

export type BrokenVersionOfThisRow = {
  name: string;
  broken_version?: OneBrokenVersionInMemory;
  the_words_the_row_fails_with: string;
  waiting_because?: string;
};

/**
 * The piece's broken version (:987): "the runtime forgets the records it has marked (the
 * `WeakSet` is not consulted), so the caller's line gets a second `saved` mark". The fault drops
 * the consult, so every answer carrying the same list is marked again.
 */
export const broken_versions_of_the_one_mark_row: BrokenVersionOfThisRow[] = [
  {
    name: "the WeakSet is not consulted",
    broken_version: {
      file: "dev_log_machinery/dev_log_runtime/run_call_inside_its_frame.ts",
      text: "    if (!Array.isArray(changes_saved) || change_records_already_marked.has(changes_saved)) {",
      by: "    if (!Array.isArray(changes_saved)) {",
      piece: "statement",
    },
    the_words_the_row_fails_with: "The saved mark:",
  },
];

/** Runs the marked sample in a scratch recording and hands back the lines that were stored. */
async function run_the_sample_and_read_the_rows(): Promise<{
  rows: StoredRow[];
  name_of_place: PlaceNames;
}> {
  // Imported after the hooks are set, so the loader sees the replaced product text.
  const support = await import(
    "../../scripts/laptop_live_check/support_for_offline_checks_that_run_instrumented_samples"
  );
  const sample = await support.load_sample_unwatched_and_watched<Record<string, any>>(
    "one_mark_per_record_sample",
    ONE_MARK_PER_RECORD_SAMPLE_SOURCE,
  );
  const { rows } = await support.run_inside_a_scratch_recording(() =>
    (sample.watched as Record<string, any>).handle_save(),
  );
  // The places of the sample, kept beside the lines: a stored line names its place by number.
  const places = sample.places as Array<{ place_number: number; function_name: string }>;
  const name_of_place: PlaceNames = (placeNumber) =>
    places.find((place) => place.place_number === placeNumber)?.function_name ?? "";
  return { rows, name_of_place };
}

/**
 * The child's job: with the broken version named in the environment, replace that one piece of
 * product text in memory, run the row, and print what it proved in the helper's standard words.
 */
export async function run_this_row_under_its_broken_version(): Promise<void> {
  const wanted = read_the_one_broken_version_from_environment();
  await register_the_one_broken_version_hooks_for_plain_tsx(wanted);
  let rows: StoredRow[] = [];
  let name_of_place: PlaceNames = () => "";
  await run_one_row_with_its_broken_version(wanted, {
    prepare: async () => {
      ({ rows, name_of_place } = await run_the_sample_and_read_the_rows());
    },
    expect_the_row: async () => {
      assert_one_mark_per_record(rows, name_of_place);
    },
  });
  assert_the_replaced_code_ran_in_this_thread(wanted);
}

const whether_this_file_is_the_process_entry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (whether_this_file_is_the_process_entry) {
  await run_this_row_under_its_broken_version();
}
