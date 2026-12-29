/**
 * The change record a save answers with (R105).
 *
 * It is the save’s honest statement of what it wrote: one entry for each field
 * of each row the situation-store transaction wrote. `table` and `field` are
 * plain text; `row` is the row’s key. `old` is absent for a new row, `new` is
 * absent for a deleted row, and both are present for a change. An entry
 * carrying neither is a fault, never a silent omission.
 *
 * It is product data, named and typed here in the product’s own shapes. It
 * imports nothing from the workbench.
 */

export type SavedChangeEntry = {
  table: string;
  row: string;
  field: string;
  old?: string;
  new?: string;
};

export type SavedChangeRecord = {
  changes_saved: SavedChangeEntry[];
};

export function create_saved_change_entry(entry: {
  table: string;
  row: string;
  field: string;
  old?: string;
  new?: string;
}): SavedChangeEntry {
  if (entry.table.length === 0 || entry.field.length === 0 || entry.row.length === 0) {
    throw new Error(
      "A saved change entry must name its table, its row key and its field.",
    );
  }
  if (entry.old === undefined && entry.new === undefined) {
    throw new Error(
      "A saved change entry had no old or new value; every entry says what changed.",
    );
  }
  const made: SavedChangeEntry = {
    table: entry.table,
    row: entry.row,
    field: entry.field,
  };
  if (entry.old !== undefined) {
    made.old = entry.old;
  }
  if (entry.new !== undefined) {
    made.new = entry.new;
  }
  return made;
}

export function create_saved_change_record(
  entries: SavedChangeEntry[],
): SavedChangeRecord {
  return { changes_saved: entries };
}

/**
 * The value as the record stores it, by the one text rule the workbench law
 * states (a text is JSON-quoted; a number, true, false and null are their own
 * words; a list is [item,item]; a plain object is {key:value}).
 */
export function saved_change_value_text(value: unknown): string {
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (value === null) {
    return "null";
  }
  if (value === undefined) {
    return "undefined";
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => saved_change_value_text(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => `${key}:${saved_change_value_text(item)}`)
      .join(",")}}`;
  }
  return String(value);
}
