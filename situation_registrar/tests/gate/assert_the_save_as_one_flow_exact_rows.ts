import { SituationStoreDurableObject } from "../../situation_durable_object";
import {
  read_the_private_door_settings_from_the_request_header,
  THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME,
  type ThePrivateDoorSettingsOutcome,
} from "../../the_private_doors_settings";
import { acting_hearers_at_HEAD } from "./old_code_hearer_map_at_HEAD.change_kind_hearer_map";
import { accept_situation_write } from "../../accept_situation_write";
import { BusinessRegisterStoreDurableObject } from "../../situation_durable_object";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
import {
  create_the_situation_store_door,
  create_the_situation_store_tables,
  ensure_the_situation_store_belongs_to,
} from "../../situation_store/situation_store_sqlite";
import type { StoreSqlExecutor } from "../../shapes/store_sql_executor";
import {
  create_the_business_register_store_tables,
  ensure_the_business_register_store_belongs_to,
  read_the_unassigned_situations_for_a_team,
  read_one_number_row,
  read_the_created_rows,
  read_the_number_lookup_with_marks,
  read_the_situations_under_a_number,
  write_a_created_row_into_the_register,
  write_a_number_row_for_this_situation,
} from "../../business_register_store/business_register_store_sqlite";
import {
  count_open_problems,
  make_a_link_row,
  mark_a_created_situation_completed,
  mark_the_number_row_wrong,
  read_the_link_rows,
  read_the_live_links_of_a_situation,
  remove_a_link_row,
  reopen_a_created_situation,
} from "../../business_register_store/link_door";
import {
  look_at_another_situation,
  look_is_allowed_by_the_table,
  make_the_opened_for_situation_id,
  type LookConditions,
} from "../../situation_store/look_at_another_situation";
import {
  create_in_memory_business_register_door,
  type BusinessRegisterDoor,
  type InMemoryBusinessRegisterDoor,
} from "../../save_path_freshness/business_register_door";
import { write_new_number_into_register } from "../../save_path_freshness/write_new_number_into_register";
import {
  create_in_memory_person_file_door,
  type InMemoryPersonFileDoor,
} from "../../save_path_freshness/person_file_door";
import {
  create_the_person_file_store_tables,
  ensure_the_person_file_store_belongs_to,
  read_the_situation_ids_written_for_the_person,
  write_one_situation_version_into_the_person_file,
} from "../../person_file_store/person_file_store_sqlite";
import { where_an_arrival_for_this_situation_should_go } from "../../situation_store/read_where_an_arrival_should_go";
import {
  type SavedChangeEntry,
  type SavedChangeRecord,
} from "../../shapes/saved_change_record";
import { create_in_memory_situation_tip_store } from "../../situation_store/read_tip_snapshot_for_situation";
import { create_in_memory_situation_store_for_save } from "../../situation_store/situation_store_for_save";
import {
  create_situation_version_row,
  the_content_of_a_write,
} from "../../shapes/version_row_contract";
import { run_write_checks } from "../../write_checks/run_write_checks";
import { create_situation_write_request } from "../../shapes/situation_write_request";
import type { SituationWriteRequest } from "../../shapes/situation_write_request";
import { create_pending_notice_row } from "../../shapes/pending_notice_row";
import type { PendingNoticeRow } from "../../shapes/pending_notice_row";
import { build_and_write_pending_notice_rows } from "../../situation_save/build_and_write_pending_notice_rows";
import { deliver_one_pending_notice } from "../../notice_delivery/deliver_one_pending_notice";
import { check_idempotency_replay } from "../../write_checks/check_idempotency_replay";
import { check_writer_allowed } from "../../write_checks/check_writer_allowed";
import { check_state_move_allowed } from "../../write_checks/check_state_move_allowed";
import type { CheckPartsSavedTogetherReads } from "../../write_checks/check_parts_saved_together";
import { check_the_opened_for_reason } from "../../write_checks/check_parts_saved_together";
import type { RegistrarClock } from "../../shapes/the_registrar_clock";
import { a_registrar_clock_fixed_at } from "./a_registrar_clock_fixed_at";
import { run_situation_save } from "../../situation_save/run_situation_save";
import { append_version_row } from "../../situation_save/append_version_row";
import { run_save_path_freshness } from "../../save_path_freshness/run_save_path_freshness";
import { acting_hearers_for_checked_write } from "../../situation_save/change_kind_hearer_map";
import {
  create_in_memory_hearer_door_registry,
} from "../../notice_delivery/hearer_door";
import type { HearerDoorRegistry } from "../../notice_delivery/hearer_door";
import { create_in_memory_delivery_retry_alarm_door } from "../../notice_delivery/delivery_retry_alarm_door";
import { run_deliver_pending_notices } from "../../notice_delivery/run_deliver_pending_notices";
import { readdirSync, readFileSync } from "node:fs";
import {
  HEARER_CONVERSATION_MANAGER,
  HEARER_MEMORY_AND_KNOWLEDGE,
  HEARER_SITUATION_WORKER,
} from "../../situation_save/change_kind_hearer_map";
import type { WriteCreatedRowIntoRegister } from "../../save_path_freshness/write_created_row_into_register";
import { write_wait_rows_at_HEAD } from "./old_code_wait_writer_at_HEAD.write_wait_rows_for_this_save";
import { build_fixture_situation_write_body } from "./build_fixture_situation_write_body";
import { assert_author_table_allows_manager_completed_and_denies_worker_completed } from "./assert_write_checks_piece_1_exact_rows";
import { assert_the_intake_row_goes_to_the_central_situations_present_person } from "./assert_situation_save_piece_2_exact_rows";
import {
  the_register_writers_a_freshness_run_passes,
  the_register_writers_a_test_save_passes,
  the_register_writers_of,
} from "./the_register_writers_a_test_save_passes";
import {
  compose_the_opened_for_id_at_HEAD,
  delete_the_link_row_instead,
  delete_the_number_row_instead,
  look_is_allowed_by_the_table_at_HEAD,
  write_the_number_row_replacing_the_bucket,
  the_replay_without_the_content_compare,
  the_writer_without_the_r51_branch,
  the_writer_with_the_old_author_table,
  the_state_check_applying_version_ones_exception_to_every_version,
  write_the_created_row_without_the_unassigned_mark,
  read_unassigned_ignoring_the_team,
  where_an_arrival_should_go_ignoring_the_reopen,
} from "./old_code_rules_at_HEAD";
import type { FaultRun, RowWithItsFault } from "./fault_run_runner";

function fail(message: string): never {
  throw new Error(message);
}

/** No waits are open and the register lists nothing: a bare harness. */
const no_waits_and_no_register = {
  situation_is_listed_in_the_register: () => false,
  open_wait_ids_for_this_situation: () => [],
};

/** The gate’s stand-in for a Durable Object’s own SQLite: a real database file. */
function node_sqlite_executor(database: DatabaseSync): StoreSqlExecutor {
  return {
    run(statement, ...values) {
      database.prepare(statement).run(...values);
    },
    read_all(statement, ...values) {
      return database.prepare(statement).all(...values) as never;
    },
    read_one(statement, ...values) {
      const rows = database.prepare(statement).all(...values);
      return rows[0] as never;
    },
    with_one_transaction(work) {
      database.exec("BEGIN IMMEDIATE");
      try {
        const result = work();
        database.exec("COMMIT");
        return result;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function a_tip_at_version(newest_version: number): ReturnType<typeof create_in_memory_situation_tip_store> {
  return create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version,
        where_the_work_stands: "running",
        belongs_to_person_id: "person-meera",
        idempotency_keys_recent: {},
      },
    },
  });
}

// ---------------------------------------------------------------------------
// R5: the team rules on the write shape
// ---------------------------------------------------------------------------

/**
 * EX-R5 (shape half): a first version with neither team nor person refuses
 * shape_wrong, and a later version carrying a team refuses shape_wrong.
 */
export async function assert_a_first_version_with_neither_team_nor_person_refuses_and_a_later_team_refuses(
  run_checks: typeof run_write_checks = run_write_checks,
): Promise<void> {
  const nothing_saved_yet = create_in_memory_situation_tip_store();
  const no_team_no_person = build_fixture_situation_write_body();
  delete no_team_no_person.belongs_to_person_id;
  const neither = await run_checks(no_team_no_person, {
    tip_store: nothing_saved_yet,
    parts_reads: no_waits_and_no_register,
  });
  if (
    neither.ok ||
    neither.outcome !== "refused" ||
    neither.reason_kind !== "shape_wrong" ||
    neither.rule_id !== "R5"
  ) {
    fail(
      `A first version with neither a team nor a person must refuse shape_wrong with rule R5; got ${JSON.stringify(neither)}.`,
    );
  }

  const later_with_team = await run_checks(
    build_fixture_situation_write_body({
      built_on_version: 3,
      team: "Bloom support",
      idempotency_key: "idem-later-team",
    }),
    { tip_store: a_tip_at_version(3), parts_reads: no_waits_and_no_register },
  );
  if (
    later_with_team.ok ||
    later_with_team.outcome !== "refused" ||
    later_with_team.reason_kind !== "shape_wrong" ||
    later_with_team.rule_id !== "R5"
  ) {
    fail(
      `A later version carrying a team must refuse shape_wrong with rule R5; got ${JSON.stringify(later_with_team)}.`,
    );
  }
}

// ---------------------------------------------------------------------------
// R34: the body’s author must be the private door settings’ author
// ---------------------------------------------------------------------------

/**
 * EX-R34: a write arrives with a claimed author in the body. The body’s
 * differing author is refused author_not_allowed (R34); when they agree the
 * saved version’s author is the settings’, the shop is the object’s (the
 * settings’), and the saved time is Tend’s clock’s though the caller sent one.
 */
export async function assert_a_body_author_that_differs_from_the_settings_author_refuses(
  accept: typeof accept_situation_write = accept_situation_write,
): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-62-shop-and-author-"));
  const database = new DatabaseSync(join(folder, "situation.sqlite"));
  try {
    const executor = node_sqlite_executor(database);
    create_the_situation_store_tables(executor);
    ensure_the_situation_store_belongs_to(executor, {
      shop: "bloom",
      situation_id: "S-meera-1",
    });
    const bloom_store = create_the_situation_store_door(executor);
    const clock = a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z");

    const refused = await accept(
      build_fixture_situation_write_body({ written_by: "conversation_manager" }),
      {
        ...the_register_writers_a_test_save_passes(),
        clock,
        tip_store: bloom_store,
        situation_store: bloom_store,
        author_from_settings: "situation_worker",
      },
    );
    if (
      refused.ok ||
      refused.outcome !== "refused" ||
      refused.reason_kind !== "author_not_allowed" ||
      refused.rule_id !== "R34"
    ) {
      fail(
        `A body author that differs from the private door settings must refuse author_not_allowed with rule R34; got ${JSON.stringify(refused)}.`,
      );
    }
    if (bloom_store.read_tip_snapshot_for_situation("S-meera-1").ok === false) {
      fail("The tip read must stay answerable after a refused author.");
    }

    const saved = await accept(
      build_fixture_situation_write_body({ written_by: "conversation_manager" }),
      {
        ...the_register_writers_a_test_save_passes(),
        clock,
        tip_store: bloom_store,
        situation_store: bloom_store,
        author_from_settings: "conversation_manager",
        // The caller sends a time of its own, as the old route let it.
        when: "a-caller-time",
      } as Parameters<typeof accept>[1],
    );
    if (!saved.ok || !("version_number" in saved)) {
      fail("A body author that agrees with the settings must save.");
    }
    const row = bloom_store.read_version_row("S-meera-1", saved.version_number);
    if (row === undefined || row.written_by !== "conversation_manager") {
      fail("The saved version’s author must be the settings’ author.");
    }
    if (row.when !== clock.now()) {
      fail(`The saved time must be Tend’s clock’s (${clock.now()}); got ${row.when}.`);
    }
    if (row.when === "a-caller-time") {
      fail("The caller’s own time must never be the saved time.");
    }
    // The shop is the object’s: this store belongs to Bloom, and a request
    // naming Bob on the same object is refused.
    const another_shop = ensure_the_situation_store_belongs_to(executor, {
      shop: "bob",
      situation_id: "S-meera-1",
    });
    if (another_shop.ok || another_shop.reason_kind !== "object_name_is_not_this_shops") {
      fail(
        `The saved version is Bloom’s: the object refuses another shop. Got ${JSON.stringify(another_shop)}.`,
      );
    }
  } finally {
    database.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// R2 / R52: the person a situation belongs to
// ---------------------------------------------------------------------------

/**
 * EX-R2 / EX-R52: s-50 belongs to Meera. (a) A later version that omits the
 * person saves and the version row records Meera. (b) A later version naming
 * Kabir refuses person_mismatch and s-50 still belongs to Meera. (c) An
 * unassigned s-60 accepts Kabir, and his file copy lands before save-done.
 */
export async function assert_a_later_version_naming_another_person_refuses_and_an_accept_sets_the_person(
  accept: typeof accept_situation_write = accept_situation_write,
): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const doors = {
    ...the_register_writers_a_test_save_passes(),
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    tip_store: store,
    situation_store: store,
    person_file,
    register,
  };

  const first = await accept(build_fixture_situation_write_body(), doors);
  if (!first.ok || !("version_number" in first) || first.version_number !== 1) {
    fail(`The first version of s-50 must save for Meera; got ${JSON.stringify(first)}.`);
  }

  const omitted_body = build_fixture_situation_write_body({
    built_on_version: 1,
    idempotency_key: "idem-person-omitted",
  });
  delete omitted_body.belongs_to_person_id;
  const omitted = await accept(omitted_body, doors);
  if (!omitted.ok || !("version_number" in omitted)) {
    fail(
      `A later version that omits belongs_to_person_id must save; got ${JSON.stringify(omitted)}.`,
    );
  }
  const omitted_row = store.read_version_row("S-meera-1", omitted.version_number);
  if (omitted_row === undefined || omitted_row.belongs_to_person_id !== "person-meera") {
    fail(
      "A later version that omits the person must record Meera, the situation’s stored person.",
    );
  }

  const kabir_claims = await accept(
    build_fixture_situation_write_body({
      built_on_version: omitted.version_number,
      belongs_to_person_id: "person-kabir",
      caused_by: { kind: "person", person_id: "person-kabir" },
      idempotency_key: "idem-person-kabir-claims",
    }),
    doors,
  );
  if (
    kabir_claims.ok ||
    kabir_claims.outcome !== "refused" ||
    kabir_claims.reason_kind !== "person_mismatch" ||
    kabir_claims.rule_id !== "R52"
  ) {
    fail(
      `A later version naming Kabir for Meera’s s-50 must refuse person_mismatch with rule R52; got ${JSON.stringify(kabir_claims)}.`,
    );
  }
  if (store.read_belongs_to_person_id("S-meera-1") !== "person-meera") {
    fail("After the person refuse, s-50 must still belong to Meera.");
  }

  const unassigned = await accept(
    (() => {
      const body = build_fixture_situation_write_body({
        situation_id: "S-60",
        team: "Bloom support",
        caused_by: { kind: "person", person_id: "person-kabir" },
        payload: { current_understanding: "Kabir’s parcel is late." },
        idempotency_key: "idem-unassigned-60",
      });
      delete body.belongs_to_person_id;
      return body;
    })(),
    doors,
  );
  if (!unassigned.ok || !("version_number" in unassigned)) {
    fail(`An unassigned situation with a team must save; got ${JSON.stringify(unassigned)}.`);
  }

  const accepted = await accept(
    build_fixture_situation_write_body({
      situation_id: "S-60",
      built_on_version: unassigned.version_number,
      belongs_to_person_id: "person-kabir",
      caused_by: { kind: "person", person_id: "person-kabir" },
      idempotency_key: "idem-accept-60",
    }),
    doors,
  );
  if (!accepted.ok || !("version_number" in accepted)) {
    fail(`The accept of s-60 must save for Kabir; got ${JSON.stringify(accepted)}.`);
  }
  if (store.read_belongs_to_person_id("S-60") !== "person-kabir") {
    fail(
      "The accept must store Kabir as s-60’s person; a file copy alone is not the situation’s person.",
    );
  }
  const kabir_holds = await person_file.version_held_for_situation(
    "person-kabir",
    "S-60",
  );
  if (kabir_holds !== accepted.version_number) {
    fail(
      `The accept must write Kabir’s file copy before save-done; his file holds ${String(kabir_holds)}.`,
    );
  }
  const kabir_copy = await person_file.version_held_for_situation(
    "person-kabir",
    "S-60",
  );
  if (typeof kabir_copy !== "number") {
    fail("Kabir’s file must hold the accept’s version.");
  }
}

// ---------------------------------------------------------------------------
// R46: opened-for refusals
// ---------------------------------------------------------------------------

const OPENED_FOR_FIELDS = {
  opened_for_reason: "opened for",
  opened_for_situation_id: "s-50",
  opened_for_request_id: "r-1",
  opened_for_question: "Who owns the parcel?",
  opened_for_deadline: "2026-12-20T00:00:00.000Z",
};

/** EX-R46b: an opened-for write with an unknown asking situation or naming itself refuses. */
export async function assert_an_opened_for_write_refuses_an_unknown_asking_situation_and_names_itself(
  run_checks: typeof run_write_checks = run_write_checks,
): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store();
  const unknown = await run_checks(
    build_fixture_situation_write_body({
      situation_id: "of:s-99:r-1",
      partners: { ...OPENED_FOR_FIELDS, opened_for_situation_id: "s-99" },
    }),
    {
      tip_store,
      parts_reads: {
        situation_is_listed_in_the_register: (id) => id === "s-50",
        open_wait_ids_for_this_situation: () => [],
      },
    },
  );
  if (
    unknown.ok ||
    unknown.outcome !== "refused" ||
    unknown.reason_kind !== "opened_for_situation_unknown" ||
    unknown.rule_id !== "R46"
  ) {
    fail(
      `An opened-for write whose asking situation is not in the register must refuse opened_for_situation_unknown with rule R46; got ${JSON.stringify(unknown)}.`,
    );
  }

  const itself = await run_checks(
    build_fixture_situation_write_body({
      situation_id: "S-meera-1",
      partners: { ...OPENED_FOR_FIELDS, opened_for_situation_id: "S-meera-1" },
    }),
    {
      tip_store,
      parts_reads: {
        situation_is_listed_in_the_register: () => true,
        open_wait_ids_for_this_situation: () => [],
      },
    },
  );
  if (
    itself.ok ||
    itself.outcome !== "refused" ||
    itself.reason_kind !== "opened_for_itself" ||
    itself.rule_id !== "R46"
  ) {
    fail(
      `An opened-for write that names its own situation must refuse opened_for_itself with rule R46; got ${JSON.stringify(itself)}.`,
    );
  }
}

/**
 * EX-R19 (request id half): a request id that does not match its locked shape
 * refuses id_shape_wrong with rule R19.
 */
export async function assert_an_opened_for_request_id_of_another_shape_refuses_id_shape_wrong(
  run_checks: typeof run_write_checks = run_write_checks,
  parts_reads: CheckPartsSavedTogetherReads = {
    situation_is_listed_in_the_register: () => true,
    open_wait_ids_for_this_situation: () => [],
  },
): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store();
  const request_id_of_another_shape = "bad id!";
  const bad = await run_checks(
    build_fixture_situation_write_body({
      // The situation id matches the request id, so the request-id shape rule
      // is the only rule that can refuse this write.
      situation_id: `of:s-50:${request_id_of_another_shape}`,
      partners: {
        ...OPENED_FOR_FIELDS,
        opened_for_request_id: request_id_of_another_shape,
      },
    }),
    {
      tip_store,
      parts_reads,
    },
  );
  if (
    bad.ok ||
    bad.outcome !== "refused" ||
    bad.reason_kind !== "id_shape_wrong" ||
    bad.rule_id !== "R19"
  ) {
    fail(
      `An opened-for request id of another shape must refuse id_shape_wrong with rule R19; got ${JSON.stringify(bad)}.`,
    );
  }
}

/**
 * EX-R46c: an opened-for write with no reason refuses parts_missing with R46,
 * and one whose reason is not “opened for”, “handed on from” or “central”
 * refuses link_reason_unknown with R9. Nothing is saved.
 */
export async function assert_an_opened_for_write_without_a_reason_refuses_and_an_unknown_reason_refuses(
  reads_with: (
    reads: CheckPartsSavedTogetherReads,
  ) => CheckPartsSavedTogetherReads = (reads) => reads,
): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store();
  const reads = reads_with({
    situation_is_listed_in_the_register: () => true,
    open_wait_ids_for_this_situation: () => [],
  });
  const no_reason = await run_write_checks(
    build_fixture_situation_write_body({
      situation_id: "of:s-50:r-1",
      partners: { ...OPENED_FOR_FIELDS, opened_for_reason: undefined },
    }),
    { tip_store, parts_reads: reads },
  );
  if (
    no_reason.ok ||
    no_reason.outcome !== "refused" ||
    no_reason.reason_kind !== "parts_missing" ||
    no_reason.rule_id !== "R46"
  ) {
    fail(
      `An opened-for write with no reason must refuse parts_missing with rule R46; got ${JSON.stringify(no_reason)}.`,
    );
  }

  const unknown_reason = await run_write_checks(
    build_fixture_situation_write_body({
      situation_id: "of:s-50:r-1",
      partners: { ...OPENED_FOR_FIELDS, opened_for_reason: "friend of a friend" },
    }),
    { tip_store, parts_reads: reads },
  );
  if (
    unknown_reason.ok ||
    unknown_reason.outcome !== "refused" ||
    unknown_reason.reason_kind !== "link_reason_unknown" ||
    unknown_reason.rule_id !== "R9"
  ) {
    fail(
      `An opened-for write with an unknown reason must refuse link_reason_unknown with rule R9; got ${JSON.stringify(unknown_reason)}.`,
    );
  }
}

/**
 * EX-R46d: s-50 was opened for s-61 with reason “central” at version 1. A later
 * write repeating the same opened-for fields saves as a new version and the
 * stored opened-for is unchanged; one carrying another opened-for refuses
 * opened_for_mismatch with R46, nothing saved, and the stored opened-for is
 * still unchanged.
 */
export async function assert_a_repeated_opened_for_saves_and_another_refuses(
  reads_with: (
    reads: CheckPartsSavedTogetherReads,
  ) => CheckPartsSavedTogetherReads = (reads) => reads,
): Promise<void> {
  const situation_id = "of:s-61:r-1";
  const { door: store, close } = open_a_real_situation_store_in_a_temp_file(situation_id);
  try {
    const opened_for = {
      ...OPENED_FOR_FIELDS,
      opened_for_reason: "central",
      opened_for_situation_id: "s-61",
    };
    const reads = (): CheckPartsSavedTogetherReads =>
      reads_with({
        situation_is_listed_in_the_register: () => true,
        open_wait_ids_for_this_situation: () => [],
        stored_opened_for: () => store.read_the_stored_opened_for(situation_id),
      });
    const doors = {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
      person_file: create_in_memory_person_file_door(),
      register: create_in_memory_business_register_door(),
    };
    const first = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id,
        partners: opened_for,
        idempotency_key: "idem-opened-for-first",
      }),
      { ...the_register_writers_a_test_save_passes(), ...doors, parts_reads: reads() },
    );
    if (!first.ok || !("version_number" in first)) {
      fail(`The opened-for situation must save its first version; got ${JSON.stringify(first)}.`);
    }

    const repeated = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id,
        built_on_version: first.version_number,
        partners: opened_for,
        idempotency_key: "idem-opened-for-repeat",
      }),
      { ...the_register_writers_a_test_save_passes(), ...doors, parts_reads: reads() },
    );
    if (!repeated.ok || !("version_number" in repeated)) {
      fail(
        `A later write repeating the same opened-for is not a change and must save; got ${JSON.stringify(repeated)}.`,
      );
    }
    const stored_after_the_repeat = store.read_the_stored_opened_for(situation_id);
    if (
      stored_after_the_repeat?.opened_for_reason !== "central" ||
      stored_after_the_repeat?.opened_for_situation_id !== "s-61"
    ) {
      fail(
        `The stored opened-for must stay the one saved at version 1; got ${JSON.stringify(stored_after_the_repeat)}.`,
      );
    }

    const another = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id,
        built_on_version: repeated.version_number,
        partners: { ...opened_for, opened_for_reason: "opened for" },
        idempotency_key: "idem-opened-for-another",
      }),
      { ...the_register_writers_a_test_save_passes(), ...doors, parts_reads: reads() },
    );
    if (
      another.ok ||
      another.outcome !== "refused" ||
      another.reason_kind !== "opened_for_mismatch" ||
      another.rule_id !== "R46"
    ) {
      fail(
        `A later write carrying another opened-for must refuse opened_for_mismatch with rule R46; got ${JSON.stringify(another)}.`,
      );
    }
    const stored_after_the_refusal = store.read_the_stored_opened_for(situation_id);
    if (
      JSON.stringify(stored_after_the_refusal) !==
      JSON.stringify(stored_after_the_repeat)
    ) {
      fail("A refused opened-for write saves nothing and leaves the stored opened-for unchanged.");
    }
    if (store.list_version_rows(situation_id).length !== 2) {
      fail("A refused opened-for write appends no version.");
    }
  } finally {
    close();
  }
}

