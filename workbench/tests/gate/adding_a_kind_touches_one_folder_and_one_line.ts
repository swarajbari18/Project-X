import type ts from "typescript";

import {
  LIST_OF_MOMENT_KINDS,
  type MarkingOneSourceFile,
  type MomentKindEntry,
} from "../../dev_log_machinery/moment_kinds/list_of_moment_kinds";
import {
  build_call_tree_layout_from_dev_log_lines,
  type DevLogLineForLayout,
} from "../../workbench_program/build_call_tree_layout_from_dev_log_lines";
import { a_line } from "./harness_for_run_store_rows";
import type { BrokenVersionOfThisRow } from "./long_value_the_whole_way";

/**
 * T18 (low_level_spec.md:1415): "Add a made-up kind | Count changed files and read the page |
 * One folder and one list line change; the line appears on the page | Yes | Another file must
 * change".
 *
 * Law lines:
 * - DL41 (:281): "Everything about one kind of moment lives in one folder. Adding or changing a
 *   kind touches that folder and one line of the list. The list of kinds is table 1.4 and is
 *   complete for plan 1."
 * - The header of `list_of_moment_kinds.ts`: "The only list of moment kinds (DL41). Each entry
 *   says how deep a view must be to draw it, the small lighter label of its box line, what it
 *   does to a call, and its own marker of the source. Adding or changing a kind touches that
 *   kind's folder and one line of this list."
 *
 * The check is an experiment on a fresh copy of the kinds folder, made in memory because the
 * Workers test pool has no file system: the spec reads every file of
 * `workbench/dev_log_machinery/moment_kinds/` as text when it is built, the copy gets the
 * made-up kind's four files and one entry of the list, and the copy is counted against the
 * folder as it is. Exactly one folder and one line of the list may change. Then the entry is put
 * into the one list for this check only, and the page's own layout is asked to draw a line of the
 * made-up kind: its words must be the entry's, because the list is where the page reads them.
 *
 * A "line of the list" is one entry of `LIST_OF_MOMENT_KINDS` (the list is a list of entries,
 * each written on several lines, plus the import TypeScript needs for its marker): the row
 * counts entries, and every other line of the list file must stay as it is.
 */

/* ---------- the made-up kind, and what one kind's folder holds ----------------- */

export const MADE_UP_KIND = "made_up_moment";
export const MADE_UP_KIND_FOLDER = "made_up_moment";
export const MADE_UP_WORDS_FOR_THE_SCREEN = "made up moment";

/** The four files every kind's folder holds (spec :608, "One folder per kind"). */
export const THE_FOUR_FILES_OF_ONE_KIND = [
  "what_this_kind_records.ts",
  "mark_this_kind_in_source.ts",
  "make_this_line.ts",
  "example_and_check.ts",
] as const;

const THE_MARKER_OF_THE_MADE_UP_KIND = "mark_a_made_up_moment";

/**
 * The made-up kind marks nothing in the source, like `run ended`: no syntax in a watched file
 * makes it. The list entry names this function, and the copied folder holds the same function
 * as its `mark_this_kind_in_source.ts`.
 */
export function mark_a_made_up_moment(
  _node: ts.Node,
  _context: MarkingOneSourceFile,
): ts.Node | undefined {
  return undefined;
}

/** The four files of the made-up kind, by file name, as their text. */
export function the_four_files_of_the_made_up_kind(): Record<string, string> {
  return {
    "what_this_kind_records.ts": `export const MOMENT_KIND = "${MADE_UP_KIND}";

/**
 * One line is written for a made-up moment: a kind made for the T18 check, so that adding it can
 * be counted. No syntax makes it, like \`run ended\`.
 */
export const WHAT_THIS_KIND_RECORDS =
  "A made-up moment: the one word it was given, so that its line has data to draw.";
`,
    "mark_this_kind_in_source.ts": `import type ts from "typescript";

import type { MarkingOneSourceFile } from "../list_of_moment_kinds";

/**
 * The made-up kind marks nothing in the source: no syntax in a watched file makes it, like
 * \`run ended\`. Its folder holds the other three files, and the list entry proves its line.
 */
export function ${THE_MARKER_OF_THE_MADE_UP_KIND}(
  _node: ts.Node,
  _context: MarkingOneSourceFile,
): ts.Node | undefined {
  return undefined;
}
`,
    "make_this_line.ts": `/**
 * The \`data\` of a made-up moment line: the one word it was given.
 */
export function make_the_data_of_a_made_up_moment(input: { what: string }): Record<string, unknown> {
  return { what: input.what };
}
`,
    "example_and_check.ts": `import type { MomentKindExampleAndCheck } from "../list_of_moment_kinds";

/**
 * The made-up kind has no syntax to mark: the same source comes back unchanged, because the
 * list writes the words, not the mark step.
 */
export const EXAMPLE_AND_CHECK: MomentKindExampleAndCheck = {
  example_source: "export function nothingToMarkHere(): number {\\n  return 1;\\n}\\n",
  check_marked_source: (marked_source: string) => {
    if (marked_source.includes("${MADE_UP_WORDS_FOR_THE_SCREEN}")) {
      return { passed: false, why_not: "The made-up kind is written by the list, not marked into source." };
    }
    return { passed: true };
  },
  make_the_broken_marked_source: (marked_source: string) => \`\${marked_source}\\n// ${MADE_UP_WORDS_FOR_THE_SCREEN}\\n\`,
};
`,
  };
}

