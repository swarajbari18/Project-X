import { env } from "cloudflare:test";
import { describe, it } from "vitest";

import {
  a_fresh_copy_of_the_kinds_folder_with_the_made_up_kind,
  assert_adding_a_kind_touches_one_folder_and_one_line_of_the_list,
  assert_the_made_up_kinds_line_appears_on_the_page,
  THE_LIST_FILE_OF_THE_KINDS,
  type TheKindsFolder,
} from "./adding_a_kind_touches_one_folder_and_one_line";
import {
  ENV_NAME_OF_THE_ONE_BROKEN_VERSION,
  run_one_row_with_its_broken_version,
  type OneBrokenVersionInMemory,
} from "./one_broken_version_in_memory";

/**
 * T18 (low_level_spec.md:1415, DL41 :281): adding a made-up kind touches one folder and one line
 * of the list, and the line appears on the page.
 *
 * The kind is made for real in a fresh copy of the kinds folder, in memory: the copy gets the
 * kind's four files and one entry of `list_of_moment_kinds.ts`, and is counted against the
 * folder as it is. Then the entry is put into the one list for this check only, and the page's
 * own layout draws a line of the made-up kind with its words.
 *
 * The broken version, made in memory, keeps a hard-coded kind name in the page, so a second file
 * would have to change to add a kind; the row must fail by its own words.
 */

const bindings = env as unknown as Record<string, string | undefined>;
const raw_broken_version = bindings[ENV_NAME_OF_THE_ONE_BROKEN_VERSION] ?? "";
const wanted: OneBrokenVersionInMemory | undefined = raw_broken_version
  ? (JSON.parse(raw_broken_version) as OneBrokenVersionInMemory)
  : undefined;

/**
 * Every file of the kinds folder as text, loaded when asked for: the folder is under the
 * workbench, and this spec is built from it, so nothing is written to it.
 */
const every_kind_file_module = (
  import.meta as unknown as {
    glob: (
      pattern: string,
      options: { query: string; import: string },
    ) => Record<string, () => Promise<string>>;
  }
).glob("../../dev_log_machinery/moment_kinds/**/*.ts", {
  query: "?raw",
  import: "default",
});

/** Every file of the kinds folder as it is on disk, by its path inside the folder. */
async function the_kinds_folder_as_it_is(): Promise<TheKindsFolder> {
  const files = new Map<string, string>();
  for (const [path, load] of Object.entries(every_kind_file_module)) {
    const at = path.indexOf("moment_kinds/");
    if (at === -1) {
      continue;
    }
    files.set(path.slice(at + "moment_kinds/".length), await load());
  }
  if (!files.has(THE_LIST_FILE_OF_THE_KINDS)) {
    throw new Error(
      `The folder: ${THE_LIST_FILE_OF_THE_KINDS} was not read from the kinds folder, so the check proves nothing.`,
    );
  }
  return files;
}

describe("T18", () => {
  it("adding a made-up kind touches one folder and one line of the list, and its line appears on the page", async () => {
    let the_folder_as_it_is: TheKindsFolder = new Map();
    let the_copy: TheKindsFolder = new Map();
    await run_one_row_with_its_broken_version(wanted, {
      prepare: async () => {
        the_folder_as_it_is = await the_kinds_folder_as_it_is();
        the_copy = a_fresh_copy_of_the_kinds_folder_with_the_made_up_kind(the_folder_as_it_is);
      },
      expect_the_row: () => {
        assert_adding_a_kind_touches_one_folder_and_one_line_of_the_list({
          the_folder_as_it_is,
          the_copy,
        });
        assert_the_made_up_kinds_line_appears_on_the_page(the_copy);
      },
    });
  });
});