// ---------------------------------------------------------------------------
// R27: Tend’s one clock stamps the saved time, never the caller’s
// ---------------------------------------------------------------------------

/**
 * EX-R27: a write whose caller sends a time of its own. The saved version’s
 * time is Tend’s one clock (the clock door handed in at the object); the
 * caller’s value is not used.
 */
export async function assert_a_caller_time_is_never_the_saved_time(
  accept: typeof accept_situation_write = accept_situation_write,
  clock: RegistrarClock = a_registrar_clock_fixed_at(
    "2026-12-19T09:00:00.000Z",
  ),
): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const saved = await accept(build_fixture_situation_write_body(), {
    ...the_register_writers_a_test_save_passes(),
    tip_store: store,
    situation_store: store,
    clock,
    // The caller sends a time of its own, as the old route let it.
    when: "a-caller-time",
  } as Parameters<typeof accept>[1]);
  if (!saved.ok || !("version_number" in saved)) {
    fail(`A valid write must save with the clock handed in; got ${JSON.stringify(saved)}.`);
  }
  const row = store.read_version_row("S-meera-1", saved.version_number);
  if (row === undefined) {
    fail("The saved version must be readable.");
  }
  if (row.when !== clock.now()) {
    fail(
      `The saved time must come from Tend’s clock (${clock.now()}); got ${row.when}.`,
    );
  }
  if (row.when === "a-caller-time") {
    fail("The caller’s own time must never be the saved time.");
  }
}

// ---------------------------------------------------------------------------
// R50: wait refusals before save
// ---------------------------------------------------------------------------

/**
 * EX-R50: open wait W1 on s-50. (a) Cancelling an unknown W2 refuses
 * wait_unknown; (b) an add reusing W1’s id refuses wait_id_reused; (c) an add
 * with no description refuses parts_missing; nothing is saved.
 */
export async function assert_wait_refusals_refuse_and_save_nothing(
  run_checks: typeof run_write_checks = run_write_checks,
): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 2,
        where_the_work_stands: "waiting",
        belongs_to_person_id: "person-meera",
        idempotency_keys_recent: {},
      },
    },
  });
  const reads: CheckPartsSavedTogetherReads = {
    situation_is_listed_in_the_register: () => true,
    open_wait_ids_for_this_situation: () => ["W1"],
  };
  const base = {
    written_by: "situation_worker" as const,
    change_kind: "reply_with_wait_cancel",
    built_on_version: 2,
    // The reply also cancels W1, so its required partner is present and only
    // the case under test can refuse.
    partners: { wait_cancel_set: ["W1"] },
  };
  const cases = [
    {
      what: "a cancel of the unknown wait W2",
      partners: { wait_cancel_set: ["W2"] },
      expected: "wait_unknown",
    },
    {
      what: "an add reusing the open wait id W1",
      partners: {
        wait_cancel_set: ["W1"],
        wait_add_set: [
          { wait_id: "W1", what_it_waits_on: "carrier", what_ends_it: "reply" },
        ],
      },
      expected: "wait_id_reused",
    },
    {
      what: "an add with no description",
      partners: {
        wait_cancel_set: ["W1"],
        wait_add_set: [{ wait_id: "W9", what_ends_it: "reply" }],
      },
      expected: "parts_missing",
    },
  ] as const;
  for (const [index, one] of cases.entries()) {
    const answer = await run_checks(
      build_fixture_situation_write_body({
        ...base,
        idempotency_key: `idem-wait-refusal-${index}`,
        partners: one.partners as unknown as Record<string, unknown>,
      }),
      { tip_store, parts_reads: reads },
    );
    if (
      answer.ok ||
      answer.outcome !== "refused" ||
      answer.reason_kind !== one.expected
    ) {
      fail(
        `${one.what} must refuse ${one.expected}; got ${JSON.stringify(answer)}.`,
      );
    }
    if (tip_store.read_tip_snapshot_for_situation("S-meera-1").ok === false) {
      fail("The tip must stay readable after a wait refusal.");
    }
  }
}

// ---------------------------------------------------------------------------
// R56 / R57: a cancelled wait keeps its fields; a declared wait is saved
// ---------------------------------------------------------------------------

/**
 * EX-R56: open wait W1 with description “carrier answer”, due 17:00. The save
 * cancels W1: it is ended, keeps its description and due time, and names the
 * ending version.
 */
export async function assert_a_cancelled_wait_keeps_its_description_and_due_time(
  save: typeof run_situation_save = run_situation_save,
): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const first = save(
    {
      ...build_fixture_situation_write_body({
        idempotency_key: "idem-wait-first",
      }),
      partners: {
        wait_add_set: [
          {
            wait_id: "W1",
            what_it_waits_on: "carrier answer",
            what_ends_it: "carrier reply",
            due_time: "2026-12-19T17:00:00.000Z",
          },
        ],
      },
    } as never,
    { situation_store: store, clock: a_registrar_clock_fixed_at("t1") },
  );
  if (!first.ok) {
    fail(`The wait add must save; got ${JSON.stringify(first)}.`);
  }
  const second = save(
    {
      ...build_fixture_situation_write_body({
        built_on_version: first.version_number,
        idempotency_key: "idem-wait-cancel",
        written_by: "situation_worker",
        change_kind: "reply_with_wait_cancel",
      }),
      partners: { wait_cancel_set: ["W1"] },
    } as never,
    { situation_store: store, clock: a_registrar_clock_fixed_at("t2") },
  );
  if (!second.ok) {
    fail(`The wait cancel must save; got ${JSON.stringify(second)}.`);
  }
  const w1 = store.list_wait_rows("S-meera-1").find((row) => row.wait_id === "W1");
  if (w1 === undefined) {
    fail("W1 must exist after the cancel.");
  }
  if (w1.open_or_ended !== "ended") {
    fail("W1 must be ended by the cancel.");
  }
  if (w1.what_it_waits_on !== "carrier answer" || w1.what_ends_it !== "carrier reply") {
    fail(
      `W1 must keep its description and end condition after the cancel; got ${JSON.stringify(w1)}.`,
    );
  }
  if (w1.due_time !== "2026-12-19T17:00:00.000Z") {
    fail("W1 must keep its due time after the cancel.");
  }
  if (w1.written_in_version !== second.version_number) {
    fail("W1 must name the version that ended it.");
  }
}

/**
 * EX-R57: a step started with an unknown refund. The wait the tool declared
 * is a wait row in that same version.
 */
export async function assert_the_wait_the_tool_declared_is_saved_with_its_version(
  save: typeof run_situation_save = run_situation_save,
): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const result = save(
    {
      ...build_fixture_situation_write_body({
        written_by: "situation_worker",
        change_kind: "step_started_unknown",
        idempotency_key: "idem-step-started",
        where_the_work_stands_after: "waiting",
      }),
      partners: {
        wait_the_tool_declared: {
          wait_id: "W-refund",
          what_it_waits_on: "refund answer from the carrier",
          what_ends_it: "refund reply",
        },
      },
    } as never,
    { situation_store: store, clock: a_registrar_clock_fixed_at("t1") },
  );
  if (!result.ok) {
    fail(`The step-started save must commit; got ${JSON.stringify(result)}.`);
  }
  const declared = store
    .list_wait_rows("S-meera-1")
    .find((row) => row.wait_id === "W-refund");
  if (declared === undefined) {
    fail("The wait the tool declared must be a wait row in the same version.");
  }
  if (declared.written_in_version !== result.version_number) {
    fail("The declared wait must be written in the version that records the step.");
  }
  if (declared.open_or_ended !== "open") {
    fail("The declared wait must be open.");
  }
}

// ---------------------------------------------------------------------------
// R64 / R65: saved-not-finished, then the same-key retry finishes
// ---------------------------------------------------------------------------

/**
 * A real Situation store in a temp SQLite file: the product door over real
 * storage, closed at the end. The rows that need the real tip read use it.
 */
function open_a_real_situation_store_in_a_temp_file(situation_id: string): {
  door: ReturnType<typeof create_the_situation_store_door>;
  close: () => void;
} {
  const folder = mkdtempSync(join(tmpdir(), "registrar-62-real-store-"));
  const database = new DatabaseSync(join(folder, "situation.sqlite"));
  const executor = node_sqlite_executor(database);
  create_the_situation_store_tables(executor);
  ensure_the_situation_store_belongs_to(executor, { shop: "bloom", situation_id });
  const door = create_the_situation_store_door(executor);
  return {
    door,
    close: () => {
      database.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}

/**
 * EX-R64 / EX-R65: the register write fails once after the save committed.
 * The first answer is saved-not-finished, naming the version and the missing
 * register row; it is never store_unavailable and never save-done. The
 * same-key retry writes the row first, appends nothing, and answers done.
 */
export async function assert_a_failed_register_write_answers_saved_not_finished_and_the_retry_finishes(  open_register: () => InMemoryBusinessRegisterDoor = create_in_memory_business_register_door,
): Promise<void> {
  const { door: store, close } = open_a_real_situation_store_in_a_temp_file("S-meera-1");
  try {
    const person_file = create_in_memory_person_file_door();
    const register = open_register();
    register.fail_next_write();
    const body = build_fixture_situation_write_body({
      idempotency_key: "idem-saved-not-finished",
      numbers_first_recorded: [
        { number_kind: "order", number: "8830", source: "business_system" },
      ],
    });
    const options = {
      ...the_register_writers_a_test_save_passes(),
      tip_store: store,
      situation_store: store,
      person_file,
      register,
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    };
    const first = await accept_situation_write(body, options);
    if (!first.ok || first.outcome !== "situation_write_saved_not_finished") {
      fail(
        `A save whose register write fails must answer saved-not-finished; got ${JSON.stringify(first)}.`,
      );
    }
    if (first.outcome !== "situation_write_saved_not_finished") {
      fail(
        `A committed save with a failed register write must answer saved-not-finished, never store_unavailable; got ${JSON.stringify(first)}.`,
      );
    }
    const unfinished = first as unknown as {
      ok: true;
      outcome: string;
      version_number: number;
      missing: string[];
    };
    if (
      unfinished.outcome !== "situation_write_saved_not_finished" ||
      typeof unfinished.version_number !== "number" ||
      !Array.isArray(unfinished.missing) ||
      !unfinished.missing.join(",").includes("register")
    ) {
      fail(
        `The first answer must be situation_write_saved_not_finished with the version and the missing register row; got ${JSON.stringify(first)}.`,
      );
    }
    const versions_before = store.list_version_rows("S-meera-1").length;

    const retry = await accept_situation_write(body, options);
    if (!retry.ok || retry.outcome !== "situation_write_save_done") {
      fail(
        `The same-key retry must finish the register row and answer done; got ${JSON.stringify(retry)}.`,
      );
    }
    if (store.list_version_rows("S-meera-1").length !== versions_before) {
      fail("The same-key retry must append no second version.");
    }
    const listed = await register.situations_listed_under_number("order", "8830");
    if (!listed.includes("S-meera-1")) {
      fail("The retry must have written the register row before answering done.");
    }
  } finally {
    close();
  }
}

/**
 * EX-R43: a finished key returns its existing version with no append; a key
 * saved with owed writes unfinished appends nothing and finishes its owed
 * writes first.
 */
export async function assert_a_finished_key_returns_its_version_and_an_unfinished_key_finishes_first(
  openStore: typeof open_a_real_situation_store_in_a_temp_file = open_a_real_situation_store_in_a_temp_file,
  open_register: () => InMemoryBusinessRegisterDoor = create_in_memory_business_register_door,
): Promise<void> {
  const { door: store, close } = openStore("S-meera-1");
  try {
    const person_file = create_in_memory_person_file_door();
    const register = open_register();
    const options = {
      ...the_register_writers_a_test_save_passes(),
      tip_store: store,
      situation_store: store,
      person_file,
      register,
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    };
    const body = build_fixture_situation_write_body({
      idempotency_key: "idem-finished",
    });
    const saved = await accept_situation_write(body, options);
    if (!saved.ok || !("version_number" in saved)) {
      fail("The first write must save.");
    }
    // The product delivers the save's pending rows; then its key is finished.
    for (const row of store.list_pending_notice_rows("S-meera-1")) {
      store.mark_pending_notice_delivered({
        situation_id: row.situation_id,
        version_number: row.version_number,
        hearer: row.hearer,
        notice_kind: row.notice_kind,
      });
    }
    const versions_after_save = store.list_version_rows("S-meera-1").length;
    const replay = await accept_situation_write(body, options);
    if (!replay.ok || !("version_number" in replay) || replay.version_number !== saved.version_number) {
      fail(`A finished key must return its existing version; got ${JSON.stringify(replay)}.`);
    }
    if (store.list_version_rows("S-meera-1").length !== versions_after_save) {
      fail("A finished key must append nothing.");
    }
    if (store.list_version_rows("S-meera-1").length !== 1) {
      fail("A finished key must not make a second version.");
    }

    // Key L: saved at the next version with its register write missing.
    register.fail_next_write();
    const unfinished_body = build_fixture_situation_write_body({
      built_on_version: saved.version_number,
      idempotency_key: "idem-unfinished",
      numbers_first_recorded: [
        { number_kind: "order", number: "4411", source: "business_system" },
      ],
    });
    const unfinished = await accept_situation_write(unfinished_body, options);
    if (!unfinished.ok || unfinished.outcome !== "situation_write_saved_not_finished") {
      fail("The second save’s register write fails, so it answers saved-not-finished.");
    }
    const versions_after_unfinished = store.list_version_rows("S-meera-1").length;
    const retried = await accept_situation_write(unfinished_body, options);
    if (!retried.ok) {
      fail(`The unfinished key’s retry must finish and answer; got ${JSON.stringify(retried)}.`);
    }
    if (store.list_version_rows("S-meera-1").length !== versions_after_unfinished) {
      fail("The unfinished key’s retry must append nothing.");
    }
    if (!(await register.situations_listed_under_number("order", "4411")).includes("S-meera-1")) {
      fail("The unfinished key’s retry must finish the missing register write first.");
    }
  } finally {
    close();
  }
}

// ---------------------------------------------------------------------------
// R60: owed writes stay and are retried
// ---------------------------------------------------------------------------

/**
 * EX-R60: a save commits with owed rows and slow stores. The stores come back;
 * the owed rows are retried until they land, and a restart keeps them.
 *
 * The restart is real: the Situation store is SQLite in a file, closed and
 * reopened (a new object over the same storage), exactly as 6.1’s restart rows
 * prove.
 */
export async function assert_owed_rows_stay_through_a_restart_and_land_when_the_store_returns(  open_register: () => InMemoryBusinessRegisterDoor = create_in_memory_business_register_door,
): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-owed-restart-"));
  const path = join(folder, "situation.sqlite");
  let database = new DatabaseSync(path);
  try {
    const executor = node_sqlite_executor(database);
    create_the_situation_store_tables(executor);
    ensure_the_situation_store_belongs_to(executor, {
      shop: "bloom",
      situation_id: "S-meera-1",
    });
    let door = create_the_situation_store_door(executor);
    const register = open_register();
    register.fail_next_write();
    const body = build_fixture_situation_write_body({
      idempotency_key: "idem-owed-stays",
      numbers_first_recorded: [
        { number_kind: "order", number: "5522", source: "business_system" },
      ],
    });
    const clock = a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z");
    const first = await accept_situation_write(body, {
      ...the_register_writers_a_test_save_passes(),
      tip_store: door,
      situation_store: door,
      person_file: create_in_memory_person_file_door(),
      register,
      clock,
    });
    if (!first.ok || first.outcome !== "situation_write_saved_not_finished") {
      fail("The register write fails, so the save answers saved-not-finished.");
    }
    const owed_before = door
      .list_pending_notice_rows("S-meera-1")
      .filter((row) => row.hearer === "register" && !row.delivered);
    if (owed_before.length === 0) {
      fail("The failed register write must stay as an owed row.");
    }

    // The restart: the object is gone and a new one opens the same storage.
    database.close();
    database = new DatabaseSync(path);
    door = create_the_situation_store_door(node_sqlite_executor(database));
    const kept = door
      .list_pending_notice_rows("S-meera-1")
      .filter((row) => row.hearer === "register" && !row.delivered);
    if (kept.length === 0) {
      fail("After the restart the owed register row must still be on disk.");
    }

    const retry = await accept_situation_write(body, {
      ...the_register_writers_a_test_save_passes(),
      tip_store: door,
      situation_store: door,
      person_file: create_in_memory_person_file_door(),
      register,
      clock,
      pending_write_situation_id: "S-meera-1",
    });
    if (!retry.ok) {
      fail(`The retry after the restart must finish the owed row; got ${JSON.stringify(retry)}.`);
    }
    if (!(await register.situations_listed_under_number("order", "5522")).includes("S-meera-1")) {
      fail("The owed register row must land when the store comes back.");
    }
  } finally {
    try {
      database.close();
    } catch {
      // already closed
    }
    rmSync(folder, { recursive: true, force: true });
  }

  // A link row is owed the same way: its failed write stays owed and lands on
  // the retry, never stranded as delivered. It runs on the real SQLite store,
  // whose tip read reports the unfinished key.
  const { door: link_store, close: close_the_link_store } =
    open_a_real_situation_store_in_a_temp_file("S-meera-1");
  let fail_the_link_once = true;
  const written_links: string[] = [];
  const link_body = build_fixture_situation_write_body({
    idempotency_key: "idem-owed-link",
    partners: {
      link_rows: [{ other_situation_id: "s-61", reason: "opened for", signal: "t" }],
    },
  });
  const link_options = {
    ...the_register_writers_a_test_save_passes(),
    clock: a_registrar_clock_fixed_at("t1"),
    tip_store: link_store,
    situation_store: link_store,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
    register_link_row_writer: async (row: { reason: string }) => {
      if (fail_the_link_once) {
        fail_the_link_once = false;
        return { ok: false as const, reason: "register_write_failed" as const };
      }
      written_links.push(row.reason);
      return { ok: true as const, already_written: false };
    },
  };
  const link_first = await accept_situation_write(link_body, link_options);
  if (!link_first.ok || link_first.outcome !== "situation_write_saved_not_finished") {
    fail("A failed link write answers saved-not-finished.");
  }
  const link_retry = await accept_situation_write(link_body, link_options);
  close_the_link_store();
  if (!link_retry.ok || written_links.length !== 1) {
    fail(`The link row stays owed and lands on the retry; got ${JSON.stringify(link_retry)} written ${JSON.stringify(written_links)}.`);
  }
}

// ---------------------------------------------------------------------------
// R21: exactly one person file holds the version
// ---------------------------------------------------------------------------

/**
 * EX-R21: version 7 of s-50, belonging to Meera. After the save finishes,
 * exactly one person file holds it: Meera’s; no other file holds a copy.
 */
export async function assert_exactly_one_person_file_holds_the_saved_version(
  copyGoesTo: (person_id: string, causer_person_id: string) => string = (person_id) =>
    person_id,
): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const meera_file = create_in_memory_person_file_door();
  const kabir_file = create_in_memory_person_file_door();
  const person_file: typeof meera_file = {
    ...meera_file,
    async write_taken_in_situation_version(input) {
      // The real rule addresses the situation's person; a fault can address
      // the causer instead.
      const addressed = copyGoesTo(input.person_id, "person-kabir");
      const file = addressed === "person-meera" ? meera_file : kabir_file;
      return file.write_taken_in_situation_version({ ...input, person_id: addressed });
    },
    async version_held_for_situation(person_id, situation_id) {
      const file = person_id === "person-meera" ? meera_file : kabir_file;
      return file.version_held_for_situation(person_id, situation_id);
    },
  };
  const saved = await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-one-file",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-kabir" },
    }),
    {
      ...the_register_writers_a_test_save_passes(),
      tip_store: store,
      situation_store: store,
      person_file,
      register: create_in_memory_business_register_door(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    },
  );
  if (!saved.ok || !("version_number" in saved)) {
    fail(`The write must save; got ${JSON.stringify(saved)}.`);
  }
  const meera_holds = await meera_file.version_held_for_situation("person-meera", "S-meera-1");
  const kabir_holds = await kabir_file.version_held_for_situation("person-kabir", "S-meera-1");
  if (meera_holds !== saved.version_number) {
    fail("Meera’s file must hold the saved version.");
  }
  if (kabir_holds !== undefined) {
    fail(
      "No other file may hold a copy: the copy goes to the person the situation belongs to, not the one who caused it.",
    );
  }
}

// ---------------------------------------------------------------------------
// R47: state moves
// ---------------------------------------------------------------------------

/**
 * EX-R47: (a) a blocked tip with the worker proposing completed refuses;
 * (b) a running tip with the manager proposing completed is allowed; (c) a
 * completed tip with the worker reopening and no mark refuses; (d) with the
 * reopened mark it is allowed; and a completed write that omits the state
 * still keeps the tip completed.
 */
export async function assert_state_moves_follow_the_table_and_a_completed_tip_is_not_overwritten(
  tip_read_with: (
    real: ReturnType<typeof create_in_memory_situation_store_for_save>["read_tip_snapshot_for_situation"],
  ) => ReturnType<typeof create_in_memory_situation_store_for_save>["read_tip_snapshot_for_situation"] = (
    real,
  ) => real,
): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const doors = {
    ...the_register_writers_a_test_save_passes(),
    tip_store: store,
    situation_store: store,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
  };
  const first = await accept_situation_write(build_fixture_situation_write_body(), doors);
  if (!first.ok || !("version_number" in first)) {
    fail("The first version must save running.");
  }
  const manager_completes = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: first.version_number,
      change_kind: "completed",
      partners: { outcome: "resolved" },
      where_the_work_stands_after: "completed",
      idempotency_key: "idem-complete-1",
    }),
    doors,
  );
  if (!manager_completes.ok || !("version_number" in manager_completes)) {
    fail(`The conversation manager may complete a running situation; got ${JSON.stringify(manager_completes)}.`);
  }

  // (c) completed tip, worker reopens with no mark: refused.
  const no_mark = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: manager_completes.version_number,
      written_by: "situation_worker",
      change_kind: "plan",
      where_the_work_stands_after: "running",
      idempotency_key: "idem-reopen-no-mark",
    }),
    doors,
  );
  if (
    no_mark.ok ||
    no_mark.outcome !== "refused" ||
    no_mark.reason_kind !== "state_move_not_allowed"
  ) {
    fail(`A worker may not leave completed without the reopened mark; got ${JSON.stringify(no_mark)}.`);
  }

  // (d) with the reopened mark: allowed.
  const with_mark = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: manager_completes.version_number,
      written_by: "situation_worker",
      change_kind: "reopened",
      where_the_work_stands_after: "running",
      idempotency_key: "idem-reopen-mark",
    }),
    doors,
  );
  if (!with_mark.ok || !("version_number" in with_mark)) {
    fail(`A reopened save with the mark must leave completed; got ${JSON.stringify(with_mark)}.`);
  }

  // (e) a completed write that omits the state keeps the tip completed.
  const complete_again = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: with_mark.version_number,
      change_kind: "completed",
      partners: { outcome: "resolved" },
      where_the_work_stands_after: "completed",
      idempotency_key: "idem-complete-again",
    }),
    doors,
  );
  if (!complete_again.ok || !("version_number" in complete_again)) {
    fail(`The conversation manager completes it again; got ${JSON.stringify(complete_again)}.`);
  }
  const store_over_the_injected_tip_read = {
    ...store,
    read_tip_snapshot_for_situation: tip_read_with(
      store.read_tip_snapshot_for_situation.bind(store),
    ),
  };
  const omitted_state = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: complete_again.version_number,
      change_kind: "update_worth_telling",
      idempotency_key: "idem-omits-state",
    }),
    {
      ...doors,
      tip_store: store_over_the_injected_tip_read,
      situation_store: store_over_the_injected_tip_read,
    },
  );
  if (!omitted_state.ok || !("version_number" in omitted_state)) {
    fail(`A completed write that omits the state must save; got ${JSON.stringify(omitted_state)}.`);
  }
  const omitted_row = store.read_version_row("S-meera-1", omitted_state.version_number);
  if (omitted_row?.where_the_work_stands !== "completed") {
    fail(
      "A completed write that omits the state must keep the tip completed; it never falls back to running.",
    );
  }
  const tip_after_omitted = store.read_tip_snapshot_for_situation("S-meera-1");
  if (!tip_after_omitted.ok || tip_after_omitted.tip.where_the_work_stands !== "completed") {
    fail(
      `The tip stays completed after a write that omits the state; got ${JSON.stringify(tip_after_omitted)}.`,
    );
  }
}

