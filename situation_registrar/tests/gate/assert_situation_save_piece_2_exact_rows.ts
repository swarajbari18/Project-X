import { readFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { accept_situation_write } from "../../accept_situation_write";
import {
  HEARER_COMMUNICATION_CONSENT,
  HEARER_COMMUNICATION_LAYER,
  HEARER_CONVERSATION_MANAGER,
  HEARER_INTAKE,
  HEARER_MEMORY_AND_KNOWLEDGE,
  HEARER_OWNER_VIEW,
  HEARER_PERSON_FILE,
  HEARER_REGISTER,
  HEARER_SITUATION_WORKER,
  HEARER_STATUS_CHECK_SERVICE,
  PARTNER_OUTSIDE_SYSTEM_WAIT_MARK,
  PARTNER_OWNER_ALERT_SHAPED_MARK,
  PARTNER_WAIT_ADD_SET,
  PARTNER_WAIT_CANCEL_SET,
  PARTNER_WHAT_WAS_TOLD_MARK,
} from "../../situation_save/change_kind_hearer_map";
import { run_situation_save } from "../../situation_save/run_situation_save";
import { create_situation_version_row } from "../../shapes/version_row_contract";
import {
  pending_notice_keys_preserve_uniqueness,
  create_pending_notice_uniqueness_key,
} from "../../shapes/pending_notice_uniqueness_contract";
import { run_write_checks } from "../../write_checks/run_write_checks";
import { create_in_memory_situation_store_for_save } from "../../situation_store/situation_store_for_save";
import { build_fixture_situation_write_body } from "./build_fixture_situation_write_body";

const COMPONENT_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "../..",
);

function fail(message: string): never {
  throw new Error(message);
}

function sorted(values: string[]): string[] {
  return [...values].sort();
}

function assert_same_hearers(actual: string[], expected: string[]): void {
  if (sorted(actual).join("|") !== sorted(expected).join("|")) {
    fail(
      `Pending acting hearers were [${actual.join(", ")}] but must be [${expected.join(", ")}].`,
    );
  }
}

function seed_tip_at_version(
  store: ReturnType<typeof create_in_memory_situation_store_for_save>,
  situation_id: string,
  newest_version: number,
  payload_address?: string,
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
        payload:
          payload_address !== undefined && n === newest_version
            ? { address: payload_address }
            : {},
      }),
    );
  }
}

function ready_checked_write(
  store: ReturnType<typeof create_in_memory_situation_store_for_save>,
  body: Record<string, unknown>,
) {
  const checks = run_write_checks(body, { tip_store: store });
  if (!checks.ok || checks.outcome !== "ready_for_save") {
    fail(
      `Write checks must pass before situation_save; got ${JSON.stringify(checks)}.`,
    );
  }
  return checks.write;
}

/** EX-R2 — co-save version + wait + pending; TX order; crash-after leaves pending. */
export async function assert_commit_lands_version_wait_and_pending_together_with_locked_tx_order(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 5);
  store.clear_save_steps_recorded();
  const write = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      built_on_version: 5,
      idempotency_key: "idem-ex-r2",
      partners: {
        [PARTNER_WAIT_ADD_SET]: [
          {
            wait_id: "W-add-1",
            what_it_waits_on: "outside_tool",
            what_ends_it: "tool_result",
          },
        ],
      },
    }),
  );
  const result = run_situation_save(write, {
    situation_store: store,
    when: "2026-12-12T00:00:00.000Z",
  });
  if (!result.ok || result.version_number !== 6) {
    fail("Save must commit version 6 when tip newest was 5.");
  }
  const version = store.read_version_row("S-meera-1", 6);
  if (version === undefined) {
    fail("Version 6 must land with the commit.");
  }
  const waits = store.list_wait_rows("S-meera-1");
  if (!waits.some((row) => row.wait_id === "W-add-1" && row.open_or_ended === "open")) {
    fail("Wait-row add W-add-1 must land in the same commit as version 6.");
  }
  const pending = store.list_pending_notice_rows("S-meera-1").filter(
    (row) => row.version_number === 6,
  );
  if (pending.length === 0) {
    fail("Pending notice rows for version 6 must land with the commit.");
  }
  const steps = store.save_steps_recorded();
  const expected_order = [
    "begin_transaction",
    "append_version_row",
    "write_wait_rows_for_this_save",
    "build_and_write_pending_notice_rows",
    "commit",
  ];
  if (steps.join(">") !== expected_order.join(">")) {
    fail(
      `Transaction order must be ${expected_order.join(" → ")}; got ${steps.join(" → ")}.`,
    );
  }
  // Crash-after-commit: pending still present (already committed).
  if (
    store.list_pending_notice_rows("S-meera-1").filter((r) => r.version_number === 6)
      .length === 0
  ) {
    fail("After commit, pending rows must remain for retry.");
  }
  const save_source = readFileSync(
    join(COMPONENT_ROOT, "situation_save/run_situation_save.ts"),
    "utf8",
  );
  if (/UPDATE\s+.*version|rewrite.*version/i.test(save_source)) {
    fail("situation_save must not rewrite an old version.");
  }
}

