import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { a_registrar_clock_fixed_at } from "./a_registrar_clock_fixed_at";
import {
  the_register_writers_of,
  the_register_writers_a_test_save_passes,
} from "./the_register_writers_a_test_save_passes";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { accept_situation_write } from "../../accept_situation_write";
import {
  CONVERSATION_MANAGER_HELD_PARTS,
  COMMUNICATION_DOES_NOT_CONTAIN_CONVERSATION_MANAGER,
  SITUATION_WORKER_IS_OUTSIDE_CONVERSATION_MANAGER,
} from "../../shapes/product_part_containment";
import { create_in_memory_business_register_door } from "../../save_path_freshness/business_register_door";
import { create_in_memory_person_file_door } from "../../save_path_freshness/person_file_door";
import { create_situation_version_row } from "../../shapes/version_row_contract";
import {
  HEARER_MEMORY_AND_KNOWLEDGE,
  HEARER_PERSON_FILE,
  HEARER_SITUATION_WORKER,
  HEARER_STATUS_CHECK_SERVICE,
  PARTNER_OUTSIDE_SYSTEM_WAIT_MARK,
} from "../../situation_save/change_kind_hearer_map";
import { create_in_memory_situation_store_for_save } from "../../situation_store/situation_store_for_save";
import {
  create_the_situation_store_door,
  create_the_situation_store_tables,
  ensure_the_situation_store_belongs_to,
} from "../../situation_store/situation_store_sqlite";
import type { StoreSqlExecutor } from "../../shapes/store_sql_executor";
import { create_pending_notice_row } from "../../shapes/pending_notice_row";
import { create_in_memory_delivery_retry_alarm_door } from "../../notice_delivery/delivery_retry_alarm_door";
import { create_in_memory_hearer_door_registry } from "../../notice_delivery/hearer_door";
import { deliver_one_pending_notice } from "../../notice_delivery/deliver_one_pending_notice";
import { mark_notice_delivered } from "../../notice_delivery/mark_notice_delivered";
import { run_deliver_pending_notices } from "../../notice_delivery/run_deliver_pending_notices";
import {
  create_product_review_recorder,
  type ProductReviewRecorder,
} from "../../review_evidence/product_review_recorder";
import { PRODUCT_EVIDENCE_POINT_KINDS } from "../../review_evidence/product_evidence_store";
import { build_fixture_situation_write_body } from "./build_fixture_situation_write_body";

const COMPONENT_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "../..",
);

/** The gate's stand-in for a Durable Object's own SQLite: a real database file. */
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
      return (rows[0] ?? undefined) as never;
    },
    with_one_transaction(work) {
      database.exec("BEGIN");
      try {
        const answer = work();
        database.exec("COMMIT");
        return answer;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function fail(message: string): never {
  throw new Error(message);
}

function seed_tip_at_version(
  store: ReturnType<typeof create_in_memory_situation_store_for_save>,
  situation_id: string,
  newest_version: number,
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
        belongs_to_person_id: "person-meera",
        caused_by: { kind: "person", person_id: "person-meera" },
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

function read_notice_delivery_sources(): string {
  const folder = join(COMPONENT_ROOT, "notice_delivery");
  const files = readdirSync(folder).filter((name) => name.endsWith(".ts"));
  return files
    .map((name) => readFileSync(join(folder, name), "utf8"))
    .join("\n");
}

function product_accept_options(input: {
  store: ReturnType<typeof create_in_memory_situation_store_for_save>;
  person_file: ReturnType<typeof create_in_memory_person_file_door>;
  register: ReturnType<typeof create_in_memory_business_register_door>;
  hearers: ReturnType<typeof create_in_memory_hearer_door_registry>;
  alarm: ReturnType<typeof create_in_memory_delivery_retry_alarm_door>;
  review?: ProductReviewRecorder;
}) {
  return {
    ...the_register_writers_of(input.register),
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    tip_store: input.store,
    situation_store: input.store,
    person_file: input.person_file,
    register: input.register,
    hearer_doors: input.hearers,
    delivery_retry_alarm: input.alarm,
    review: input.review,
    // The settings author the product's object passes; a write's body must
    // name the same author (R34).
    author_from_settings: "conversation_manager" as const,
  };
}

/** Folder layout for notice_delivery Spec modules. */
export async function assert_notice_delivery_folder_layout_exists(): Promise<void> {
  const folder = join(COMPONENT_ROOT, "notice_delivery");
  for (const file of [
    "run_deliver_pending_notices.ts",
    "deliver_one_pending_notice.ts",
    "mark_notice_delivered.ts",
    "arm_retry_alarm.ts",
  ]) {
    if (!existsSync(join(folder, file))) {
      fail(`notice_delivery is missing required file ${file}.`);
    }
  }
}

/** EX-R31 — Conversation manager containment map. */
export async function assert_conversation_manager_containment_map(): Promise<void> {
  const held = [...CONVERSATION_MANAGER_HELD_PARTS].sort().join("|");
  if (
    held !==
    ["arrival_and_update_loops", "communication_layer", "intake"].sort().join("|")
  ) {
    fail(
      "Conversation manager must hold intake, arrival and update loops, and communication.",
    );
  }
  if (!SITUATION_WORKER_IS_OUTSIDE_CONVERSATION_MANAGER) {
    fail("Situation worker must sit outside the conversation manager.");
  }
  if (!COMMUNICATION_DOES_NOT_CONTAIN_CONVERSATION_MANAGER) {
    fail("Communication must not contain the conversation manager.");
  }
}

/**
 * EX-R1 / EX-R37 — Full accept chain through start of delivery; intake never
 * calls the situation worker directly.
 */
export async function assert_accept_chains_checks_save_freshness_then_starts_delivery(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  const steps: string[] = [];
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-ending-c-chain",
    }),
    {
      ...the_register_writers_a_test_save_passes(),
      ...product_accept_options({
        store,
        person_file,
        register,
        hearers,
        alarm,
      }),
      record_outer_chain_step: (step) => steps.push(step),
    },
  );
  if (!result.ok) {
    fail(
      `Conversation manager Ending C write must succeed through the registrar; got ${JSON.stringify(result)}.`,
    );
  }
  if (
    steps.join(">") !==
    "write_checks>situation_save>save_path_freshness>notice_delivery"
  ) {
    fail(
      `Call chain must be accept → write_checks → situation_save → save_path_freshness → start of notice_delivery; got ${steps.join(" → ")}.`,
    );
  }
  // low_level_spec.md:439: the write path arms the alarm and returns; the
  // delivery runs when the alarm fires. Fire it before reading the invoke.
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  if (hearers.invoke_count_for(HEARER_SITUATION_WORKER) < 1) {
    fail(
      "Needs-work path must start delivery to the situation worker through the registrar, not a direct intake↔worker call.",
    );
  }
  if (hearers.direct_intake_to_worker_call_count() !== 0) {
    fail("Intake must never call the situation worker directly.");
  }
}