/**
 * The tip read at HEAD, kept as test code: a completed situation reads as
 * running, so a write that omits the state overwrites the completed tip.
 */
function tip_read_saying_running_for_a_completed_situation(
  real: ReturnType<typeof create_in_memory_situation_store_for_save>["read_tip_snapshot_for_situation"],
): ReturnType<typeof create_in_memory_situation_store_for_save>["read_tip_snapshot_for_situation"] {
  return (situation_id) => {
    const read = real(situation_id);
    if (!read.ok || read.tip.where_the_work_stands !== "completed") {
      return read;
    }
    return { ok: true, tip: { ...read.tip, where_the_work_stands: "running" } };
  };
}

// ---------------------------------------------------------------------------
// R8–R12: links, unlink, numbers with source, mark wrong (register door)
// ---------------------------------------------------------------------------

/** A real register in a temp SQLite file, with its belongs-to row. */
function open_a_real_register(): {
  executor: StoreSqlExecutor;
  close: () => void;
} {
  const folder = mkdtempSync(join(tmpdir(), "registrar-62-register-"));
  const database = new DatabaseSync(join(folder, "register.sqlite"));
  const executor = node_sqlite_executor(database);
  create_the_business_register_store_tables(executor);
  ensure_the_business_register_store_belongs_to(executor, { shop: "bloom" });
  return {
    executor,
    close: () => {
      database.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}

/**
 * EX-R8: a link s-50–s-61 “opened for” is made through the register door; a
 * worker saves on s-50. s-50’s version count is unchanged, no hearer wakes,
 * and the row is readable in the register.
 */
export async function assert_a_link_written_by_the_register_door_adds_no_version_and_wakes_nobody(
  write_a_link: (
    register: StoreSqlExecutor,
    situation_store: ReturnType<typeof create_in_memory_situation_store_for_save>,
  ) => void = the_register_door_writes_one_link_row,
): Promise<void> {
  const { executor, close } = open_a_real_register();
  try {
    const situation_store = create_in_memory_situation_store_for_save();
    // The worker is mid-write: it has saved version 1 and will save again on
    // the tip it read, built on version 1.
    const first = await accept_situation_write(
      build_fixture_situation_write_body({ situation_id: "s-50" }),
      {
        ...the_register_writers_a_test_save_passes(),
        clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
        tip_store: situation_store,
        situation_store,
        person_file: create_in_memory_person_file_door(),
        register: create_in_memory_business_register_door(),
      },
    );
    if (!first.ok || !("version_number" in first)) {
      fail(`The worker’s first save must land before the link; got ${JSON.stringify(first)}.`);
    }
    const versions_before_the_link = situation_store.list_version_rows("s-50").length;
    const pending_before_the_link =
      situation_store.list_pending_notice_rows("s-50").length;
    write_a_link(executor, situation_store);

    const links = read_the_link_rows(executor);
    if (links.length !== 1 || links[0]!.reason !== "opened for") {
      fail("The link row must be readable in the register.");
    }
    if (situation_store.list_version_rows("s-50").length !== versions_before_the_link) {
      fail("A link must add no version to either situation.");
    }
    if (
      situation_store.list_pending_notice_rows("s-50").length !==
      pending_before_the_link
    ) {
      fail("A link must wake no acting part: it adds no pending hearer row.");
    }
    // The in-flight write, built on the tip the worker read before the link,
    // is not stale: the link appended nothing.
    const in_flight = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id: "s-50",
        built_on_version: first.version_number,
        written_by: "situation_worker",
        change_kind: "plan",
        idempotency_key: "idem-in-flight-after-link",
      }),
      {
        ...the_register_writers_a_test_save_passes(),
        clock: a_registrar_clock_fixed_at("2026-12-19T09:00:01.000Z"),
        tip_store: situation_store,
        situation_store,
        person_file: create_in_memory_person_file_door(),
        register: create_in_memory_business_register_door(),
      },
    );
    if (!in_flight.ok) {
      fail(
        `A link must not make the worker’s in-flight write stale; got ${JSON.stringify(in_flight)}.`,
      );
    }

    const twice = make_a_link_row(executor, {
      first_situation_id: "s-50",
      second_situation_id: "s-61",
      reason: "opened for",
      signal: "opened by the tool",
      made_by: "person-meera",
      made_at: "t2",
    });
    if (!twice.ok || !twice.already_written) {
      fail("A second write of the same pair and reason must be harmless.");
    }
    if (read_the_link_rows(executor).length !== 1) {
      fail("One row per pair and reason.");
    }
  } finally {
    close();
  }
}

/** The real register door’s link write: one register row, no situation save. */
function the_register_door_writes_one_link_row(
  register: StoreSqlExecutor,
  _situation_store: ReturnType<typeof create_in_memory_situation_store_for_save>,
): void {
  const made = make_a_link_row(register, {
    first_situation_id: "s-50",
    second_situation_id: "s-61",
    reason: "opened for",
    signal: "opened by the tool",
    made_by: "person-meera",
    made_at: "t1",
  });
  if (!made.ok) {
    fail("The register door must make the link row.");
  }
}

/**
 * The named broken version: a link save that also appends a version to the
 * situation store, through the real save transaction. It writes into the
 * register and the situation store the row handed it, not its own.
 */
function a_link_write_that_also_appends_a_version(
  register: StoreSqlExecutor,
  situation_store: ReturnType<typeof create_in_memory_situation_store_for_save>,
): void {
  the_register_door_writes_one_link_row(register, situation_store);
  const tip = situation_store.read_tip_snapshot_for_situation("s-50");
  const next_version = tip.ok ? tip.tip.newest_version + 1 : 1;
  const transaction = situation_store.begin_situation_save_transaction("s-50");
  transaction.append_version_row(
    create_situation_version_row({
      situation_id: "s-50",
      version_number: next_version,
      built_on_version: next_version - 1,
      shape_version: 3,
      idempotency_key: "idem-link-save",
      written_by: "memory_link_keeper",
      change_kind: "link",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
      numbers_first_recorded: [],
      why: "link",
      when: "t1",
      where_the_work_stands: "running",
      partners: {},
      payload: {},
    }),
  );
  transaction.commit();
}

/**
 * EX-R9 / EX-R10: links under “same order” and “opened for”; “same order” is
 * removed by an employee. That row is marked removed with who, when and why;
 * the “opened for” row stays; nothing is deleted.
 */
export async function assert_removing_one_link_reason_marks_it_and_keeps_the_other(
  remove: (
    executor: StoreSqlExecutor,
    row: Parameters<typeof remove_a_link_row>[1],
  ) => { ok: boolean; already_removed: boolean } = remove_a_link_row,
): Promise<void> {
  const { executor, close } = open_a_real_register();
  try {
    for (const reason of ["same order", "opened for"]) {
      const made = make_a_link_row(executor, {
        first_situation_id: "s-50",
        second_situation_id: "s-61",
        reason,
        signal: "s",
        made_by: "person-meera",
        made_at: "t1",
      });
      if (!made.ok) {
        fail(`The register door must make the ${reason} link row.`);
      }
    }
    const removed = remove(executor, {
      first_situation_id: "s-50",
      second_situation_id: "s-61",
      reason: "same order",
      removed_by: "person-employee",
      removed_at: "t3",
      removal_reason: "wrong order",
    });
    if (!removed.ok || removed.already_removed) {
      fail("The employee’s removal must mark the row.");
    }
    const rows = read_the_link_rows(executor);
    if (rows.length !== 2) {
      fail("Removal is a marked row, never a delete: both rows stay.");
    }
    const same_order = rows.find((row) => row.reason === "same order")!;
    if (
      same_order.removed_by !== "person-employee" ||
      same_order.removed_at !== "t3" ||
      same_order.removal_reason !== "wrong order"
    ) {
      fail("The removed row keeps who removed it, when and why.");
    }
    const opened_for = rows.find((row) => row.reason === "opened for")!;
    if (opened_for.removed_by !== "") {
      fail("Removing “same order” must not remove “opened for”.");
    }
    if (
      read_the_live_links_of_a_situation(executor, "s-50").some(
        (link) => link.reason === "same order",
      )
    ) {
      fail("A removed link must no longer answer as a live link.");
    }
  } finally {
    close();
  }
}

/**
 * EX-R11: number row 8830 → s-50 with source business_system is marked wrong
 * through the register door’s mark_number_row_wrong. The row stays, marked
 * with who and when, and a lookup by 8830 reports it marked.
 */
export async function assert_marking_a_number_row_wrong_keeps_it_and_a_lookup_reports_it(
  mark: typeof mark_the_number_row_wrong = mark_the_number_row_wrong,
): Promise<void> {
  const { executor, close } = open_a_real_register();
  try {
    write_a_number_row_for_this_situation(executor, {
      number_kind: "order",
      number: "8830",
      situation_id: "s-50",
      source: "business_system",
      raised_by: "person-meera",
      raised_at: "t1",
    });
    const marked = mark(executor, {
      number_kind: "order",
      number: "8830",
      situation_id: "s-50",
      marked_by: "person-meera",
      marked_at: "t2",
    });
    if (!marked.ok) {
      fail("The mark-wrong door must mark the row.");
    }
    const row = read_one_number_row(executor, "order", "8830", "s-50");
    if (!row.ok || row.value === undefined) {
      fail("The marked row must stay in the register.");
    }
    if (!row.value.marked_wrong || row.value.marked_wrong_by !== "person-meera" || row.value.marked_wrong_at !== "t2") {
      fail("The row must report marked wrong with who and when.");
    }
    const listed = read_the_number_lookup_with_marks(executor, "order", "8830");
    if (!listed.ok || listed.value.find((entry) => entry.situation_id === "s-50")?.marked_wrong !== true) {
      fail("A lookup by 8830 still reports the situation, now marked.");
    }
  } finally {
    close();
  }
}

/**
 * EX-R12 / EX-R12b: a typed number lists the situation but links nothing; a
 * better source raises the row with who raised it and when, adds no version,
 * adds no pending hearer row and invokes no hearer.
 */
export async function assert_a_typed_number_lists_without_linking_and_a_better_source_raises_the_row(
  write_the_number: typeof write_a_number_row_for_this_situation =
    write_a_number_row_for_this_situation,
  raise_with: typeof run_save_path_freshness = run_save_path_freshness,
): Promise<void> {
  const { executor, close } = open_a_real_register();
  try {
    const typed = write_the_number(executor, {
      number_kind: "order",
      number: "8830",
      situation_id: "s-72",
      source: "typed_only",
      raised_by: "person-meera",
      raised_at: "t1",
    });
    if (typed.already_listed) {
      fail("The first typed number write lists the situation.");
    }
    if (read_the_live_links_of_a_situation(executor, "s-72").length !== 0) {
      fail("A typed-only number must make no link.");
    }
    const raised = write_the_number(executor, {
      number_kind: "order",
      number: "8830",
      situation_id: "s-72",
      source: "business_system",
      raised_by: "person-system",
      raised_at: "t2",
    });
    if (!raised.source_raised) {
      fail("A better source must raise the row’s source.");
    }
    const row = read_one_number_row(executor, "order", "8830", "s-72");
    if (!row.ok || row.value === undefined) {
      fail("The raised row must be readable.");
    }
    if (row.value.source !== "business_system" || row.value.source_raised_by !== "person-system" || row.value.source_raised_at !== "t2") {
      fail("The raised row records its better source, who raised it and when.");
    }

    // Through the real register door: a raise adds no version, no pending
    // hearer row and invokes no hearer.
    const register = create_in_memory_business_register_door();
    register.note_a_created_situation("s-72");
    const through_the_door = await write_new_number_into_register({
      situation_id: "s-72",
      numbers_first_recorded: [{ number_kind: "order", number: "8830", source: "business_system" }],
      register,
      raised_by: "person-system",
      raised_at: "t2",
    });
    if (!through_the_door.ok) {
      fail("The register door must list the situation under the number.");
    }
    if (register.write_attempt_count() < 1) {
      fail("The register door is the one that writes the number row.");
    }
    const read_back = register.read_a_number_row("order", "8830", "s-72");
    if (read_back === undefined || read_back.source !== "business_system") {
      fail("The raise keeps the strongest source on the row.");
    }
    // The raise on its own, after the version committed: it writes the
    // register rows and marks them, and appends no version.
    const arrival_store = create_in_memory_situation_store_for_save();
    // The register is the real SQLite one: its number write is what raises a
    // row’s source, so the raise runs it, never a double that cannot raise.
    const arrival_register: BusinessRegisterDoor = {
      ...create_in_memory_business_register_door(),
      async list_this_situation_under_number(entry) {
        write_a_number_row_for_this_situation(executor, {
          ...entry,
          raised_by: entry.raised_by ?? "",
          raised_at: entry.raised_at ?? "",
        });
        return { ok: true, already_listed: false };
      },
      async write_a_created_row(row) {
        write_a_created_row_into_the_register(executor, row);
        return { ok: true, already_written: false };
      },
    };
    write_a_number_row_for_this_situation(executor, {
      number_kind: "order",
      number: "9900",
      situation_id: "s-73",
      source: "typed_only",
      raised_by: "person-meera",
      raised_at: "t1",
    });
    const arrival_write = build_fixture_situation_write_body({
      situation_id: "s-73",
      numbers_first_recorded: [
        { number_kind: "order", number: "9900", source: "business_system" },
      ],
      idempotency_key: "idem-arrival-better-source",
    });
    const arrival_checks = await run_write_checks(arrival_write, {
      tip_store: arrival_store,
    });
    if (!arrival_checks.ok || arrival_checks.outcome !== "ready_for_save") {
      fail(`The arrival must pass its checks; got ${JSON.stringify(arrival_checks)}.`);
    }
    const committed = run_situation_save(arrival_checks.write, {
      situation_store: arrival_store,
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    });
    if (!committed.ok || !("version_number" in committed)) {
      fail(`The arrival’s version must commit; got ${JSON.stringify(committed)}.`);
    }
    const versions_before_the_raise = arrival_store.list_version_rows("s-73").length;
    const the_raises_input = {
      ...the_register_writers_a_freshness_run_passes(),
      situation_id: "s-73",
      version_number: committed.version_number,
      situation_store: arrival_store,
      person_file: create_in_memory_person_file_door(),
      register: arrival_register,
    };
    const pending_before_the_raise = arrival_store.list_pending_notice_rows("s-73");
    const the_raise = await raise_with(the_raises_input);
    if (!the_raise.ok || !the_raise.save_done) {
      fail(`The raise must finish the register rows; got ${JSON.stringify(the_raise)}.`);
    }
    const pending_after_the_raise = arrival_store.list_pending_notice_rows("s-73");
    const the_key = (row: {
      situation_id: string;
      version_number: number;
      hearer: string;
      notice_kind: string;
    }): string =>
      `${row.situation_id}\u0000${row.version_number}\u0000${row.hearer}\u0000${row.notice_kind}`;
    const keys_before_the_raise = new Set(pending_before_the_raise.map(the_key));
    const rows_added_by_the_raise = pending_after_the_raise.filter(
      (row) => !keys_before_the_raise.has(the_key(row)),
    );
    if (rows_added_by_the_raise.length !== 0) {
      fail(
        `The raise must add no pending hearer row; it adds none and only writes the register rows. Got ${JSON.stringify(rows_added_by_the_raise)}.`,
      );
    }
    const versions_after_the_raise = arrival_store.list_version_rows("s-73").length;
    if (versions_after_the_raise !== versions_before_the_raise) {
      fail(
        `The raise appends no version; it only writes the register rows and marks them. Got ${versions_before_the_raise} before and ${versions_after_the_raise} after.`,
      );
    }
    const raised_by_the_raise = read_one_number_row(executor, "order", "9900", "s-73");
    if (!raised_by_the_raise.ok || raised_by_the_raise.value?.source !== "business_system") {
      fail("The raise raises the typed row to business_system.");
    }
    const arrival_version = arrival_store.read_version_row("s-73", committed.version_number);
    if (arrival_version === undefined) {
      fail("The arrival’s committed version must be readable.");
    }
    if (
      raised_by_the_raise.value?.source_raised_by !== arrival_version.written_by ||
      raised_by_the_raise.value?.source_raised_at !== arrival_version.when
    ) {
      fail(
        `The raise records who raised it and when, from the version that carried the number: got raised_by ${JSON.stringify(raised_by_the_raise.value?.source_raised_by)} and raised_at ${JSON.stringify(raised_by_the_raise.value?.source_raised_at)}, and the version says ${JSON.stringify(arrival_version.written_by)} and ${JSON.stringify(arrival_version.when)}.`,
      );
    }
    // The raise path takes no hearer door, so no hearer can be invoked
    // (low_level_spec.md:1309); no witness is claimed for it.
    const the_same_raise_again = await raise_with(the_raises_input);
    if (
      !the_same_raise_again.ok ||
      arrival_store.list_version_rows("s-73").length !== versions_after_the_raise
    ) {
      fail("The same raise again appends no version.");
    }
  } finally {
    close();
  }
}

// ---------------------------------------------------------------------------
// R13: the look rule
// ---------------------------------------------------------------------------

/**
 * EX-R13: s-50 and s-61 share a number tied to Meera; s-50 and s-61 share no
 * person; s-50 was opened for s-63. The worker on s-50 looks at another
 * situation: allowed for the shared tied number and for the opened-for pair,
 * refused for a situation with none of the three, and the allowed answer holds
 * no free text, payload or current understanding.
 */
export async function assert_the_look_rule_allows_only_its_three_conditions(
  is_allowed: (conditions: LookConditions) => boolean = look_is_allowed_by_the_table,
): Promise<void> {
  const asking = {
    situation_id: "s-50",
    belongs_to_person_id: "person-meera",
    numbers_tied_to_this_person: [{ number_kind: "order" as const, number: "8830" }],
    opened_for_situation_ids: ["s-63"],
  };
  const shared_number = look_at_another_situation({
    asking,
    other: {
      situation_id: "s-61",
      belongs_to_person_id: "person-kabir",
      numbers: [{ number_kind: "order", number: "8830" }],
      current_understanding: "Kabir’s parcel.",
      status: "waiting",
      change_kind: "arrival_needs_work",
      waits: ["W-1"],
    },
  }, is_allowed);
  if (!shared_number.ok) {
    fail("The look must be allowed when a number is tied to this person and both hold it.");
  }
  if ("current_understanding" in shared_number.typed_fields || "payload" in shared_number.typed_fields) {
    fail("The allowed answer must hold no free text, payload or current understanding.");
  }

  const opened_for = look_at_another_situation({
    asking,
    other: {
      situation_id: "s-63",
      belongs_to_person_id: "person-other",
      numbers: [],
      current_understanding: "",
      status: "running",
      change_kind: "plan",
      waits: [],
    },
  }, is_allowed);
  if (!opened_for.ok) {
    fail("The look must be allowed for the opened-for pair.");
  }

  const none = look_at_another_situation({
    asking,
    other: {
      situation_id: "s-77",
      belongs_to_person_id: "person-other",
      numbers: [],
      current_understanding: "",
      status: "running",
      change_kind: "plan",
      waits: [],
    },
  }, is_allowed);
  if (none.ok || none.reason_kind !== "look_not_allowed") {
    fail(`The look must be refused when none of the three conditions holds; got ${JSON.stringify(none)}.`);
  }

  const shared_person = look_at_another_situation({
    asking,
    other: {
      situation_id: "s-88",
      belongs_to_person_id: "person-meera",
      numbers: [],
      current_understanding: "",
      status: "running",
      change_kind: "plan",
      waits: [],
    },
  }, is_allowed);
  if (!shared_person.ok) {
    fail("The look must be allowed when the two situations share a person.");
  }
}

// ---------------------------------------------------------------------------
// R18–R20: approvals, handoff, opened-for ids and the open count
// ---------------------------------------------------------------------------

/**
 * EX-R18–EX-R20: an approval opens the approver’s own situation; a handoff
 * opens a new situation linked to both; the tool-call link is written with the
 * save; the opened-for id is of:<asking>:<request> and repeats; the open count
 * skips opened-for situations, does not count a completed one, and counts a
 * reopened one.
 */
export async function assert_approval_and_handoff_open_their_own_situation_and_the_open_count_skips_opened_for(
  count_the_open_problems: typeof count_open_problems = count_open_problems,
  make_the_id: typeof make_the_opened_for_situation_id = make_the_opened_for_situation_id,
): Promise<void> {
  const { executor, close } = open_a_real_register();
  try {
    const opened_for = make_the_id({
      asking_situation_id: "s-50",
      request_id: "r-1",
    });
    if (!opened_for.ok || opened_for.value !== "of:s-50:r-1") {
      fail("The opened-for id must be of:<asking situation>:<request id>.");
    }
    const again = make_the_id({
      asking_situation_id: "s-50",
      request_id: "r-1",
    });
    if (!again.ok || again.value !== opened_for.value) {
      fail("A repeat with the same pair must reach the same id.");
    }

    // The approval opens the approver’s own situation.
    write_a_created_row_into_the_register(executor, {
      created_kind: "situation",
      created_id: "s-approver",
      created_time: "t1",
      team: "",
      unassigned_mark: false,
      opened_for_situation_id: "",
      open: true,
    });
    // The tool call opens one for s-50, and the handoff opens one linked to both.
    // The tool runs twice with the same request id: the second run reaches the
    // same situation id and opens no second situation.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      write_a_created_row_into_the_register(executor, {
        created_kind: "situation",
        created_id: "of:s-50:r-1",
        created_time: "t1",
        team: "",
        unassigned_mark: false,
        opened_for_situation_id: "s-50",
        open: true,
      });
    }
    const opened_for_rows = read_the_created_rows(executor);
    if (
      !opened_for_rows.ok ||
      opened_for_rows.value.filter((row) => row.created_id === "of:s-50:r-1").length !== 1
    ) {
      fail(
        `A second tool run with the same request id opens no second situation; got ${JSON.stringify(opened_for_rows)}.`,
      );
    }
    write_a_created_row_into_the_register(executor, {
      created_kind: "situation",
      created_id: "s-handoff",
      created_time: "t1",
      team: "",
      unassigned_mark: false,
      opened_for_situation_id: "",
      open: true,
    });
    for (const [a, b, reason] of [
      ["s-50", "of:s-50:r-1", "opened for"],
      ["s-50", "s-handoff", "handed on from"],
    ] as const) {
      const made = make_a_link_row(executor, {
        first_situation_id: a,
        second_situation_id: b,
        reason,
        signal: "",
        made_by: "person-meera",
        made_at: "t1",
      });
      if (!made.ok) {
        fail(`The ${reason} link must be written with the save.`);
      }
    }
    if (read_the_link_rows(executor).length !== 2) {
      fail("The links are written with the save, before save-done.");
    }

    let count = count_the_open_problems(executor);
    if (!count.ok || count.value !== 2) {
      fail(
        `The open count counts s-approver and s-handoff, not the opened-for one; got ${JSON.stringify(count)}.`,
      );
    }
    // The register answers it (R20): the object's own route.
    const register_object = new BusinessRegisterStoreDurableObject(
      a_store_object_state_over("bloom:register", executor),
      {} as never,
    );
    const answered = await register_object.fetch(
      new Request("https://register/count_open_problems"),
    );
    const answered_body = (await answered.json()) as { open_problems?: number };
    if (!answered.ok || answered_body.open_problems !== 2) {
      fail(`The register object must answer the open-problem count; got ${JSON.stringify(answered_body)}.`);
    }
    mark_a_created_situation_completed(executor, "s-handoff");
    count = count_the_open_problems(executor);
    if (!count.ok || count.value !== 1) {
      fail("A completed situation is not counted.");
    }
    reopen_a_created_situation(executor, "s-handoff");
    count = count_the_open_problems(executor);
    if (!count.ok || count.value !== 2) {
      fail("A reopened situation is counted again.");
    }
  } finally {
    close();
  }
}

/**
 * EX-R20: a created situation row is open at creation; a completed save writes
 * it false; a reopened save writes it true again. It runs through the product
 * save path with the register’s created-row writer.
 */