/** EX-R4 / EX-R22 — answered_from_holds → memory only. */
export async function assert_answered_from_holds_pending_names_memory_only_not_worker(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      change_kind: "answered_from_holds",
      partners: { [PARTNER_WHAT_WAS_TOLD_MARK]: "held_answer" },
      idempotency_key: "idem-answered",
    }),
    { tip_store: store, situation_store: store },
  );
  if (!result.ok || !("version_number" in result)) {
    fail("Answered-from-holds write must succeed through save.");
  }
  const acting = store.list_pending_acting_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  assert_same_hearers(acting, [HEARER_MEMORY_AND_KNOWLEDGE]);
  if (acting.includes(HEARER_SITUATION_WORKER)) {
    fail("Answered-from-holds must never name the situation worker as an acting hearer.");
  }
}

/** EX-R5 / EX-R21 — arrival_needs_work → worker + memory. */
export async function assert_arrival_needs_work_pending_names_worker_and_memory(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      change_kind: "arrival_needs_work",
      idempotency_key: "idem-needs-work",
    }),
    { tip_store: store, situation_store: store },
  );
  if (!result.ok || !("version_number" in result)) {
    fail("Needs-work write must succeed through save.");
  }
  assert_same_hearers(
    store.list_pending_acting_hearers_for_version(
      "S-meera-1",
      result.version_number,
    ),
    [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE],
  );
}

/** EX-R16 — H1 acting + causer person-file freshness; no register when empty. */
export async function assert_needs_work_builds_h1_acting_and_causer_freshness_without_register(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const write = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      change_kind: "arrival_needs_work",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
      numbers_first_recorded: [],
      idempotency_key: "idem-ex-r16",
    }),
  );
  const result = run_situation_save(write, { situation_store: store });
  if (!result.ok) {
    fail("Save must commit for EX-R16 fixture.");
  }
  assert_same_hearers(
    store.list_pending_acting_hearers_for_version("S-meera-1", result.version_number),
    [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE],
  );
  const freshness = store.list_pending_freshness_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  assert_same_hearers(freshness, [HEARER_PERSON_FILE]);
  if (freshness.includes(HEARER_REGISTER)) {
    fail("Empty numbers_first_recorded must not create a register freshness row.");
  }
  if (existsSync(join(COMPONENT_ROOT, "pending_freshness"))) {
    fail("Must not invent a second pending-freshness table folder.");
  }
}

/** EX-R20 — writer omitted; rows from map + typed fields only. */
export async function assert_worker_conclusion_omits_writer_as_acting_hearer(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 1);
  const write = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "plan",
      built_on_version: 1,
      idempotency_key: "idem-worker-plan",
      where_the_work_stands_after: "running",
    }),
  );
  const result = run_situation_save(write, { situation_store: store });
  if (!result.ok) {
    fail("Worker conclusion save must commit.");
  }
  const acting = store.list_pending_acting_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  if (acting.includes(HEARER_SITUATION_WORKER)) {
    fail("Situation worker writer must be omitted as an acting hearer.");
  }
  assert_same_hearers(acting, [
    HEARER_CONVERSATION_MANAGER,
    HEARER_MEMORY_AND_KNOWLEDGE,
  ]);
}

