import type { BusinessRegisterDoor } from "../../save_path_freshness/business_register_door";
import type {
  WriteCreatedRowIntoRegister,
  WriteLinkRowsIntoRegister,
} from "../../save_path_freshness/write_created_row_into_register";

type TheRegisterWriters = {
  register_created_row_writer: WriteCreatedRowIntoRegister;
  register_link_row_writer: WriteLinkRowsIntoRegister;
  write_created_row_into_register: WriteCreatedRowIntoRegister;
  write_link_rows_into_register: WriteLinkRowsIntoRegister;
};

/**
 * The two register writers a save path is handed, from a register door: the
 * door’s own writes, their answer narrowed to the save path’s type. A test
 * that has a register passes it, so the register really holds what the save
 * wrote.
 */
export function the_register_writers_of(
  register: Pick<BusinessRegisterDoor, "write_a_created_row" | "write_a_link_row">,
): TheRegisterWriters {
  const register_created_row_writer: WriteCreatedRowIntoRegister = async (row) => {
    const written = await register.write_a_created_row(row);
    return written.ok
      ? { ok: true, already_written: written.already_written }
      : { ok: false, reason: "register_write_failed" };
  };
  const register_link_row_writer: WriteLinkRowsIntoRegister = async (row) => {
    const written = await register.write_a_link_row(row);
    return written.ok
      ? { ok: true, already_written: written.already_written }
      : { ok: false, reason: "register_write_failed" };
  };
  return {
    register_created_row_writer,
    register_link_row_writer,
    write_created_row_into_register: register_created_row_writer,
    write_link_rows_into_register: register_link_row_writer,
  };
}

/**
 * The same two writers for a call that only needs the parts present: each
 * answers that its row landed. A test that checks the table a register would
 * hold uses the_register_writers_of instead.
 */
export function the_register_writers_a_test_save_passes(): {
  register_created_row_writer: WriteCreatedRowIntoRegister;
  register_link_row_writer: WriteLinkRowsIntoRegister;
} {
  return {
    register_created_row_writer: async () => ({
      ok: true,
      already_written: false,
    }),
    register_link_row_writer: async () => ({
      ok: true,
      already_written: false,
    }),
  };
}

/**
 * The same two writers under the names run_save_path_freshness’s input uses:
 * the save path is never called without both.
 */
export function the_register_writers_a_freshness_run_passes(): {
  write_created_row_into_register: WriteCreatedRowIntoRegister;
  write_link_rows_into_register: WriteLinkRowsIntoRegister;
} {
  const writers = the_register_writers_a_test_save_passes();
  return {
    write_created_row_into_register: writers.register_created_row_writer,
    write_link_rows_into_register: writers.register_link_row_writer,
  };
}