export async function assert_a_completed_save_closes_the_created_row_and_a_reopen_opens_it(): Promise<void> {
  const { door: store, close } = open_a_real_situation_store_in_a_temp_file("S-meera-1");
  try {
    const register_rows = new Map<string, { open: boolean; created_time: string }>();
    const write_created_row: WriteCreatedRowIntoRegister = async (row) => {
      const existing = register_rows.get(row.created_id);
      register_rows.set(row.created_id, {
        open: row.open,
        created_time: existing?.created_time ?? row.created_time,
      });
      return { ok: true, already_written: existing !== undefined };
    };
    const options = {
      ...the_register_writers_a_test_save_passes(),
      tip_store: store,
      situation_store: store,
      person_file: create_in_memory_person_file_door(),
      register: create_in_memory_business_register_door(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      register_created_row_writer: write_created_row,
    };
    const first = await accept_situation_write(build_fixture_situation_write_body(), options);
    if (!first.ok || !("version_number" in first)) {
      fail("The first version must save and write the created row open.");
    }
    if (register_rows.get("S-meera-1")?.open !== true) {
      fail("A situation’s created row is open at creation.");
    }
    const completed = await accept_situation_write(
      build_fixture_situation_write_body({
        built_on_version: first.version_number,
        change_kind: "completed",
        partners: { outcome: "resolved" },
        where_the_work_stands_after: "completed",
        idempotency_key: "idem-created-row-completed",
      }),
      options,
    );
    if (!completed.ok || !("version_number" in completed)) {
      fail(`The completed save must succeed; got ${JSON.stringify(completed)}.`);
    }
    if (register_rows.get("S-meera-1")?.open !== false) {
      fail("A completed save must write the created row not open.");
    }
    const reopened = await accept_situation_write(
      build_fixture_situation_write_body({
        built_on_version: completed.version_number,
        written_by: "situation_worker",
        change_kind: "reopened",
        where_the_work_stands_after: "running",
        idempotency_key: "idem-created-row-reopened",
      }),
      options,
    );
    if (!reopened.ok) {
      fail(`The reopened save must succeed; got ${JSON.stringify(reopened)}.`);
    }
    if (register_rows.get("S-meera-1")?.open !== true) {
      fail("A reopened save must write the created row open again.");
    }
  } finally {
    close();
  }
}

/**
 * EX-R61 (link half): a save that makes two link rows commits, and both rows
 * are written to the register before save-done.
 */
export async function assert_a_save_with_two_link_rows_commits_and_writes_both(): Promise<void> {
  const { door: store, close } = open_a_real_situation_store_in_a_temp_file("S-meera-1");
  try {
    const written: string[] = [];
    const saved = await accept_situation_write(
      build_fixture_situation_write_body({
        idempotency_key: "idem-two-links",
        partners: {
          link_rows: [
            { other_situation_id: "s-61", reason: "opened for", signal: "tool" },
            { other_situation_id: "s-62", reason: "handed on from", signal: "handoff" },
          ],
        },
      }),
      {
        ...the_register_writers_a_test_save_passes(),
        tip_store: store,
        situation_store: store,
        person_file: create_in_memory_person_file_door(),
        register: create_in_memory_business_register_door(),
        clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
        register_link_row_writer: async (row) => {
          written.push(`${row.first_situation_id}–${row.second_situation_id}:${row.reason}`);
          return { ok: true, already_written: false };
        },
      },
    );
    if (!saved.ok) {
      fail(`A save with two link rows must commit; got ${JSON.stringify(saved)}.`);
    }
    if (
      written.join("|") !==
      "S-meera-1–s-61:opened for|S-meera-1–s-62:handed on from"
    ) {
      fail(`Both link rows must be written before save-done; got ${written.join("|")}.`);
    }
  } finally {
    close();
  }
}

/**
 * R14 / R3 (closing-version half): a closing version ends the situation’s own
 * open waits in the same transaction, keeping each description, end condition
 * and due time, and naming the ending version.
 */
export async function assert_a_closing_version_ends_the_situations_own_waits(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const first = run_situation_save(
    {
      ...build_fixture_situation_write_body({ idempotency_key: "idem-close-wait-1" }),
      partners: {
        wait_add_set: [
          {
            wait_id: "W1",
            what_it_waits_on: "carrier answer",
            what_ends_it: "carrier reply",
            due_time: "2026-12-19T17:00:00.000Z",
          },
        ],
      },
    } as never,
    { situation_store: store, clock: a_registrar_clock_fixed_at("t1") },
  );
  if (!first.ok) {
    fail("The wait must be saved first.");
  }
  const closed = run_situation_save(
    {
      ...build_fixture_situation_write_body({
        built_on_version: first.version_number,
        change_kind: "completed",
        partners: { outcome: "resolved" },
        where_the_work_stands_after: "completed",
        idempotency_key: "idem-close-wait-2",
      }),
    } as never,
    { situation_store: store, clock: a_registrar_clock_fixed_at("t2") },
  );
  if (!closed.ok) {
    fail(`The closing save must commit; got ${JSON.stringify(closed)}.`);
  }
  const w1 = store.list_wait_rows("S-meera-1").find((row) => row.wait_id === "W1");
  if (w1 === undefined || w1.open_or_ended !== "ended") {
    fail("The closing version ends the situation’s own open wait.");
  }
  if (w1.what_it_waits_on !== "carrier answer" || w1.due_time !== "2026-12-19T17:00:00.000Z") {
    fail("The ended wait keeps its description and due time.");
  }
  if (w1.written_in_version !== closed.version_number) {
    fail("The ended wait names the version that ended it.");
  }
}

// ---------------------------------------------------------------------------
// R4 / R5: person file and unassigned situations
// ---------------------------------------------------------------------------

/**
 * EX-R4: Meera’s person file holds s-50. Memory and knowledge asks for Meera’s
 * situations: the answer comes from Meera’s file and holds only Meera’s, and
 * Kabir’s file is not read.
 */
export async function assert_a_persons_file_answers_only_that_persons_situations(
  read_written_ids: (
    executor: StoreSqlExecutor,
  ) => ReturnType<typeof read_the_situation_ids_written_for_the_person> =
    read_the_situation_ids_written_for_the_person,
): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-62-person-"));
  const database = new DatabaseSync(join(folder, "person.sqlite"));
  try {
    const executor = node_sqlite_executor(database);
    create_the_person_file_store_tables(executor);
    ensure_the_person_file_store_belongs_to(executor, {
      shop: "bloom",
      person_id: "person-meera",
    });
    write_one_situation_version_into_the_person_file(executor, {
      person_id: "person-meera",
      situation_id: "s-50",
      version_number: 3,
      kind_of_last_change: "arrival_needs_work",
      status: "running",
      last_movement_time: "t3",
      numbers: [],
      waits: [],
      questions_asked_of_this_person: [],
      current_understanding: "Meera’s parcel.",
      closed_or_open: "open",
    });
    const held = read_written_ids(executor);
    if (!held.ok || held.value.join(",") !== "s-50") {
      fail(`Meera’s file must answer only her own situations; got ${JSON.stringify(held)}.`);
    }
  } finally {
    database.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * EX-R5 (register half): an unassigned s-60 saves with team “Bloom support”;
 * its created row marks it unassigned with its team, and the register’s read
 * door lists it for the team and for no other team.
 */
export async function assert_an_unassigned_situation_is_listed_for_its_team_only(
  write_created_row: typeof write_a_created_row_into_the_register =
    write_a_created_row_into_the_register,
  read_unassigned: typeof read_the_unassigned_situations_for_a_team =
    read_the_unassigned_situations_for_a_team,
  person_file_with: (real: InMemoryPersonFileDoor) => InMemoryPersonFileDoor = (
    real,
  ) => real,
): Promise<void> {
  const { executor, close } = open_a_real_register();
  try {
    const register: BusinessRegisterDoor = {
      ...create_in_memory_business_register_door(),
      async write_a_created_row(row) {
        write_created_row(executor, row);
        return { ok: true, already_written: false };
      },
    };
    const store = create_in_memory_situation_store_for_save();
    const the_in_memory_person_file = create_in_memory_person_file_door();
    const person_file_writes: {
      situation_id: string;
      version_number: number;
      current_understanding?: string;
    }[] = [];
    const person_file = person_file_with({
      ...the_in_memory_person_file,
      async write_taken_in_situation_version(input) {
        person_file_writes.push({
          situation_id: input.situation_id,
          version_number: input.version_number,
          current_understanding: input.current_understanding,
        });
        return the_in_memory_person_file.write_taken_in_situation_version(input);
      },
    });
    const doors = {
      ...the_register_writers_of(register),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
      person_file,
      register,
    };
    const saved = await accept_situation_write(
      (() => {
        const body = build_fixture_situation_write_body({
          situation_id: "S-60",
          team: "Bloom support",
          caused_by: { kind: "person", person_id: "person-kabir" },
          payload: { current_understanding: "Kabir’s parcel is late." },
          idempotency_key: "idem-unassigned-register",
        });
        delete body.belongs_to_person_id;
        return body;
      })(),
      doors,
    );
    if (!saved.ok || !("version_number" in saved)) {
      fail(
        `The unassigned situation must be saved by the write door, not hand-written: got ${JSON.stringify(saved)}.`,
      );
    }
    if (person_file_writes.some((write) => write.situation_id === "S-60")) {
      fail("The unassigned save must write no person file: nobody holds s-60 yet.");
    }
    if ((await person_file.situation_ids_written_for_person("person-kabir")).length !== 0) {
      fail("Kabir’s file holds nothing before he accepts s-60.");
    }
    const for_its_team = read_unassigned(executor, "Bloom support");
    if (!for_its_team.ok || for_its_team.value.map((row) => row.created_id).join(",") !== "S-60") {
      fail("The read door must list the unassigned situation for its team.");
    }
    const for_another_team = read_unassigned(executor, "Bob support");
    if (!for_another_team.ok || for_another_team.value.length !== 0) {
      fail("The read door must not list it for another team.");
    }
    const row = read_the_created_rows(executor);
    if (
      !row.ok ||
      row.value[0]?.unassigned_mark !== true ||
      row.value[0]?.team !== "Bloom support"
    ) {
      fail("The created row marks it unassigned with its team.");
    }

    const accepted = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id: "S-60",
        built_on_version: saved.version_number,
        belongs_to_person_id: "person-kabir",
        caused_by: { kind: "person", person_id: "person-kabir" },
        idempotency_key: "idem-accept-register",
      }),
      doors,
    );
    if (!accepted.ok || !("version_number" in accepted)) {
      fail(`The accept of s-60 must save for Kabir; got ${JSON.stringify(accepted)}.`);
    }
    if (store.read_belongs_to_person_id("S-60") !== "person-kabir") {
      fail("The accept stores Kabir as s-60’s person; a file copy alone is not the situation’s person.");
    }
    const stored_understanding = store.read_current_understanding("S-60");
    const kabir_writes = person_file_writes.filter((write) => write.situation_id === "S-60");
    if (kabir_writes.length !== 1) {
      fail(
        `The accept writes Kabir’s file copy exactly once; got ${JSON.stringify(kabir_writes)}.`,
      );
    }
    if (
      stored_understanding.length === 0 ||
      kabir_writes[0]!.current_understanding !== stored_understanding
    ) {
      fail(
        `The accept’s copy must carry the situation’s stored current understanding ${JSON.stringify(stored_understanding)}; got ${JSON.stringify(kabir_writes[0]!.current_understanding)}.`,
      );
    }
    if (
      (await person_file.version_held_for_situation("person-kabir", "S-60")) !==
      accepted.version_number
    ) {
      fail("Kabir’s file holds the accept’s version before save-done.");
    }
  } finally {
    close();
  }
}

// ---------------------------------------------------------------------------
// R3: the continues-in close, the pass-on read and the reopen
// ---------------------------------------------------------------------------

/**
 * EX-R3 / EX-R3b: Meera has s-50 and later s-58 for one problem. s-58 closes
 * as “continues in s-50”: its closing version records the outcome and the
 * target, every open wait of s-58 is ended in that version with description,
 * due time and the ending version kept, and one continues-in link row is
 * written. The pass-on read answers s-50; after s-58 reopens it answers s-58,
 * the outcome is empty, and s-58’s waits are its own again. Both histories read.
 */
export async function assert_a_continues_in_close_passes_on_until_the_reopen(
  read_where: typeof where_an_arrival_for_this_situation_should_go =
    where_an_arrival_for_this_situation_should_go,
): Promise<void> {
  const { door: store, close } = open_a_real_situation_store_in_a_temp_file("S-58");
  const { executor: the_register, close: close_the_register } = open_a_real_register();
  // The register door the save holds is the real one: a link row written by
  // the save is read back from it, never from a writer that only records.
  const register: BusinessRegisterDoor = {
    ...create_in_memory_business_register_door(),
    async write_a_link_row(row) {
      const made = make_a_link_row(the_register, row);
      return {
        ok: made.ok,
        already_written: made.ok ? made.already_written : false,
      };
    },
    async write_a_created_row(row) {
      write_a_created_row_into_the_register(the_register, row);
      return { ok: true, already_written: false };
    },
  };
  const doors = {
    ...the_register_writers_of(register),
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    tip_store: store,
    situation_store: store,
    person_file: create_in_memory_person_file_door(),
    register,
  };
  try {
    // s-50 has its own history before anything closes: two versions.
    const s50_first = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id: "S-50",
        idempotency_key: "idem-50-first",
      }),
      doors,
    );
    if (!s50_first.ok || !("version_number" in s50_first)) {
      fail(`s-50’s first version must save; got ${JSON.stringify(s50_first)}.`);
    }
    const s50_second = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id: "S-50",
        built_on_version: s50_first.version_number,
        change_kind: "update_worth_telling",
        idempotency_key: "idem-50-second",
      }),
      doors,
    );
    if (!s50_second.ok) {
      fail(`s-50’s second version must save; got ${JSON.stringify(s50_second)}.`);
    }
    const s50_history_before = JSON.stringify(store.list_version_rows("S-50"));

    const waiting = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id: "S-58",
        idempotency_key: "idem-58-first",
        partners: {
          wait_add_set: [
            {
              wait_id: "W-58",
              what_it_waits_on: "carrier",
              what_ends_it: "reply",
              due_time: "2026-12-19T17:00:00.000Z",
            },
          ],
        },
      }),
      doors,
    );
    if (!waiting.ok || !("version_number" in waiting)) {
      fail("s-58’s first version must save with its wait.");
    }
    const closed = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id: "S-58",
        built_on_version: waiting.version_number,
        change_kind: "completed",
        idempotency_key: "idem-58-close",
        partners: {
          outcome: "continues_in",
          continues_in_situation_id: "S-50",
        },
        where_the_work_stands_after: "completed",
      }),
      doors,
    );
    if (!closed.ok || !("version_number" in closed)) {
      fail(`s-58 must close as continues-in; got ${JSON.stringify(closed)}.`);
    }
    const closing = store.read_version_row("S-58", closed.version_number);
    if (closing?.partners.outcome !== "continues_in" || closing.partners.continues_in_situation_id !== "S-50") {
      fail("The closing version records the outcome and the situation it continues in.");
    }
    const w58 = store.list_wait_rows("S-58").find((row) => row.wait_id === "W-58");
    if (w58?.open_or_ended !== "ended" || w58.written_in_version !== closed.version_number) {
      fail("The closing version ends s-58’s open wait and names itself as the ending version.");
    }
    if (w58.what_it_waits_on !== "carrier") {
      fail("The ended wait keeps its description.");
    }
    if (w58.due_time !== "2026-12-19T17:00:00.000Z") {
      fail(`The ended wait keeps its due time; got ${String(w58.due_time)}.`);
    }
    const continues_in_links = read_the_link_rows(the_register).filter(
      (row) => row.reason === "continues in",
    );
    if (
      continues_in_links.length !== 1 ||
      continues_in_links[0]!.first_situation_id !== "S-58" ||
      continues_in_links[0]!.second_situation_id !== "S-50"
    ) {
      fail(
        `The continues-in link row must read back from the register; got ${JSON.stringify(continues_in_links)}.`,
      );
    }
    if (JSON.stringify(store.list_version_rows("S-50")) !== s50_history_before) {
      fail("s-58’s close leaves s-50’s history unchanged.");
    }
    if (store.list_version_rows("S-50").length < 2 || store.list_version_rows("S-58").length < 2) {
      fail("Both histories read: s-50’s and s-58’s.");
    }

    const readWhere = (situation_id: string) =>
      read_where({
        situation_id,
        versions: store.list_version_rows(situation_id),
      });
    if (readWhere("S-58") !== "S-50") {
      fail("While s-58 is closed as continues-in, an arrival passes on to S-50.");
    }

    const reopened = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id: "S-58",
        built_on_version: closed.version_number,
        written_by: "situation_worker",
        change_kind: "reopened",
        where_the_work_stands_after: "running",
        idempotency_key: "idem-58-reopen",
      }),
      doors,
    );
    if (!reopened.ok || !("version_number" in reopened)) {
      fail(`s-58 must reopen; got ${JSON.stringify(reopened)}.`);
    }
    if (readWhere("S-58") !== "S-58") {
      fail("After the reopen, an arrival stays with S-58.");
    }
    const newest = store.list_version_rows("S-58").at(-1);
    if (newest?.partners.outcome !== undefined) {
      fail("The reopened version clears the outcome.");
    }
    if (store.list_open_wait_rows("S-58").length !== 0) {
      fail("The reopened situation has no open waits of the closed one; its waits are its own again.");
    }
    // Non-vacuous: a wait saved on s-58 after the reopen is s-58’s own, and
    // s-50 holds none of s-58’s waits.
    const wait_after_reopen = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id: "S-58",
        built_on_version: reopened.version_number,
        written_by: "situation_worker",
        change_kind: "waits",
        idempotency_key: "idem-58-own-wait",
        partners: {
          wait_add_set: [
            { wait_id: "W-58-own", what_it_waits_on: "carrier", what_ends_it: "reply" },
          ],
        },
      }),
      doors,
    );
    if (!wait_after_reopen.ok || !("version_number" in wait_after_reopen)) {
      fail(`A wait on s-58 after the reopen must save; got ${JSON.stringify(wait_after_reopen)}.`);
    }
    if (!store.list_open_wait_rows("S-58").some((row) => row.wait_id === "W-58-own")) {
      fail("After the reopen, s-58’s new wait is open under s-58.");
    }
    if (store.list_wait_rows("S-50").length !== 0) {
      fail("s-50 holds none of s-58’s waits.");
    }
    const s58_wait_ids = store.list_wait_rows("S-58").map((row) => row.wait_id).sort();
    if (!s58_wait_ids.includes("W-58") || !s58_wait_ids.includes("W-58-own")) {
      fail(`s-58’s waits are its own: the ended and the new one; got ${s58_wait_ids.join(",")}.`);
    }

    // A later arrival addressed to s-58 stays with s-58.
    const later_arrival = await accept_situation_write(
      build_fixture_situation_write_body({
        situation_id: "S-58",
        built_on_version: wait_after_reopen.version_number,
        change_kind: "arrival_needs_work",
        idempotency_key: "idem-58-later-arrival",
      }),
      doors,
    );
    if (!later_arrival.ok || !("version_number" in later_arrival)) {
      fail(`A later arrival addressed to s-58 must save; got ${JSON.stringify(later_arrival)}.`);
    }
    const later_row = store.read_version_row("S-58", later_arrival.version_number);
    if (later_row === undefined) {
      fail("After the reopen, a later arrival stays with s-58.");
    }
    if (readWhere("S-58") !== "S-58") {
      fail("The later arrival is not passed on: s-58 is itself again.");
    }
    if (JSON.stringify(store.list_version_rows("S-50")) !== s50_history_before) {
      fail("s-50’s history stays unchanged after the reopen and the later arrival.");
    }
  } finally {
    close_the_register();
    close();
  }
}

// ---------------------------------------------------------------------------
// R24–R26: the hearers, and no AI on the save path
// ---------------------------------------------------------------------------

/**
 * EX-R24–EX-R26: an answered-from-holds save wakes memory only, never the
 * situation worker; an update notice reaches Meera’s conversation manager,
 * not Kabir’s; and no merit refuse and no AI runs on the save path.
 */
export async function assert_hearers_follow_the_map_and_no_ai_runs(
  save: typeof accept_situation_write = accept_situation_write,
): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const answered = await save(
    build_fixture_situation_write_body({
      change_kind: "answered_from_holds",
      partners: { what_was_told_mark: "held_answer" },
      idempotency_key: "idem-hearers-answered",
    }) as never,
    {
      ...the_register_writers_of(register),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
      delivery_retry_alarm: alarm,
      hearer_doors: hearers,
      person_file,
      register,
    },
  );
  if (!answered.ok) {
    fail("The answered-from-holds save must succeed.");
  }
  // low_level_spec.md:439: “the write path calls arm_retry_alarm for the
  // current time and returns; it never runs the drain inside the writer’s
  // request”. Fire the alarm before reading the hearer result.
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  if (hearers.invoke_count_for(HEARER_MEMORY_AND_KNOWLEDGE) < 1) {
    fail("Answered-from-holds wakes memory and knowledge.");
  }
  if (hearers.invoke_count_for(HEARER_SITUATION_WORKER) !== 0) {
    fail("Answered-from-holds never wakes the situation worker to reason.");
  }

  // An update notice reaches the person’s conversation manager, not another’s:
  // one registry holds two real per-person doors.
  const the_hearers = create_in_memory_hearer_door_registry();
  const the_alarm = create_in_memory_delivery_retry_alarm_door();
  const one_person_store = create_in_memory_situation_store_for_save();
  // The situation exists first (version 1 is the conversation manager's, R51).
  const first_version = await save(
    build_fixture_situation_write_body({
      belongs_to_person_id: "person-meera",
      idempotency_key: "idem-hearers-first",
    }) as never,
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: one_person_store,
      situation_store: one_person_store,
      delivery_retry_alarm: create_in_memory_delivery_retry_alarm_door(),
      hearer_doors: create_in_memory_hearer_door_registry(),
      person_file: create_in_memory_person_file_door(),
      register: create_in_memory_business_register_door(),
    },
  );
  if (!first_version.ok) {
    fail("The situation must exist before the worker writes.");
  }
  await save(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "facts",
      belongs_to_person_id: "person-meera",
      built_on_version: 1,
      caused_by: { kind: "person", person_id: "person-meera" },
      idempotency_key: "idem-hearers-update",
    }) as never,
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: one_person_store,
      situation_store: one_person_store,
      delivery_retry_alarm: the_alarm,
      hearer_doors: the_hearers,
      person_file: create_in_memory_person_file_door(),
      register: create_in_memory_business_register_door(),
    },
  );
  // The write path arms the alarm and returns (low_level_spec.md:439); fire it
  // before reading what the conversation manager received.
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: one_person_store,
    hearer_doors: the_hearers,
    delivery_retry_alarm: the_alarm,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
  });
  if (the_hearers.conversation_manager_invoke_count_for("person-meera") < 1) {
    fail("The update notice reaches the situation’s person’s conversation manager.");
  }
  if (the_hearers.conversation_manager_invoke_count_for("person-kabir") !== 0) {
    fail("Kabir’s conversation manager receives nothing for Meera’s situation (R26).");
  }
  // The payload is the law’s four fields: the person is not a payload field.
  const to_the_manager =
    the_hearers.conversation_manager_payloads_for("person-meera");
  if (to_the_manager.length === 0) {
    fail("Meera’s conversation manager must receive the notice.");
  }
  for (const notice of to_the_manager) {
    const fields = Object.keys(notice).sort();
    if (
      fields.join(",") !==
      ["hearer", "notice_kind", "situation_id", "version_number"].join(",")
    ) {
      fail(
        `The notice payload is the four fields of the law’s table; got ${JSON.stringify(notice)}.`,
      );
    }
  }

  // No AI and no merit refuse: the save path's sources name no model call.
  assert_the_save_path_names_no_ai_call();
}

/**
 * EX-R26b: the accept version always has exactly one conversation manager row
 * for the person it assigns, whoever wrote it; no conversation manager row is
 * written while the situation has no person at the version being saved; a
 * later version written by the conversation manager gets no such row; and a
 * conversation manager row whose saved version has no person stays
 * undelivered with that failure reason.
 *
 * The faults are handed in as the pending-row build (the real function with
 * one input faulted) or as the per-person door registry.
 */
