import ts from "typescript";

import type { DevLogPlaceRow } from "../dev_log_runtime/types_for_dev_log_line_and_envelope";

/**
 * DL38: the code record of one build, built by the compile step before the copy is written.
 *
 * - File texts: every watched file's ORIGINAL text, the code as it was (not the marked one),
 *   keyed by build and by the same relative path a place's file uses (:776).
 * - Functions: each function the marked pass opened a call for, read from its `function_went_in`
 *   place: its name and class are the place's own box name, its start line is the place's line,
 *   and its end line is the line where the function's body ends in the original text.
 * - Places: the build's whole place table, exactly as the mark step made it.
 *
 * The record is written into the copy as the generated module
 * `workbench_generated_code_record.ts`; the entry copy hands it to the runtime beside the place
 * table, and the runtime holds it with the start-up values the mark step hands over as each
 * file finishes loading.
 */

/** One row of a build's file texts, keyed (build, file) (:776). */
export type CodeRecordFileTextRow = {
  build: string;
  file: string;
  text: string;
};

/** One row of a build's functions, keyed (build, file, function name, class name, start line) (:776). */
export type CodeRecordFunctionRow = {
  build: string;
  file: string;
  function_name: string;
  class_name: string;
  start_line: number;
  end_line: number;
};

/** The code record of one build: what the generated module exports. */
export type CodeRecordOfOneBuild = {
  build: string;
  file_texts: CodeRecordFileTextRow[];
  functions: CodeRecordFunctionRow[];
  places: DevLogPlaceRow[];
};

/** One function-like span in a file, in the original text's own line numbers. */
type FunctionSpanInOneFile = {
  start_line: number;
  end_line: number;
};

const spans_by_text = new Map<string, FunctionSpanInOneFile[]>();

/**
 * Every function-like node with a body in one text, with the line it starts and the line where
 * its body ends. The mark step wraps the same nodes (a function with a body opens a call), so
 * this is the set its places point into.
 */
function function_spans_in_one_text(text: string): FunctionSpanInOneFile[] {
  const known = spans_by_text.get(text);
  if (known) {
    return known;
  }
  const source_file = ts.createSourceFile("one_watched_file.ts", text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  const line_of = (position: number): number =>
    source_file.getLineAndCharacterOfPosition(position).line + 1;
  const spans: FunctionSpanInOneFile[] = [];
  const look = (node: ts.Node): void => {
    if (ts.isFunctionLike(node) && (node as ts.FunctionLikeDeclaration).body) {
      spans.push({
        start_line: line_of(node.getStart(source_file)),
        end_line: line_of((node as ts.FunctionLikeDeclaration).body!.getEnd()),
      });
    }
    ts.forEachChild(node, look);
  };
  look(source_file);
  spans_by_text.set(text, spans);
  return spans;
}

/**
 * Builds the code record of one build. The places are the marked pass's own rows, so a function
 * is in the record exactly when the pass opened a call for it, under the same box name the
 * lines carry.
 */
export function build_the_code_record(options: {
  build: string;
  original_texts: ReadonlyMap<string, string>;
  places: readonly DevLogPlaceRow[];
}): CodeRecordOfOneBuild {
  const file_texts: CodeRecordFileTextRow[] = [...options.original_texts.entries()].map(
    ([file, text]) => ({ build: options.build, file, text }),
  );
  const functions: CodeRecordFunctionRow[] = [];
  const function_keys = new Set<string>();
  for (const place of options.places) {
    // The went-in place is the one a function opens its call with: it names the box and stands
    // on the function's first line.
    if (place.kind_word !== "function_went_in") {
      continue;
    }
    const key = `${place.file}\u0000${place.function_name}\u0000${place.class_name}\u0000${place.line}`;
    if (function_keys.has(key)) {
      continue;
    }
    const original = options.original_texts.get(place.file);
    if (original === undefined) {
      continue;
    }
    const span = function_spans_in_one_text(original)
      .filter((candidate) => candidate.start_line === place.line)
      // A callback written on the line of the call that takes it starts where its caller does:
      // the innermost span is the callback's own.
      .sort((left, right) => left.end_line - right.end_line)[0];
    if (!span) {
      continue;
    }
    function_keys.add(key);
    functions.push({
      build: options.build,
      file: place.file,
      function_name: place.function_name,
      class_name: place.class_name,
      start_line: place.line,
      end_line: span.end_line,
    });
  }
  return {
    build: options.build,
    file_texts,
    functions,
    places: [...options.places],
  };
}

/** The generated module's text: the record, as the copy's entry imports it. */
export function generated_module_text_of_the_code_record(record: CodeRecordOfOneBuild): string {
  return [
    "// Generated by the workbench compile step. Not edited by hand.",
    `export const THE_CODE_RECORD_OF_THIS_BUILD = ${JSON.stringify(record, null, 2)};`,
    "",
  ].join("\n");
}
