import type { RegisterLinkRowWriteResult } from "./write_created_row_into_register";

/** One link row a save makes: both situations, reason, signal, who, when. */
export type LinkRowMadeByThisSave = {
  first_situation_id: string;
  second_situation_id: string;
  reason: string;
  signal: string;
  made_by: string;
  made_at: string;
};

export type WriteLinkRowsResult =
  | { ok: true; written: number }
  | { ok: false; reason: "register_write_failed" };

/** The register door’s link-row writer. */
export type LinkRowWriter = (row: LinkRowMadeByThisSave) => Promise<RegisterLinkRowWriteResult>;

/**
 * Write the links made during this save, one row per pair and reason, before
 * save-done (R61). A second write of the same pair and reason is harmless.
 * Does not wake an acting part and does not change either situation’s versions.
 */
export async function write_link_rows_into_register(input: {
  rows: LinkRowMadeByThisSave[];
  write_one_link_row: LinkRowWriter;
}): Promise<WriteLinkRowsResult> {
  for (const row of input.rows) {
    const written = await input.write_one_link_row(row);
    if (!written.ok) {
      return { ok: false, reason: "register_write_failed" };
    }
  }
  return { ok: true, written: input.rows.length };
}
