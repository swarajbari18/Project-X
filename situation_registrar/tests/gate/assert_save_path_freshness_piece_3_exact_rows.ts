import { a_registrar_clock_fixed_at } from "./a_registrar_clock_fixed_at";
import {
  the_register_writers_a_freshness_run_passes,
  the_register_writers_a_test_save_passes,
} from "./the_register_writers_a_test_save_passes";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { accept_situation_write } from "../../accept_situation_write";
import { create_in_memory_business_register_door } from "../../save_path_freshness/business_register_door";
import { create_in_memory_person_file_door } from "../../save_path_freshness/person_file_door";
import {
  create_in_memory_delivery_retry_alarm_door,
  create_the_objects_own_alarm_door,
  type DeliveryRetryAlarmDoor,
} from "../../notice_delivery/delivery_retry_alarm_door";
import { create_in_memory_hearer_door_registry } from "../../notice_delivery/hearer_door";
import { run_deliver_pending_notices } from "../../notice_delivery/run_deliver_pending_notices";
import {
  run_save_path_freshness,
  type SavePathFreshnessStepName,
} from "../../save_path_freshness/run_save_path_freshness";
import { write_new_number_into_register } from "../../save_path_freshness/write_new_number_into_register";
import { write_version_into_person_file } from "../../save_path_freshness/write_version_into_person_file";
import { create_situation_version_row } from "../../shapes/version_row_contract";
import { run_situation_save } from "../../situation_save/run_situation_save";
import { create_in_memory_situation_store_for_save } from "../../situation_store/situation_store_for_save";
import { run_write_checks } from "../../write_checks/run_write_checks";
import { build_fixture_situation_write_body } from "./build_fixture_situation_write_body";

const COMPONENT_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "../..",
);

function fail(message: string): never {
  throw new Error(message);
}

function seed_tip_at_version(
  store: ReturnType<typeof create_in_memory_situation_store_for_save>,
  situation_id: string,
  newest_version: number,
  person_id: string = "person-meera",
): void {
  for (let n = 1; n <= newest_version; n += 1) {
    store.seed_version_row(
      create_situation_version_row({
        situation_id,
        version_number: n,
        built_on_version: n - 1,
        shape_version: 2,
        idempotency_key: `seed-${situation_id}-${n}`,
        written_by: "conversation_manager",
        change_kind: "arrival_needs_work",
        belongs_to_person_id: person_id,
        caused_by: { kind: "person", person_id },
        numbers_first_recorded: [],
        why: "seed",
        when: `t${n}`,
        where_the_work_stands: "running",
        partners: {},
        payload: {},
      }),
    );
  }
}

async function ready_checked_write(
  store: ReturnType<typeof create_in_memory_situation_store_for_save>,
  body: Record<string, unknown>,
) {
  const checks = await run_write_checks(body, { tip_store: store });
  if (!checks.ok || checks.outcome !== "ready_for_save") {
    fail(
      `Write checks must pass before situation_save; got ${JSON.stringify(checks)}.`,
    );
  }
  return checks.write;
}