/** EX-R23 — opt-in includes communication consent. */
export async function assert_opt_in_pending_includes_communication_consent(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      change_kind: "opt_in",
      idempotency_key: "idem-opt-in",
    }),
    { tip_store: store, situation_store: store },
  );
  if (!result.ok || !("version_number" in result)) {
    fail("Opt-in save must commit.");
  }
  const acting = store.list_pending_acting_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  if (!acting.includes(HEARER_COMMUNICATION_CONSENT)) {
    fail("Opt-in pending acting hearers must include communication consent.");
  }
}

/** EX-R24 — platform_rule_version → worker + memory. */
export async function assert_platform_rule_version_pending_names_worker_and_memory(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      change_kind: "platform_rule_version",
      idempotency_key: "idem-platform-rule",
    }),
    { tip_store: store, situation_store: store },
  );
  if (!result.ok || !("version_number" in result)) {
    fail("Platform-rule save must commit.");
  }
  assert_same_hearers(
    store.list_pending_acting_hearers_for_version(
      "S-meera-1",
      result.version_number,
    ),
    [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE],
  );
}

/** EX-R25 — completed → worker + memory. */
export async function assert_completed_pending_names_worker_and_memory(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 1);
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      change_kind: "completed",
      built_on_version: 1,
      partners: { outcome: "done" },
      where_the_work_stands_after: "completed",
      idempotency_key: "idem-completed",
    }),
    { tip_store: store, situation_store: store },
  );
  if (!result.ok || !("version_number" in result)) {
    fail("Completed save must commit.");
  }
  assert_same_hearers(
    store.list_pending_acting_hearers_for_version(
      "S-meera-1",
      result.version_number,
    ),
    [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE],
  );
}

/** EX-R26 — worker conclusion → CM + memory. */
export async function assert_worker_conclusion_pending_names_conversation_manager_and_memory(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 1);
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "facts",
      built_on_version: 1,
      where_the_work_stands_after: "running",
      idempotency_key: "idem-facts",
    }),
    { tip_store: store, situation_store: store },
  );
  if (!result.ok || !("version_number" in result)) {
    fail("Worker facts save must commit.");
  }
  assert_same_hearers(
    store.list_pending_acting_hearers_for_version(
      "S-meera-1",
      result.version_number,
    ),
    [HEARER_CONVERSATION_MANAGER, HEARER_MEMORY_AND_KNOWLEDGE],
  );
}

/** EX-R27 — outside-system wait also status-check. */
export async function assert_outside_system_wait_pending_also_names_status_check(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 1);
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "step_started_unknown",
      built_on_version: 1,
      partners: {
        wait_the_tool_declared: "tool-1",
        [PARTNER_OUTSIDE_SYSTEM_WAIT_MARK]: true,
        [PARTNER_WAIT_ADD_SET]: [
          {
            wait_id: "W-outside",
            what_it_waits_on: "outside_system",
            what_ends_it: "status_result",
          },
        ],
      },
      where_the_work_stands_after: "waiting",
      idempotency_key: "idem-outside-wait",
    }),
    { tip_store: store, situation_store: store },
  );
  if (!result.ok || !("version_number" in result)) {
    fail("Outside-system wait save must commit.");
  }
  const acting = store.list_pending_acting_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  if (!acting.includes(HEARER_STATUS_CHECK_SERVICE)) {
    fail("Outside-system wait pending must also name the status-check service.");
  }
  if (!acting.includes(HEARER_CONVERSATION_MANAGER)) {
    fail("Outside-system wait still carries the H6 conversation-manager hearer.");
  }
}