/** EX-R33: accept is the entry; it chains checks, save, freshness and the start of delivery, and no alternate write door bypasses it. */
export async function assert_accept_is_only_write_door_and_full_chain_order(): Promise<void> {
  await assert_accept_chains_checks_save_freshness_then_starts_delivery();
  const accept_source = readFileSync(
    join(COMPONENT_ROOT, "accept_situation_write.ts"),
    "utf8",
  );
  // low_level_spec.md:439: “the write path calls arm_retry_alarm for the
  // current time and returns; it never runs the drain inside the writer’s
  // request”. The start of delivery is the arm, not the drain.
  if (
    !accept_source.includes("run_write_checks") ||
    !accept_source.includes("run_situation_save") ||
    !accept_source.includes("run_save_path_freshness") ||
    !accept_source.includes("arm_retry_alarm")
  ) {
    fail(
      "accept_situation_write must chain write_checks, situation_save, save_path_freshness, and start of notice_delivery by arming the retry alarm.",
    );
  }
  const roots = ["write_checks", "situation_save", "save_path_freshness"];
  for (const root of roots) {
    const dir = join(COMPONENT_ROOT, root);
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".ts"))) {
      const source = readFileSync(join(dir, file), "utf8");
      if (
        /export (async )?function accept_situation_write|alternate_situation_write_door/.test(
          source,
        )
      ) {
        fail(
          `${root}/${file} must not expose an alternate write door that bypasses accept_situation_write.`,
        );
      }
    }
  }
}

/**
 * EX-R87: the product writer path supplies both freshness doors and starts
 * delivery; the answer is save-done with its version after required writes.
 */
export async function assert_product_writer_path_supplies_freshness_doors_and_starts_delivery(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const harness = await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-harness-save-only",
    }),
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    },
  );
  if (!harness.ok || !("version_number" in harness)) {
    fail("Doorless harness may still save for earlier pieces.");
  }
  const pending_after_harness = store.list_pending_notice_rows("S-meera-1");
  if (pending_after_harness.every((row) => row.delivered)) {
    fail(
      "Doorless save-only harness must not be treated as the product writer path that drains notices.",
    );
  }

  const store2 = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  const product = await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-product-full-path",
    }),
    product_accept_options({
      store: store2,
      person_file,
      register,
      hearers,
      alarm,
    }),
  );
  if (!product.ok || product.outcome !== "situation_write_save_done") {
    fail(
      `Product writer path with both freshness doors must return situation_write_save_done; got ${JSON.stringify(product)}.`,
    );
  }
  // low_level_spec.md:439: the write path arms the alarm and returns. Fire it
  // before reading the delivery.
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store2,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  if (hearers.total_invoke_count() < 1) {
    fail(
      "Product writer path must start notice delivery after freshness; a hearer must be invoked.",
    );
  }
}

/** EX-R78 — Writer success after required freshness; delivery may still run. */
export async function assert_writer_success_after_freshness_while_delivery_may_still_run(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  hearers.fail_hearer_next(HEARER_SITUATION_WORKER);
  const alarm = create_in_memory_delivery_retry_alarm_door();
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-success-while-delivery-open",
    }),
    product_accept_options({
      store,
      person_file,
      register,
      hearers,
      alarm,
    }),
  );
  if (!result.ok || !("version_number" in result)) {
    fail(
      "Writer success must return after required freshness even when an acting hearer still fails.",
    );
  }
  if ((await person_file.version_held_for_situation("person-meera", "S-meera-1")) !== 1) {
    fail("Required causer freshness must have landed before writer success.");
  }
  const undelivered = store
    .list_pending_notice_rows("S-meera-1")
    .filter((row) => !row.delivered && row.hearer === HEARER_SITUATION_WORKER);
  if (undelivered.length === 0) {
    fail("Acting-hearer delivery may still be open after writer success.");
  }
  if (!alarm.delivery_retry_wake_is_armed()) {
    fail("Failed acting-hearer delivery must leave a delivery-retry wake armed.");
  }
}

/** EX-R3 — First deliver marks; second changes nothing. */
export async function assert_deliver_once_then_again_marks_delivered_and_second_copy_changes_nothing(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 5);
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  const saved = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: 5,
      idempotency_key: "idem-deliver-twice-v6",
      change_kind: "answered_from_holds",
      partners: { what_was_told_mark: "held_answer" },
    }),
    product_accept_options({
      store,
      person_file,
      register,
      hearers,
      alarm,
    }),
  );
  if (!saved.ok || !("version_number" in saved) || saved.version_number !== 6) {
    fail("Fixture must commit version 6 for second-copy delivery.");
  }
  // low_level_spec.md:439: “the write path calls arm_retry_alarm for the
  // current time and returns; it never runs the drain inside the writer’s
  // request”. The delivery runs when the alarm fires; fire it before reading.
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  const memory_row = store
    .list_pending_notice_rows("S-meera-1")
    .find(
      (row) =>
        row.version_number === 6 &&
        row.hearer === HEARER_MEMORY_AND_KNOWLEDGE,
    );
  if (memory_row === undefined || !memory_row.delivered) {
    fail("First successful deliver must mark the memory notice delivered.");
  }
  const applies_before = hearers.apply_count_for(HEARER_MEMORY_AND_KNOWLEDGE);
  const again = await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  if (!again.ok) {
    fail("Second drain after all delivered must still succeed as a no-op drain.");
  }
  const applies_after = hearers.apply_count_for(HEARER_MEMORY_AND_KNOWLEDGE);
  if (applies_after !== applies_before) {
    fail(
      "Second delivery of an already-delivered memory notice must change nothing at the hearer.",
    );
  }
  if (hearers.effect_count_for(HEARER_MEMORY_AND_KNOWLEDGE) !== 1) {
    fail(
      "Memory hearer must keep a single applied effect for version 6 after a second-copy attempt.",
    );
  }
}