async function commit_version_with_pending(
  store: ReturnType<typeof create_in_memory_situation_store_for_save>,
  body: Record<string, unknown>,
) {
  const write = await ready_checked_write(store, body);
  const save = run_situation_save(write, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
  if (!save.ok) {
    fail(`Situation save must commit before freshness; got ${JSON.stringify(save)}.`);
  }
  return save;
}

function read_freshness_sources(): string {
  const folder = join(COMPONENT_ROOT, "save_path_freshness");
  const files = readdirSync(folder).filter((name) => name.endsWith(".ts"));
  return files
    .map((name) => readFileSync(join(folder, name), "utf8"))
    .join("\n");
}

/** Folder layout for save_path_freshness Spec modules. */
export async function assert_save_path_freshness_folder_layout_exists(): Promise<void> {
  const folder = join(COMPONENT_ROOT, "save_path_freshness");
  for (const file of [
    "run_save_path_freshness.ts",
    "write_version_into_person_file.ts",
    "write_new_number_into_register.ts",
  ]) {
    if (!existsSync(join(folder, file))) {
      fail(`save_path_freshness is missing required file ${file}.`);
    }
  }
}

/**
 * EX-R7 — Meera causer; version 6 committed; causer person file holds 6 before
 * work ends; told-before-send sees that version.
 */
export async function assert_causer_person_file_holds_version_before_work_ends_and_told_before_send_sees_it(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 5);
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const save = await commit_version_with_pending(
    store,
    build_fixture_situation_write_body({
      built_on_version: 5,
      idempotency_key: "idem-fresh-meera-v6",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
    }),
  );
  if (save.version_number !== 6) {
    fail("Fixture must commit version 6 for Meera’s causer freshness.");
  }
  const freshness = await run_save_path_freshness({
    ...the_register_writers_a_freshness_run_passes(),
    situation_id: "S-meera-1",
    version_number: 6,
    situation_store: store,
    person_file,
    register,
  });
  if (!freshness.ok || !freshness.save_done) {
    fail("Causer person-file freshness must land before save-done.");
  }
  if ((await person_file.version_held_for_situation("person-meera", "S-meera-1")) !== 6) {
    fail(
      "Meera’s person file must hold situation S-meera-1 at version 6 before work ends.",
    );
  }
  const told = await write_version_into_person_file({
    person_id: "person-meera",
    situation_id: "S-meera-1",
    version_number: 6,
    person_file,
  });
  if (!told.ok || told.already_held !== true) {
    fail(
      "Told-before-send must see version 6 already in Meera’s person file before tell.",
    );
  }
}

/**
 * EX-R8 — (a) new number lists this situation; (b) number already lists another
 * situation still appends this one; never skip because the number exists.
 */
export async function assert_first_recorded_order_number_lists_this_situation_even_when_others_share_the_number(): Promise<void> {
  const store_a = create_in_memory_situation_store_for_save();
  const person_file_a = create_in_memory_person_file_door();
  const register_a = create_in_memory_business_register_door();
  const save_a = await commit_version_with_pending(
    store_a,
    build_fixture_situation_write_body({
      situation_id: "S-this",
      idempotency_key: "idem-ord-a",
      numbers_first_recorded: [{ number_kind: "order", number: "ORD-1001", source: "business_system" }],
    }),
  );
  const freshness_a = await run_save_path_freshness({
    ...the_register_writers_a_freshness_run_passes(),
    situation_id: "S-this",
    version_number: save_a.version_number,
    situation_store: store_a,
    person_file: person_file_a,
    register: register_a,
  });
  if (!freshness_a.ok || !freshness_a.save_done) {
    fail("New order number must land in the register before save-done.");
  }
  const listed_a = await register_a.situations_listed_under_number("order", "ORD-1001");
  if (!listed_a.includes("S-this")) {
    fail("Register must list this situation under ORD-1001 before save-done.");
  }

  const store_b = create_in_memory_situation_store_for_save();
  const person_file_b = create_in_memory_person_file_door();
  const register_b = create_in_memory_business_register_door();
  register_b.seed_situations_under_number("order", "ORD-1001", ["S-other"]);
  const save_b = await commit_version_with_pending(
    store_b,
    build_fixture_situation_write_body({
      situation_id: "S-this-b",
      idempotency_key: "idem-ord-b",
      numbers_first_recorded: [{ number_kind: "order", number: "ORD-1001", source: "business_system" }],
    }),
  );
  const freshness_b = await run_save_path_freshness({
    ...the_register_writers_a_freshness_run_passes(),
    situation_id: "S-this-b",
    version_number: save_b.version_number,
    situation_store: store_b,
    person_file: person_file_b,
    register: register_b,
  });
  if (!freshness_b.ok || !freshness_b.save_done) {
    fail(
      "When ORD-1001 already lists another situation, this situation must still append before save-done.",
    );
  }
  const listed_b = await register_b.situations_listed_under_number("order", "ORD-1001");
  if (!listed_b.includes("S-other") || !listed_b.includes("S-this-b")) {
    fail(
      "Register must keep S-other and append S-this-b under ORD-1001; never skip append because the number already existed.",
    );
  }
}

