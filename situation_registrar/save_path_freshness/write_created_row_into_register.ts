import type { StoreReadOutcome } from "../shapes/store_sql_executor";
import type { CreatedRow } from "../business_register_store/business_register_store_sqlite";

export type RegisterCreatedRowWriteResult =
  | { ok: true; already_written: boolean }
  | { ok: false; reason: "register_write_failed" };

export type RegisterLinkRowWriteResult =
  | { ok: true; already_written: boolean }
  | { ok: false; reason: "register_write_failed" };

/** The register door’s created-row writer, as the register object serves it. */
export type WriteCreatedRowIntoRegister = (row: {
  created_kind: "situation" | "person";
  created_id: string;
  created_time: string;
  team: string;
  unassigned_mark: boolean;
  opened_for_situation_id: string;
  open: boolean;
}) => Promise<RegisterCreatedRowWriteResult>;

/** The register door’s link-row writer, one row per pair and reason. */
export type WriteLinkRowsIntoRegister = (row: {
  first_situation_id: string;
  second_situation_id: string;
  reason: string;
  signal: string;
  made_by: string;
  made_at: string;
}) => Promise<RegisterLinkRowWriteResult>;

export type ReadCreatedRows = () => StoreReadOutcome<CreatedRow[]>;