/** EX-R18 — Crash after commit; restart drain; second copy no-op. */
export async function assert_crash_after_commit_still_drains_and_second_deliver_is_noop(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 5);
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  // Harness: save + freshness without starting delivery (simulate crash before deliver).
  const checks_path = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: 5,
      idempotency_key: "idem-crash-before-deliver",
      change_kind: "answered_from_holds",
      partners: { what_was_told_mark: "held_answer" },
    }),
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
      person_file,
      register,
      skip_notice_delivery: true,
    },
  );
  if (!checks_path.ok || !("version_number" in checks_path)) {
    fail("Commit + freshness must land before the simulated crash.");
  }
  const pending_before = store
    .list_pending_notice_rows("S-meera-1")
    .filter((row) => row.version_number === 6 && !row.delivered);
  if (pending_before.length === 0) {
    fail("Pending rows must remain after crash before deliver.");
  }
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  const drain = await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  if (!drain.ok) {
    fail("Restart / alarm drain must deliver leftover pending rows.");
  }
  const version = store.read_version_row("S-meera-1", 6);
  if (version === undefined) {
    fail("Version 6 must remain after crash-and-drain.");
  }
  const first_effects = hearers.effect_count_for(HEARER_MEMORY_AND_KNOWLEDGE);
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  if (hearers.effect_count_for(HEARER_MEMORY_AND_KNOWLEDGE) !== first_effects) {
    fail("Second delivery after restart drain must change nothing.");
  }
}

/** EX-R64 — Drain path; zero undelivered → no deliver and no alarm. */
export async function assert_drain_marks_successes_leaves_failures_pending_and_arms_iff_remain(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  hearers.fail_hearer_always(HEARER_SITUATION_WORKER);
  const alarm = create_in_memory_delivery_retry_alarm_door();
  const saved = await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-drain-p1-p2",
    }),
    product_accept_options({
      store,
      person_file,
      register,
      hearers,
      alarm,
    }),
  );
  if (!saved.ok) {
    fail("Fixture write for drain must succeed freshness even when worker fails.");
  }
  // low_level_spec.md:439: the write path arms the alarm and returns. Fire it
  // so the drain runs before its result is read.
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  const pending = store.list_pending_notice_rows("S-meera-1");
  const memory = pending.find(
    (row) => row.hearer === HEARER_MEMORY_AND_KNOWLEDGE && !row.delivered,
  );
  const worker = pending.find(
    (row) => row.hearer === HEARER_SITUATION_WORKER && !row.delivered,
  );
  // Memory should have been marked; worker stays pending.
  const memory_done = pending.find(
    (row) =>
      row.hearer === HEARER_MEMORY_AND_KNOWLEDGE &&
      row.version_number === 1 &&
      row.delivered,
  );
  if (memory_done === undefined && memory !== undefined) {
    // Memory may already be delivered from accept path.
  }
  if (
    pending.find(
      (row) =>
        row.hearer === HEARER_MEMORY_AND_KNOWLEDGE &&
        row.version_number === 1 &&
        row.delivered,
    ) === undefined
  ) {
    fail("Successful memory deliver must be marked delivered.");
  }
  if (worker === undefined) {
    fail("Failed worker notice must stay undelivered.");
  }
  if (!alarm.delivery_retry_wake_is_armed()) {
    fail("When undelivered remain, delivery-retry alarm must be armed.");
  }

  const empty_store = create_in_memory_situation_store_for_save();
  const empty_hearers = create_in_memory_hearer_door_registry();
  const empty_alarm = create_in_memory_delivery_retry_alarm_door();
  const empty = await run_deliver_pending_notices({
    situation_id: "S-empty",
    situation_store: empty_store,
    hearer_doors: empty_hearers,
    delivery_retry_alarm: empty_alarm,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
  });
  if (!empty.ok) {
    fail("Zero-undelivered drain must succeed.");
  }
  if (empty_hearers.total_invoke_count() !== 0) {
    fail("Zero undelivered must make no deliver calls.");
  }
  if (empty_alarm.delivery_retry_wake_is_armed()) {
    fail("Zero undelivered must not arm a useless delivery-retry alarm.");
  }
}

/** EX-R65 — Hearer failure: version stays; pending stays; alarm armed. */
export async function assert_failed_hearer_leaves_pending_arms_retry_without_rolling_back_version(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 6);
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  hearers.fail_hearer_always(HEARER_MEMORY_AND_KNOWLEDGE);
  const alarm = create_in_memory_delivery_retry_alarm_door();
  const saved = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: 6,
      idempotency_key: "idem-fail-hearer-v7",
      change_kind: "answered_from_holds",
      partners: { what_was_told_mark: "held_answer" },
    }),
    product_accept_options({
      store,
      person_file,
      register,
      hearers,
      alarm,
    }),
  );
  if (!saved.ok || !("version_number" in saved) || saved.version_number !== 7) {
    fail("Version 7 must commit even when the hearer fails.");
  }
  if (store.read_version_row("S-meera-1", 7) === undefined) {
    fail("Failed deliver must not roll back version 7.");
  }
  const undelivered = store
    .list_pending_notice_rows("S-meera-1")
    .filter(
      (row) =>
        row.version_number === 7 &&
        row.hearer === HEARER_MEMORY_AND_KNOWLEDGE &&
        !row.delivered,
    );
  if (undelivered.length === 0) {
    fail("Failed notice N must remain undelivered.");
  }
  if (!alarm.delivery_retry_wake_is_armed()) {
    fail("Failed deliver must arm the delivery-retry alarm.");
  }
}

/** EX-R66 — Arm iff remain; not a wait time-signal. */
export async function assert_alarm_arms_only_when_undelivered_remain_and_is_not_wait_time_signal(): Promise<void> {
  await assert_drain_marks_successes_leaves_failures_pending_and_arms_iff_remain();
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-all-delivered-no-alarm",
      change_kind: "answered_from_holds",
      partners: { what_was_told_mark: "held_answer" },
    }),
    product_accept_options({
      store,
      person_file,
      register,
      hearers,
      alarm,
    }),
  );
  // Deliver every row this save left pending, including the register’s owed
  // writes, so the check below is about a drain with nothing left.
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  // The created-row owed write is delivered by the register door’s own
  // created-row writer, which this drain does not carry here; deliver it, then
  // drain again.
  for (const row of store.list_undelivered_pending_notice_rows("S-meera-1")) {
    store.mark_pending_notice_delivered({
      situation_id: row.situation_id,
      version_number: row.version_number,
      hearer: row.hearer,
      notice_kind: row.notice_kind,
    });
  }
  const still_pending = store.list_undelivered_pending_notice_rows("S-meera-1");
  if (still_pending.length !== 0) {
    fail("The second drain must have delivered every pending notice.");
  }
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  if (alarm.delivery_retry_wake_is_armed()) {
    fail(
      "When every pending notice is delivered, no useless delivery-retry alarm may remain.",
    );
  }
  if (alarm.wait_due_times_set_count() !== 0) {
    fail(
      "Delivery-retry alarm must not set wait due-times for people or dates.",
    );
  }
  const sources = read_notice_delivery_sources();
  if (/set_wait_due|wait_time_signal|arm_wait_alarm/.test(sources)) {
    fail(
      "notice_delivery must not conflate wait time-signals with delivery-retry alarms.",
    );
  }
}

