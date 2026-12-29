/**
 * 10.3-story-ids-match: the workbench's list of the story ids it can run again for
 * situation_registrar and the private story door's own list hold the same ids.
 *
 * Law (low_level_spec.md, "Laptop live watch with watched Tend consumers"):
 *  - H (line 1965): "`things_the_workbench_can_run_again.ts` holds, for each component, the
 *    story ids the workbench can run again and the binding of its private door, and
 *    `POST /workbench/run_component_story` uses that list before opening an attempt, so an
 *    unknown id opens no attempt and Run again knows its stories even when the registrar
 *    program is not running. The door keeps its own list of ids in
 *    `registrar_story_entrypoint_for_workbench.ts` and answers an unknown id with error
 *    naming its known ids."
 *  - Private door table (line 1975): the door file "holds only the story body ... and the
 *    list of its story ids."
 *
 * Broken version (piece row 10.3-story-ids-match): the product's workbench list is switched
 * inside the test to hold one id the door does not know, and the row fails.
 *
 * The workbench list is imported statically. The door's list is loaded dynamically (through a
 * build-time glob) inside a try/catch, so that while the door file does not exist yet the row
 * fails with its own message instead of a module-load crash.
 */
import { describe, it } from "vitest";

import * as the_run_again_list_module from "../../workbench_program/things_the_workbench_can_run_again";
import { count_the_broken_version_failed_only_by_the_rows_own_words } from "./count_the_broken_version_failed_only_by_the_rows_own_words";

/**
 * The story door file, loaded only when it exists. `import.meta.glob` is resolved when the
 * test is built: a missing file gives an empty map (never a build failure), and the file is
 * bundled and loaded dynamically when it is there. So while the door file does not exist the
 * row fails with its own message, never with a module-load crash.
 */
const the_story_door_modules = (
  import.meta as unknown as {
    glob: (pattern: string) => Record<string, () => Promise<unknown>>;
  }
).glob("../../../situation_registrar/registrar_story_entrypoint_for_workbench.ts");

const THE_DOOR_FILE_IS_MISSING =
  "The private story door's list of story ids is missing, so the workbench's list cannot be checked (piece 10.3).";

const THE_LISTS_DIFFER =
  "The workbench's list for situation_registrar and the private story door's list must hold the same story ids";

/**
 * The workbench list as this row reads it. It is a loose view of the module so that a list or
 * switch that is not written yet makes the row fail with its own words, never at module load.
 */
const the_run_again_list = the_run_again_list_module as unknown as {
  story_ids_the_workbench_can_run_again?: Readonly<Record<string, readonly string[]>>;
  switch_the_run_again_list_fault_for_one_gate_row?: (
    fault: "none" | "one_id_the_door_does_not_know",
  ) => void;
};

function the_workbench_list_for_situation_registrar(): readonly string[] {
  const every_components_ids = the_run_again_list.story_ids_the_workbench_can_run_again;
  if (every_components_ids === undefined) {
    throw new Error(
      "The workbench's list of the story ids it can run again is missing (piece 10.3).",
    );
  }
  const for_the_registrar = every_components_ids["situation_registrar"];
  if (for_the_registrar === undefined) {
    throw new Error(
      "The workbench's list holds no story ids for situation_registrar (piece 10.3).",
    );
  }
  return for_the_registrar;
}

async function the_door_list(): Promise<readonly string[]> {
  let the_door: { STORY_IDS_THE_DOOR_RUNS?: readonly string[] };
  try {
    const load_the_door = Object.values(the_story_door_modules)[0];
    if (load_the_door === undefined) {
      throw new Error("no module matched the story door file");
    }
    the_door = (await load_the_door()) as { STORY_IDS_THE_DOOR_RUNS?: readonly string[] };
  } catch (error) {
    throw new Error(
      `${THE_DOOR_FILE_IS_MISSING} (the import said: ${error instanceof Error ? error.message : String(error)})`,
    );
  }
  if (the_door.STORY_IDS_THE_DOOR_RUNS === undefined) {
    throw new Error(THE_DOOR_FILE_IS_MISSING);
  }
  return the_door.STORY_IDS_THE_DOOR_RUNS;
}

async function the_two_lists_hold_the_same_ids(): Promise<void> {
  // The door first, so that while the door file does not exist the row says so in its own
  // words instead of failing on the workbench list first.
  const from_the_door = await the_door_list();
  const from_the_workbench = the_workbench_list_for_situation_registrar();
  const only_in_the_workbench = from_the_workbench.filter((id) => !from_the_door.includes(id));
  const only_in_the_door = from_the_door.filter((id) => !from_the_workbench.includes(id));
  if (only_in_the_workbench.length > 0 || only_in_the_door.length > 0) {
    throw new Error(
      `${THE_LISTS_DIFFER}; the workbench alone holds ${JSON.stringify(only_in_the_workbench)} and the door alone holds ${JSON.stringify(only_in_the_door)}.`,
    );
  }
}

describe("the workbench's story ids and the private story door's story ids", () => {
  it("10.3-story-ids-match: the two lists hold the same ids, and one id the door does not know fails the row", async () => {
    await the_two_lists_hold_the_same_ids();
    const switch_the_fault = the_run_again_list.switch_the_run_again_list_fault_for_one_gate_row;
    if (switch_the_fault === undefined) {
      throw new Error(
        "The run-again list's fault switch is missing, so the broken version cannot be proved (piece 10.3).",
      );
    }
    let the_broken_version_failed = false;
    switch_the_fault("one_id_the_door_does_not_know");
    try {
      await the_two_lists_hold_the_same_ids();
    } catch (error) {
      count_the_broken_version_failed_only_by_the_rows_own_words(error, [THE_LISTS_DIFFER]);
      the_broken_version_failed = true;
    } finally {
      switch_the_fault("none");
    }
    if (!the_broken_version_failed) {
      throw new Error(
        "The broken version, the workbench list holding one id the door does not know, passed, so the check proves nothing.",
      );
    }
  });
});