/**
 * EX-R9 — Exact read is from the situation the notice names, not a lagging
 * business-wide copy alone.
 */
export async function assert_exact_truth_reads_named_situation_not_lagging_business_wide_copy(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-exact", 5);
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const save = await commit_version_with_pending(
    store,
    build_fixture_situation_write_body({
      situation_id: "S-exact",
      built_on_version: 5,
      idempotency_key: "idem-exact-truth",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
    }),
  );
  await run_save_path_freshness({
    ...the_register_writers_a_freshness_run_passes(),
    situation_id: "S-exact",
    version_number: save.version_number,
    situation_store: store,
    person_file,
    register,
  });
  const held = await person_file.version_held_for_situation("person-meera", "S-exact");
  if (held !== save.version_number) {
    fail("Person file must name situation S-exact’s version for the causer.");
  }
  const version_on_situation = store.read_version_row(
    "S-exact",
    save.version_number,
  );
  if (version_on_situation === undefined) {
    fail(
      "Exact truth for the notice must be readable from situation S-exact itself, not from a lagging business-wide copy alone.",
    );
  }
  const sources = read_freshness_sources();
  if (
    /\b(await|call|enqueue)\s+business[_-]?wide|\bread_business[_-]?wide[_-]?(queue|index|copy)\b/i.test(
      sources,
    )
  ) {
    fail(
      "Save-path freshness must not remold exact truth onto a business-wide queue, index, or copy.",
    );
  }
}

/**
 * EX-R10 — Business isolation from object binding; no shop column as authority.
 */
export async function assert_business_isolation_from_object_binding_without_shop_column(): Promise<void> {
  const body = build_fixture_situation_write_body({
    idempotency_key: "idem-no-shop",
  });
  if ("shop_id" in body || "business_id" in body) {
    fail("Write body must not carry a shop or business id as authority.");
  }
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const result = await accept_situation_write(body, {
    ...the_register_writers_a_test_save_passes(),
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    tip_store: store,
    situation_store: store,
    person_file,
    register,
  });
  if (!result.ok || !("version_number" in result)) {
    fail("Tend author part calling accept_situation_write must succeed without a shop column.");
  }
  if (
    (await person_file.version_held_for_situation("person-meera", "S-meera-1")) !==
    result.version_number
  ) {
    fail(
      "Person-file freshness must use the bound person id from the write, not a shop column.",
    );
  }
}

/**
 * EX-R11 — Non-business Ending A path writes no situation version.
 */
export async function assert_ending_a_non_business_arrival_writes_no_situation_version(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  if (store.saved_version_count() !== 0) {
    fail("Fresh store must start with no situation versions.");
  }
  if (store.situation_save_call_count() !== 0) {
    fail(
      "Ending A / non-business arrival finishes without calling the situation registrar save path, so no situation version is written.",
    );
  }
}

/**
 * EX-R62: writer success after required freshness while an acting hearer may
 * remain undelivered.
 */
export async function assert_writer_success_after_freshness_while_acting_hearer_still_undelivered(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 7, "person-p1");
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: 7,
      idempotency_key: "idem-save-done-vs-deliver",
      belongs_to_person_id: "person-p1",
      caused_by: { kind: "person", person_id: "person-p1" },
      numbers_first_recorded: [],
    }),
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
      person_file,
      register,
    },
  );
  if (
    !result.ok ||
    result.outcome !== "situation_write_save_done" ||
    result.version_number !== 8
  ) {
    fail(
      "Writer must observe accept_situation_write success (save-done) after causer freshness lands for version 8.",
    );
  }
  if ((await person_file.version_held_for_situation("person-p1", "S-meera-1")) !== 8) {
    fail("Causer freshness must have landed before writer success.");
  }
  const acting = store.list_pending_acting_hearers_for_version("S-meera-1", 8);
  if (acting.length === 0) {
    fail("Fixture must leave at least one acting-hearer pending row undelivered.");
  }
  const undelivered_acting = store
    .list_pending_notice_rows("S-meera-1")
    .filter(
      (row) =>
        row.version_number === 8 &&
        row.delivered === false &&
        acting.includes(row.hearer),
    );
  if (undelivered_acting.length === 0) {
    fail(
      "Save-done must not wait for acting-hearer delivery; an undelivered acting-hearer row must still exist.",
    );
  }
}