/** The lines of the made-up kind's one entry of the list, in the list's own shape. */
export function the_made_up_entry_lines(): string[] {
  return [
    "  {",
    `    moment_kind: "${MADE_UP_KIND}",`,
    '    least_view_depth_that_draws_it: "detail_2",',
    `    words_for_the_screen: "${MADE_UP_WORDS_FOR_THE_SCREEN}",`,
    '    what_it_does_to_a_call: "neither",',
    `    mark_this_kind_in_source: ${THE_MARKER_OF_THE_MADE_UP_KIND},`,
    "  },",
  ];
}

/* ---------- the fresh copy of the kinds folder --------------------------------- */

export type TheKindsFolder = ReadonlyMap<string, string>;

export const THE_LIST_FILE_OF_THE_KINDS = "list_of_moment_kinds.ts";

/** The list text with the made-up kind's import and its one entry added. */
function the_list_with_the_made_up_kind(list_text: string): string {
  const lines = list_text.split("\n");
  const last_import = lines.reduce(
    (last, line, index) => (line.startsWith("import ") ? index : last),
    -1,
  );
  if (last_import === -1) {
    throw new Error(`The list: ${THE_LIST_FILE_OF_THE_KINDS} holds no import line to put the made-up kind's marker after.`);
  }
  lines.splice(
    last_import + 1,
    0,
    `import { ${THE_MARKER_OF_THE_MADE_UP_KIND} } from "./${MADE_UP_KIND_FOLDER}/mark_this_kind_in_source";`,
  );
  const array_start = lines.findIndex((line) => line.startsWith("export const LIST_OF_MOMENT_KINDS"));
  const array_end = lines.findIndex((line, index) => index > array_start && line === "];");
  if (array_start === -1 || array_end === -1) {
    throw new Error(`The list: ${THE_LIST_FILE_OF_THE_KINDS} holds no LIST_OF_MOMENT_KINDS array to add the made-up kind to.`);
  }
  lines.splice(array_end, 0, ...the_made_up_entry_lines());
  return lines.join("\n");
}

/**
 * A fresh copy of the kinds folder with the made-up kind made for real in it: its four files,
 * and one entry of the list. The folder on disk is never written to.
 */
export function a_fresh_copy_of_the_kinds_folder_with_the_made_up_kind(
  the_folder_as_it_is: TheKindsFolder,
): TheKindsFolder {
  const the_copy = new Map(the_folder_as_it_is);
  for (const [name, text] of Object.entries(the_four_files_of_the_made_up_kind())) {
    the_copy.set(`${MADE_UP_KIND_FOLDER}/${name}`, text);
  }
  the_copy.set(
    THE_LIST_FILE_OF_THE_KINDS,
    the_list_with_the_made_up_kind(the_folder_as_it_is.get(THE_LIST_FILE_OF_THE_KINDS) ?? ""),
  );
  return the_copy;
}

/* ---------- reading the list --------------------------------------------------- */

/** The kind names of the list's entries, in the list's order. */
export function the_kind_names_of_the_list(list_text: string): string[] {
  const array_start = list_text.indexOf("export const LIST_OF_MOMENT_KINDS");
  const array_text = array_start === -1 ? "" : list_text.slice(array_start);
  return [...array_text.matchAll(/moment_kind: "([^"]+)"/g)].map((match) => match[1]!);
}