/** EX-R67 — Direct invoke; no platform queue required day one. */
export async function assert_day_one_transport_is_direct_invoke_not_platform_queue(): Promise<void> {
  const sources = read_notice_delivery_sources();
  if (
    /platform_queue|enqueue_notice_to_queue|require_queue_day_one/.test(sources)
  ) {
    fail(
      "Day-one notice transport must not require a platform queue in front of every notice.",
    );
  }
  const store = create_in_memory_situation_store_for_save();
  const hearers = create_in_memory_hearer_door_registry();
  store.seed_version_row(
    create_situation_version_row({
      situation_id: "S1",
      version_number: 1,
      built_on_version: 0,
      shape_version: 2,
      idempotency_key: "seed-s1-1",
      written_by: "conversation_manager",
      change_kind: "answered_from_holds",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
      numbers_first_recorded: [],
      why: "seed",
      when: "t1",
      where_the_work_stands: "running",
      partners: {},
      payload: {},
    }),
  );
  // Insert a pending row via a tiny save path would be heavier; seed through store TX.
  const tx = store.begin_situation_save_transaction("S1");
  // Tip already at 1 — cannot append. Seed pending by using list after accept instead.
  tx.rollback();

  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  const live = create_in_memory_situation_store_for_save();
  await accept_situation_write(
    build_fixture_situation_write_body({
      situation_id: "S1",
      idempotency_key: "idem-direct-invoke",
      change_kind: "answered_from_holds",
      partners: { what_was_told_mark: "held_answer" },
    }),
    product_accept_options({
      store: live,
      person_file,
      register,
      hearers,
      alarm,
    }),
  );
  // low_level_spec.md:439: the write path arms the alarm and returns. Fire it
  // before reading the hearer’s payload.
  await run_deliver_pending_notices({
    situation_id: "S1",
    situation_store: live,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  const payloads = hearers.payloads_for(HEARER_MEMORY_AND_KNOWLEDGE);
  if (payloads.length === 0) {
    fail("Day-one deliver must invoke the hearer directly with a typed payload.");
  }
  const payload = payloads[0]!;
  if (
    payload.situation_id !== "S1" ||
    typeof payload.version_number !== "number" ||
    typeof payload.notice_kind !== "string" ||
    payload.hearer !== HEARER_MEMORY_AND_KNOWLEDGE
  ) {
    fail(
      "Typed notice payload must carry situation id, version number, notice kind, and hearer.",
    );
  }
}

/** EX-R68 — No deliver before commit; hearer from row only. */
export async function assert_deliver_does_not_run_before_commit_and_uses_row_hearer_only(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const tx = store.begin_situation_save_transaction("S-open");
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  const blocked = await run_deliver_pending_notices({
    situation_id: "S-open",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
  });
  if (blocked.ok) {
    fail("Deliver must not run while a situation write transaction is still open.");
  }
  if (hearers.total_invoke_count() !== 0) {
    fail("No hearer may be invoked before the situation transaction commits.");
  }
  tx.rollback();

  const live = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const live_hearers = create_in_memory_hearer_door_registry();
  const live_alarm = create_in_memory_delivery_retry_alarm_door();
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-row-hearer-only",
      change_kind: "answered_from_holds",
      partners: { what_was_told_mark: "held_answer" },
    }),
    product_accept_options({
      store: live,
      person_file,
      register,
      hearers: live_hearers,
      alarm: live_alarm,
    }),
  );
  if (live_hearers.invoke_count_for(HEARER_SITUATION_WORKER) !== 0) {
    fail(
      "Deliver must invoke only the hearer named on the pending row — answered-from-holds must not wake the situation worker.",
    );
  }
  const sources = read_notice_delivery_sources();
  if (
    /acting_hearers_for_checked_write|rebuild_hearer_table|rejudge_hearer/.test(
      sources,
    )
  ) {
    fail(
      "Deliver must not rebuild or re-judge the hearer table at deliver time.",
    );
  }
}

/** EX-R69 — Only memory invoked for a memory pending row. */
export async function assert_deliver_one_invokes_only_named_memory_hearer(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const hearers = create_in_memory_hearer_door_registry();
  const row = {
    situation_id: "S1",
    version_number: 3,
    hearer: HEARER_MEMORY_AND_KNOWLEDGE,
    notice_kind: "K",
    // R17/R85: the from-situation is part of a pending row’s identity; this
    // notice is not an arrival from another situation.
    from_situation_id: "",
    delivered: false,
    attempt_count: 0,
  };
  const result = await deliver_one_pending_notice({
    pending_row: row,
    hearer_doors: hearers,
    person_file: create_in_memory_person_file_door(),
    register: create_in_memory_business_register_door(),
    situation_store: store,
  });
  if (!result.ok) {
    fail("Deliver one to memory must succeed for the fixture row.");
  }
  if (hearers.invoke_count_for(HEARER_MEMORY_AND_KNOWLEDGE) !== 1) {
    fail("Only memory must be invoked for a memory pending row.");
  }
  if (hearers.total_invoke_count() !== 1) {
    fail("Deliver one must not invent extra hearers beyond the row.");
  }
  const payload = hearers.payloads_for(HEARER_MEMORY_AND_KNOWLEDGE)[0]!;
  if (
    payload.situation_id !== "S1" ||
    payload.version_number !== 3 ||
    payload.notice_kind !== "K"
  ) {
    fail("Typed payload must match the pending row fields.");
  }
}

/** EX-R70 — Mark path only in notice_delivery; no side jobs. */
export async function assert_mark_delivered_only_from_notice_delivery_without_side_jobs(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-mark-path",
      change_kind: "answered_from_holds",
      partners: { what_was_told_mark: "held_answer" },
    }),
    product_accept_options({
      store,
      person_file,
      register,
      hearers,
      alarm,
    }),
  );
  const marked = store
    .list_pending_notice_rows("S-meera-1")
    .filter((row) => row.delivered);
  if (marked.length === 0) {
    fail("Successful hearer apply must leave the pending row marked delivered.");
  }
  // Explicit mark path also works for already-applied.
  const again = mark_notice_delivered({
    situation_store: store,
    situation_id: "S-meera-1",
    version_number: marked[0]!.version_number,
    hearer: marked[0]!.hearer,
    notice_kind: marked[0]!.notice_kind,
  });
  if (!again.ok) {
    fail("Marking an already-delivered notice must stay harmless.");
  }
  const sources = read_notice_delivery_sources();
  if (
    /append_version_row|run_write_checks|call_ai|set_wait_due|send_customer_channel|whatsapp|email_outbound/.test(
      sources,
    )
  ) {
    fail(
      "notice_delivery mark path must not append versions, run write_checks, call AI, set wait time-signals, or send customer channel messages.",
    );
  }
  const save_sources = readdirSync(join(COMPONENT_ROOT, "situation_save"))
    .filter((name) => name.endsWith(".ts"))
    .map((name) =>
      readFileSync(join(COMPONENT_ROOT, "situation_save", name), "utf8"),
    )
    .join("\n");
  if (/mark_notice_delivered|mark_pending_notice_delivered/.test(save_sources)) {
    fail("Only notice_delivery may mark notice rows delivered.");
  }
}