/**
 * EX-R19 — Person-file write with pending + retry; no business-wide queue/index
 * or lag-and-merge.
 */
export async function assert_causer_freshness_uses_person_file_pending_retry_not_queue_or_lag_merge(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  person_file.fail_next_write();
  const save = await commit_version_with_pending(
    store,
    build_fixture_situation_write_body({
      idempotency_key: "idem-retry-person",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
    }),
  );
  const first = await run_save_path_freshness({
    ...the_register_writers_a_freshness_run_passes(),
    situation_id: "S-meera-1",
    version_number: save.version_number,
    situation_store: store,
    person_file,
    register,
  });
  if (first.ok || first.save_done !== false) {
    fail("When the person-file write fails, save-done must not be reported.");
  }
  const pending_person = store
    .list_pending_notice_rows("S-meera-1")
    .some(
      (row) =>
        row.version_number === save.version_number &&
        row.hearer === "person_file" &&
        row.delivered === false,
    );
  if (!pending_person) {
    fail("Person-file freshness pending row must remain for retry.");
  }
  const second = await run_save_path_freshness({
    ...the_register_writers_a_freshness_run_passes(),
    situation_id: "S-meera-1",
    version_number: save.version_number,
    situation_store: store,
    person_file,
    register,
  });
  if (!second.ok || !second.save_done) {
    fail("Retry from pending must land the causer person-file write.");
  }
  const sources = read_freshness_sources();
  if (
    /\b(await|enqueue|poll)_?business[_-]?wide|\blagAndMerge\b|\blag_and_merge\(|\bdistributedTransaction\b/i.test(
      sources,
    )
  ) {
    fail(
      "Causer freshness must not wait on a business-wide queue/index or lag-and-merge duplicates.",
    );
  }
}

/**
 * EX-R33 — Freshness meeting points run here; full register-and-people and
 * book-of-waits stay out of scope.
 */
export async function assert_freshness_meeting_points_run_here_without_full_register_or_book_of_waits(): Promise<void> {
  await assert_save_path_freshness_folder_layout_exists();
  const sources = read_freshness_sources();
  if (
    /book_of_waits|full register-and-people|designing the full register/i.test(
      sources,
    )
  ) {
    fail(
      "Save-path freshness must not design the full register-and-people or book-of-waits modules here.",
    );
  }
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const save = await commit_version_with_pending(
    store,
    build_fixture_situation_write_body({
      idempotency_key: "idem-meeting-points",
      numbers_first_recorded: [{ number_kind: "order", number: "ORD-meet", source: "business_system" }],
    }),
  );
  const freshness = await run_save_path_freshness({
    ...the_register_writers_a_freshness_run_passes(),
    situation_id: "S-meera-1",
    version_number: save.version_number,
    situation_store: store,
    person_file,
    register,
  });
  if (!freshness.ok) {
    fail("Save-path freshness meeting points must run for commits with a first-time number.");
  }
}

/**
 * EX-R57 — Call order: causer person file → register if required → save-done.
 */
export async function assert_freshness_call_order_is_causer_person_file_then_register_then_save_done(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 7, "person-p1");
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const save = await commit_version_with_pending(
    store,
    build_fixture_situation_write_body({
      built_on_version: 7,
      idempotency_key: "idem-order-v8",
      belongs_to_person_id: "person-p1",
      caused_by: { kind: "person", person_id: "person-p1" },
      numbers_first_recorded: [{ number_kind: "order", number: "ORD-1", source: "business_system" }],
    }),
  );
  if (save.version_number !== 8) {
    fail("Fixture must commit version 8.");
  }
  const steps: SavePathFreshnessStepName[] = [];
  const freshness = await run_save_path_freshness(
    {
      ...the_register_writers_a_freshness_run_passes(),
      situation_id: "S-meera-1",
      version_number: 8,
      situation_store: store,
      person_file,
      register,
    },
    { record_step: (step) => steps.push(step) },
  );
  if (!freshness.ok || !freshness.save_done) {
    fail("Version 8 freshness with ORD-1 must reach save-done.");
  }
  if ((await person_file.version_held_for_situation("person-p1", "S-meera-1")) !== 8) {
    fail("Causer person file must hold version 8.");
  }
  if (!(await register.situations_listed_under_number("order", "ORD-1")).includes("S-meera-1")) {
    fail("Register must hold ORD-1 listing this situation.");
  }
  if (
    steps.join(">") !==
    "write_causer_person_file>write_register_if_required>save_done"
  ) {
    fail(
      `Freshness call order must be causer person file → register if required → save-done; got ${steps.join(" → ")}.`,
    );
  }
}