/** One entry's text, from its `moment_kind` line: the braces around it hold no other braces. */
function the_block_of_one_entry(list_text: string, moment_kind: string): string {
  const at = list_text.indexOf(`moment_kind: "${moment_kind}"`);
  if (at === -1) {
    return "";
  }
  const open = list_text.lastIndexOf("{", at);
  const close = list_text.indexOf("}", at);
  return open === -1 || close === -1 ? "" : list_text.slice(open, close + 1);
}

/** A string field of one entry, read from its text. */
function field_of_the_entry(block: string, field: string): string {
  return new RegExp(`${field}: "([^"]*)"`).exec(block)?.[1] ?? "";
}

/** The made-up kind's entry as the copied list holds it, or undefined when it holds none. */
export function the_made_up_entry_in_the_copied_list(
  copy: TheKindsFolder,
): MomentKindEntry | undefined {
  const block = the_block_of_one_entry(copy.get(THE_LIST_FILE_OF_THE_KINDS) ?? "", MADE_UP_KIND);
  if (!block) {
    return undefined;
  }
  return {
    moment_kind: field_of_the_entry(block, "moment_kind"),
    least_view_depth_that_draws_it: field_of_the_entry(
      block,
      "least_view_depth_that_draws_it",
    ) as MomentKindEntry["least_view_depth_that_draws_it"],
    words_for_the_screen: field_of_the_entry(block, "words_for_the_screen"),
    what_it_does_to_a_call: field_of_the_entry(
      block,
      "what_it_does_to_a_call",
    ) as MomentKindEntry["what_it_does_to_a_call"],
    mark_this_kind_in_source: mark_a_made_up_moment,
  };
}

/* ---------- the joints, and the words each failure starts with ------------------ */

export const THE_FOLDER_JOINT = "The folder:";
export const THE_LIST_JOINT = "The list:";
export const THE_LIST_LINE_JOINT = "The list line:";
export const THE_KIND_JOINT = "The kind:";
export const THE_DRAWN_LINE_JOINT = "The drawn line:";

export const joints_of_the_adding_a_kind_row_in_order: string[] = [
  THE_FOLDER_JOINT,
  THE_LIST_JOINT,
  THE_LIST_LINE_JOINT,
  THE_KIND_JOINT,
  THE_DRAWN_LINE_JOINT,
];

/* ---------- the check ---------------------------------------------------------- */

/**
 * The copied kinds folder is a whole kinds folder: every entry of its list has a folder with the
 * four files, and that folder's `what_this_kind_records.ts` names that entry; every folder is an
 * entry of the list. So the made-up kind is a real kind, not a stub.
 */
export function assert_the_copied_folder_is_complete(copy: TheKindsFolder): void {
  const entries = the_kind_names_of_the_list(copy.get(THE_LIST_FILE_OF_THE_KINDS) ?? "");
  if (entries.length === 0) {
    throw new Error(`${THE_KIND_JOINT} the copied list holds no entry, so the check proves nothing.`);
  }
  const folders = [
    ...new Set(
      [...copy.keys()].filter((path) => path.includes("/")).map((path) => path.split("/")[0]!),
    ),
  ];
  for (const moment_kind of entries) {
    const folder = moment_kind.replace(/ /g, "_");
    if (!folders.includes(folder)) {
      throw new Error(
        `${THE_KIND_JOINT} the list's entry ${JSON.stringify(moment_kind)} has no folder ${folder}/; everything about one kind must live in one folder (DL41).`,
      );
    }
    for (const name of THE_FOUR_FILES_OF_ONE_KIND) {
      if (!copy.has(`${folder}/${name}`)) {
        throw new Error(
          `${THE_KIND_JOINT} ${folder}/ is missing ${name}, so its kind is not whole.`,
        );
      }
    }
    const records = copy.get(`${folder}/what_this_kind_records.ts`) ?? "";
    const named = /export const MOMENT_KIND = "([^"]+)";/.exec(records)?.[1];
    if (named !== moment_kind) {
      throw new Error(
        `${THE_KIND_JOINT} ${folder}/what_this_kind_records.ts says its kind is ${JSON.stringify(named ?? null)}, not ${JSON.stringify(moment_kind)}.`,
      );
    }
  }
  for (const folder of folders) {
    const records = copy.get(`${folder}/what_this_kind_records.ts`) ?? "";
    const named = /export const MOMENT_KIND = "([^"]+)";/.exec(records)?.[1];
    if (named === undefined || !entries.includes(named)) {
      throw new Error(
        `${THE_KIND_JOINT} the folder ${folder}/ names the kind ${JSON.stringify(named ?? null)}, which is not one entry of the list.`,
      );
    }
  }
}