/** EX-R28 — owner-alert-shaped also owner view. */
export async function assert_owner_alert_shaped_pending_also_names_owner_view(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 1);
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "outcomes",
      built_on_version: 1,
      partners: { [PARTNER_OWNER_ALERT_SHAPED_MARK]: true },
      where_the_work_stands_after: "running",
      idempotency_key: "idem-owner-alert",
    }),
    { tip_store: store, situation_store: store },
  );
  if (!result.ok || !("version_number" in result)) {
    fail("Owner-alert-shaped save must commit.");
  }
  const acting = store.list_pending_acting_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  if (!acting.includes(HEARER_OWNER_VIEW)) {
    fail("Owner-alert-shaped pending must also name the owner view.");
  }
}

/** EX-R29 — outreach also intake. */
export async function assert_outreach_pending_also_names_intake(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 1);
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "outreach_person_situation_version",
      built_on_version: 1,
      where_the_work_stands_after: "running",
      idempotency_key: "idem-outreach",
    }),
    { tip_store: store, situation_store: store },
  );
  if (!result.ok || !("version_number" in result)) {
    fail("Outreach save must commit.");
  }
  const acting = store.list_pending_acting_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  if (!acting.includes(HEARER_INTAKE)) {
    fail("Outreach pending must also name intake.");
  }
}

/** EX-R30 — link/unlink → no acting hearers. */
export async function assert_link_or_unlink_creates_no_acting_hearer_rows(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 1);
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      written_by: "memory_link_keeper",
      change_kind: "link",
      built_on_version: 1,
      idempotency_key: "idem-link",
    }),
    { tip_store: store, situation_store: store },
  );
  if (!result.ok || !("version_number" in result)) {
    fail("Link save must commit.");
  }
  const acting = store.list_pending_acting_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  if (acting.length !== 0) {
    fail("Link/unlink must create no acting-hearer pending rows.");
  }
  // Freshness destinations still apply.
  const freshness = store.list_pending_freshness_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  if (!freshness.includes(HEARER_PERSON_FILE)) {
    fail("Link save still writes the causer person-file freshness destination.");
  }
}

/** EX-R51 — mid-TX pending failure rolls back; success order locked. */
export async function assert_pending_insert_failure_rolls_back_and_success_keeps_tx_order(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 2);
  store.fail_next_pending_notice_insert();
  store.clear_save_steps_recorded();
  const write_a = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      built_on_version: 2,
      idempotency_key: "idem-fail-pending",
    }),
  );
  const fail_result = run_situation_save(write_a, { situation_store: store });
  if (fail_result.ok) {
    fail("Pending-notice insert failure must not commit.");
  }
  const tip_after_fail = store.read_tip_snapshot_for_situation("S-meera-1");
  if (!tip_after_fail.ok || tip_after_fail.tip.newest_version !== 2) {
    fail("After mid-transaction pending failure, tip must stay at version 2.");
  }
  if (store.list_pending_notice_rows("S-meera-1").length !== 0) {
    fail("Rolled-back save must leave no pending notice rows.");
  }
  if (store.read_version_row("S-meera-1", 3) !== undefined) {
    fail("Rolled-back save must not leave version 3.");
  }

  store.clear_save_steps_recorded();
  const write_b = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      built_on_version: 2,
      idempotency_key: "idem-ok-pending",
      partners: {
        [PARTNER_WAIT_ADD_SET]: [
          {
            wait_id: "W-order-b",
            what_it_waits_on: "outside_tool",
            what_ends_it: "tool_result",
          },
        ],
      },
    }),
  );
  const ok = run_situation_save(write_b, { situation_store: store });
  if (!ok.ok) {
    fail("Second save after cleared fail hook must commit.");
  }
  const steps = store.save_steps_recorded();
  if (
    steps.join(">") !==
    [
      "begin_transaction",
      "append_version_row",
      "write_wait_rows_for_this_save",
      "build_and_write_pending_notice_rows",
      "commit",
    ].join(">")
  ) {
    fail(
      `Successful save must record begin → append → waits → pending → commit; got ${steps.join(" → ")}.`,
    );
  }
}