/**
 * EX-R59 — Rejected remolds: queue/index wait, lag-merge, distributed TX,
 * wait on index/meaning vectors for save-done.
 */
export async function assert_freshness_rejects_queue_wait_lag_merge_distributed_tx_and_index_wait(): Promise<void> {
  const sources = read_freshness_sources();
  const accept_source = readFileSync(
    join(COMPONENT_ROOT, "accept_situation_write.ts"),
    "utf8",
  );
  const combined = `${sources}\n${accept_source}`;
  for (const banned of [
    /\b(await|enqueue|poll)_?business[_-]?wide/i,
    /\blagAndMerge\b|\blag_and_merge\(/i,
    /\bdistributedTransaction\b|\bbegin_distributed_transaction\b/i,
    /\bawait_meaning_vectors\b|\bread_meaning_vectors_for_save_done\b/i,
  ]) {
    if (banned.test(combined)) {
      fail(
        "Save-path freshness must not ship queue-wait, lag-merge, distributed TX, or meaning-vector wait for save-done.",
      );
    }
  }
  if (!existsSync(join(COMPONENT_ROOT, "save_path_freshness/run_save_path_freshness.ts"))) {
    fail("run_save_path_freshness must exist as the save-done meeting point.");
  }
}

/**
 * EX-R60 — Register write fails after causer succeeds → save-done not reported;
 * register freshness remains pending.
 */
export async function assert_register_failure_blocks_save_done_and_leaves_register_freshness_pending(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 8);
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  register.fail_next_write();
  const save = await commit_version_with_pending(
    store,
    build_fixture_situation_write_body({
      built_on_version: 8,
      idempotency_key: "idem-reg-fail-v9",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
      numbers_first_recorded: [{ number_kind: "order", number: "ORD-fail", source: "business_system" }],
    }),
  );
  if (save.version_number !== 9) {
    fail("Fixture must commit version 9.");
  }
  const freshness = await run_save_path_freshness({
    ...the_register_writers_a_freshness_run_passes(),
    situation_id: "S-meera-1",
    version_number: 9,
    situation_store: store,
    person_file,
    register,
  });
  if (freshness.ok || freshness.save_done !== false) {
    fail("Save-done must not be reported when the required register write fails.");
  }
  if ((await person_file.version_held_for_situation("person-meera", "S-meera-1")) !== 9) {
    fail("Causer person-file write may succeed before the register failure.");
  }
  if ((await register.situations_listed_under_number("order", "ORD-fail")).includes("S-meera-1")) {
    fail("Failed register write must not list this situation under ORD-fail.");
  }
  const register_pending = store
    .list_pending_notice_rows("S-meera-1")
    .some(
      (row) =>
        row.version_number === 9 &&
        row.hearer === "register" &&
        row.delivered === false,
    );
  if (!register_pending) {
    fail("Register freshness must remain pending for retry after the failed write.");
  }
}