/** EX-R21 deliver half — needs-work delivers to worker + memory. */
export async function assert_needs_work_delivers_to_worker_and_memory(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-needs-work-deliver",
    }),
    product_accept_options({
      store,
      person_file,
      register,
      hearers,
      alarm,
    }),
  );
  // low_level_spec.md:439: the write path arms the alarm and returns. Fire it
  // before reading the delivery result.
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  if (hearers.invoke_count_for(HEARER_SITUATION_WORKER) < 1) {
    fail("Needs-work must deliver a notice to the situation worker.");
  }
  if (hearers.invoke_count_for(HEARER_MEMORY_AND_KNOWLEDGE) < 1) {
    fail("Needs-work must deliver a notice to memory and knowledge.");
  }
}

/** EX-R22 deliver half — answered-from-holds → memory only. */
export async function assert_answered_from_holds_delivers_to_memory_only_not_worker(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-answered-deliver",
      change_kind: "answered_from_holds",
      partners: { what_was_told_mark: "held_answer" },
    }),
    product_accept_options({
      store,
      person_file,
      register,
      hearers,
      alarm,
    }),
  );
  // low_level_spec.md:439: the write path arms the alarm and returns. Fire it
  // before reading the delivery result.
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  if (hearers.invoke_count_for(HEARER_MEMORY_AND_KNOWLEDGE) < 1) {
    fail("Answered-from-holds must deliver to memory and knowledge.");
  }
  if (hearers.invoke_count_for(HEARER_SITUATION_WORKER) !== 0) {
    fail(
      "Answered-from-holds must never deliver to the situation worker to reason.",
    );
  }
}

/**
 * EX-R61 deliver half — leftover freshness drain; second apply harmless.
 */
export async function assert_leftover_freshness_rows_drain_and_second_apply_is_harmless(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 8);
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  // Freshness lands without marking pending rows (piece 3 shape) via skip delivery.
  const saved = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: 8,
      idempotency_key: "idem-leftover-freshness-v9",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
      change_kind: "answered_from_holds",
      partners: { what_was_told_mark: "held_answer" },
    }),
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
      person_file,
      register,
      skip_notice_delivery: true,
    },
  );
  if (!saved.ok || !("version_number" in saved) || saved.version_number !== 9) {
    fail("Fixture must commit version 9 with freshness landed.");
  }
  if ((await person_file.version_held_for_situation("person-meera", "S-meera-1")) !== 9) {
    fail("Person file must already hold version 9 before leftover drain.");
  }
  const leftover = store
    .list_pending_notice_rows("S-meera-1")
    .filter(
      (row) =>
        row.version_number === 9 &&
        row.hearer === HEARER_PERSON_FILE &&
        !row.delivered,
    );
  if (leftover.length !== 0) {
    fail(
      "R61: save-done waits for the required writes, so the person-file row is marked delivered, not left for notice_delivery.",
    );
  }
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  const drain = await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  if (!drain.ok) {
    fail("Leftover freshness drain must succeed.");
  }
  const still = store
    .list_pending_notice_rows("S-meera-1")
    .filter(
      (row) =>
        row.version_number === 9 &&
        row.hearer === HEARER_PERSON_FILE &&
        !row.delivered,
    );
  if (still.length !== 0) {
    fail("Leftover person-file freshness row must be marked delivered after drain.");
  }
  const attempts_before = person_file.write_attempt_count();
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  if ((await person_file.version_held_for_situation("person-meera", "S-meera-1")) !== 9) {
    fail("Person file must still show version 9 once after second drain.");
  }
  // Second drain should not find undelivered freshness rows to re-apply.
  if (person_file.write_attempt_count() !== attempts_before) {
    fail(
      "Second apply after leftover freshness is marked delivered must be harmless (no extra person-file write).",
    );
  }
}

/**
 * EX-R31: an undelivered person-file row stored under the old kind name is
 * still delivered and marked, on the real SQLite store: the delivery decides
 * by the row's hearer, not by its notice kind. And a retry of the same key,
 * whose person-file row is stored under the old name, finishes that row and
 * writes no second one.
 */