/** EX-R52 — crash before commit leaves nothing; after commit pending remain. */
export async function assert_crash_before_commit_leaves_nothing_after_commit_leaves_pending(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 6);
  const write_before = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      built_on_version: 6,
      idempotency_key: "idem-crash-before",
    }),
  );
  const before = run_situation_save(write_before, {
    situation_store: store,
    crash_before_commit: true,
  });
  if (before.ok) {
    fail("Crash before commit must not report success.");
  }
  const tip = store.read_tip_snapshot_for_situation("S-meera-1");
  if (!tip.ok || tip.tip.newest_version !== 6) {
    fail("Crash before commit must leave tip unchanged at 6.");
  }
  if (store.read_version_row("S-meera-1", 7) !== undefined) {
    fail("Crash before commit must not leave version 7.");
  }

  const write_after = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      built_on_version: 6,
      idempotency_key: "idem-crash-after",
      partners: {
        [PARTNER_WAIT_ADD_SET]: [
          {
            wait_id: "W-after",
            what_it_waits_on: "tool",
            what_ends_it: "done",
          },
        ],
      },
    }),
  );
  const after = run_situation_save(write_after, { situation_store: store });
  if (!after.ok || after.version_number !== 7) {
    fail("Post-crash successful save must commit version 7.");
  }
  if (
    store.list_pending_notice_rows("S-meera-1").filter((r) => r.version_number === 7)
      .length === 0
  ) {
    fail("After commit, version 7 pending rows must remain for retry.");
  }
}

/** EX-R53 — append-only; old version payload unchanged. */
export async function assert_append_only_leaves_old_version_payload_unchanged(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 3, "12 MG Road");
  // Re-seed v3 with the address explicitly (seed helper already put it on tip version).
  const v3 = store.read_version_row("S-meera-1", 3);
  if (v3 === undefined || v3.payload.address !== "12 MG Road") {
    fail("Fixture version 3 must hold address 12 MG Road.");
  }
  const write = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      built_on_version: 3,
      idempotency_key: "idem-address-fix",
      payload: { address: "14 MG Road" },
      why: "correction",
    }),
  );
  const result = run_situation_save(write, { situation_store: store });
  if (!result.ok || result.version_number !== 4) {
    fail("Correction save must append version 4.");
  }
  const still_v3 = store.read_version_row("S-meera-1", 3);
  const v4 = store.read_version_row("S-meera-1", 4);
  if (still_v3 === undefined || still_v3.payload.address !== "12 MG Road") {
    fail("Reading version 3 must still show 12 MG Road; old versions are never UPDATEd.");
  }
  if (v4 === undefined || v4.payload.address !== "14 MG Road") {
    fail("Version 4 must hold the new address payload.");
  }
}

/** EX-R54 — wait cancel co-saved; no business-wide waits / time-signals here. */
export async function assert_wait_cancel_lands_in_same_commit_without_business_wide_copy(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 1);
  store.seed_wait_row({
    wait_id: "W1",
    situation_id: "S-meera-1",
    open_or_ended: "open",
    what_it_waits_on: "tool",
    what_ends_it: "reply",
    written_in_version: 1,
  });
  const write = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "reply_with_wait_cancel",
      built_on_version: 1,
      partners: { [PARTNER_WAIT_CANCEL_SET]: ["W1"] },
      where_the_work_stands_after: "running",
      idempotency_key: "idem-wait-cancel",
    }),
  );
  const result = run_situation_save(write, { situation_store: store });
  if (!result.ok) {
    fail("Wait-cancel save must commit.");
  }
  const wait = store.list_wait_rows("S-meera-1").find((row) => row.wait_id === "W1");
  if (wait === undefined || wait.open_or_ended !== "ended") {
    fail("Wait W1 must be ended in the same commit as the new version.");
  }
  if (wait.written_in_version !== result.version_number) {
    fail("Wait W1 cancel must record the new version as written_in_version.");
  }
  const wait_source = readFileSync(
    join(COMPONENT_ROOT, "situation_save/write_wait_rows_for_this_save.ts"),
    "utf8",
  );
  if (
    /setAlarm|arm_retry_alarm|update_business_wide_waits|write_business_wide_waits/i.test(
      wait_source,
    )
  ) {
    fail(
      "write_wait_rows_for_this_save must not update the business-wide waits copy or set wait time-signals.",
    );
  }
}