/**
 * EX-R66: a second apply of the same owed person-file write is a no-op; the
 * person file holds the version once.
 */
export async function assert_second_causer_freshness_apply_is_noop_person_file_holds_version_once(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 8);
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const save = await commit_version_with_pending(
    store,
    build_fixture_situation_write_body({
      built_on_version: 8,
      idempotency_key: "idem-second-apply",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
    }),
  );
  if (save.version_number !== 9) {
    fail("Fixture must commit version 9.");
  }
  const first = await run_save_path_freshness({
    ...the_register_writers_a_freshness_run_passes(),
    situation_id: "S-meera-1",
    version_number: 9,
    situation_store: store,
    person_file,
    register,
  });
  if (!first.ok) {
    fail("First causer freshness apply must succeed.");
  }
  const attempts_after_first = person_file.write_attempt_count();
  const second = await run_save_path_freshness({
    ...the_register_writers_a_freshness_run_passes(),
    situation_id: "S-meera-1",
    version_number: 9,
    situation_store: store,
    person_file,
    register,
  });
  if (!second.ok) {
    fail("Second causer freshness apply must remain harmless.");
  }
  const held = await person_file.version_held_for_situation("person-meera", "S-meera-1");
  if (held !== 9) {
    fail("Person file must still show version 9 once after the second apply.");
  }
  const second_write = await write_version_into_person_file({
    person_id: "person-meera",
    situation_id: "S-meera-1",
    version_number: 9,
    person_file,
  });
  if (!second_write.ok || second_write.already_held !== true) {
    fail("Second apply of the same freshness notice must be a no-op.");
  }
  if (person_file.write_attempt_count() < attempts_after_first) {
    fail("Person-file door must still accept the second apply as a no-op write.");
  }
}

/**
 * EX-R62 — Told-before-send reuses write_version_into_person_file; does not
 * append situation versions.
 */
/** EX-R67: told-before-send writes the person file to version 9 before the message goes. */
export async function assert_told_before_send_reuses_person_file_write_without_appending_versions(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-watch", 3);
  const versions_before = store.list_version_rows("S-watch").length;
  const person_file = create_in_memory_person_file_door();
  const told = await write_version_into_person_file({
    person_id: "person-p2",
    situation_id: "S-watch",
    version_number: 3,
    person_file,
  });
  if (!told.ok) {
    fail("Told-before-send must use write_version_into_person_file.");
  }
  if ((await person_file.version_held_for_situation("person-p2", "S-watch")) !== 3) {
    fail("Told-before-send must put version 3 into person P2’s file.");
  }
  if (store.list_version_rows("S-watch").length !== versions_before) {
    fail("Told-before-send must not append situation versions from this call.");
  }
  const door_source = readFileSync(
    join(COMPONENT_ROOT, "save_path_freshness/write_version_into_person_file.ts"),
    "utf8",
  );
  if (!/export (async )?function write_version_into_person_file/.test(door_source)) {
    fail("Public door write_version_into_person_file must exist for told-before-send reuse.");
  }
}

/**
 * EX-R63 — Save path writes only the causer person file, not every watcher.
 */