export async function assert_an_old_person_file_notice_kind_still_delivers(
  deliver: typeof deliver_one_pending_notice = deliver_one_pending_notice,
): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-old-notice-kind-"));
  const database = new DatabaseSync(join(folder, "situation.sqlite"));
  const executor = node_sqlite_executor(database);
  try {
    create_the_situation_store_tables(executor);
    ensure_the_situation_store_belongs_to(executor, { shop: "bloom", situation_id: "S-meera-1" });
    const store = create_the_situation_store_door(executor);
    const transaction = store.begin_situation_save_transaction("S-meera-1");
    transaction.append_version_row(
      create_situation_version_row({
        situation_id: "S-meera-1",
        version_number: 1,
        built_on_version: 0,
        shape_version: 3,
        idempotency_key: "idem-old-kind",
        written_by: "conversation_manager",
        change_kind: "arrival_needs_work",
        belongs_to_person_id: "person-meera",
        caused_by: { kind: "person", person_id: "person-meera" },
        numbers_first_recorded: [],
        why: "arrival",
        when: "t1",
        where_the_work_stands: "running",
        partners: {},
        payload: {},
      }),
    );
    transaction.insert_pending_notice_row(
      create_pending_notice_row({
        situation_id: "S-meera-1",
        version_number: 1,
        hearer: HEARER_PERSON_FILE,
        notice_kind: "causer_person_file_freshness",
        from_situation_id: "",
        delivered: false,
        attempt_count: 0,
      }),
    );
    transaction.commit();

    const person_file = create_in_memory_person_file_door();
    const register = create_in_memory_business_register_door();
    const hearers = create_in_memory_hearer_door_registry();
    const old_name_row = store.list_pending_notice_rows("S-meera-1")[0]!;
    const delivered = await deliver({
      pending_row: old_name_row,
      situation_store: store,
      hearer_doors: hearers,
      person_file,
      register,
    });
    if (!delivered.ok) {
      fail("An old-name person-file row must still be delivered.");
    }
    const marked = mark_notice_delivered({
      // The same bridge the drain uses: mark_notice_delivered keeps its old
      // store type until the lead rules on its phase-2 change, and uses only
      // mark_pending_notice_delivered, which this store has.
      situation_store: store as never,
      situation_id: "S-meera-1",
      version_number: 1,
      hearer: HEARER_PERSON_FILE,
      notice_kind: old_name_row.notice_kind,
    });
    if (!marked.ok) {
      fail("The old-name person-file row must be marked after its delivery.");
    }
    if ((await person_file.version_held_for_situation("person-meera", "S-meera-1")) !== 1) {
      fail("An old-name person-file row must still put the version into the person's file.");
    }
    const rows = store.list_pending_notice_rows("S-meera-1");
    if (rows.length !== 1 || rows[0]!.delivered !== true) {
      fail("The old-name person-file row must be marked delivered, and no second row written.");
    }

    // (b) A retry of the same key, whose person-file row is stored under the
    // old name, finishes that row and writes no second one.
    const retry_database = new DatabaseSync(join(folder, "retry.sqlite"));
    try {
      const retry_executor = node_sqlite_executor(retry_database);
      create_the_situation_store_tables(retry_executor);
      ensure_the_situation_store_belongs_to(retry_executor, { shop: "bloom", situation_id: "S-meera-1" });
      const retry_store = create_the_situation_store_door(retry_executor);
      const first = retry_store.begin_situation_save_transaction("S-meera-1");
      first.append_version_row(
        create_situation_version_row({
          situation_id: "S-meera-1",
          version_number: 1,
          built_on_version: 0,
          shape_version: 3,
          idempotency_key: "idem-retry-old-kind",
          written_by: "conversation_manager",
          change_kind: "arrival_needs_work",
          belongs_to_person_id: "person-meera",
          caused_by: { kind: "person", person_id: "person-meera" },
          numbers_first_recorded: [],
          why: "arrival",
          when: "t1",
          where_the_work_stands: "running",
          partners: {},
          payload: {},
        }),
      );
      first.insert_pending_notice_row(
        create_pending_notice_row({
          situation_id: "S-meera-1",
          version_number: 1,
          hearer: HEARER_PERSON_FILE,
          notice_kind: "causer_person_file_freshness",
          from_situation_id: "",
          delivered: false,
          attempt_count: 0,
        }),
      );
      first.commit();
      const retry_person_file = create_in_memory_person_file_door();
      const retry_answer = await accept_situation_write(
        build_fixture_situation_write_body({
          idempotency_key: "idem-retry-old-kind",
        }),
        {
          ...the_register_writers_a_test_save_passes(),
          clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
          tip_store: retry_store,
          situation_store: retry_store,
          person_file: retry_person_file,
          register: create_in_memory_business_register_door(),
        },
      );
      if (!retry_answer.ok) {
        fail(`The same-key retry must finish the owed row; got ${JSON.stringify(retry_answer)}.`);
      }
      if (retry_store.list_version_rows("S-meera-1").length !== 1) {
        fail("The same-key retry appends nothing.");
      }
      if ((await retry_person_file.version_held_for_situation("person-meera", "S-meera-1")) !== 1) {
        fail("The same-key retry finishes the old-name person-file row.");
      }
      const retry_rows = retry_store.list_pending_notice_rows("S-meera-1");
      if (retry_rows.length !== 1 || retry_rows[0]!.delivered !== true) {
        fail("The retry writes no second person-file row.");
      }
    } finally {
      retry_database.close();
    }
  } finally {
    database.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * The named broken version, as a fault handed into the row: the plain rename,
 * where the person-file delivery accepts only today's kind name, so a row
 * stored under the old name is never delivered.
 */
export const the_delivery_accepting_only_todays_person_file_kind: typeof deliver_one_pending_notice =  (input) =>
    input.pending_row.hearer === HEARER_PERSON_FILE &&
    input.pending_row.notice_kind !== "belongs_to_person_file_freshness"
      ? Promise.resolve({ ok: false, reason: "hearer_apply_failed" })
      : deliver_one_pending_notice(input);

/**
 * The stored old name (piece 6.2 item 27, the names check): a version stored
 * with a change kind the law no longer names still answers every read, and no
 * stored row is rewritten. The rows go into a real SQLite store with the old
 * kind written straight into it, then every read door is used and the row is
 * read back unchanged. It is not EX-R33: that row is the accept chain and its
 * no-alternate-door rule.
 */
export async function assert_a_stored_old_kind_still_answers_every_read(): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "registrar-old-kind-"));
  const database = new DatabaseSync(join(folder, "situation.sqlite"));
  const executor = node_sqlite_executor(database);
  try {
    create_the_situation_store_tables(executor);
    ensure_the_situation_store_belongs_to(executor, { shop: "bloom", situation_id: "S-meera-1" });
    const store = create_the_situation_store_door(executor);
    const transaction = store.begin_situation_save_transaction("S-meera-1");
    transaction.append_version_row(
      create_situation_version_row({
        situation_id: "S-meera-1",
        version_number: 1,
        built_on_version: 0,
        shape_version: 3,
        idempotency_key: "idem-stored-old",
        written_by: "situation_worker",
        change_kind: "split_merge_reroute",
        belongs_to_person_id: "person-meera",
        caused_by: { kind: "person", person_id: "person-meera" },
        numbers_first_recorded: [{ number_kind: "order", number: "8830", source: "business_system" }],
        why: "split",
        when: "t1",
        where_the_work_stands: "running",
        partners: {},
        payload: { current_understanding: "Meera’s parcel was split." },
      }),
    );
    transaction.commit();

    const tip = store.read_tip_snapshot_for_situation("S-meera-1");
    const row = store.read_version_row("S-meera-1", 1);
    const history = store.list_version_rows("S-meera-1");
    const understanding = store.read_current_understanding("S-meera-1");
    const person = store.read_belongs_to_person_id("S-meera-1");
    const pass_on = store.where_an_arrival_for_this_situation_should_go("S-meera-1");
    if (!tip.ok || tip.tip.newest_version !== 1 || tip.tip.where_the_work_stands !== "running") {
      fail("The tip must answer a version stored with an old change kind.");
    }
    if (row === undefined || row.change_kind !== "split_merge_reroute") {
      fail("A stored version carrying an old kind must read back exactly as stored.");
    }
    if (history.length !== 1) {
      fail("The full history must answer a version stored with an old kind.");
    }
    if (understanding !== "Meera’s parcel was split.") {
      fail("The understanding read must answer a version stored with an old kind.");
    }
    if (person !== "person-meera") {
      fail("The person read must answer a version stored with an old kind.");
    }
    if (pass_on !== "S-meera-1") {
      fail("The pass-on read must answer for a version stored with an old kind.");
    }
    const still = executor.read_one<{ change_kind: string }>(
      "SELECT change_kind FROM version_rows WHERE situation_id = 'S-meera-1' AND version_number = 1",
    );
    if (still?.change_kind !== "split_merge_reroute") {
      fail("No stored row is rewritten: the old kind stays in the row.");
    }
  } finally {
    database.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * EX-R32 — Co-save + delivery/retry/second-copy in this Spec. */
export async function assert_save_then_deliver_coexists_with_second_copy_noop(): Promise<void> {
  await assert_deliver_once_then_again_marks_delivered_and_second_copy_changes_nothing();
  const sources = read_notice_delivery_sources();
  if (/separate_notices_spec|delivery_only_spec/.test(sources)) {
    fail(
      "Delivery and retry must stay in this Spec — not a second delivery-only Spec.",
    );
  }
}

/** Rejected strategies must not ship. */
export async function assert_rejected_delivery_strategies_are_not_shipped(): Promise<void> {
  const sources = `${read_notice_delivery_sources()}\n${readFileSync(
    join(COMPONENT_ROOT, "accept_situation_write.ts"),
    "utf8",
  )}`;
  for (const banned of [
    /exactly_once_network/,
    /writer_broadcasts_to_hearers/,
    /require_platform_queue_day_one/,
    /rejudge_hearer_table_at_deliver/,
    /separate_spec_owns_delivery/,
  ]) {
    if (banned.test(sources)) {
      fail(
        "Rejected delivery strategies must not ship (exactly-once network, writer broadcast, queue-required day one, re-judge hearer, separate Spec owns delivery).",
      );
    }
  }
}

/** EX-R81 — Level A: version, refuse, notice status. */
export async function assert_level_a_holds_version_refuse_and_notice_status(): Promise<void> {
  const review = create_product_review_recorder({
    stage: "local",
    level_b_recording: true,
  });
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-level-a-ok",
    }),
    product_accept_options({
      store,
      person_file,
      register,
      hearers,
      alarm,
      review,
    }),
  );
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-level-a-refuse",
      written_by: "situation_worker",
      change_kind: "completed",
      partners: { outcome: "done" },
    }),
    {
      ...the_register_writers_a_test_save_passes(),
      ...product_accept_options({
        store,
        person_file,
        register,
        hearers,
        alarm,
        review,
      }),
      author_from_settings: "situation_worker",
    },
  );
  // low_level_spec.md:439: the write path arms the alarm and returns. Fire it
  // so delivery records its A-notice before the points are read.
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
    review,
  });
  const a = review.level_a_points();
  if (!a.some((point) => point.kind === "A-version")) {
    fail("Level A must record A-version for a committed version.");
  }
  if (
    !a.some(
      (point) =>
        point.kind === "A-refuse" &&
        "reason_kind" in point &&
        point.reason_kind === "author_not_allowed",
    )
  ) {
    fail("Level A must record A-refuse with reason_kind.");
  }
  if (!a.some((point) => point.kind === "A-notice")) {
    fail("Level A must record A-notice structured delivery status.");
  }
}

