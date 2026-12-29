import fs from "node:fs";
import path from "node:path";

export type WorkbenchTomlReadResult = {
  /** The name of the part this watched program is, written as the `part` of every call it logs. */
  component_name: string;
  whether_instrumentation_runs: boolean;
  ignore_folders: string[];
  ignore_files: string[];
  /** Exact URL paths that run with no recording: no key, no line, no send. */
  paths_never_watched: string[];
  /** Field names the program says are not secrets, matched exactly. */
  names_that_are_not_secrets: string[];
  /** The file holding the story door, empty when the program has none. */
  story_door_file: string;
  /** Component-owned words for a retry/alarm temporary run's trigger; empty when none declared. */
  alarm_trigger_words: string;
};

type TomlValue = string | boolean | TomlValue[] | { other: string };

class WorkbenchTomlSyntaxProblem extends Error {}

/**
 * Reads the top-level keys of a TOML text: strings (basic with escapes, literal, and the
 * three-quote forms), booleans, arrays, and any other value (numbers, dates, inline tables),
 * which are skipped over. It stops at the first `[table]` header, so only top-level keys count;
 * a key written twice is a syntax problem. Comments (`#` outside a string) are ignored.
 */
function read_the_top_level_keys_of(text: string): Map<string, TomlValue> {
  let position = 0;
  const keys = new Map<string, TomlValue>();
  const problem = (what: string): never => {
    const line = text.slice(0, position).split("\n").length;
    throw new WorkbenchTomlSyntaxProblem(`${what} (line ${line})`);
  };
  const peek = (offset = 0) => text[position + offset];
  const skip_spaces = () => {
    while (peek() === " " || peek() === "\t" || peek() === "\r") position += 1;
  };
  const skip_a_comment_if_there_is_one = () => {
    if (peek() === "#") {
      while (position < text.length && peek() !== "\n") position += 1;
    }
  };
  const skip_spaces_comments_and_newlines = () => {
    for (;;) {
      skip_spaces();
      skip_a_comment_if_there_is_one();
      if (peek() === "\n") position += 1;
      else return;
    }
  };

  const read_escape = (): string => {
    const code = peek(1);
    position += 2;
    const simple: Record<string, string> = { b: "\b", t: "\t", n: "\n", f: "\f", r: "\r", '"': '"', "\\": "\\" };
    if (code !== undefined && code in simple) return simple[code]!;
    if (code === "u" || code === "U") {
      const length = code === "u" ? 4 : 8;
      const digits = text.slice(position, position + length);
      if (!new RegExp(`^[0-9a-fA-F]{${length}}$`).test(digits)) problem("a bad unicode escape in a string");
      position += length;
      return String.fromCodePoint(parseInt(digits, 16));
    }
    return problem(`an unknown escape \\${code ?? ""} in a string`);
  };
  const read_a_string = (): string => {
    const quote = peek()!;
    const triple = text.startsWith(quote.repeat(3), position);
    position += triple ? 3 : 1;
    if (triple && peek() === "\n") position += 1;
    let out = "";
    for (;;) {
      if (position >= text.length) problem("a string that never ends");
      const character = peek()!;
      if (triple) {
        if (text.startsWith(quote.repeat(3), position)) {
          position += 3;
          while (peek() === quote) {
            out += quote;
            position += 1;
          }
          return out;
        }
      } else {
        if (character === quote) {
          position += 1;
          return out;
        }
        if (character === "\n") problem("a string that is not closed on its line");
      }
      if (quote === '"' && character === "\\") {
        if (triple && (peek(1) === "\n" || peek(1) === " " || peek(1) === "\t" || peek(1) === "\r")) {
          position += 1;
          while (/\s/.test(peek() ?? "x")) position += 1;
          continue;
        }
        out += read_escape();
        continue;
      }
      out += character;
      position += 1;
    }
  };
  const read_anything_else = (): TomlValue => {
    const start = position;
    let depth = 0;
    while (position < text.length) {
      const character = peek()!;
      if (character === '"' || character === "'") {
        read_a_string();
        continue;
      }
      if (character === "[" || character === "{") depth += 1;
      else if (character === "]" || character === "}") {
        if (depth === 0) break;
        depth -= 1;
      } else if (depth === 0 && (character === "," || character === "\n" || character === "#")) break;
      position += 1;
    }
    if (depth > 0) {
      problem("a [ or { that is never closed");
    }
    return { other: text.slice(start, position).trim() };
  };
  const read_a_value = (): TomlValue => {
    const character = peek();
    if (character === '"' || character === "'") return read_a_string();
    if (character === "[") {
      position += 1;
      const items: TomlValue[] = [];
      for (;;) {
        skip_spaces_comments_and_newlines();
        if (peek() === "]") {
          position += 1;
          return items;
        }
        if (position >= text.length) problem("a list that never ends");
        items.push(read_a_value());
        skip_spaces_comments_and_newlines();
        if (peek() === ",") position += 1;
        else if (peek() !== "]") problem("a list item is not followed by a comma or the end of the list");
      }
    }
    if (text.startsWith("true", position) && !/[A-Za-z0-9_-]/.test(peek(4) ?? " ")) {
      position += 4;
      return true;
    }
    if (text.startsWith("false", position) && !/[A-Za-z0-9_-]/.test(peek(5) ?? " ")) {
      position += 5;
      return false;
    }
    return read_anything_else();
  };
  const read_a_key = (): string => {
    let key = "";
    for (;;) {
      skip_spaces();
      if (peek() === '"' || peek() === "'") key += read_a_string();
      else {
        const start = position;
        while (/[A-Za-z0-9_-]/.test(peek() ?? " ")) position += 1;
        if (position === start) problem("a key was expected");
        key += text.slice(start, position);
      }
      skip_spaces();
      if (peek() === ".") {
        key += ".";
        position += 1;
        continue;
      }
      return key;
    }
  };

  for (;;) {
    skip_spaces_comments_and_newlines();
    if (position >= text.length || peek() === "[") return keys;
    const key = read_a_key();
    if (peek() !== "=") problem(`"=" was expected after the key ${key}`);
    position += 1;
    skip_spaces();
    const value = read_a_value();
    skip_spaces();
    skip_a_comment_if_there_is_one();
    if (position < text.length && peek() !== "\n") problem(`text after the value of ${key}`);
    if (keys.has(key)) problem(`the key ${key} is written twice`);
    keys.set(key, value);
  }
}

