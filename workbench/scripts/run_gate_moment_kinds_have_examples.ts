/**
 * 10.2-kind-folders: one folder per entry in list_of_moment_kinds.ts, each with
 * what_this_kind_records.ts, mark_this_kind_in_source.ts, make_this_line.ts and
 * example_and_check.ts; run_ended exists, its kind string is `run ended`, and its mark
 * marks nothing and says so; every example passes and a broken version fails.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { LIST_OF_MOMENT_KINDS } from "../dev_log_machinery/moment_kinds/list_of_moment_kinds";
import { mark_every_moment_in_one_source_file } from "../dev_log_machinery/dev_log_transformer/mark_every_moment_in_one_source_file";

const workbenchRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const kindsRoot = path.join(workbenchRoot, "dev_log_machinery/moment_kinds");
const THE_FOUR_FILES = [
  "what_this_kind_records.ts",
  "mark_this_kind_in_source.ts",
  "make_this_line.ts",
  "example_and_check.ts",
];

const failures: string[] = [];
function fail(words: string): void {
  failures.push(words);
}

for (const entry of LIST_OF_MOMENT_KINDS) {
  const folder_name = entry.moment_kind.replace(/ /g, "_");
  const folder = path.join(kindsRoot, folder_name);
  if (!fs.existsSync(folder)) {
    fail(`Moment kind "${entry.moment_kind}" has no folder ${folder_name}/.`);
    continue;
  }
  for (const file of THE_FOUR_FILES) {
    if (!fs.existsSync(path.join(folder, file))) {
      fail(`Moment kind "${entry.moment_kind}" folder is missing ${file}.`);
    }
  }
  const what = (await import(pathToFileURL(path.join(folder, "what_this_kind_records.ts")).href)) as {
    MOMENT_KIND?: string;
  };
  if (what.MOMENT_KIND !== entry.moment_kind) {
    fail(`Moment kind "${entry.moment_kind}" folder says its kind is "${what.MOMENT_KIND}".`);
  }
  const example = (await import(pathToFileURL(path.join(folder, "example_and_check.ts")).href)) as {
    EXAMPLE_AND_CHECK?: {
      example_source: string;
      check_marked_source: (marked: string) => { passed: boolean; why_not?: string };
      make_the_broken_marked_source: (marked: string) => string;
    };
  };
  if (!example.EXAMPLE_AND_CHECK) {
    fail(`Moment kind "${entry.moment_kind}" has no example.`);
    continue;
  }
  const marked = mark_every_moment_in_one_source_file("example.ts", example.EXAMPLE_AND_CHECK.example_source, {
    consumer_root_absolute: kindsRoot,
    component_name: "Example Part",
    places: [],
    watched_source_texts: new Map([["example.ts", example.EXAMPLE_AND_CHECK.example_source]]),
  });
  const verdict = example.EXAMPLE_AND_CHECK.check_marked_source(marked.marked_text);
  if (!verdict.passed) {
    fail(`Moment kind "${entry.moment_kind}" example failed: ${verdict.why_not ?? "no reason given"}`);
  }
  const brokenVerdict = example.EXAMPLE_AND_CHECK.check_marked_source(
    example.EXAMPLE_AND_CHECK.make_the_broken_marked_source(marked.marked_text),
  );
  if (brokenVerdict.passed) {
    fail(`Moment kind "${entry.moment_kind}" broken version passed, so the example proves nothing.`);
  }
}

const runEndedFolder = path.join(kindsRoot, "run_ended");
if (fs.existsSync(runEndedFolder)) {
  const what = (await import(pathToFileURL(path.join(runEndedFolder, "what_this_kind_records.ts")).href)) as {
    MOMENT_KIND?: string;
  };
  if (what.MOMENT_KIND !== "run ended") {
    fail(`run_ended/ kind string must be "run ended"; got "${what.MOMENT_KIND}".`);
  }
  const markText = fs.readFileSync(path.join(runEndedFolder, "mark_this_kind_in_source.ts"), "utf8");
  if (!/marks nothing/i.test(markText)) {
    fail("run_ended/mark_this_kind_in_source.ts must say that it marks nothing.");
  }
} else {
  fail('Moment kind "run ended" has no folder run_ended/.');
}

if (failures.length > 0) {
  console.error("workbench-gate (moment kinds have examples):");
  for (const words of failures) {
    console.error(`  - ${words}`);
  }
  process.exit(1);
}
console.log(
  `workbench-gate (moment kinds have examples): ${LIST_OF_MOMENT_KINDS.length} kind folder(s), each with its four files and a passing example; run ended marks nothing - ok`,
);