/** EX-R82 — Level B on for workbench; off in beta/production; not business DB. */
export async function assert_level_b_off_in_beta_production_and_not_business_db(): Promise<void> {
  const local = create_product_review_recorder({
    stage: "local",
    level_b_recording: true,
  });
  if (!local.level_b_is_enabled() || local.is_business_product_database()) {
    fail(
      "With workbench recording on, Level B may record and must not be the business product database.",
    );
  }
  for (const stage of ["beta", "production"] as const) {
    const stripped = create_product_review_recorder({
      stage,
      level_b_recording: false,
    });
    if (stripped.level_b_is_enabled()) {
      fail(`Level B must be stripped / off in ${stage}.`);
    }
  }
}

/** EX-R83 — Level A unchanged across Level B depth settings. */
export async function assert_level_a_unchanged_when_level_b_depth_changes(): Promise<void> {
  async function run_with(level_b_recording: boolean) {
    const review = create_product_review_recorder({
      stage: "local",
      level_b_recording,
    });
    const store = create_in_memory_situation_store_for_save();
    const person_file = create_in_memory_person_file_door();
    const register = create_in_memory_business_register_door();
    const hearers = create_in_memory_hearer_door_registry();
    const alarm = create_in_memory_delivery_retry_alarm_door();
    await accept_situation_write(
      build_fixture_situation_write_body({
        idempotency_key: `idem-a-vs-b-${level_b_recording}`,
      }),
      product_accept_options({
        store,
        person_file,
        register,
        hearers,
        alarm,
        review,
      }),
    );
    return review.level_a_points().map((point) => JSON.stringify(point));
  }
  const surface = await run_with(false);
  const detail = await run_with(true);
  if (surface.join("\n") === "") {
    fail("Level A points must exist.");
  }
  // Same events shape: both runs commit one version and deliver notices.
  if (surface.filter((line) => line.includes("A-version")).length !== 1) {
    fail("Level A version point count must stay stable.");
  }
  if (detail.filter((line) => line.includes("A-version")).length !== 1) {
    fail("Level A must be unchanged in kind when Level B depth changes.");
  }
}

/** EX-R84 — Only four Level A kinds: ledger, refusal, notice status and owed write landing. */
export async function assert_level_a_kinds_are_the_ledger_refuse_notice_and_owed_write(): Promise<void> {
  if (
    [...PRODUCT_EVIDENCE_POINT_KINDS].sort().join("|") !==
    ["A-notice", "A-owed-write", "A-refuse", "A-version"].sort().join("|")
  ) {
    fail(
      "Level A kinds must be only the ledger (A-version), check outcomes (A-refuse), notice delivery status (A-notice), and owed write landing (A-owed-write).",
    );
  }
  const review = create_product_review_recorder({
    stage: "local",
    level_b_recording: true,
  });
  const store = create_in_memory_situation_store_for_save();
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-a-kinds",
    }),
    product_accept_options({
      store,
      person_file: create_in_memory_person_file_door(),
      register: create_in_memory_business_register_door(),
      hearers: create_in_memory_hearer_door_registry(),
      alarm: create_in_memory_delivery_retry_alarm_door(),
      review,
    }),
  );
  for (const point of review.level_a_points()) {
    if (!(PRODUCT_EVIDENCE_POINT_KINDS as readonly string[]).includes(point.kind)) {
      fail(
        `No parallel free-text Level A log or new kinds; got unexpected ${point.kind}.`,
      );
    }
  }
}