export async function assert_the_conversation_managers_notices_follow_the_person(
  build: typeof build_and_write_pending_notice_rows = build_and_write_pending_notice_rows,
  make_the_doors: () => HearerDoorRegistry = create_in_memory_hearer_door_registry,
): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const write_for = (overrides: Record<string, unknown>): SituationWriteRequest => {
    const raw = build_fixture_situation_write_body({
      situation_id: "S-60",
      ...overrides,
    });
    if ("belongs_to_person_id" in overrides && overrides.belongs_to_person_id === undefined) {
      delete (raw as Record<string, unknown>).belongs_to_person_id;
    }
    const made = create_situation_write_request(raw);
    if (!("ok" in made) || made.ok !== true || !("write" in made)) {
      fail(`The fixture write must be a valid request; got ${JSON.stringify(made)}.`);
    }
    return (made as { write: SituationWriteRequest }).write;
  };
  const save_and_build = (
    store: ReturnType<typeof create_in_memory_situation_store_for_save>,
    situation_id: string,
    input: {
      write: SituationWriteRequest;
      version_number: number;
      tip_person: string;
      tip_newest: number;
    },
  ): PendingNoticeRow[] => {
    const transaction = store.begin_situation_save_transaction(situation_id);
    transaction.append_version_row(
      create_situation_version_row({
        situation_id,
        version_number: input.version_number,
        built_on_version: input.write.built_on_version,
        shape_version: 3,
        idempotency_key: input.write.idempotency_key,
        written_by: input.write.written_by,
        change_kind: input.write.change_kind,
        belongs_to_person_id: input.write.belongs_to_person_id ?? "",
        caused_by: input.write.caused_by,
        numbers_first_recorded: [],
        why: input.write.why,
        when: "t1",
        where_the_work_stands: "running",
        partners: input.write.partners,
        payload: {},
      }),
    );
    build({
      checked_write: input.write,
      version_number: input.version_number,
      transaction,
      tip_belongs_to_person_id: input.tip_person,
      tip_newest_version: input.tip_newest,
      hearers_for: acting_hearers_for_checked_write,
    });
    transaction.commit();
    return store
      .list_pending_notice_rows(situation_id)
      .filter((row) => row.version_number === input.version_number);
  };

  // Version 1: unassigned, saved by the worker with its team.
  const unassigned = write_for({
    written_by: "situation_worker",
    change_kind: "worker_understanding",
    team: "Bloom support",
    belongs_to_person_id: undefined,
    caused_by: { kind: "person", person_id: "person-kabir" },
  });
  const version_one_rows = save_and_build(store, "S-60", {
    write: unassigned,
    version_number: 1,
    tip_person: "",
    tip_newest: 0,
  });
  const version_one_hearers = version_one_rows.map((row) => row.hearer);
  if (version_one_hearers.includes(HEARER_CONVERSATION_MANAGER)) {
    fail(
      "No conversation manager row is written while the situation has no person at the version being saved.",
    );
  }
  if (!version_one_hearers.includes(HEARER_MEMORY_AND_KNOWLEDGE)) {
    fail("The change’s other hearers keep their rows when the manager row is dropped.");
  }

  // The accept: the tip exists with no person and this version names Kabir;
  // it is written by the conversation manager, whose own row must still exist.
  const accept = write_for({
    written_by: "conversation_manager",
    change_kind: "arrival_needs_work",
    belongs_to_person_id: "person-kabir",
    built_on_version: 1,
    idempotency_key: "idem-accept-kabir",
  });
  const accept_rows = save_and_build(store, "S-60", {
    write: accept,
    version_number: 2,
    tip_person: "",
    tip_newest: 1,
  });
  const accept_manager_rows = accept_rows.filter(
    (row) => row.hearer === HEARER_CONVERSATION_MANAGER,
  );
  if (accept_manager_rows.length !== 1) {
    fail(
      `The accept version always has exactly one conversation manager row, whoever wrote it; got ${JSON.stringify(accept_rows.map((row) => row.hearer))}.`,
    );
  }
  const doors = make_the_doors();
  const delivered = await deliver_one_pending_notice({
    pending_row: accept_manager_rows[0]!,
    hearer_doors: doors,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
    situation_store: store,
  });
  if (!delivered.ok) {
    fail(`The accept’s conversation manager row must be delivered; got ${JSON.stringify(delivered)}.`);
  }
  if (doors.conversation_manager_invoke_count_for("person-kabir") !== 1) {
    fail("Kabir’s conversation manager door gets the accept’s notice.");
  }
  if (doors.conversation_manager_invoke_count_for("person-meera") !== 0) {
    fail("Meera’s conversation manager door gets nothing for Kabir’s accept.");
  }

  // A later version written by the conversation manager gets no such row:
  // the accept exception is for the accept version only.
  const later = write_for({
    written_by: "conversation_manager",
    change_kind: "arrival_needs_work",
    built_on_version: 2,
    idempotency_key: "idem-later-manager",
  });
  const later_rows = save_and_build(store, "S-60", {
    write: later,
    version_number: 3,
    tip_person: "person-kabir",
    tip_newest: 2,
  });
  if (later_rows.some((row) => row.hearer === HEARER_CONVERSATION_MANAGER)) {
    fail("A later version written by the conversation manager writes no conversation manager row.");
  }

  // A second unassigned situation: the worker writes the accept naming Kabir.
  // Its change kind (H6) already names the conversation manager, and the accept
  // names it too: the set makes one row, not two (R85).
  const second_store = create_in_memory_situation_store_for_save();
  const worker_first = write_for({
    situation_id: "S-70",
    written_by: "situation_worker",
    change_kind: "worker_understanding",
    team: "Bloom support",
    belongs_to_person_id: undefined,
    caused_by: { kind: "person", person_id: "person-kabir" },
  });
  save_and_build(second_store, "S-70", {
    write: worker_first,
    version_number: 1,
    tip_person: "",
    tip_newest: 0,
  });
  const worker_accept = write_for({
    situation_id: "S-70",
    written_by: "situation_worker",
    change_kind: "worker_understanding",
    belongs_to_person_id: "person-kabir",
    built_on_version: 1,
    idempotency_key: "idem-worker-accept",
  });
  const worker_accept_rows = save_and_build(second_store, "S-70", {
    write: worker_accept,
    version_number: 2,
    tip_person: "",
    tip_newest: 1,
  });
  const worker_accept_manager_rows = worker_accept_rows.filter(
    (row) => row.hearer === HEARER_CONVERSATION_MANAGER,
  );
  if (worker_accept_manager_rows.length !== 1) {
    fail(
      `The accept written by the worker and H6 make one conversation manager row, not two (R85); got ${JSON.stringify(worker_accept_rows.map((row) => row.hearer))}.`,
    );
  }
  const second_delivered = await deliver_one_pending_notice({
    pending_row: worker_accept_manager_rows[0]!,
    hearer_doors: doors,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
    situation_store: second_store,
  });
  if (!second_delivered.ok) {
    fail(`The second accept’s conversation manager row must be delivered; got ${JSON.stringify(second_delivered)}.`);
  }
  // Both accepts: each delivered exactly one notice to Kabir, and Meera got none.
  if (doors.conversation_manager_invoke_count_for("person-kabir") !== 2) {
    fail(
      `Kabir’s conversation manager door gets exactly one notice for each accept; got ${doors.conversation_manager_invoke_count_for("person-kabir")}.`,
    );
  }
  if (doors.conversation_manager_invoke_count_for("person-meera") !== 0) {
    fail("Meera’s conversation manager door gets nothing for either accept.");
  }

  // A conversation manager row whose saved version has no person stays
  // undelivered with that failure reason, and never reaches a shared door.
  const leftover = store.begin_situation_save_transaction("S-60");
  leftover.insert_pending_notice_row(
    create_pending_notice_row({
      situation_id: "S-60",
      version_number: 1,
      hearer: HEARER_CONVERSATION_MANAGER,
      notice_kind: "worker_understanding",
      delivered: false,
      attempt_count: 0,
    }),
  );
  leftover.commit();
  const no_person_row = store
    .list_pending_notice_rows("S-60")
    .find(
      (row) =>
        row.version_number === 1 &&
        row.hearer === HEARER_CONVERSATION_MANAGER,
    )!;
  const no_person_answer = await deliver_one_pending_notice({
    pending_row: no_person_row,
    hearer_doors: doors,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
    situation_store: store,
  });
  if (
    no_person_answer.ok ||
    no_person_answer.reason !== "the_saved_situation_has_no_person"
  ) {
    fail(
      `A conversation manager row whose saved version has no person stays undelivered with that reason; got ${JSON.stringify(no_person_answer)}.`,
    );
  }
}

/** Every save-path source, one text per file, read from the product folders. */
function read_the_real_save_path_sources(): { where: string; source: string }[] {
  const all: { where: string; source: string }[] = [];
  // The save path is the checks, the save, the freshness, the delivery, and
  // the outer door that chains them: every one is scanned.
  for (const folder of [
    "write_checks",
    "situation_save",
    "save_path_freshness",
    "notice_delivery",
  ]) {
    for (const file of readdirSync(join(COMPONENT_ROOT, folder))) {
      if (!file.endsWith(".ts")) continue;
      all.push({
        where: `${folder}/${file}`,
        source: readFileSync(join(COMPONENT_ROOT, folder, file), "utf8"),
      });
    }
  }
  all.push({
    where: "accept_situation_write.ts",
    source: readFileSync(join(COMPONENT_ROOT, "accept_situation_write.ts"), "utf8"),
  });
  return all;
}

/**
 * EX-R25: a form-valid, author-allowed, base-fresh write is not refused for
 * business merit. The check is a dependency: one that refuses such a write,
 * injected here, must make the row fail, so a merit refuse cannot slip in.
 */
export async function assert_a_valid_write_is_not_refused_for_business_merit(
  check_the_writer: typeof check_writer_allowed = check_writer_allowed,
): Promise<void> {
  const answer = await run_write_checks(build_fixture_situation_write_body(), {
    tip_store: create_in_memory_situation_tip_store(),
    author_from_settings: "conversation_manager",
    check_the_writer,
  });
  if (!answer.ok || answer.outcome !== "ready_for_save") {
    fail(
      `A form-valid, author-allowed, base-fresh write must not be refused for business merit; got ${JSON.stringify(answer)}.`,
    );
  }
}

/** The writer check at HEAD, kept as test code: it refuses a valid write. */
const a_check_that_refuses_a_valid_write_for_business_merit: typeof check_writer_allowed =
  (async () => ({
    ok: false as const,
    outcome: "refused" as const,
    reason_kind: "shape_wrong" as const,
    rule_id: "R25",
    detail: "The write looks not worth doing; a merit judgement refuses it.",
  })) as unknown as typeof check_writer_allowed;

/**
 * R25: no AI on the save path. The rule runs over a list of sources; the real
 * run reads the product folders, and a fault run passes a tree that holds an
 * AI call.
 */
export function assert_the_save_path_names_no_ai_call(
  read_sources: () => { where: string; source: string }[] =
    read_the_real_save_path_sources,
): void {
  for (const { where, source } of read_sources()) {
    if (/call_ai|invoke_model|openai|anthropic|gemini/i.test(source)) {
      fail(`${where} must not call an AI on the save path.`);
    }
  }
}

// ---------------------------------------------------------------------------
// R105: the save’s change record
// ---------------------------------------------------------------------------

/**
 * EX-R105: one save of a version with a wait added, a number and a pending
 * notice; then a second change of state. The answer’s changes_saved holds an
 * entry for every field written in every row (derived from the rows the store
 * holds after the save, with old and new read from the stored values), a new
 * row’s entries carry no old, a changed field carries both, and the same list
 * object reaches run_situation_save’s and accept_situation_write’s answers.
 */
export async function assert_the_save_answer_carries_the_change_record(
  open_store: (situation_id: string) => {
    door: ReturnType<typeof create_the_situation_store_door>;
    close: () => void;
  } = open_a_real_situation_store_in_a_temp_file,
): Promise<void> {
  const { door: store, close } = open_store("S-meera-1");
  try {
    let the_save_record: SavedChangeRecord | undefined;
    const saved = await accept_situation_write(
      build_fixture_situation_write_body({
        idempotency_key: "idem-change-record",
        numbers_first_recorded: [
          { number_kind: "order", number: "8830", source: "business_system" },
        ],
        partners: {
          wait_add_set: [
            { wait_id: "W-record", what_it_waits_on: "carrier", what_ends_it: "reply" },
          ],
        },
      }),
      {
        ...the_register_writers_a_test_save_passes(),
        tip_store: store,
        situation_store: store,
        person_file: create_in_memory_person_file_door(),
        register: create_in_memory_business_register_door(),
        clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
        record_situation_save_record: (record) => {
          the_save_record = record;
        },
      },
    );
    if (!saved.ok || !("changes_saved" in saved)) {
      fail(`The save must answer with its change record; got ${JSON.stringify(saved)}.`);
    }
    const outer_record = (saved as unknown as { changes_saved: SavedChangeEntry[] }).changes_saved;
    if (the_save_record === undefined) {
      fail("The save’s record must be readable from run_situation_save’s answer.");
    }
    if (outer_record !== the_save_record.changes_saved) {
      fail("The same list object must reach run_situation_save’s and accept_situation_write’s answers.");
    }

    const entries = new Map<string, SavedChangeEntry>();
    for (const entry of outer_record) {
      entries.set(`${entry.table}\u0000${entry.row}\u0000${entry.field}`, entry);
    }
    const expect_a_new_row = (
      table: string,
      row_key: string,
      fields: Record<string, unknown>,
    ) => {
      for (const [field, value] of Object.entries(fields)) {
        const entry = entries.get(`${table}\u0000${row_key}\u0000${field}`);
        if (entry === undefined) {
          fail(`The record omits ${table}.${field} of ${row_key}.`);
        }
        if (entry.new === undefined) {
          fail(`A new row’s entry ${table}.${field} must carry new.`);
        }
        if (entry.old !== undefined) {
          fail(`A new row’s entry ${table}.${field} must carry no old; got ${entry.old}.`);
        }
        if (entry.new !== the_value_text_the_workbench_rule_gives(value)) {
          fail(
            `The record’s new value for ${table}.${field} must be ${the_value_text_the_workbench_rule_gives(value)}; got ${entry.new}.`,
          );
        }
      }
    };
    const version = store.read_version_row("S-meera-1", saved.version_number)!;
    expect_a_new_row("version_rows", `S-meera-1:${saved.version_number}`, {
      situation_id: version.situation_id,
      version_number: version.version_number,
      built_on_version: version.built_on_version,
      shape_version: version.shape_version,
      idempotency_key: version.idempotency_key,
      written_by: version.written_by,
      change_kind: version.change_kind,
      belongs_to_person_id: version.belongs_to_person_id,
      caused_by_json: version.caused_by,
      numbers_first_recorded_json: version.numbers_first_recorded,
      why: version.why,
      saved_at: version.when,
      where_the_work_stands: version.where_the_work_stands,
      partners_json: version.partners,
      payload_json: version.payload,
      team: version.team ?? "",
    });
    const wait = store.list_wait_rows("S-meera-1").find((row) => row.wait_id === "W-record")!;
    expect_a_new_row("wait_rows", "W-record", {
      wait_id: wait.wait_id,
      situation_id: wait.situation_id,
      open_or_ended: wait.open_or_ended,
      what_it_waits_on: wait.what_it_waits_on,
      what_ends_it: wait.what_ends_it,
      due_time: wait.due_time ?? "",
      written_in_version: wait.written_in_version,
      ended_in_version: 0,
    });
    const pending = store
      .list_pending_notice_rows("S-meera-1")
      .filter((row) => row.version_number === saved.version_number);
    if (pending.length === 0) {
      fail("The save must leave pending rows to record.");
    }
    for (const row of pending) {
      // The record is the commit's: it says what the transaction wrote.
      // Delivery happens after the commit, so a row it later marks is still
      // recorded as written, undelivered with no tries.
      expect_a_new_row(
        "pending_notice_rows",
        `${row.situation_id}:${row.version_number}:${row.hearer}:${row.notice_kind}`,
        {
          situation_id: row.situation_id,
          version_number: row.version_number,
          hearer: row.hearer,
          notice_kind: row.notice_kind,
          delivered: 0,
          attempt_count: 0,
        },
      );
    }

    // A second version that moves the state to waiting: the situation-state row
    // is a change, and its entry carries both old and new for the moved field.
    const kept_state = [version.where_the_work_stands, version.belongs_to_person_id];
    const moved = await accept_situation_write(
      build_fixture_situation_write_body({
        built_on_version: saved.version_number,
        written_by: "situation_worker",
        change_kind: "plan",
        where_the_work_stands_after: "waiting",
        idempotency_key: "idem-change-record-2",
      }),
      {
        ...the_register_writers_a_test_save_passes(),
        tip_store: store,
        situation_store: store,
        person_file: create_in_memory_person_file_door(),
        register: create_in_memory_business_register_door(),
        clock: a_registrar_clock_fixed_at("2026-12-19T09:01:00.000Z"),
        record_situation_save_record: (record) => {
          the_save_record = record;
        },
      },
    );
    if (!moved.ok) {
      fail("The state-moving version must save.");
    }
    const moved_record = the_save_record!.changes_saved;
    const state_entry = moved_record.find(
      (entry) => entry.table === "situation_state" && entry.field === "where_the_work_stands",
    );
    if (state_entry === undefined) {
      fail("The record must hold the situation-state row’s state change.");
    }
    if (state_entry.old !== the_value_text_the_workbench_rule_gives(kept_state[0])) {
      fail(`The state change’s old value must be the stored ${kept_state[0]}; got ${String(state_entry.old)}.`);
    }
    if (state_entry.new !== the_value_text_the_workbench_rule_gives("waiting")) {
      fail(`The state change’s new value must be waiting; got ${String(state_entry.new)}.`);
    }
  } finally {
    close();
  }
}

/**
 * The test’s own copy of the one text rule (workbench law: a text is
 * JSON-quoted; a number, true, false and null are their own words; a list is
 * [item,item]; a plain object is {key:value}). It is written here from the
 * law, not imported from the product, so a product change cannot move it.
 */