function a_list_of_strings(value: TomlValue | undefined, key: string, toml_path: string): string[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`${toml_path}: ${key} must be a list of strings, for example ${key} = ["tests"]`);
  }
  return value as string[];
}

/**
 * Reads `workbench.toml` at the consumer root: `component_name` (required, not blank),
 * `whether_instrumentation_runs` (required), and the `ignore_folders`, `ignore_files`,
 * `paths_never_watched`, `names_that_are_not_secrets` and `story_door_file` values exactly as
 * written (a missing list is an empty list; a missing story door is empty text). A
 * commented-out line does not count, and only top-level keys count.
 */
export function read_workbench_toml_for_watch_globs(
  consumerRoot: string,
): WorkbenchTomlReadResult {
  const tomlPath = path.join(consumerRoot, "workbench.toml");
  if (!fs.existsSync(tomlPath)) {
    throw new Error(`missing workbench.toml at consumer root ${consumerRoot}`);
  }
  let keys: Map<string, TomlValue>;
  try {
    // A leading byte order mark is not text, and a line ending is one newline whatever the editor wrote.
    const text = fs.readFileSync(tomlPath, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
    keys = read_the_top_level_keys_of(text);
  } catch (error) {
    if (error instanceof WorkbenchTomlSyntaxProblem) {
      throw new Error(`${tomlPath} cannot be read: ${error.message}`);
    }
    throw error;
  }
  const name = keys.get("component_name");
  if (typeof name !== "string" || name.trim() === "") {
    throw new Error(
      `${tomlPath} must set component_name to the name of the part this program is, for example component_name = "Situation Registrar"; it is missing or blank`,
    );
  }
  const whetherInstrumentationRuns = keys.get("whether_instrumentation_runs");
  if (typeof whetherInstrumentationRuns !== "boolean") {
    throw new Error(
      `workbench.toml at ${tomlPath} must set whether_instrumentation_runs to true or false`,
    );
  }
  const storyDoor = keys.get("story_door_file");
  if (storyDoor !== undefined && typeof storyDoor !== "string") {
    throw new Error(`${tomlPath}: story_door_file must be text, for example story_door_file = "story_entry.ts"`);
  }
  const alarmTriggerWords = keys.get("alarm_trigger_words");
  if (alarmTriggerWords !== undefined && typeof alarmTriggerWords !== "string") {
    throw new Error(`${tomlPath}: alarm_trigger_words must be text, for example alarm_trigger_words = "notice delivery retry"`);
  }
  return {
    component_name: name.trim(),
    whether_instrumentation_runs: whetherInstrumentationRuns,
    ignore_folders: a_list_of_strings(keys.get("ignore_folders"), "ignore_folders", tomlPath),
    ignore_files: a_list_of_strings(keys.get("ignore_files"), "ignore_files", tomlPath),
    paths_never_watched: a_list_of_strings(keys.get("paths_never_watched"), "paths_never_watched", tomlPath),
    names_that_are_not_secrets: a_list_of_strings(keys.get("names_that_are_not_secrets"), "names_that_are_not_secrets", tomlPath),
    story_door_file: storyDoor ?? "",
    alarm_trigger_words: alarmTriggerWords ?? "",
  };
}