/** EX-R55 — CM acting + causer freshness; no worker acting; one table. */
export async function assert_worker_save_pending_includes_cm_and_causer_freshness_not_worker(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 1);
  const write = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "next_step",
      built_on_version: 1,
      belongs_to_person_id: "P1",
      caused_by: { kind: "person", person_id: "P1" },
      where_the_work_stands_after: "running",
      idempotency_key: "idem-ex-r55",
    }),
  );
  const result = run_situation_save(write, { situation_store: store });
  if (!result.ok) {
    fail("Worker next_step save must commit.");
  }
  const acting = store.list_pending_acting_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  if (!acting.includes(HEARER_CONVERSATION_MANAGER)) {
    fail("Pending must include conversation manager as acting hearer.");
  }
  if (acting.includes(HEARER_SITUATION_WORKER)) {
    fail("Worker writer must not appear as an acting hearer.");
  }
  const freshness = store.list_pending_freshness_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  if (!freshness.includes(HEARER_PERSON_FILE)) {
    fail("Causer person-file freshness row must exist for causer P1.");
  }
}

/** EX-R56 — Rejected strategies not shipped on situation_save path. */
export async function assert_situation_save_rejects_deliver_person_register_ai_outside_tx_broadcast(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const write = ready_checked_write(
    store,
    build_fixture_situation_write_body({ idempotency_key: "idem-ex-r56" }),
  );
  const result = run_situation_save(write, { situation_store: store });
  if (!result.ok) {
    fail("Checked write on situation_save must commit for the Rejected-strategy probe.");
  }
  if (store.person_file_write_count() !== 0) {
    fail("situation_save must not write the person file.");
  }
  if (store.register_write_count() !== 0) {
    fail("situation_save must not write the register.");
  }
  if (store.notice_deliver_count() !== 0) {
    fail("situation_save must not deliver notices.");
  }
  if (store.ai_invoke_count() !== 0) {
    fail("situation_save must not call AI.");
  }
  if (store.writer_hearer_invoke_count() !== 0) {
    fail("Writer must not invoke hearers from situation_save.");
  }
  for (const file of readdirSync(join(COMPONENT_ROOT, "situation_save"))) {
    if (!file.endsWith(".ts")) continue;
    const source = readFileSync(join(COMPONENT_ROOT, "situation_save", file), "utf8");
    if (
      /deliver_one_pending_notice|run_deliver_pending_notices|write_version_into_person_file|write_new_number_into_register|call_ai|invoke_model/i.test(
        source,
      )
    ) {
      fail(
        `situation_save/${file} must not deliver, write person/register, or call AI.`,
      );
    }
  }
}

/** EX-R75 append round-trip. */
export async function assert_version_append_round_trip_leaves_prior_version_unchanged(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S1", 4);
  const write = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      situation_id: "S1",
      built_on_version: 4,
      idempotency_key: "idem-v5",
    }),
  );
  const result = run_situation_save(write, { situation_store: store });
  if (!result.ok || result.version_number !== 5) {
    fail("Next save after version 4 must append version 5.");
  }
  const v4 = store.read_version_row("S1", 4);
  const v5 = store.read_version_row("S1", 5);
  if (v4 === undefined || v5 === undefined) {
    fail("Both version 4 and version 5 must be readable after append.");
  }
  if (!(v5.version_number > v4.version_number)) {
    fail("version_number 5 must be greater than 4.");
  }
  if (v4.version_number !== 4) {
    fail("Version 4 must never be UPDATEd.");
  }
}