function the_value_text_the_workbench_rule_gives(value: unknown): string {
  if (typeof value === "string") return JSON.stringify(value);
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => the_value_text_the_workbench_rule_gives(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => `${key}:${the_value_text_the_workbench_rule_gives(item)}`)
      .join(",")}}`;
  }
  return String(value);
}

/**
 * The real SQLite store door with one fault: its commit answers an empty
 * change record, as the commit before this piece did (it answered nothing).
 */
function open_a_store_whose_commit_records_nothing(situation_id: string): {
  door: ReturnType<typeof create_the_situation_store_door>;
  close: () => void;
} {
  const folder = mkdtempSync(join(tmpdir(), "registrar-62-no-record-"));
  const database = new DatabaseSync(join(folder, "situation.sqlite"));
  const executor = node_sqlite_executor(database);
  create_the_situation_store_tables(executor);
  ensure_the_situation_store_belongs_to(executor, { shop: "bloom", situation_id });
  const real = create_the_situation_store_door(executor);
  const door: typeof real = {
    ...real,
    begin_situation_save_transaction(id) {
      const transaction = real.begin_situation_save_transaction(id);
      return {
        ...transaction,
        commit() {
          const record = transaction.commit();
          return { changes_saved: record.changes_saved.slice(0, 0) };
        },
      };
    },
  };
  return {
    door,
    close: () => {
      database.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}

// ---------------------------------------------------------------------------
// R69: two situations under one number
// ---------------------------------------------------------------------------

/**
 * EX-R69: two situations record 8830 in the same second; both saves finish;
 * the register lists both under 8830.
 */
export async function assert_two_situations_recording_one_number_both_stay_listed(
  write: typeof write_a_number_row_for_this_situation = write_a_number_row_for_this_situation,
): Promise<void> {
  const { executor, close } = open_a_real_register();
  try {
    for (const situation_id of ["s-50", "s-51"]) {
      write(executor, {
        number_kind: "order",
        number: "8830",
        situation_id,
        source: "business_system",
        raised_by: "person-meera",
        raised_at: "2026-12-19T09:00:00.000Z",
      });
    }
    const listed = read_the_situations_under_a_number(executor, "order", "8830");
    if (!listed.ok || listed.value.join(",") !== "s-50,s-51") {
      fail(`Both situations must stay listed under 8830; got ${JSON.stringify(listed)}.`);
    }
  } finally {
    close();
  }
}

/**
 * The named broken version, as a fault handed into the row itself: the number
 * write passes no source, so the row is stored with an empty source and can
 * never be raised to a better one.
 */
const a_number_write_that_passes_no_source: typeof write_a_number_row_for_this_situation = (
  executor,
  entry,
) => write_a_number_row_for_this_situation(executor, { ...entry, source: "" as never });

// ---------------------------------------------------------------------------
// R14: only the own worker ends its waits
// ---------------------------------------------------------------------------

/**
 * EX-R14: an arrival for Meera is saved once; s-51’s worker tries to end
 * s-50’s wait and is refused; only s-50’s own worker ends it.
 *
 * The store’s open transaction refuses a wait row for another situation, so
 * the other situation’s write cannot end s-50’s wait.
 */
export async function assert_only_the_own_worker_ends_a_situations_wait(
  open_store: () => ReturnType<typeof create_in_memory_situation_store_for_save> = () =>
    create_in_memory_situation_store_for_save(),
): Promise<void> {
  const store = open_store();
  const first = run_situation_save(
    {
      ...build_fixture_situation_write_body({ idempotency_key: "idem-own-wait" }),
      partners: {
        wait_add_set: [
          { wait_id: "W1", what_it_waits_on: "carrier", what_ends_it: "reply" },
        ],
      },
    } as never,
    { situation_store: store, clock: a_registrar_clock_fixed_at("t1") },
  );
  if (!first.ok) {
    fail("The wait must be saved first.");
  }

  let other_refused = false;
  const other = store.begin_situation_save_transaction("s-51");
  try {
    // s-51’s worker tries to end s-50’s wait W1 from its own object.
    other.upsert_wait_row({
      wait_id: "W1",
      situation_id: "S-meera-1",
      open_or_ended: "ended",
      what_it_waits_on: "carrier",
      what_ends_it: "reply",
      written_in_version: 1,
    });
    other.commit();
  } catch {
    other_refused = true;
    other.rollback();
  }
  if (!other_refused) {
    fail("s-51’s worker must not end s-50’s wait.");
  }
  const still_open = store.list_open_wait_rows("S-meera-1").some((row) => row.wait_id === "W1");
  if (!still_open) {
    fail("s-50’s wait must stay open after s-51’s refused write.");
  }

  // The same try through the save path: s-51 cannot cancel a wait it does not hold.
  const other_save = run_situation_save(
    {
      ...build_fixture_situation_write_body({
        situation_id: "s-51",
        written_by: "situation_worker",
        change_kind: "reply_with_wait_cancel",
        idempotency_key: "idem-other-cancel",
      }),
      partners: { wait_cancel_set: ["W1"] },
    } as never,
    { situation_store: store, clock: a_registrar_clock_fixed_at("t2") },
  );
  if (other_save.ok) {
    fail("s-51’s save must not end s-50’s wait W1.");
  }

  const own = run_situation_save(
    {
      ...build_fixture_situation_write_body({
        built_on_version: first.version_number,
        written_by: "situation_worker",
        change_kind: "reply_with_wait_cancel",
        idempotency_key: "idem-own-wait-end",
      }),
      partners: { wait_cancel_set: ["W1"] },
    } as never,
    { situation_store: store, clock: a_registrar_clock_fixed_at("t2") },
  );
  if (!own.ok) {
    fail(`s-50’s own worker must end its wait; got ${JSON.stringify(own)}.`);
  }
  const ended = store.list_wait_rows("S-meera-1").find((row) => row.wait_id === "W1");
  if (ended?.open_or_ended !== "ended") {
    fail("s-50’s own worker ends W1.");
  }

  // The arrival is saved once: the same key replayed appends nothing.
  const arrival_store = create_in_memory_situation_store_for_save();
  const arrival_body = build_fixture_situation_write_body({
    idempotency_key: "idem-one-arrival",
  });
  const arrival = await accept_situation_write(arrival_body, {
    ...the_register_writers_a_test_save_passes(),
    clock: a_registrar_clock_fixed_at("t3"),
    tip_store: arrival_store,
    situation_store: arrival_store,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
  });
  if (!arrival.ok || !("version_number" in arrival)) {
    fail("The arrival must save once.");
  }
  const versions_after_arrival = arrival_store.list_version_rows("S-meera-1").length;
  const replay = await accept_situation_write(arrival_body, {
    ...the_register_writers_a_test_save_passes(),
    clock: a_registrar_clock_fixed_at("t3"),
    tip_store: arrival_store,
    situation_store: arrival_store,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
  });
  if (!replay.ok || !("version_number" in replay) || replay.version_number !== arrival.version_number) {
    fail("The same arrival key must answer its existing version.");
  }
  if (arrival_store.list_version_rows("S-meera-1").length !== versions_after_arrival) {
    fail("The arrival is saved once: a replay appends nothing.");
  }
}

// ---------------------------------------------------------------------------
// R15: the three news paths, and no link carries a change
// ---------------------------------------------------------------------------

/**
 * EX-R15: Meera’s s-50 and Kabir’s s-61. News crosses only by the three paths
 * the law names, and a link carries no change: making a link between them
 * appends no version and wakes nothing.
 */
/**
 * EX-R15: Meera’s s-50 and Kabir’s s-61. News crosses only by the three paths
 * the law names, and a link carries no change.
 *
 *  - one event saved once, then a version in each situation;
 *  - a worker’s send through intake: the sending save’s caused_by is a claim
 *    from another situation naming the sender (the budget door is 6.3’s);
 *  - a person’s situation to its central situation: the write’s opened-for
 *    field with reason central wakes intake (H9), whatever its change kind.
 */
export async function assert_news_crosses_only_by_the_three_paths(
  write_the_link: (
    register: StoreSqlExecutor,
    situation_store: ReturnType<typeof create_in_memory_situation_store_for_save>,
  ) => void = (register) => {
    const made = make_a_link_row(register, {
      first_situation_id: "s-50",
      second_situation_id: "s-61",
      reason: "same order",
      signal: "8830",
      made_by: "person-meera",
      made_at: "t2",
    });
    if (!made.ok) {
      throw new Error("The link must be made in the register.");
    }
  },
  hearers_for: typeof acting_hearers_for_checked_write = acting_hearers_for_checked_write,
): Promise<void> {
  // Path 1: the same event, saved once, then a version in each situation.
  const { executor, close } = open_a_real_register();
  try {
    write_a_created_row_into_the_register(executor, {
      created_kind: "situation",
      created_id: "s-50",
      created_time: "t1",
      team: "",
      unassigned_mark: false,
      opened_for_situation_id: "",
      open: true,
    });
    write_a_created_row_into_the_register(executor, {
      created_kind: "situation",
      created_id: "s-61",
      created_time: "t1",
      team: "",
      unassigned_mark: false,
      opened_for_situation_id: "",
      open: true,
    });
  } finally {
    close();
  }
  const one_event_store = create_in_memory_situation_store_for_save();
  const event = { kind: "outside_system", detail: "carrier event once" } as const;
  for (const situation_id of ["s-50", "s-61"]) {
    const saved = run_situation_save(
      build_fixture_situation_write_body({
        situation_id,
        caused_by: event,
        idempotency_key: `idem-one-event-${situation_id}`,
      }) as never,
      { situation_store: one_event_store, clock: a_registrar_clock_fixed_at("t1") },
    );
    if (!saved.ok) {
      fail(`The one event must make a version in ${situation_id}.`);
    }
  }
  if (
    one_event_store.list_version_rows("s-50").length !== 1 ||
    one_event_store.list_version_rows("s-61").length !== 1
  ) {
    fail("One event saved once makes exactly one version in each situation.");
  }

  // Path 2: a worker’s send through intake. The sending save is a claim from
  // another situation naming the sender; it is not a link.
  const send_store = create_in_memory_situation_store_for_save();
  const sent = run_situation_save(
    build_fixture_situation_write_body({
      situation_id: "s-61",
      caused_by: {
        kind: "claim_from_another_situation",
        situation_id: "s-50",
        detail: "the worker’s send",
      },
      idempotency_key: "idem-worker-send",
    }) as never,
    { situation_store: send_store, clock: a_registrar_clock_fixed_at("t2") },
  );
  if (!sent.ok) {
    fail("The worker’s send must save as a claim from another situation.");
  }
  const sent_row = send_store.read_version_row("s-61", sent.version_number);
  if (sent_row?.caused_by.kind !== "claim_from_another_situation" || sent_row.caused_by.situation_id !== "s-50") {
    fail("The send records the sending situation as what caused it.");
  }

  // Path 3: a person’s situation to its central situation. H9 is decided by
  // the situation’s STORED opened-for reason, not by the change kind.
  const central_write = build_fixture_situation_write_body({
    change_kind: "update_worth_telling",
  }) as never;
  const change_kinds_own_hearers = hearers_for(central_write, undefined);
  const central_hearers = hearers_for(central_write, "central");
  if (central_hearers === null || !central_hearers.includes("intake")) {
    fail("A situation whose stored opened-for reason is central must wake intake (H9).");
  }
  if (
    change_kinds_own_hearers === null ||
    [...central_hearers].sort().join(",") !==
      [...change_kinds_own_hearers, "intake"].sort().join(",")
  ) {
    fail(
      "A central situation’s hearer set must be its change kind’s own set plus intake, never intake in place of it.",
    );
  }

  // No link carries a change: a link appends no version and wakes no part.
  const link_store = create_in_memory_situation_store_for_save();
  const before = run_situation_save(
    build_fixture_situation_write_body({ idempotency_key: "idem-link-news" }) as never,
    { situation_store: link_store, clock: a_registrar_clock_fixed_at("t1") },
  );
  if (!before.ok) {
    fail("The situation must save before the link.");
  }
  const versions_before = link_store.list_version_rows("S-meera-1").length;
  const pending_before = link_store.list_pending_notice_rows("S-meera-1").length;
  const register = open_a_real_register();
  try {
    write_the_link(register.executor, link_store);
  } finally {
    register.close();
  }
  if (link_store.list_version_rows("S-meera-1").length !== versions_before) {
    fail("No link carries a change: it appends no version.");
  }
  if (link_store.list_pending_notice_rows("S-meera-1").length !== pending_before) {
    fail("No link carries a change: it wakes no part.");
  }
  // A link is not a situation write at all: the author table refuses it
  // before any hearer row could be built (R8, R45).
  const link_refused = await accept_situation_write(
    build_fixture_situation_write_body({
      written_by: "memory_link_keeper",
      change_kind: "link",
    }),
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: link_store,
      situation_store: link_store,
      author_from_settings: "memory_link_keeper",
    },
  );
  if (
    link_refused.ok ||
    link_refused.outcome !== "refused" ||
    link_refused.reason_kind !== "author_not_allowed"
  ) {
    fail("A link is not a situation write: it refuses author_not_allowed and wakes no acting part.");
  }
}

/**
 * The real in-memory store with one check removed: its open transaction
 * accepts a wait row for another situation, as a store without the one-line
 * guard would. The rest of the store is the product’s.
 */
function a_store_whose_transaction_accepts_another_situations_wait_row(): ReturnType<
  typeof create_in_memory_situation_store_for_save
> {
  const real = create_in_memory_situation_store_for_save();
  return {
    ...real,
    begin_situation_save_transaction(situation_id: string) {
      const transaction = real.begin_situation_save_transaction(situation_id);
      return {
        ...transaction,
        upsert_wait_row(row) {
          // The fault: the row is written as this transaction’s own.
          transaction.upsert_wait_row({ ...row, situation_id });
        },
      };
    },
  };
}

/** EX-R27’s typecheck half: a save without a clock is a type error (R27). */
export function the_clock_is_required_by_the_type(): void {
  const store = create_in_memory_situation_store_for_save();
  // @ts-expect-error a save without a clock does not compile (R27)
  void run_situation_save(build_fixture_situation_write_body() as never, {
    situation_store: store,
  });
}

/**
 * The append’s type half: a later version cannot be appended without the tip’s
 * state, because a saved situation always has one. Never called; the typecheck
 * step proves it, and no runtime branch exists for the missing state.
 */
export function a_later_version_cannot_append_without_the_tip_state(): void {
  const store = create_in_memory_situation_store_for_save();
  const transaction = store.begin_situation_save_transaction("S-meera-1");
  // @ts-expect-error a later version is given the tip’s state; the type requires it
  void append_version_row({
    checked_write: build_fixture_situation_write_body() as never,
    next_version_number: 2,
    when: "t1",
    transaction,
  });
}

/**
 * R79a’s type half: both register writers are parts the save path must be
 * handed. Never called; the typecheck step proves it, and no runtime branch
 * exists for a writer the types already require.
 */
export function a_save_path_call_cannot_leave_a_register_writer_out(): void {
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const write_the_created_row: WriteCreatedRowIntoRegister = async () => ({
    ok: true,
    already_written: false,
  });
  // @ts-expect-error both register writers are required; this call leaves the link writer out
  void run_save_path_freshness({
    situation_id: "S-meera-1",
    version_number: 1,
    situation_store: store,
    person_file,
    register,
    write_created_row_into_register: write_the_created_row,
  });
}

// ---------------------------------------------------------------------------
// R12: where a number entry’s source is checked
// ---------------------------------------------------------------------------

/**
 * EX-R12c: a number entry with no source, and one with an empty source. The
 * write checks refuse `number_source_missing` with rule R12 (the parts check
 * owns it); the shape check leaves a missing or empty source to the parts
 * check.
 */
export async function assert_a_number_with_no_source_refuses_number_source_missing(
  run_checks: typeof run_write_checks = run_write_checks,
): Promise<void> {
  for (const entry of [
    { number_kind: "order", number: "8830" },
    { number_kind: "order", number: "8830", source: "" },
  ]) {
    const answer = await run_checks(
      build_fixture_situation_write_body({ numbers_first_recorded: [entry] }),
      {
        tip_store: create_in_memory_situation_tip_store(),
        parts_reads: no_waits_and_no_register,
      },
    );
    if (
      answer.ok ||
      answer.outcome !== "refused" ||
      answer.reason_kind !== "number_source_missing" ||
      answer.rule_id !== "R12"
    ) {
      fail(
        `A number entry with ${"source" in entry ? "an empty" : "no"} source must refuse number_source_missing with rule R12; got ${JSON.stringify(answer)}.`,
      );
    }
  }
}

/**
 * EX-R12d: a number entry whose source is “my_guess”. The write checks refuse
 * `shape_wrong` (the shape check owns the source’s type), never
 * `number_source_missing`.
 */
export async function assert_an_unknown_number_source_refuses_shape_wrong(
  run_checks: typeof run_write_checks = run_write_checks,
): Promise<void> {
  for (const source of ["my_guess", 5, null, {}]) {
    const answer = await run_checks(
      build_fixture_situation_write_body({
        numbers_first_recorded: [{ number_kind: "order", number: "8830", source }],
      }),
      {
        tip_store: create_in_memory_situation_tip_store(),
        parts_reads: no_waits_and_no_register,
      },
    );
    if (answer.ok || answer.outcome !== "refused" || answer.reason_kind !== "shape_wrong") {
      fail(
        `A number entry whose source is ${JSON.stringify(source)} must refuse shape_wrong; got ${JSON.stringify(answer)}.`,
      );
    }
  }
}

/** The shape door before the swap: a missing source refuses shape_wrong. */
function shape_with_the_old_source_rule(raw: unknown) {
  const record = raw as Record<string, unknown>;
  const numbers = Array.isArray(record.numbers_first_recorded)
    ? record.numbers_first_recorded
    : [];
  for (const entry of numbers) {
    const source = entry === null || typeof entry !== "object" ? undefined : (entry as Record<string, unknown>).source;
    if (typeof source !== "string" || source.length === 0) {
      return {
        ok: false as const,
        outcome: "refused" as const,
        reason_kind: "shape_wrong" as const,
        rule_id: "R81",
        detail: "numbers_first_recorded.source must name where the number came from; every entry carries its source.",
      };
    }
  }
  return { ok: true as const, write: raw as never };
}

/**
 * The real runner with its shape step faulted to the old rule: a missing
 * source refuses shape_wrong before the parts check can answer R12.
 */
const checks_with_the_old_shape_source_rule: typeof run_write_checks = (
  raw_write,
  options,
) => {
  const shape = shape_with_the_old_source_rule(raw_write);
  if (!shape.ok) {
    return shape as never;
  }
  return run_write_checks({ ...(raw_write as Record<string, unknown>), numbers_first_recorded: [] }, options);
};

/**
 * The real runner with its parts reads faulted to the old source rule: an
 * unknown source refuses number_source_missing.
 */
const checks_with_the_old_parts_source_rule: typeof run_write_checks = (
  raw_write,
  options,
) =>
  run_write_checks(
    {
      ...(raw_write as Record<string, unknown>),
      numbers_first_recorded: (
        (raw_write as Record<string, unknown>).numbers_first_recorded as unknown[]
      ).map((entry) => ({ ...(entry as object), source: "" })),
    },
    options,
  );

/** A reader that answers every situation id: the file "holds" everything. */
const a_file_read_that_answers_every_situation = (
  executor: StoreSqlExecutor,
): ReturnType<typeof read_the_situation_ids_written_for_the_person> => {
  const real = read_the_situation_ids_written_for_the_person(executor);
  if (!real.ok) return real;
  return { ok: true, value: [...real.value, "s-other-person"] };
};

/**
 * The real store door whose tip read answers no finished keys, as an
 * in-memory tip that loses them after a restart would: a retried finished key
 * is then treated as a new write.
 */
function open_a_store_whose_tip_forgets_its_finished_keys(situation_id: string): {
  door: ReturnType<typeof create_the_situation_store_door>;
  close: () => void;
} {
  const folder = mkdtempSync(join(tmpdir(), "registrar-62-forgetful-tip-"));
  const database = new DatabaseSync(join(folder, "situation.sqlite"));
  const executor = node_sqlite_executor(database);
  create_the_situation_store_tables(executor);
  ensure_the_situation_store_belongs_to(executor, { shop: "bloom", situation_id });
  const real = create_the_situation_store_door(executor);
  const door: typeof real = {
    ...real,
    read_tip_snapshot_for_situation(id) {
      const tip = real.read_tip_snapshot_for_situation(id);
      if (!tip.ok) return tip;
      return {
        ok: true,
        tip: { ...tip.tip, idempotency_keys_recent: {} },
      };
    },
  };
  return {
    door,
    close: () => {
      database.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}

/**
 * The raise at HEAD, kept as test code: the register it is given drops who
 * raised the number and when, then the real raise runs.
 */
const a_raise_that_drops_who_raised_the_number_and_when: typeof run_save_path_freshness =
  async (input, options) =>
    run_save_path_freshness(
      {
        ...input,
        register: {
          ...input.register,
          list_this_situation_under_number: (entry) =>
            input.register.list_this_situation_under_number({
              ...entry,
              raised_by: "",
              raised_at: "",
            }),
        },
      },
      options,
    );

/**
 * The raise at HEAD, kept as test code: it adds a pending hearer row to the
 * store it was given, then runs the real raise.
 */
const a_raise_that_adds_a_pending_hearer_row: typeof run_save_path_freshness = async (
  input,
  options,
) => {
  const transaction = input.situation_store.begin_situation_save_transaction(
    input.situation_id,
  );
  transaction.insert_pending_notice_row(
    create_pending_notice_row({
      situation_id: input.situation_id,
      version_number: input.version_number,
      hearer: "situation_worker",
      notice_kind: "plan",
      delivered: false,
      attempt_count: 0,
    }),
  );
  transaction.commit();
  return run_save_path_freshness(input, options);
};

/**
 * The person-file door at HEAD, kept as test code: its copy drops the
 * situation’s current understanding.
 */
const the_copy_without_the_stored_understanding = (
  real: InMemoryPersonFileDoor,
): InMemoryPersonFileDoor => ({
  ...real,
  write_taken_in_situation_version: (input) =>
    real.write_taken_in_situation_version({
      ...input,
      current_understanding: undefined,
    }),
});

/**
 * The real number write with the old bucket rule: the number keeps only the
 * last situation written under it.
 */
const write_a_number_row_for_this_situation_with_the_bucket_rule: typeof write_a_number_row_for_this_situation = (
  executor,
  entry,
) => write_a_number_row_for_this_situation(executor, entry, write_the_number_row_replacing_the_bucket);

/** The named broken version: a link write that also appends a situation version. */
function a_link_write_that_carries_a_change(
  register: StoreSqlExecutor,
  situation_store: ReturnType<typeof create_in_memory_situation_store_for_save>,
): void {
  make_a_link_row(register, {
    first_situation_id: "s-50",
    second_situation_id: "s-61",
    reason: "same order",
    signal: "8830",
    made_by: "person-meera",
    made_at: "t2",
  });
  const transaction = situation_store.begin_situation_save_transaction("S-meera-1");
  transaction.append_version_row(
    create_situation_version_row({
      situation_id: "S-meera-1",
      version_number: 2,
      built_on_version: 1,
      shape_version: 3,
      idempotency_key: "idem-link-carries-a-change",
      written_by: "conversation_manager",
      change_kind: "arrival_needs_work",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
      numbers_first_recorded: [],
      why: "link",
      when: "t2",
      where_the_work_stands: "running",
      partners: {},
      payload: {},
    }),
  );
  transaction.commit();
}


/**
 * EX-R13 through the object's own route: the look at another situation answers
 * typed fields when a number tied to this situation's person is held by both.
 * The looked-at object's settings reader is a parameter, so a fault can pass a
 * reader that refuses (the route at HEAD sent no settings header).
 */
export async function assert_the_look_route_answers_typed_fields_for_a_shared_tied_number(
  read_the_other_settings: (request: Request) => ThePrivateDoorSettingsOutcome =
    read_the_private_door_settings_from_the_request_header,
): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-62-look-"));
  const asking_database = new DatabaseSync(join(folder, "asking.sqlite"));
  const other_database = new DatabaseSync(join(folder, "other.sqlite"));
  const register_database = new DatabaseSync(join(folder, "register.sqlite"));
  try {
    const asking = node_sqlite_executor(asking_database);
    const other = node_sqlite_executor(other_database);
    const register = node_sqlite_executor(register_database);
    create_the_situation_store_tables(asking);
    create_the_situation_store_tables(other);
    create_the_business_register_store_tables(register);
    ensure_the_situation_store_belongs_to(asking, { shop: "bloom", situation_id: "s-50" });
    ensure_the_situation_store_belongs_to(other, { shop: "bloom", situation_id: "s-61" });
    ensure_the_business_register_store_belongs_to(register, { shop: "bloom" });
    const seed = (executor: StoreSqlExecutor, situation_id: string, person_id: string) => {
      const tx = create_the_situation_store_door(executor).begin_situation_save_transaction(situation_id);
      tx.append_version_row(
        create_situation_version_row({
          situation_id,
          version_number: 1,
          built_on_version: 0,
          shape_version: 3,
          idempotency_key: `seed-${situation_id}`,
          written_by: "conversation_manager",
          change_kind: "arrival_needs_work",
          belongs_to_person_id: person_id,
          caused_by: { kind: "person", person_id },
          numbers_first_recorded: [],
          why: "seed",
          when: "t1",
          where_the_work_stands: "running",
          partners: {},
          payload: {},
        }),
      );
      tx.commit();
    };
    seed(asking, "s-50", "person-meera");
    seed(other, "s-61", "person-kabir");
    for (const [situation_id, person_id] of [
      ["s-50", "person-meera"],
      ["s-61", "person-kabir"],
    ] as const) {
      write_a_number_row_for_this_situation(register, {
        number_kind: "order",
        number: "8830",
        situation_id,
        source: "business_system",
        raised_by: person_id,
        raised_at: "t1",
      });
    }
    const register_object = new BusinessRegisterStoreDurableObject(
      a_store_object_state_over("bloom:register", register),
      {} as never,
    );
    const other_object = new SituationStoreDurableObject(
      a_store_object_state_over("bloom:s-61", other),
      {} as never,
      read_the_other_settings,
    );
    const asking_object = new SituationStoreDurableObject(
      a_store_object_state_over("bloom:s-50", asking),
      {
        SITUATION_STORE: a_namespace_returning(other_object),
        BUSINESS_REGISTER_STORE: a_namespace_returning(register_object),
      } as never,
    );
    const headers = new Headers();
    headers.set(
      THE_PRIVATE_DOOR_SETTINGS_HEADER_NAME,
      JSON.stringify({ TEND_SHOP: "bloom", TEND_AUTHOR: "situation_worker" }),
    );
    const answered = await asking_object.fetch(
      new Request(
        "https://registrar/look_at_another_situation?situation_id=s-50&look_at=s-61",
        { headers },
      ),
    );
    if (answered.status !== 200) {
      fail(`The look route must answer typed fields; got HTTP ${answered.status}: ${await answered.text()}.`);
    }
    const body = (await answered.json()) as { typed_fields?: Record<string, unknown> };
    if (body.typed_fields === undefined) {
      fail("The look route must answer typed fields.");
    }
    if ("current_understanding" in body.typed_fields || "payload" in body.typed_fields) {
      fail("The look answer holds no free text, payload or current understanding.");
    }
  } finally {
    asking_database.close();
    other_database.close();
    register_database.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

/** One Durable Object namespace that always returns the given object. */
function a_namespace_returning(object: unknown): never {
  return {
    idFromName: (name: string) => ({ name }),
    get: () => object,
  } as never;
}

/** A settings reader that refuses everything: the old route sent no header. */
function a_settings_reader_that_refuses_everything(
  _request: Request,
): ThePrivateDoorSettingsOutcome {
  return {
    ok: false,
    outcome: "refused",
    reason_kind: "private_door_settings_missing",
    rule_id: "R103",
    detail: "No settings header reached the object.",
  };
}


/**
 * The register door at HEAD, kept as test code: after a failed write it
 * answers as if the row were listed, so the owed row is never retried and
 * never lands.
 */
function a_register_door_that_drops_the_row_after_a_failed_write(): InMemoryBusinessRegisterDoor {
  const real = create_in_memory_business_register_door();
  let dropped = false;
  return {
    ...real,
    async list_this_situation_under_number(entry) {
      if (dropped) {
        return { ok: true, already_listed: true };
      }
      const answer = await real.list_this_situation_under_number(entry);
      if (!answer.ok) {
        dropped = true;
      }
      return answer;
    },
  };
}


// ---------------------------------------------------------------------------
// R44 / R51: a used key is one intent; version 1 is the manager's
// ---------------------------------------------------------------------------

/**
 * EX-R44: key K is saved at version 6 with one content. A write with K and a
 * different content refuses idempotency_key_reused_with_different_content
 * (R44) and appends nothing.
 */
export async function assert_a_used_key_with_different_content_refuses(
  check_the_replay?: typeof check_idempotency_replay,
): Promise<void> {
  const first_body = build_fixture_situation_write_body({
    built_on_version: 6,
    idempotency_key: "K",
  });
  const first_write = create_situation_write_request(first_body);
  if (!first_write.ok) {
    fail("The fixture must be a valid write.");
  }
  const content_it_was_saved_with = the_content_of_a_write({
    ...first_write.write,
    belongs_to_person_id: first_write.write.belongs_to_person_id ?? "",
  });
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 6,
        where_the_work_stands: "running",
        idempotency_keys_recent: { K: 6 },
        content_of_recent_keys: { K: content_it_was_saved_with },
      },
    },
  });
  const different_content = build_fixture_situation_write_body({
    built_on_version: 6,
    idempotency_key: "K",
    payload: { arrival_reference: "a different arrival" },
  });
  const answer = await run_write_checks(different_content, {
    tip_store,
    ...(check_the_replay === undefined ? {} : { check_the_replay }),
  });
  const refused_r44 =
    answer.ok === false &&
    "reason_kind" in answer &&
    answer.reason_kind === "idempotency_key_reused_with_different_content" &&
    "rule_id" in answer &&
    answer.rule_id === "R44";
  if (!refused_r44) {
    fail(
      `A used key with a different content must refuse idempotency_key_reused_with_different_content with R44; got ${JSON.stringify(answer)}.`,
    );
  }
  if (tip_store.read_tip_snapshot_for_situation("S-meera-1").ok === false) {
    fail("The tip must stay readable.");
  }
}

/**
 * EX-R51: only the conversation manager writes version 1; a new situation
 * starts running. The state half of version 1 belongs to the state check and
 * carries R47; the author half belongs to the writer check and carries R51.
 */
export async function assert_only_the_manager_writes_version_1(
  check_the_writer?: typeof check_writer_allowed,
  check_the_state?: typeof check_state_move_allowed,
): Promise<void> {
  const options = (
    author: "conversation_manager" | "situation_worker",
    tip = create_in_memory_situation_tip_store(),
  ) => ({
    tip_store: tip,
    author_from_settings: author,
    ...(check_the_writer === undefined ? {} : { check_the_writer }),
    ...(check_the_state === undefined ? {} : { check_the_state }),
  });
  const manager = await run_write_checks(
    build_fixture_situation_write_body({
      where_the_work_stands_after: "running",
      idempotency_key: "idem-first-manager",
    }),
    options("conversation_manager"),
  );
  if (!manager.ok || manager.outcome !== "ready_for_save") {
    fail(`The conversation manager writes version 1 running; got ${JSON.stringify(manager)}.`);
  }
  const worker = await run_write_checks(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "plan",
      idempotency_key: "idem-first-worker",
    }),
    options("situation_worker"),
  );
  if (
    worker.ok ||
    worker.outcome !== "refused" ||
    worker.reason_kind !== "author_not_allowed" ||
    worker.rule_id !== "R51"
  ) {
    fail(`Only the conversation manager writes version 1; got ${JSON.stringify(worker)}.`);
  }
  // Version 1 proposing waiting, blocked or completed refuses (R47).
  for (const state of ["waiting", "blocked", "completed"] as const) {
    const wrong_state = await run_write_checks(
      build_fixture_situation_write_body({
        where_the_work_stands_after: state,
        idempotency_key: `idem-first-${state}`,
      }),
      options("conversation_manager"),
    );
    if (
      wrong_state.ok ||
      wrong_state.outcome !== "refused" ||
      wrong_state.reason_kind !== "state_move_not_allowed" ||
      wrong_state.rule_id !== "R47"
    ) {
      fail(`Version 1 proposing ${state} must refuse state_move_not_allowed with R47; got ${JSON.stringify(wrong_state)}.`);
    }
  }
  // Version 1 proposing no state is saved running (the one default, R51), on
  // the real store that keeps the saved rows.
  const { door: store, close } = open_a_real_situation_store_in_a_temp_file("S-meera-1");
  try {
    const no_state = await accept_situation_write(build_fixture_situation_write_body(), {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    });
    if (!no_state.ok) {
      fail("Version 1 proposing no state must save.");
    }
    const tip = store.read_tip_snapshot_for_situation("S-meera-1");
    if (!tip.ok || tip.tip.where_the_work_stands !== "running") {
      fail("Version 1 proposing no state is saved running.");
    }
    const saved_row = store.read_version_row("S-meera-1", 1);
    if (saved_row === undefined || saved_row.where_the_work_stands !== "running") {
      fail("The saved version 1 row records running.");
    }
  } finally {
    close();
  }
  // On a later version the conversation manager proposing running refuses,
  // through the whole check pipeline (the state table decides it).
  const later_tip = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 1,
        where_the_work_stands: "running",
        belongs_to_person_id: "person-meera",
        idempotency_keys_recent: {},
      },
    },
  });
  const later = await run_write_checks(
    build_fixture_situation_write_body({
      built_on_version: 1,
      where_the_work_stands_after: "running",
      idempotency_key: "idem-later-running",
    }),
    options("conversation_manager", later_tip),
  );
  if (
    later.ok ||
    later.outcome !== "refused" ||
    later.reason_kind !== "state_move_not_allowed" ||
    later.rule_id !== "R47"
  ) {
    fail(`A later version proposed running by the manager must refuse state_move_not_allowed with R47; got ${JSON.stringify(later)}.`);
  }
}

// ---------------------------------------------------------------------------
// R79: the save path marks only a row whose own write landed
// ---------------------------------------------------------------------------

/**
 * EX-R79a: an owed row whose own write lands is marked only after that write
 * answered that it landed; a row whose write does not land is never marked and
 * the save is not done.
 *
 * The rows are the real pending register rows of a committed save. The store
 * records every mark and each writer records its own answer, so the order is
 * read from what ran, never from a comment. A writer that is missing is a type
 * case, not a runtime one: both writers are required in the save path’s input
 * (the typecheck row holds that half).
 */
export async function assert_an_owed_register_row_is_marked_only_after_its_own_write_landed(): Promise<void> {
  const { door: store, close } = open_a_real_situation_store_in_a_temp_file("S-meera-1");
  try {
    const clock = a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z");
    const commit_a_version_with_its_pending_rows = async (
      overrides: Record<string, unknown>,
    ): Promise<number> => {
      const checks = await run_write_checks(
        build_fixture_situation_write_body(overrides),
        { tip_store: store },
      );
      if (!checks.ok || checks.outcome !== "ready_for_save") {
        fail(`The write must pass its checks before the save; got ${JSON.stringify(checks)}.`);
      }
      const committed = run_situation_save(checks.write, {
        situation_store: store,
        clock,
      });
      if (!committed.ok) {
        fail(`The version must commit before the mark path; got ${JSON.stringify(committed)}.`);
      }
      return committed.version_number;
    };

    const order: string[] = [];
    const store_recording_marks: typeof store = {
      ...store,
      mark_pending_notice_delivered(input) {
        order.push(`marked:${input.notice_kind}`);
        return store.mark_pending_notice_delivered(input);
      },
    };
    const created_row_writer_that_lands = async (row: {
      created_id: string;
    }): Promise<{ ok: true; already_written: boolean }> => {
      order.push(`wrote:register_created_row:${row.created_id}`);
      return { ok: true, already_written: false };
    };
    const link_writer_that_lands = async (): Promise<{
      ok: true;
      already_written: boolean;
    }> => {
      order.push("wrote:register_link_row");
      return { ok: true, already_written: false };
    };

    // The landed row: its own write answered ok, and only then was it marked.
    const first = await commit_a_version_with_its_pending_rows({
      idempotency_key: "idem-mark-after-write",
    });
    order.length = 0;
    const landed = await run_save_path_freshness({
      situation_id: "S-meera-1",
      version_number: first,
      situation_store: store_recording_marks,
      person_file: create_in_memory_person_file_door(),
      register: create_in_memory_business_register_door(),
      write_created_row_into_register: created_row_writer_that_lands,
      write_link_rows_into_register: link_writer_that_lands,
    });
    if (!landed.ok || !landed.save_done) {
      fail(`A row whose write lands must let the save be done; got ${JSON.stringify(landed)}.`);
    }
    const wrote_at = order.findIndex((entry) => entry.startsWith("wrote:register_created_row"));
    const marked_at = order.findIndex((entry) => entry === "marked:register_created_row");
    if (wrote_at < 0) {
      fail("The created row’s own write must be asked before it can be marked.");
    }
    if (marked_at < 0) {
      fail("A register row whose own write landed must be marked.");
    }
    if (marked_at < wrote_at) {
      fail("A register row must be marked only after its own write answered that it landed.");
    }

    // The failed write: the row stays unmarked and the save is not done.
    const second = await commit_a_version_with_its_pending_rows({
      built_on_version: first,
      written_by: "situation_worker",
      change_kind: "plan",
      idempotency_key: "idem-mark-failed-write",
    });
    order.length = 0;
    const failed = await run_save_path_freshness({
      situation_id: "S-meera-1",
      version_number: second,
      situation_store: store_recording_marks,
      person_file: create_in_memory_person_file_door(),
      register: create_in_memory_business_register_door(),
      write_created_row_into_register: async () => ({
        ok: false,
        reason: "register_write_failed",
      }),
      write_link_rows_into_register: link_writer_that_lands,
    });
    if (failed.ok || failed.save_done !== false) {
      fail("A register row whose write did not land must leave the save not done.");
    }
    if (order.includes("marked:register_created_row")) {
      fail("A register row whose own write did not land must never be marked.");
    }
    const still_owed = store
      .list_pending_notice_rows("S-meera-1")
      .some(
        (row) =>
          row.version_number === second &&
          row.hearer === "register" &&
          !row.delivered,
      );
    if (!still_owed) {
      fail("A failed write leaves its register row owed for the retry.");
    }
  } finally {
    close();
  }
}

// ---------------------------------------------------------------------------
// The registry: each row of this group with the fault that proves it
// ---------------------------------------------------------------------------

import {
  assert_an_old_person_file_notice_kind_still_delivers,
  the_delivery_accepting_only_todays_person_file_kind,
} from "./assert_notice_delivery_piece_4_exact_rows";

export type SaveAsOneFlowFaultRun = FaultRun;

export type SaveAsOneFlowRowWithItsFault = RowWithItsFault;

/**
 * The real runner with its shape step replaced by the shape door at HEAD,
 * which has no team rules: the write then reaches the later checks instead of
 * being refused for its missing team or its later team field.
 */
/**
 * The real runner with its shape step faulted: it runs on the body the shape
 * door accepted before the team rules (R5), a person added to a first version
 * and a later version's team stripped. Every other check is the product's.
 */
const checks_with_the_shape_door_at_HEAD: typeof run_write_checks = (
  raw_write,
  options,
) => {
  const raw = { ...(raw_write as Record<string, unknown>) };
  if (raw.built_on_version === 0 && raw.belongs_to_person_id === undefined && raw.team === undefined) {
    raw.belongs_to_person_id = "person-meera";
  }
  if (raw.built_on_version !== 0) {
    delete raw.team;
  }
  return run_write_checks(raw, {
    ...options,
    parts_reads: no_waits_and_no_register,
  });
};

/** The real accept with a person check blinded: the tip read says it has no person. */
async function accept_with_a_person_check_that_always_passes(
  raw_write: unknown,
  options: Parameters<typeof accept_situation_write>[1],
) {
  const store = options.situation_store!;
  const real_tip_read = store.read_tip_snapshot_for_situation.bind(store);
  const blind_store = Object.create(store) as typeof store;
  blind_store.read_tip_snapshot_for_situation = (situation_id: string) => {
    const tip = real_tip_read(situation_id);
    if (!tip.ok) return tip;
    const blind = { ...tip.tip };
    delete blind.belongs_to_person_id;
    return { ok: true, tip: blind };
  };
  return accept_situation_write(raw_write, {
    ...the_register_writers_a_test_save_passes(),
    ...options,
    tip_store: blind_store,
    situation_store: blind_store,
  });
}

/** The real checks with a register listing that answers yes for everything. */
const checks_that_think_every_situation_is_registered: typeof run_write_checks = (
  raw_write,
  options,
) =>
  run_write_checks(raw_write, {
    ...options,
    parts_reads: {
      situation_is_listed_in_the_register: () => true,
      open_wait_ids_for_this_situation: () => [],
    },
  });

/** The parts reads with the old loose request-id rule: any non-empty id passes. */
const reads_with_the_old_loose_request_id_rule: CheckPartsSavedTogetherReads = {
  situation_is_listed_in_the_register: () => true,
  open_wait_ids_for_this_situation: () => [],
  opened_for_request_id_matches_its_shape: (request_id) => request_id.length > 0,
};

export const SAVE_AS_ONE_FLOW_ROWS_WITH_THEIR_FAULTS: SaveAsOneFlowRowWithItsFault[] = [
  {
    row_id: "EX-R5",
    row_story: "the team rules: a first version needs a team or a person; a later version carries no team",
    run_on_the_real_product: () =>
      assert_a_first_version_with_neither_team_nor_person_refuses_and_a_later_team_refuses(
        run_write_checks,
      ),
    fault_runs: [
      {
        fault_story:
          "a shape check with no team rules: a first version with neither a team nor a person is accepted, and a later version carrying a team is accepted",
        expected_fail_words: [
          "A first version with neither a team nor a person must refuse shape_wrong",
        ],
        run_with_the_fault_injected: () =>
          assert_a_first_version_with_neither_team_nor_person_refuses_and_a_later_team_refuses(
            checks_with_the_shape_door_at_HEAD,
          ),
      },
    ],
  },
  {
    row_id: "EX-R34",
    row_story: "the body author must be the private door settings’ author",
    run_on_the_real_product: () =>
      assert_a_body_author_that_differs_from_the_settings_author_refuses(
        accept_situation_write,
      ),
    fault_runs: [
      {
        fault_story:
          "the real accept with the settings author dropped, so the writer check trusts the body’s claimed author",
        expected_fail_words: [
          "A body author that differs from the private door settings must refuse author_not_allowed",
        ],
        run_with_the_fault_injected: () =>
          assert_a_body_author_that_differs_from_the_settings_author_refuses(
            ((raw, options) =>
              accept_situation_write(raw, {
                ...the_register_writers_a_test_save_passes(),
                ...options,
                author_from_settings: undefined,
              })) as typeof accept_situation_write,
          ),
      },
    ],
  },
  {
    row_id: "EX-R2, EX-R52",
    row_story: "a later version naming another person refuses; an accept sets the person",
    run_on_the_real_product: () =>
      assert_a_later_version_naming_another_person_refuses_and_an_accept_sets_the_person(
        accept_situation_write,
      ),
    fault_runs: [
      {
        fault_story:
          "the real accept with a person check that always passes (the tip read says it has no person), so Kabir’s claim on Meera’s s-50 is saved",
        expected_fail_words: [
          "A later version that omits the person must record Meera",
        ],
        run_with_the_fault_injected: () =>
          assert_a_later_version_naming_another_person_refuses_and_an_accept_sets_the_person(
            accept_with_a_person_check_that_always_passes as unknown as typeof accept_situation_write,
          ),
      },
    ],
  },
  {
    row_id: "EX-R46b",
    row_story: "an opened-for write refuses an unknown asking situation and naming itself",
    run_on_the_real_product: () =>
      assert_an_opened_for_write_refuses_an_unknown_asking_situation_and_names_itself(
        run_write_checks,
      ),
    fault_runs: [
      {
        fault_story:
          "the real checks with a register listing that answers yes for everything, so an unknown asking situation is accepted",
        expected_fail_words: [
          "An opened-for write whose asking situation is not in the register must refuse opened_for_situation_unknown",
        ],
        run_with_the_fault_injected: () =>
          assert_an_opened_for_write_refuses_an_unknown_asking_situation_and_names_itself(
            checks_that_think_every_situation_is_registered,
          ),
      },
    ],
  },
  {
    row_id: "EX-R46c",
    row_story:
      "an opened-for write with no reason refuses R46, and one with an unknown reason refuses R9",
    run_on_the_real_product: () =>
      assert_an_opened_for_write_without_a_reason_refuses_and_an_unknown_reason_refuses(),
    fault_runs: [
      {
        fault_story:
          "the reason is not required, so the write with no reason is accepted",
        expected_fail_words: [
          "An opened-for write with no reason must refuse parts_missing",
        ],
        run_with_the_fault_injected: () =>
          assert_an_opened_for_write_without_a_reason_refuses_and_an_unknown_reason_refuses(
            (reads) => ({
              ...reads,
              check_the_opened_for_reason: (reason) =>
                reason === undefined
                  ? null
                  : check_the_opened_for_reason(reason),
            }),
          ),
      },
      {
        fault_story:
          "any reason is accepted, so the write with reason “friend of a friend” is accepted",
        expected_fail_words: [
          "An opened-for write with an unknown reason must refuse link_reason_unknown",
        ],
        run_with_the_fault_injected: () =>
          assert_an_opened_for_write_without_a_reason_refuses_and_an_unknown_reason_refuses(
            (reads) => ({
              ...reads,
              check_the_opened_for_reason: (reason) =>
                reason === undefined
                  ? check_the_opened_for_reason(reason)
                  : null,
            }),
          ),
      },
      {
        fault_story:
          "no opened-for check exists in write_checks, so an opened-for write with no reason is accepted",
        expected_fail_words: [
          "An opened-for write with no reason must refuse parts_missing",
        ],
        run_with_the_fault_injected: () =>
          assert_an_opened_for_write_without_a_reason_refuses_and_an_unknown_reason_refuses(
            (reads) => ({
              ...reads,
              check_the_opened_for: () => null,
            }),
          ),
      },
    ],
  },
  {
    row_id: "EX-R46d",
    row_story:
      "a repeated opened-for saves and leaves the stored one; another opened-for refuses",
    run_on_the_real_product: () =>
      assert_a_repeated_opened_for_saves_and_another_refuses(),
    fault_runs: [
      {
        fault_story:
          "a repeated opened-for is refused as a change, so the later write repeating it does not save",
        expected_fail_words: [
          "A later write repeating the same opened-for is not a change and must save",
        ],
        run_with_the_fault_injected: () =>
          assert_a_repeated_opened_for_saves_and_another_refuses((reads) => ({
            ...reads,
            opened_for_matches_the_stored_one: () => false,
          })),
      },
      {
        fault_story:
          "the comparison is skipped, so a later write carrying another opened-for saves",
        expected_fail_words: [
          "A later write carrying another opened-for must refuse opened_for_mismatch",
        ],
        run_with_the_fault_injected: () =>
          assert_a_repeated_opened_for_saves_and_another_refuses((reads) => ({
            ...reads,
            opened_for_matches_the_stored_one: () => true,
          })),
      },
    ],
  },
  {
    row_id: "EX-R19",
    row_story: "an opened-for request id of another shape refuses id_shape_wrong",
    run_on_the_real_product: () =>
      assert_an_opened_for_request_id_of_another_shape_refuses_id_shape_wrong(
        run_write_checks,
      ),
    fault_runs: [
      {
        fault_story:
          "the real checks with the old loose request-id rule (any non-empty id passes), so a request id of another shape is accepted",
        expected_fail_words: [
          "An opened-for request id of another shape must refuse id_shape_wrong",
        ],
        run_with_the_fault_injected: () =>
          assert_an_opened_for_request_id_of_another_shape_refuses_id_shape_wrong(
            run_write_checks,
            reads_with_the_old_loose_request_id_rule,
          ),
      },
    ],
  },
  {
    row_id: "EX-R27",
    row_story: "a caller’s own time is never the saved time; Tend’s clock stamps it",
    run_on_the_real_product: () =>
      assert_a_caller_time_is_never_the_saved_time(
        accept_situation_write,
        a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      ),
    fault_runs: [
      {
        fault_story:
          "the real accept handed a clock that reads the caller’s own time, so the caller sets the saved time",
        expected_fail_words: [
          "The caller’s own time must never be the saved time",
        ],
        run_with_the_fault_injected: () =>
          assert_a_caller_time_is_never_the_saved_time(
            accept_situation_write,
            { now: () => "a-caller-time" },
          ),
      },
    ],
  },
  {
    row_id: "EX-R50",
    row_story: "wait refusals: unknown cancel, reused id, malformed wait, nothing saved",
    run_on_the_real_product: () => assert_wait_refusals_refuse_and_save_nothing(run_write_checks),
    fault_runs: [
      {
        fault_story:
          "the real checks with no open-wait read: an unknown cancel and a reused id pass the parts check",
        expected_fail_words: [
          "must refuse wait_id_reused",
        ],
        run_with_the_fault_injected: () =>
          assert_wait_refusals_refuse_and_save_nothing(
            ((raw, options) =>
              run_write_checks(raw, {
                ...options,
                parts_reads: {
                  ...no_waits_and_no_register,
                  situation_is_listed_in_the_register: () => true,
                },
              })) as typeof run_write_checks,
          ),
      },
    ],
  },
  {
    row_id: "EX-R56",
    row_story:
      "a cancelled wait keeps its description and due time and names the ending version",
    run_on_the_real_product: () =>
      assert_a_cancelled_wait_keeps_its_description_and_due_time(),
    fault_runs: [
      {
        fault_story:
          "the wait writer at HEAD: a cancel overwrites the description and drops the due time",
        expected_fail_words: [
          "W1 must keep its description and end condition after the cancel",
        ],
        run_with_the_fault_injected: () =>
          assert_a_cancelled_wait_keeps_its_description_and_due_time(
            ((write, options) =>
              run_situation_save(write, {
                ...options,
                write_the_waits: write_wait_rows_at_HEAD,
              })) as typeof run_situation_save,
          ),
      },
    ],
  },
  {
    row_id: "EX-R57",
    row_story: "the wait the tool declared is saved with its version",
    run_on_the_real_product: () =>
      assert_the_wait_the_tool_declared_is_saved_with_its_version(),
    fault_runs: [
      {
        fault_story:
          "the wait writer at HEAD reads only the wait add set, so the declared wait is dropped",
        expected_fail_words: [
          "The wait the tool declared must be a wait row in the same version",
        ],
        run_with_the_fault_injected: () =>
          assert_the_wait_the_tool_declared_is_saved_with_its_version(
            ((write, options) =>
              run_situation_save(write, {
                ...options,
                write_the_waits: write_wait_rows_at_HEAD,
              })) as typeof run_situation_save,
          ),
      },
    ],
  },
  {
    row_id: "EX-R8",
    row_story: "a link written by the register door adds no version and wakes nobody",
    run_on_the_real_product: () =>
      assert_a_link_written_by_the_register_door_adds_no_version_and_wakes_nobody(),
    fault_runs: [
      {
        fault_story:
          "the register door’s link write re-implemented as a situation save: it appends a version instead of writing one register row",
        expected_fail_words: [
          "A link must add no version to either situation",
        ],
        run_with_the_fault_injected: () =>
          assert_a_link_written_by_the_register_door_adds_no_version_and_wakes_nobody(
            a_link_write_that_also_appends_a_version,
          ),
      },
    ],
  },
  {
    row_id: "EX-R9, EX-R10",
    row_story: "removing one link reason marks it and keeps the other",
    run_on_the_real_product: () =>
      assert_removing_one_link_reason_marks_it_and_keeps_the_other(),
    fault_runs: [
      {
        fault_story:
          "a removal that deletes the row instead of marking it (the old rule, kept as test code)",
        expected_fail_words: [
          "Removal is a marked row, never a delete",
        ],
        run_with_the_fault_injected: () =>
          assert_removing_one_link_reason_marks_it_and_keeps_the_other(
            (executor, row) =>
              remove_a_link_row(executor, row, delete_the_link_row_instead),
          ),
      },    ],
  },
  {
    row_id: "EX-R11",
    row_story: "marking a number row wrong keeps it, and a lookup reports it marked",
    run_on_the_real_product: () =>
      assert_marking_a_number_row_wrong_keeps_it_and_a_lookup_reports_it(),
    fault_runs: [
      {
        fault_story: "a mark that deletes the row, so a lookup no longer reports it",
        expected_fail_words: [
          "The marked row must stay in the register",
        ],
        run_with_the_fault_injected: () =>
          assert_marking_a_number_row_wrong_keeps_it_and_a_lookup_reports_it(
            (executor, row) =>
              mark_the_number_row_wrong(executor, row, delete_the_number_row_instead),
          ),
      },
    ],
  },
  {
    row_id: "EX-R12, EX-R12b",
    row_story: "a typed number lists without linking, and a better source raises the row",
    run_on_the_real_product: () =>
      assert_a_typed_number_lists_without_linking_and_a_better_source_raises_the_row(),
    fault_runs: [
      {
        fault_story:
          "a number write that passes no source, so the row cannot be raised later",
        expected_fail_words: [
          "A better source must raise the row’s source",
        ],
        run_with_the_fault_injected: () =>
          assert_a_typed_number_lists_without_linking_and_a_better_source_raises_the_row(
            a_number_write_that_passes_no_source,
          ),
      },
      {
        fault_story:
          "the raise adds a pending hearer row to the store before it runs the real raise",
        expected_fail_words: [
          "The raise must add no pending hearer row",
        ],
        run_with_the_fault_injected: () =>
          assert_a_typed_number_lists_without_linking_and_a_better_source_raises_the_row(
            undefined,
            a_raise_that_adds_a_pending_hearer_row,
          ),
      },
      {
        fault_story:
          "the register the raise is given drops who raised the number and when",
        expected_fail_words: [
          "The raise records who raised it and when",
        ],
        run_with_the_fault_injected: () =>
          assert_a_typed_number_lists_without_linking_and_a_better_source_raises_the_row(
            undefined,
            a_raise_that_drops_who_raised_the_number_and_when,
          ),
      },
    ],
  },
  {
    row_id: "EX-R13",
    row_story: "the look rule allows only a shared person, a shared tied number or an opened-for pair",
    run_on_the_real_product: () =>
      assert_the_look_rule_allows_only_its_three_conditions(),
    fault_runs: [
      {
        fault_story: "a look rule that allows only a shared person (the table at HEAD)",
        expected_fail_words: [
          "The look must be allowed when a number is tied to this person and both hold it",
        ],
        run_with_the_fault_injected: () =>
          assert_the_look_rule_allows_only_its_three_conditions(
            look_is_allowed_by_the_table_at_HEAD,
          ),
      },
    ],
  },
  {
    row_id: "EX-R18, EX-R19",
    row_story: "an approval and a handoff open their own situation; the open count skips opened-for ones",
    run_on_the_real_product: () =>
      assert_approval_and_handoff_open_their_own_situation_and_the_open_count_skips_opened_for(),
    fault_runs: [
      {
        fault_story:
          "an opened-for id made from the request id alone (two asking situations collide)",
        expected_fail_words: [
          "The opened-for id must be of:<asking situation>:<request id>",
        ],
        run_with_the_fault_injected: () =>
          assert_approval_and_handoff_open_their_own_situation_and_the_open_count_skips_opened_for(
            count_open_problems,
            ((asking) =>
              make_the_opened_for_situation_id(
                asking,
                compose_the_opened_for_id_at_HEAD,
              )) as typeof make_the_opened_for_situation_id,
          ),
      },
    ],
  },
  {
    row_id: "EX-R69",
    row_story: "two situations recording one number in the same second both stay listed",
    run_on_the_real_product: () =>
      assert_two_situations_recording_one_number_both_stay_listed(),
    fault_runs: [
      {
        fault_story:
          "a register bucket that keeps only the last situation written under a number (the old rule, kept as test code)",
        expected_fail_words: [
          "Both situations must stay listed under 8830",
        ],
        run_with_the_fault_injected: () =>
          assert_two_situations_recording_one_number_both_stay_listed(
            write_a_number_row_for_this_situation_with_the_bucket_rule,
          ),
      },
    ],
  },
  {
    row_id: "EX-R14",
    row_story: "only the own worker ends a situation’s wait",
    run_on_the_real_product: () => assert_only_the_own_worker_ends_a_situations_wait(),
    fault_runs: [
      {
        fault_story:
          "the store’s transaction check removed: s-51’s open transaction accepts a wait row for s-50, so another situation ends its wait",
        expected_fail_words: [
          "s-51’s worker must not end s-50’s wait",
        ],
        run_with_the_fault_injected: () =>
          assert_only_the_own_worker_ends_a_situations_wait(
            a_store_whose_transaction_accepts_another_situations_wait_row,
          ),
      },
    ],
  },
  {
    row_id: "EX-R105",
    row_story: "the save’s answer carries the change record: every written field, new rows with no old",
    run_on_the_real_product: () => assert_the_save_answer_carries_the_change_record(),
    fault_runs: [
      {
        fault_story:
          "the real store door whose commit answers an empty change record (the commit before this piece recorded nothing), so the record omits every changed field",
        expected_fail_words: [
          "The record omits",
        ],
        run_with_the_fault_injected: () =>
          assert_the_save_answer_carries_the_change_record(
            open_a_store_whose_commit_records_nothing,
          ),
      },
    ],
  },

  {
    row_id: "EX-R12c",
    row_story: "a number entry with no source refuses number_source_missing with R12",
    run_on_the_real_product: () => assert_a_number_with_no_source_refuses_number_source_missing(),
    fault_runs: [
      {
        fault_story:
          "the shape check refuses a missing source first as shape_wrong (the old branch, kept as test code)",
        expected_fail_words: [
          "must refuse number_source_missing with rule R12",
        ],
        run_with_the_fault_injected: () =>
          assert_a_number_with_no_source_refuses_number_source_missing(
            checks_with_the_old_shape_source_rule,
          ),
      },
    ],
  },
  {
    row_id: "EX-R12d",
    row_story: "a number entry whose source is unknown refuses shape_wrong",
    run_on_the_real_product: () => assert_an_unknown_number_source_refuses_shape_wrong(),
    fault_runs: [
      {
        fault_story:
          "the parts check refuses an unknown source as number_source_missing (the old branch, kept as test code)",
        expected_fail_words: [
          "A number entry whose source is",
          "must refuse shape_wrong",
        ],
        run_with_the_fault_injected: () =>
          assert_an_unknown_number_source_refuses_shape_wrong(
            checks_with_the_old_parts_source_rule,
          ),
      },
    ],
  },
  {
    row_id: "EX-R4",
    row_story: "a person’s file answers only that person’s situations",
    run_on_the_real_product: () => assert_a_persons_file_answers_only_that_persons_situations(),
    fault_runs: [
      {
        fault_story:
          "a file read that answers every situation, as a file holding every situation the person is “on” would",
        expected_fail_words: [
          "Meera’s file must answer only her own situations",
        ],
        run_with_the_fault_injected: () =>
          assert_a_persons_file_answers_only_that_persons_situations(
            a_file_read_that_answers_every_situation,
          ),
      },
    ],
  },
  {
    row_id: "EX-R21",
    row_story: "exactly one person file holds the saved version: the situation’s person, not the causer",
    run_on_the_real_product: () => assert_exactly_one_person_file_holds_the_saved_version(),
    fault_runs: [
      {
        fault_story:
          "the pending builder writes the copy for the person who caused the change, not the person the situation belongs to (the broken version the law names)",
        expected_fail_words: [
          "Meera’s file must hold the saved version",
        ],
        run_with_the_fault_injected: () =>
          assert_exactly_one_person_file_holds_the_saved_version(
            (_person_id, causer_person_id) => causer_person_id,
          ),
      },
    ],
  },
  {
    row_id: "EX-R24, EX-R26",
    row_story: "answered-from-holds wakes memory only; an update reaches the person’s manager; no AI",
    run_on_the_real_product: () => assert_hearers_follow_the_map_and_no_ai_runs(),
    fault_runs: [
      {
        fault_story:
          "the hearer map at HEAD: it wakes the situation worker for answered-from-holds and sends every update worth telling to memory",
        expected_fail_words: [
          "Answered-from-holds never wakes the situation worker to reason",
        ],
        run_with_the_fault_injected: () =>
          assert_hearers_follow_the_map_and_no_ai_runs(
            ((write, options) =>
              accept_situation_write(write, {
                ...the_register_writers_a_test_save_passes(),
                ...options,
                hearers_for: acting_hearers_at_HEAD,
              })) as typeof accept_situation_write,
          ),
      },
    ],
  },
  {
    row_id: "EX-R26b",
    row_story:
      "the accept always has one conversation manager row; no person means none; the notice follows the person",
    run_on_the_real_product: () =>
      assert_the_conversation_managers_notices_follow_the_person(),
    fault_runs: [
      {
        fault_story:
          "the row is written whatever the person, so an unassigned situation gets a conversation manager row",
        expected_fail_words: [
          "No conversation manager row is written while the situation has no person",
        ],
        run_with_the_fault_injected: () =>
          assert_the_conversation_managers_notices_follow_the_person((input) =>
            build_and_write_pending_notice_rows({
              ...input,
              situation_has_a_person: true,
            }),
          ),
      },
      {
        fault_story:
          "the accept omits the conversation manager because the writer is one (the tip read is trusted to already have a person)",
        expected_fail_words: [
          "The accept version always has exactly one conversation manager row",
        ],
        run_with_the_fault_injected: () =>
          assert_the_conversation_managers_notices_follow_the_person((input) =>
            build_and_write_pending_notice_rows(
              input.tip_newest_version !== undefined && input.tip_newest_version > 0
                ? { ...input, tip_belongs_to_person_id: "person-kabir" }
                : input,
            ),
          ),
      },
      {
        fault_story:
          "the door lookup ignores the person: one shared conversation manager door answers for everyone",
        expected_fail_words: [
          "Kabir’s conversation manager door gets the accept’s notice",
        ],
        run_with_the_fault_injected: () =>
          assert_the_conversation_managers_notices_follow_the_person(
            undefined,
            a_registry_with_one_shared_conversation_manager_door,
          ),
      },
    ],
  },
  {
    row_id: "EX-R43",
    row_story: "a finished key returns its version; an unfinished key appends nothing and finishes first",
    run_on_the_real_product: () => assert_a_finished_key_returns_its_version_and_an_unfinished_key_finishes_first(),
    fault_runs: [
      {
        fault_story:
          "the tip read loses the finished keys (an in-memory tip after a restart), so a retried finished key is treated as a new write",
        expected_fail_words: [
          "A finished key must return its existing version",
        ],
        run_with_the_fault_injected: () =>
          assert_a_finished_key_returns_its_version_and_an_unfinished_key_finishes_first(
            open_a_store_whose_tip_forgets_its_finished_keys,
          ),
      },
    ],
  },
  {
    row_id: "EX-R15",
    row_story: "news crosses only by the three paths, and a link carries no change",
    run_on_the_real_product: () => assert_news_crosses_only_by_the_three_paths(),
    fault_runs: [
      {
        fault_story: "a link that carries a change: the link write also appends a situation version",
        expected_fail_words: [
          "No link carries a change: it appends no version",
        ],
        run_with_the_fault_injected: () =>
          assert_news_crosses_only_by_the_three_paths(a_link_write_that_carries_a_change),
      },
      {
        fault_story:
          "H9 reads only the present write, so version 2 (whose write carries no opened-for) wakes no intake",
        expected_fail_words: [
          "A situation whose stored opened-for reason is central must wake intake (H9).",
        ],
        run_with_the_fault_injected: () =>
          assert_news_crosses_only_by_the_three_paths(
            undefined,
            (write, _stored_reason) =>
              acting_hearers_for_checked_write(
                write,
                typeof write.partners.opened_for_reason === "string"
                  ? write.partners.opened_for_reason
                  : undefined,
              ),
          ),
      },
      {
        fault_story:
          "H9 replaces the change kind’s hearers with intake instead of adding it",
        expected_fail_words: [
          "A central situation’s hearer set must be its change kind’s own set plus intake, never intake in place of it.",
        ],
        run_with_the_fault_injected: () =>
          assert_news_crosses_only_by_the_three_paths(
            undefined,
            (write, stored_reason) =>
              acting_hearers_for_checked_write(
                write,
                stored_reason,
                undefined,
                (hearers, is_central) => (is_central ? ["intake"] : hearers),
              ),
          ),
      },
    ],
  },
  {
    row_id: "EX-R15",
    row_story:
      "the intake row goes to the central situation’s present person, read afresh at every attempt",
    run_on_the_real_product: () =>
      assert_the_intake_row_goes_to_the_central_situations_present_person(),
    fault_runs: [
      {
        fault_story:
          "the person is read once and kept, so a later change of the central situation’s person is not seen",
        expected_fail_words: [
          "A central situation that passed to a second person delivers to that person's door",
        ],
        run_with_the_fault_injected: () => {
          let kept: string | undefined;
          return assert_the_intake_row_goes_to_the_central_situations_present_person(
            undefined,
            (real) => (situation_id) => (kept ??= real(situation_id)),
          );
        },
      },
      {
        fault_story: "the row goes to the saved version’s person",
        expected_fail_words: [
          "The intake row goes to the conversation manager door of the central situation's present person",
        ],
        run_with_the_fault_injected: () =>
          assert_the_intake_row_goes_to_the_central_situations_present_person(
            undefined,
            () => () => "person-meera",
          ),
      },
      {
        fault_story: "the row goes to one shared door by name",
        expected_fail_words: [
          "The intake row goes to the conversation manager door of the central situation's present person",
        ],
        run_with_the_fault_injected: () =>
          assert_the_intake_row_goes_to_the_central_situations_present_person(
            a_registry_with_one_shared_conversation_manager_door,
          ),
      },
    ],
  },
  {
    row_id: "EX-R20",
    row_story: "the open count skips opened-for situations, excludes a completed one and includes a reopened one",
    run_on_the_real_product: () =>
      assert_approval_and_handoff_open_their_own_situation_and_the_open_count_skips_opened_for(),
    fault_runs: [
      {
        fault_story:
          "the old count rule: every open situation counted, the opened-for one included",
        expected_fail_words: [
          "The open count counts s-approver and s-handoff, not the opened-for one",
        ],
        run_with_the_fault_injected: () =>
          assert_approval_and_handoff_open_their_own_situation_and_the_open_count_skips_opened_for(
            count_including_opened_for,
          ),
      },
    ],
  },
  {
    row_id: "EX-R13 (route)",
    row_story: "the look route answers typed fields for a shared tied number",
    run_on_the_real_product: () =>
      assert_the_look_route_answers_typed_fields_for_a_shared_tied_number(),
    fault_runs: [
      {
        fault_story:
          "the route at HEAD sends no private door settings to the other object, whose reader then refuses every request",
        expected_fail_words: [
          "The look route must answer typed fields",
        ],
        run_with_the_fault_injected: () =>
          assert_the_look_route_answers_typed_fields_for_a_shared_tied_number(
            a_settings_reader_that_refuses_everything,
          ),
      },
    ],
  },
  {
    row_id: "EX-R3, EX-R3b",
    row_story: "a continues-in close passes arrivals on until the reopen",
    run_on_the_real_product: () =>
      assert_a_continues_in_close_passes_on_until_the_reopen(),
    fault_runs: [
      {
        fault_story:
          "the pass-on read at HEAD ignores the reopen: it answers the last continues-in target forever",
        expected_fail_words: [
          "After the reopen, an arrival stays with S-58",
        ],
        run_with_the_fault_injected: () =>
          assert_a_continues_in_close_passes_on_until_the_reopen(
            where_an_arrival_should_go_ignoring_the_reopen,
          ),
      },
    ],
  },
  {
    row_id: "EX-R21b",
    row_story: "an unassigned situation is listed for its team only",
    run_on_the_real_product: () => assert_an_unassigned_situation_is_listed_for_its_team_only(),
    fault_runs: [
      {
        fault_story:
          "a created row without the unassigned mark, and a read door that lists every unassigned situation whatever its team",
        expected_fail_words: [
          "The read door must list the unassigned situation for its team",
        ],
        run_with_the_fault_injected: () =>
          assert_an_unassigned_situation_is_listed_for_its_team_only(
            write_the_created_row_without_the_unassigned_mark,
            read_unassigned_ignoring_the_team,
          ),
      },
      {
        fault_story:
          "the accept’s person-file copy drops the situation’s stored current understanding",
        expected_fail_words: [
          "The accept’s copy must carry the situation’s stored current understanding",
        ],
        run_with_the_fault_injected: () =>
          assert_an_unassigned_situation_is_listed_for_its_team_only(
            undefined,
            undefined,
            the_copy_without_the_stored_understanding,
          ),
      },
    ],
  },
  {
    row_id: "EX-R64, EX-R65",
    row_story: "saved-not-finished, then the same-key retry finishes",
    run_on_the_real_product: () =>
      assert_a_failed_register_write_answers_saved_not_finished_and_the_retry_finishes(),
    fault_runs: [
      {
        fault_story:
          "owed rows dropped when the first write fails: the door answers as if the row were listed, so the retry cannot land it",
        expected_fail_words: [
          "The retry must have written the register row before answering done",
        ],
        run_with_the_fault_injected: () =>
          assert_a_failed_register_write_answers_saved_not_finished_and_the_retry_finishes(
            a_register_door_that_drops_the_row_after_a_failed_write,
          ),
      },
    ],
  },
  {
    row_id: "EX-R60",
    row_story: "owed rows stay through a restart and land when the store returns",
    run_on_the_real_product: () =>
      assert_owed_rows_stay_through_a_restart_and_land_when_the_store_returns(),
    fault_runs: [
      {
        fault_story:
          "owed rows dropped when the first write fails: the door answers as if the row were listed, so the retry cannot land it",
        expected_fail_words: [
          "The owed register row must land when the store comes back",
        ],
        run_with_the_fault_injected: () =>
          assert_owed_rows_stay_through_a_restart_and_land_when_the_store_returns(
            a_register_door_that_drops_the_row_after_a_failed_write,
          ),
      },
    ],
  },
  {
    row_id: "EX-R25",
    row_story: "no merit refuse and no AI on the save path",
    run_on_the_real_product: async () => assert_the_save_path_names_no_ai_call(),
    fault_runs: [
      {
        fault_story: "a save-path source that calls a model",
        expected_fail_words: [
          "must not call an AI on the save path",
        ],
        run_with_the_fault_injected: async () =>
          assert_the_save_path_names_no_ai_call(() => [
            {
              where: "situation_save/call_the_model.ts",
              source: "const answer = await invoke_model(prompt);",
            },
          ]),
      },
    ],
  },
  {
    row_id: "EX-R25",
    row_story: "a valid write gets no business-merit refuse",
    run_on_the_real_product: () =>
      assert_a_valid_write_is_not_refused_for_business_merit(),
    fault_runs: [
      {
        fault_story:
          "a writer check that refuses a form-valid, author-allowed, base-fresh write for business merit",
        expected_fail_words: [
          "A form-valid, author-allowed, base-fresh write must not be refused for business merit",
        ],
        run_with_the_fault_injected: () =>
          assert_a_valid_write_is_not_refused_for_business_merit(
            a_check_that_refuses_a_valid_write_for_business_merit,
          ),
      },
    ],
  },
  {
    row_id: "EX-R44",
    row_story: "a used key with a different content refuses; nothing appended",
    run_on_the_real_product: () => assert_a_used_key_with_different_content_refuses(),
    fault_runs: [
      {
        fault_story:
          "the replay at HEAD, which compares no content, so a used key answers already_saved",
        expected_fail_words: [
          "A used key with a different content must refuse idempotency_key_reused_with_different_content",
        ],
        run_with_the_fault_injected: () =>
          assert_a_used_key_with_different_content_refuses(
            the_replay_without_the_content_compare as unknown as typeof check_idempotency_replay,
          ),
      },
    ],
  },
  {
    row_id: "EX-R51",
    row_story: "only the conversation manager writes version 1, and a new situation starts running",
    run_on_the_real_product: () => assert_only_the_manager_writes_version_1(),
    fault_runs: [
      {
        fault_story: "the writer check at HEAD, which has no R51 rule, so a worker writes version 1",
        expected_fail_words: [
          "Only the conversation manager writes version 1",
        ],
        run_with_the_fault_injected: () =>
          assert_only_the_manager_writes_version_1(
            the_writer_without_the_r51_branch as unknown as typeof check_writer_allowed,
          ),
      },
      {
        fault_story:
          "the state check applying version 1's exception whatever the version, so a later version the manager proposes running for is let through",
        expected_fail_words: [
          "Version 1 proposing",
          "must refuse state_move_not_allowed with R47",
        ],
        run_with_the_fault_injected: () =>
          assert_only_the_manager_writes_version_1(
            undefined,
            the_state_check_applying_version_ones_exception_to_every_version as unknown as typeof check_state_move_allowed,
          ),
      },
    ],
  },
  {
    row_id: "EX-R47",
    row_story:
      "state moves follow the table; a completed tip is not overwritten without the reopened mark, and a write that omits the state keeps it completed",
    run_on_the_real_product: () =>
      assert_state_moves_follow_the_table_and_a_completed_tip_is_not_overwritten(),
    fault_runs: [
      {
        fault_story:
          "the tip read says running for a completed situation, so a write that omits the state overwrites the completed tip",
        expected_fail_words: [
          "A completed write that omits the state must keep the tip completed",
        ],
        run_with_the_fault_injected: () =>
          assert_state_moves_follow_the_table_and_a_completed_tip_is_not_overwritten(
            tip_read_saying_running_for_a_completed_situation,
          ),
      },
    ],
  },
  {
    row_id: "EX-R45",
    row_story:
      "the author table allows the manager's completed and refuses the worker's, split_reroute wakes the H6 hearers, and the old names refuse with R45",
    run_on_the_real_product: () =>
      assert_author_table_allows_manager_completed_and_denies_worker_completed(),
    fault_runs: [
      {
        fault_story:
          "today's author table: it names split_merge_reroute and outreach_person_situation_version, gives link and unlink to the memory link keeper, and has no split_reroute",
        expected_fail_words: [
          "split_reroute must be allowed for the situation worker",
        ],
        run_with_the_fault_injected: () =>
          assert_author_table_allows_manager_completed_and_denies_worker_completed(
            the_writer_with_the_old_author_table as unknown as typeof check_writer_allowed,
          ),
      },
    ],
  },
  {
    row_id: "EX-R31",
    row_story: "an old person-file notice kind still delivers, and no second row is written",
    run_on_the_real_product: () => assert_an_old_person_file_notice_kind_still_delivers(),
    fault_runs: [
      {
        fault_story:
          "the plain rename: the person-file delivery accepts only today's kind name, so a row stored under the old name is never delivered",
        expected_fail_words: [
          "An old-name person-file row must still be delivered",
        ],
        run_with_the_fault_injected: () =>
          assert_an_old_person_file_notice_kind_still_delivers(
            the_delivery_accepting_only_todays_person_file_kind,
          ),
      },
    ],
  },
];


/** The old count rule, kept as test code: every open situation counts. */
function count_including_opened_for(
  executor: StoreSqlExecutor,
): ReturnType<typeof count_open_problems> {
  try {
    const row = executor.read_one<{ open_problems: number }>(
      "SELECT COUNT(*) AS open_problems FROM created_rows WHERE created_kind = 'situation' AND open = 1",
    );
    return { ok: true, value: row?.open_problems ?? 0 };
  } catch (error) {
    return { ok: false, reason: "cannot_read", detail: String(error) };
  }
}

/** A Durable Object state over the gate's SQLite executor, for one store object. */
function a_store_object_state_over(object_name: string, executor: StoreSqlExecutor): never {
  return {
    id: { name: object_name },
    storage: {
      sql: {
        exec(statement: string, ...values: (string | number | null)[]) {
          if (/^\s*(SELECT|PRAGMA|WITH)\b/i.test(statement)) {
            return { toArray: () => executor.read_all(statement, ...values) };
          }
          executor.run(statement, ...values);
          return { toArray: () => [] };
        },
      },
      transactionSync: (work: () => unknown) => executor.with_one_transaction(work),
    },
  } as never;
}

/**
 * The registry under the named broken version: the door lookup ignores the
 * person, so one shared conversation manager door answers for everyone.
 */
function a_registry_with_one_shared_conversation_manager_door(): HearerDoorRegistry {
  const real = create_in_memory_hearer_door_registry();
  const shared = create_in_memory_hearer_door_registry();
  const one_door = shared.get_conversation_manager_door("one-shared-door");
  return {
    ...real,
    get_conversation_manager_door: () => one_door,
  };
}

/**
 * The rows this file proves that the registry above does not run, each beside
 * the function that proves it: the row id and the function reference sit in one
 * entry, so a wrong pairing is visible here and a renamed function is a
 * compile error.
 */
export const the_rows_this_file_proves: Readonly<Record<string, () => Promise<void> | void>> = {
  "EX-R2": assert_a_later_version_naming_another_person_refuses_and_an_accept_sets_the_person,
  "EX-R52": assert_a_later_version_naming_another_person_refuses_and_an_accept_sets_the_person,
  "EX-R3": assert_a_continues_in_close_passes_on_until_the_reopen,
  "EX-R3b": assert_a_continues_in_close_passes_on_until_the_reopen,
  "EX-R5": assert_a_first_version_with_neither_team_nor_person_refuses_and_a_later_team_refuses,
  "EX-R8": assert_a_link_written_by_the_register_door_adds_no_version_and_wakes_nobody,
  "EX-R9": assert_removing_one_link_reason_marks_it_and_keeps_the_other,
  "EX-R10": assert_removing_one_link_reason_marks_it_and_keeps_the_other,
  "EX-R11": assert_marking_a_number_row_wrong_keeps_it_and_a_lookup_reports_it,
  "EX-R12": assert_a_typed_number_lists_without_linking_and_a_better_source_raises_the_row,
  "EX-R12b": assert_a_typed_number_lists_without_linking_and_a_better_source_raises_the_row,
  "EX-R13": assert_the_look_rule_allows_only_its_three_conditions,
  "EX-R18": assert_approval_and_handoff_open_their_own_situation_and_the_open_count_skips_opened_for,
  "EX-R19": assert_approval_and_handoff_open_their_own_situation_and_the_open_count_skips_opened_for,
  "EX-R20": assert_approval_and_handoff_open_their_own_situation_and_the_open_count_skips_opened_for,
  "EX-R26b": assert_the_conversation_managers_notices_follow_the_person,
  "EX-R27": assert_a_caller_time_is_never_the_saved_time,
  "EX-R34": assert_a_body_author_that_differs_from_the_settings_author_refuses,
  "EX-R46b": assert_an_opened_for_write_refuses_an_unknown_asking_situation_and_names_itself,
  "EX-R46c": assert_an_opened_for_write_without_a_reason_refuses_and_an_unknown_reason_refuses,
  "EX-R46d": assert_a_repeated_opened_for_saves_and_another_refuses,
  "EX-R56": assert_a_cancelled_wait_keeps_its_description_and_due_time,
  "EX-R57": assert_the_wait_the_tool_declared_is_saved_with_its_version,
  "EX-R64": assert_a_failed_register_write_answers_saved_not_finished_and_the_retry_finishes,
  "EX-R65": assert_a_failed_register_write_answers_saved_not_finished_and_the_retry_finishes,
  "EX-R69": assert_two_situations_recording_one_number_both_stay_listed,
  "EX-R79a": assert_an_owed_register_row_is_marked_only_after_its_own_write_landed,
};