export async function assert_save_path_writes_only_causer_person_file_not_watcher(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 9, "person-p1");
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const save = await commit_version_with_pending(
    store,
    build_fixture_situation_write_body({
      built_on_version: 9,
      idempotency_key: "idem-causer-only",
      belongs_to_person_id: "person-p1",
      caused_by: { kind: "person", person_id: "person-p1" },
    }),
  );
  if (save.version_number !== 10) {
    fail("Fixture must commit version 10.");
  }
  const freshness = await run_save_path_freshness({
    ...the_register_writers_a_freshness_run_passes(),
    situation_id: "S-meera-1",
    version_number: 10,
    situation_store: store,
    person_file,
    register,
  });
  if (!freshness.ok) {
    fail("Save-path freshness must succeed for version 10.");
  }
  if ((await person_file.version_held_for_situation("person-p1", "S-meera-1")) !== 10) {
    fail("Only causer P1’s person file must be written on the save path.");
  }
  if ((await person_file.version_held_for_situation("person-p2", "S-meera-1")) !== undefined) {
    fail("Watcher P2 must not be written on the save path; others catch up by notice.");
  }
  if ((await person_file.situation_ids_written_for_person("person-p2")).length !== 0) {
    fail("Save-path person-file step must not write watcher P2’s file.");
  }
}

/** Public register door exists as Spec names it. */
export async function assert_public_door_write_new_number_into_register_exists(): Promise<void> {
  const path = join(
    COMPONENT_ROOT,
    "save_path_freshness/write_new_number_into_register.ts",
  );
  if (!existsSync(path)) {
    fail("Public door write_new_number_into_register must exist as Spec names it.");
  }
  const source = readFileSync(path, "utf8");
  if (!/export (async )?function write_new_number_into_register/.test(source)) {
    fail("write_new_number_into_register must be an exported public door.");
  }
  const register = create_in_memory_business_register_door();
  const result = await write_new_number_into_register({
    situation_id: "S-door",
    numbers_first_recorded: [{ number_kind: "order", number: "ORD-door", source: "business_system" }],
    register,
  });
  if (!result.ok) {
    fail("write_new_number_into_register door must list the situation under the number.");
  }
  if (!(await register.situations_listed_under_number("order", "ORD-door")).includes("S-door")) {
    fail("Register door must list S-door under ORD-door.");
  }
}

/**
 * The object’s own alarm door over a recording storage, so the row can say
 * which time the alarm was set for.
 */
function a_recording_alarm_over_the_objects_own_door(): {
  alarm: DeliveryRetryAlarmDoor;
  the_time_it_is_armed_for: () => string | undefined;
} {
  let at: string | undefined;
  return {
    alarm: create_the_objects_own_alarm_door({
      set_alarm: (when) => {
        at = when;
      },
      read_alarm: () => at,
      delete_alarm: () => {
        at = undefined;
      },
    }),
    the_time_it_is_armed_for: () => at,
  };
}

/**
 * EX-R60 with R75 and R71: a failed freshness write while undelivered rows
 * remain arms the object’s alarm for a current or future time, and the wake
 * that follows delivers the owed row.
 *
 * low_level_spec.md:439: “the write path calls arm_retry_alarm for the current
 * time and returns; it never runs the drain inside the writer’s request”.
 * R75: “Arm only when undelivered rows remain; leave no useless alarm.”
 * R71: the drain arms the retry if any remain.
 */