/**
 * Adding the made-up kind changed exactly one folder and one line of the list, and the copy is a
 * whole kinds folder afterwards.
 */
export function assert_adding_a_kind_touches_one_folder_and_one_line_of_the_list(input: {
  the_folder_as_it_is: TheKindsFolder;
  the_copy: TheKindsFolder;
}): void {
  const { the_folder_as_it_is: original, the_copy: copy } = input;

  // The folder: one new folder, nothing removed, nothing else changed.
  const added = [...copy.keys()].filter((path) => !original.has(path)).sort();
  const removed = [...original.keys()].filter((path) => !copy.has(path)).sort();
  const changed = [...original.keys()]
    .filter((path) => copy.has(path) && copy.get(path) !== original.get(path))
    .sort();
  if (removed.length > 0) {
    throw new Error(
      `${THE_FOLDER_JOINT} adding a kind must remove no file of the kinds folder; removed: ${removed.join(", ")}.`,
    );
  }
  const folders_touched = [
    ...new Set(
      [...added, ...changed]
        .filter((path) => path.includes("/"))
        .map((path) => path.split("/")[0]!),
    ),
  ].sort();
  const the_four_added_files = THE_FOUR_FILES_OF_ONE_KIND.map(
    (name) => `${MADE_UP_KIND_FOLDER}/${name}`,
  ).sort();
  if (folders_touched.join(", ") !== MADE_UP_KIND_FOLDER || added.join(", ") !== the_four_added_files.join(", ")) {
    throw new Error(
      `${THE_FOLDER_JOINT} adding the made-up kind must add exactly the folder ${MADE_UP_KIND_FOLDER}/ with its four files and touch no other folder (DL41); the folders touched are ${folders_touched.join(", ") || "none"} and the files added are ${added.join(", ") || "none"}.`,
    );
  }

  // The list: the only file outside that folder that changed is the list.
  const changed_outside_the_kind_folder = [...added, ...changed].filter((path) => !path.includes("/")).sort();
  if (changed_outside_the_kind_folder.join(", ") !== THE_LIST_FILE_OF_THE_KINDS) {
    throw new Error(
      `${THE_LIST_JOINT} outside the kind's folder, adding a kind may change only ${THE_LIST_FILE_OF_THE_KINDS} (DL41); changed: ${changed_outside_the_kind_folder.join(", ") || "none"}.`,
    );
  }

  // The list line: one entry more, the made-up kind's, and every other entry as it was.
  const list_before = the_kind_names_of_the_list(original.get(THE_LIST_FILE_OF_THE_KINDS) ?? "");
  const list_after = the_kind_names_of_the_list(copy.get(THE_LIST_FILE_OF_THE_KINDS) ?? "");
  if (JSON.stringify(list_after) !== JSON.stringify([...list_before, MADE_UP_KIND])) {
    throw new Error(
      `${THE_LIST_LINE_JOINT} adding the made-up kind must add exactly one entry to the list, ${JSON.stringify(MADE_UP_KIND)}, at its end, and change no other entry (DL41: "one line of the list"); the list held ${list_before.length} entries and now holds ${list_after.length}: ${list_after.join(", ")}.`,
    );
  }
  const the_copied_list = copy.get(THE_LIST_FILE_OF_THE_KINDS) ?? "";
  const import_line = `import { ${THE_MARKER_OF_THE_MADE_UP_KIND} } from "./${MADE_UP_KIND_FOLDER}/mark_this_kind_in_source";`;
  if (!the_copied_list.includes(import_line)) {
    throw new Error(
      `${THE_LIST_LINE_JOINT} the made-up entry's marker must come from its own folder: the list must hold ${JSON.stringify(import_line)}.`,
    );
  }
  const block = the_block_of_one_entry(the_copied_list, MADE_UP_KIND);
  for (const [field, value] of [
    ["least_view_depth_that_draws_it", "detail_2"],
    ["words_for_the_screen", MADE_UP_WORDS_FOR_THE_SCREEN],
    ["what_it_does_to_a_call", "neither"],
    ["mark_this_kind_in_source", THE_MARKER_OF_THE_MADE_UP_KIND],
  ] as const) {
    const wanted = field === "mark_this_kind_in_source" ? value : `"${value}"`;
    if (!block.includes(`${field}: ${wanted}`)) {
      throw new Error(
        `${THE_LIST_LINE_JOINT} the made-up entry must hold ${field}: ${wanted}; its entry is ${JSON.stringify(block)}.`,
      );
    }
  }

  // The kind: the copy is a whole kinds folder.
  assert_the_copied_folder_is_complete(copy);
}

