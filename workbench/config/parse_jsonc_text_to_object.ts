/**
 * Parse .jsonc profile text (CFG3) into a plain object.
 */

function stripJsonLineAndBlockComments(jsonc: string): string {
  let out = "";
  let i = 0;
  const len = jsonc.length;
  while (i < len) {
    const ch = jsonc[i];
    if (ch === '"') {
      out += ch;
      i += 1;
      while (i < len) {
        const c = jsonc[i];
        out += c;
        if (c === "\\" && i + 1 < len) {
          out += jsonc[i + 1];
          i += 2;
          continue;
        }
        if (c === '"') {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    if (ch === "/" && jsonc[i + 1] === "/") {
      i += 2;
      while (i < len && jsonc[i] !== "\n") {
        i += 1;
      }
      continue;
    }
    if (ch === "/" && jsonc[i + 1] === "*") {
      i += 2;
      while (i < len && !(jsonc[i] === "*" && jsonc[i + 1] === "/")) {
        i += 1;
      }
      i += 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

export function parseJsoncTextToObject(text: string): unknown {
  const stripped = stripJsonLineAndBlockComments(text);
  return JSON.parse(stripped) as unknown;
}