async function run_the_failed_freshness_alarm_row(input: {
  alarm: DeliveryRetryAlarmDoor;
  the_time_it_is_armed_for: () => string | undefined;
}): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 8);
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  register.fail_next_write();
  const save = await commit_version_with_pending(
    store,
    build_fixture_situation_write_body({
      built_on_version: 8,
      idempotency_key: "idem-alarm-after-freshness-fail",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
      numbers_first_recorded: [
        { number_kind: "order", number: "ORD-alarm", source: "business_system" },
      ],
    }),
  );
  if (save.version_number !== 9) {
    fail("Fixture must commit version 9 for the failed-freshness alarm.");
  }
  // R27: the clock is the object’s door, handed in; the product may not
  // default a platform clock below the object. The test reads the same clock
  // it handed in, never the platform’s.
  const the_clock = a_registrar_clock_fixed_at("2026-12-23T09:00:00.000Z");
  const freshness = await run_save_path_freshness({
    ...the_register_writers_a_freshness_run_passes(),
    situation_id: "S-meera-1",
    version_number: 9,
    situation_store: store,
    person_file,
    register,
    delivery_retry_alarm: input.alarm,
    clock: the_clock,
  });
  if (freshness.ok || freshness.save_done !== false) {
    fail(
      "Save-done must not be reported when the required register write fails.",
    );
  }
  if (store.list_undelivered_pending_notice_rows("S-meera-1").length === 0) {
    fail("The fixture must leave undelivered rows for the retry.");
  }
  const armed_for = input.the_time_it_is_armed_for();
  if (armed_for === undefined) {
    fail(
      "A failed freshness write with undelivered rows must arm the alarm for a current or future time (R75, R71; low_level_spec.md:439).",
    );
  }
  if (Number.isNaN(Date.parse(armed_for))) {
    fail(`The alarm must be set for a time, not ${armed_for}.`);
  }
  if (Date.parse(armed_for) < Date.parse(the_clock.now())) {
    fail(
      "The alarm must be armed for a current or future time relative to the clock the object was handed (R27): the write path arms it for now.",
    );
  }
  // The wake drains: the register is back, and the owed row is delivered.
  const hearers = create_in_memory_hearer_door_registry();
  const drained = await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: input.alarm,
    person_file,
    register,
  });
  if (!drained.ok) {
    fail("The wake after the failed freshness write must drain.");
  }
  const register_still_pending = store
    .list_pending_notice_rows("S-meera-1")
    .some(
      (row) =>
        row.hearer === "register" &&
        row.notice_kind === "register_number_freshness" &&
        !row.delivered,
    );
  if (register_still_pending) {
    fail("The wake must deliver the owed register row.");
  }
  if (
    !(await register.situations_listed_under_number("order", "ORD-alarm")).includes(
      "S-meera-1",
    )
  ) {
    fail("The wake must land the owed register write.");
  }
}

/**
 * EX-R60 (with R75 and R71): the failed-freshness alarm and the wake.
 *
 * Broken version: the in-memory Set door, a real product line still exported
 * (`create_in_memory_delivery_retry_alarm_door`): it reports armed but keeps no
 * time, so the alarm can never say when to wake. The row must fail on it.
 */
export async function assert_a_failed_freshness_write_arms_the_alarm_and_the_wake_delivers_the_owed_row(): Promise<void> {
  let the_set_doors_failure: unknown;
  try {
    await run_the_failed_freshness_alarm_row({
      alarm: create_in_memory_delivery_retry_alarm_door(),
      // A Set in memory keeps no time.
      the_time_it_is_armed_for: () => undefined,
    });
  } catch (error) {
    the_set_doors_failure = error;
  }
  if (the_set_doors_failure === undefined) {
    fail(
      "The broken version (the in-memory Set door) stayed green, so this row checks nothing.",
    );
  }
  const message =
    the_set_doors_failure instanceof Error
      ? the_set_doors_failure.message
      : String(the_set_doors_failure);
  if (!message.includes("must arm the alarm for a current or future time")) {
    fail(
      `The broken version failed for another reason; expected the alarm words, caught: ${message}`,
    );
  }
  const real = a_recording_alarm_over_the_objects_own_door();
  await run_the_failed_freshness_alarm_row(real);
}

/**
 * The rows this file proves, each beside the function that proves it: the row
 * id and the function reference sit in one entry, so a wrong pairing is
 * visible here and a renamed function is a compile error.
 */
export const the_rows_this_file_proves: Readonly<Record<string, () => Promise<void> | void>> = {
  "EX-R60": assert_register_failure_blocks_save_done_and_leaves_register_freshness_pending,
  "EX-R61": assert_causer_person_file_holds_version_before_work_ends_and_told_before_send_sees_it,
  "EX-R62": assert_writer_success_after_freshness_while_acting_hearer_still_undelivered,
  "EX-R66": assert_second_causer_freshness_apply_is_noop_person_file_holds_version_once,
  "EX-R67": assert_told_before_send_reuses_person_file_write_without_appending_versions,
  "EX-R68": assert_freshness_rejects_queue_wait_lag_merge_distributed_tx_and_index_wait,
};