/**
 * The page draws a line of the made-up kind with the words of its one entry of the list. The
 * entry is put into the list for this check only and taken out again: the page reads its words
 * from that list (DL41), so a kind whose words are hard-coded somewhere else would need a second
 * file changed, and its drawn line would not show the list's words.
 */
export function assert_the_made_up_kinds_line_appears_on_the_page(copy: TheKindsFolder): void {
  const entry = the_made_up_entry_in_the_copied_list(copy);
  if (!entry) {
    throw new Error(
      `${THE_DRAWN_LINE_JOINT} the copied list holds no entry for ${MADE_UP_KIND}, so the page has no words to draw.`,
    );
  }
  const the_one_list = LIST_OF_MOMENT_KINDS as MomentKindEntry[];
  the_one_list.push(entry);
  try {
    const layout = build_call_tree_layout_from_dev_log_lines([
      a_line_for_the_layout({
        number: 1,
        moment: "function_went_in",
        call: "1",
        called_by: "0",
        position: "0",
        data: { given: "" },
      }),
      a_line_for_the_layout({
        number: 2,
        moment: entry.moment_kind,
        call: "1",
        called_by: "0",
        position: "1",
        data: { what: "made up" },
      }),
      a_line_for_the_layout({
        number: 3,
        moment: "function_came_out",
        call: "1",
        called_by: "0",
        position: "2",
        data: { answer: "" },
      }),
    ]);
    const box = layout.boxes.find((one) => one.member_call_ids.includes("1"));
    if (!box) {
      throw new Error(
        `${THE_DRAWN_LINE_JOINT} the page drew no box for the call that made the made-up moment; boxes: ${layout.boxes.map((one) => one.box_id).join(", ") || "none"}.`,
      );
    }
    // The went-in line is the only other moment line of this call.
    const drawn = box.moments.find((line) => line.label !== "went in");
    if (!drawn) {
      throw new Error(
        `${THE_DRAWN_LINE_JOINT} the box drew no line for the made-up moment; it drew ${box.moments.map((line) => line.label).join(", ") || "no moment line"}.`,
      );
    }
    if (drawn.label !== entry.words_for_the_screen) {
      throw new Error(
        `${THE_DRAWN_LINE_JOINT} the made-up kind's box line must be drawn with the words its one entry of the list gives it, ${JSON.stringify(entry.words_for_the_screen)} (DL41); the page drew ${JSON.stringify(drawn.label)}. When the words are hard-coded somewhere else, a second file must change to add a kind.`,
      );
    }
  } finally {
    the_one_list.pop();
  }
}

/** One line of a call, as the page's layout reads it. */
function a_line_for_the_layout(
  over: Parameters<typeof a_line>[0],
): DevLogLineForLayout {
  return {
    ...a_line(over),
    display_line_number: over.number,
    part: "Gate",
  };
}

/* ---------- the broken version, in memory --------------------------------------- */

/**
 * The row's broken version (:1415): "Another file must change". The page keeps its own
 * hard-coded kind words instead of reading the one list, so adding a kind would need that
 * second file changed, and the made-up kind's drawn line does not show the list's words.
 *
 * One named piece of `build_call_tree_layout_from_dev_log_lines.ts` is replaced for one run:
 * the function that reads a kind's words from the list.
 */
export const broken_versions_of_the_adding_a_kind_row: BrokenVersionOfThisRow[] = [
  {
    name: "the page keeps its own hard-coded kind words, so a second file must change",
    broken_version: {
      file: "workbench_program/build_call_tree_layout_from_dev_log_lines.ts",
      text: `function words_for_the_screen_of_a_moment(moment: string): string {
  return moment_kind_entry(moment)?.words_for_the_screen ?? moment;
}`,
      by: `function words_for_the_screen_of_a_moment(moment: string): string {
  const hard_coded_words_for_the_screen: Record<string, string> = {
    branch_taken: "branch taken",
    loop_iteration: "round",
    threw: "threw",
  };
  return hard_coded_words_for_the_screen[moment] ?? moment;
}`,
      piece: "statement",
    },
    the_words_the_row_fails_with: THE_DRAWN_LINE_JOINT,
  },
];