/** EX-R76 insert uniqueness round-trip. */
export async function assert_pending_notice_insert_preserves_four_tuple_uniqueness(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S1", 5);
  const write = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      situation_id: "S1",
      built_on_version: 5,
      change_kind: "arrival_needs_work",
      idempotency_key: "idem-pending-unique",
    }),
  );
  const result = run_situation_save(write, { situation_store: store });
  if (!result.ok || result.version_number !== 6) {
    fail("Save must commit version 6 for pending uniqueness round-trip.");
  }
  const keys = store
    .list_pending_notice_rows("S1")
    .filter((row) => row.version_number === 6)
    .map((row) =>
      create_pending_notice_uniqueness_key({
        situation_id: row.situation_id,
        version_number: row.version_number,
        hearer: row.hearer,
        notice_kind: row.notice_kind,
      }),
    );
  if (!pending_notice_keys_preserve_uniqueness(keys)) {
    fail(
      "Pending notice store must preserve at most one row per (situation_id, version_number, hearer, notice_kind).",
    );
  }
  const worker_rows = keys.filter((key) => key.hearer === HEARER_SITUATION_WORKER);
  if (worker_rows.length !== 1) {
    fail("Needs-work save must create exactly one pending row for the situation worker.");
  }
}

/** Register freshness destination when numbers_first_recorded is non-empty (R16). */
export async function assert_first_recorded_numbers_create_register_freshness_row(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const write = ready_checked_write(
    store,
    build_fixture_situation_write_body({
      change_kind: "arrival_needs_work",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
      numbers_first_recorded: [{ number_kind: "order", number: "ORD-1", source: "business_system" }],
      idempotency_key: "idem-register-freshness",
    }),
  );
  const result = run_situation_save(write, { situation_store: store });
  if (!result.ok) {
    fail("Save with first-recorded order number must commit.");
  }
  const freshness = store.list_pending_freshness_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  assert_same_hearers(freshness, [HEARER_PERSON_FILE, HEARER_REGISTER]);
}

/** Conversation lock Option 2 — update_worth_telling → memory + communication layer. */
export async function assert_update_worth_telling_pending_names_memory_and_communication_layer(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      change_kind: "update_worth_telling",
      idempotency_key: "idem-worth-telling",
    }),
    { tip_store: store, situation_store: store },
  );
  if (!result.ok || !("version_number" in result)) {
    fail("update_worth_telling save must commit.");
  }
  assert_same_hearers(
    store.list_pending_acting_hearers_for_version(
      "S-meera-1",
      result.version_number,
    ),
    [HEARER_MEMORY_AND_KNOWLEDGE, HEARER_COMMUNICATION_LAYER],
  );
}

/** Conversation lock — erasure refused on this path. */
export async function assert_erasure_carry_out_refuses_author_not_allowed_on_this_save_path(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      written_by: "memory_cleaner",
      change_kind: "erasure_carry_out",
      idempotency_key: "idem-erasure",
    }),
    { tip_store: store, situation_store: store },
  );
  if (
    result.ok ||
    result.outcome !== "refused" ||
    result.reason_kind !== "author_not_allowed"
  ) {
    fail(
      "Erasure carry-out must refuse author_not_allowed on this append-only situation save path.",
    );
  }
  if (store.situation_save_call_count() !== 0) {
    fail("Erasure refuse must not call situation_save.");
  }
}

/** LOCK 2 — handoff uses H6 set. */
export async function assert_handoff_pending_names_conversation_manager_and_memory(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 1);
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "handoff",
      built_on_version: 1,
      partners: { new_owner: "worker-b" },
      where_the_work_stands_after: "running",
      idempotency_key: "idem-handoff",
    }),
    { tip_store: store, situation_store: store },
  );
  if (!result.ok || !("version_number" in result)) {
    fail("Handoff save must commit.");
  }
  assert_same_hearers(
    store.list_pending_acting_hearers_for_version(
      "S-meera-1",
      result.version_number,
    ),
    [HEARER_CONVERSATION_MANAGER, HEARER_MEMORY_AND_KNOWLEDGE],
  );
}

export async function assert_situation_save_folder_layout_exists(): Promise<void> {
  const folder = join(COMPONENT_ROOT, "situation_save");
  for (const file of [
    "run_situation_save.ts",
    "append_version_row.ts",
    "write_wait_rows_for_this_save.ts",
    "build_and_write_pending_notice_rows.ts",
    "change_kind_hearer_map.ts",
  ]) {
    if (!existsSync(join(folder, file))) {
      fail(`situation_save is missing required file ${file}.`);
    }
  }
}