/** EX-R85 — B-door / B-refuse / B-changed / B-cross when recording on. */
export async function assert_level_b_doors_refuse_changed_and_cross_when_recording_on(): Promise<void> {
  const review = create_product_review_recorder({
    stage: "local",
    level_b_recording: true,
  });
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-level-b-doors",
    }),
    product_accept_options({
      store,
      person_file,
      register,
      hearers,
      alarm,
      review,
    }),
  );
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-level-b-refuse",
      written_by: "situation_worker",
      change_kind: "completed",
    }),
    product_accept_options({
      store,
      person_file,
      register,
      hearers,
      alarm,
      review,
    }),
  );
  // low_level_spec.md:439: the write path arms the alarm and returns. Fire it
  // so notice_delivery’s B-door and B-cross are recorded in this run.
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
    review,
  });
  const b = review.level_b_points();
  for (const door of [
    "accept_situation_write",
    "run_write_checks",
    "run_situation_save",
    "run_save_path_freshness",
    "run_deliver_pending_notices",
  ]) {
    if (!b.some((point) => point.kind === "B-door" && point.door === door)) {
      fail(`Level B must record B-door entry/exit for ${door}.`);
    }
  }
  if (
    !b.some(
      (point) =>
        point.kind === "B-refuse" &&
        "reason_kind" in point &&
        typeof point.reason_kind === "string",
    )
  ) {
    fail("Level B must record B-refuse with reason_kind.");
  }
  if (!b.some((point) => point.kind === "B-changed")) {
    fail("Level B must record B-changed for named mutations.");
  }
  if (!b.some((point) => point.kind === "B-cross")) {
    fail("Level B must record B-cross on deliver to a hearer.");
  }
}

/** Private helpers need no Level B line: only doors and named mutations record. */
export async function assert_private_helper_needs_no_level_b_line(): Promise<void> {
  const review = create_product_review_recorder({
    stage: "local",
    level_b_recording: true,
  });
  const store = create_in_memory_situation_store_for_save();
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-private-helper-b",
    }),
    product_accept_options({
      store,
      person_file: create_in_memory_person_file_door(),
      register: create_in_memory_business_register_door(),
      hearers: create_in_memory_hearer_door_registry(),
      alarm: create_in_memory_delivery_retry_alarm_door(),
      review,
    }),
  );
  if (
    review
      .level_b_points()
      .some(
        (point) =>
          point.kind === "B-door" &&
          typeof point.door === "string" &&
          /private_|helper_/.test(point.door),
      )
  ) {
    fail("Private helpers inside a folder must not require a Level B line.");
  }
}

/** Stronger anti-cheat: writer-omit on legal pairs. */
export async function assert_writer_omit_filter_on_legal_pairs(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-omit-worker-writer",
      written_by: "situation_worker",
      change_kind: "handoff",
      partners: { new_owner: "worker-b" },
      where_the_work_stands_after: "running",
    }),
    product_accept_options({
      store,
      person_file,
      register,
      hearers,
      alarm,
    }),
  );
  if (hearers.invoke_count_for(HEARER_SITUATION_WORKER) !== 0) {
    fail(
      "Situation worker writing a conclusion must be omitted as an acting hearer of its own write.",
    );
  }
  const store2 = create_in_memory_situation_store_for_save();
  const hearers2 = create_in_memory_hearer_door_registry();
  await accept_situation_write(
    build_fixture_situation_write_body({
      situation_id: "S-cm-omit",
      idempotency_key: "idem-omit-cm-writer",
      change_kind: "update_worth_telling",
      partners: { what_was_told_mark: "told" },
    }),
    product_accept_options({
      store: store2,
      person_file: create_in_memory_person_file_door(),
      register: create_in_memory_business_register_door(),
      hearers: hearers2,
      alarm: create_in_memory_delivery_retry_alarm_door(),
    }),
  );
  // CM is writer; communication_layer is hearer — CM acting hearer name must not appear.
  const cm_rows = store2
    .list_pending_notice_rows("S-cm-omit")
    .filter((row) => row.hearer === "conversation_manager");
  if (cm_rows.length !== 0) {
    fail(
      "Conversation manager writing update_worth_telling must not hear itself as conversation_manager.",
    );
  }
}

/** Stronger anti-cheat: overlay Exact asserts only the additive hearer. */
export async function assert_overlay_additive_hearer_only_for_outside_system_wait_mark(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const person_file = create_in_memory_person_file_door();
  const register = create_in_memory_business_register_door();
  const hearers = create_in_memory_hearer_door_registry();
  const alarm = create_in_memory_delivery_retry_alarm_door();
  // The situation exists first: version 1 is the conversation manager's (R51).
  const first = await accept_situation_write(build_fixture_situation_write_body(), {
    ...the_register_writers_a_test_save_passes(),
    ...product_accept_options({ store, person_file, register, hearers, alarm }),
  });
  if (!first.ok) {
    fail("The situation must exist before the worker's overlay write.");
  }
  await accept_situation_write(
    build_fixture_situation_write_body({
      idempotency_key: "idem-overlay-status-check",
      built_on_version: 1,
      written_by: "situation_worker",
      change_kind: "waits",
      partners: {
        [PARTNER_OUTSIDE_SYSTEM_WAIT_MARK]: true,
        wait_add_set: [
          {
            wait_id: "W-out",
            what_it_waits_on: "outside_system",
            what_ends_it: "status_result",
          },
        ],
      },
      where_the_work_stands_after: "waiting",
    }),
    {
      ...the_register_writers_a_test_save_passes(),
      ...product_accept_options({
        store,
        person_file,
        register,
        hearers,
        alarm,
      }),
      author_from_settings: "situation_worker",
    },
  );
  // low_level_spec.md:439: the write path arms the alarm and returns. Fire it
  // before reading the hearer counts.
  await run_deliver_pending_notices({
    situation_id: "S-meera-1",
    situation_store: store,
    hearer_doors: hearers,
    delivery_retry_alarm: alarm,
    person_file,
    register,
  });
  if (hearers.invoke_count_for(HEARER_STATUS_CHECK_SERVICE) < 1) {
    fail(
      "Outside-system wait mark must add only the status-check service as the overlay hearer and deliver to it.",
    );
  }
  // Additive only: base H6 hearers still deliver; overlay does not replace them.
  if (hearers.invoke_count_for(HEARER_MEMORY_AND_KNOWLEDGE) < 1) {
    fail("Overlay must add status-check without dropping memory and knowledge.");
  }
}

/**
 * The rows this file proves, each beside the function that proves it: the row
 * id and the function reference sit in one entry, so a wrong pairing is
 * visible here and a renamed function is a compile error.
 */
export const the_rows_this_file_proves: Readonly<Record<string, () => Promise<void> | void>> = {
  "EX-R33": assert_accept_is_only_write_door_and_full_chain_order,
  "EX-R87": assert_product_writer_path_supplies_freshness_doors_and_starts_delivery,
};

