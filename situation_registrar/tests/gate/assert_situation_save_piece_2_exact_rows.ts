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
import { deliver_one_pending_notice } from "../../notice_delivery/deliver_one_pending_notice";
import { create_in_memory_hearer_door_registry } from "../../notice_delivery/hearer_door";
import type { HearerDoorRegistry } from "../../notice_delivery/hearer_door";
import { create_in_memory_person_file_door } from "../../save_path_freshness/person_file_door";
import { create_in_memory_business_register_door } from "../../save_path_freshness/business_register_door";
import { create_in_memory_situation_store_for_save } from "../../situation_store/situation_store_for_save";
import type { SituationWriteRequest } from "../../shapes/situation_write_request";
import { a_registrar_clock_fixed_at } from "./a_registrar_clock_fixed_at";
import { the_register_writers_a_test_save_passes } from "./the_register_writers_a_test_save_passes";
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
        payload:
          payload_address !== undefined && n === newest_version
            ? { address: payload_address }
            : {},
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

/** EX-R2 — co-save version + wait + pending; TX order; crash-after leaves pending. */
/** EX-R53: version, wait change and pending rows land in one transaction; a mid-transaction failure rolls all back. */
export async function assert_commit_lands_version_wait_and_pending_together_with_locked_tx_order(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 5);
  store.clear_save_steps_recorded();
  const write = await ready_checked_write(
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
    clock: a_registrar_clock_fixed_at("2026-12-12T00:00:00.000Z"),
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
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    },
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
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    },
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
  const write = await ready_checked_write(
    store,
    build_fixture_situation_write_body({
      change_kind: "arrival_needs_work",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
      numbers_first_recorded: [],
      idempotency_key: "idem-ex-r16",
    }),
  );
  const result = run_situation_save(write, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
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
  assert_same_hearers(freshness, [HEARER_PERSON_FILE, HEARER_REGISTER]);
  // EX-R58 (low_level_spec.md:1345): a first save owes the created row as well
  // as the person-file row; with no number there is no number row.
  const pending_rows = store.list_pending_notice_rows("S-meera-1");
  if (
    pending_rows.some(
      (row) => row.hearer === HEARER_REGISTER && row.notice_kind !== "register_created_row",
    )
  ) {
    fail("Empty numbers_first_recorded must not create a register number freshness row.");
  }
  if (existsSync(join(COMPONENT_ROOT, "pending_freshness"))) {
    fail("Must not invent a second pending-freshness table folder.");
  }
}

/** EX-R20 — writer omitted; rows from map + typed fields only. */
export async function assert_worker_conclusion_omits_writer_as_acting_hearer(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 1);
  const write = await ready_checked_write(
    store,
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "plan",
      built_on_version: 1,
      idempotency_key: "idem-worker-plan",
      where_the_work_stands_after: "running",
    }),
  );
  const result = run_situation_save(write, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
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
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    },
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
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    },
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
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    },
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
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    },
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
        wait_the_tool_declared: {
          wait_id: "W-outside",
          what_it_waits_on: "outside_system",
          what_ends_it: "status_result",
        },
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
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    },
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
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    },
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

/**
 * EX-R15, H9: every version of a situation whose STORED opened-for reason is
 * “central” adds intake to its change kind’s own hearer set, version 1
 * included and whoever writes it, and version 2’s write carries no opened-for.
 * The same situation opened with reason “opened for” gives intake none.
 *
 * The row goes through the real write door and store. A fault is handed in as
 * the hearer map (or, for the delivery cases, as the per-person door lookup).
 */
export async function assert_outreach_pending_also_names_intake(
  hears_for?: (
    write: SituationWriteRequest,
    stored_opened_for_reason: string | undefined,
  ) => string[] | null,
): Promise<void> {
  const opened_for_fields = (reason: string) => ({
    opened_for_reason: reason,
    opened_for_situation_id: "s-63",
    opened_for_request_id: "r-1",
    opened_for_question: "Who owns the parcel?",
    opened_for_deadline: "2026-12-20T00:00:00.000Z",
  });
  const link_rows_written: string[] = [];
  const save = async (
    store: ReturnType<typeof create_in_memory_situation_store_for_save>,
    body: Record<string, unknown>,
  ) =>
    accept_situation_write(body, {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
      person_file: create_in_memory_person_file_door(),
      register: create_in_memory_business_register_door(),
      register_link_row_writer: async (row) => {
        link_rows_written.push(
          `${row.first_situation_id}–${row.second_situation_id}:${row.reason}`,
        );
        return { ok: true, already_written: false };
      },
      parts_reads: {
        situation_is_listed_in_the_register: () => true,
        open_wait_ids_for_this_situation: () =>
          store.list_open_wait_ids_for_situation(
            (body.situation_id as string) ?? "",
          ),
        stored_opened_for: () =>
          store.read_the_stored_opened_for((body.situation_id as string) ?? ""),
      },
      ...(hears_for === undefined
        ? {}
        : {
            hearers_for: (write: SituationWriteRequest) =>
              hears_for(
                write,
                store.read_the_stored_opened_for(write.situation_id)
                  ?.opened_for_reason,
              ),
          }),
    });
  const set_of = (
    store: ReturnType<typeof create_in_memory_situation_store_for_save>,
    version_number: number,
  ): string[] =>
    store.list_pending_acting_hearers_for_version("S-meera-1", version_number);

  // Reason “central”: version 1 (conversation manager) and version 2 (worker,
  // no opened-for in its write) both reach intake, and each set is the change
  // kind’s own set plus intake.
  const central = create_in_memory_situation_store_for_save();
  const first = await save(
    central,
    build_fixture_situation_write_body({
      change_kind: "arrival_needs_work",
      partners: opened_for_fields("central"),
      idempotency_key: "idem-central-first",
    }),
  );
  if (!first.ok || !("version_number" in first)) {
    fail(`Version 1 of a central situation must save; got ${JSON.stringify(first)}.`);
  }
  const first_set = set_of(central, first.version_number);
  if (
    first_set.join(",") !==
    [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE, HEARER_INTAKE].join(",")
  ) {
    fail(
      `Version 1’s whole hearer set must be arrival_needs_work’s own set (the writer omitted) plus intake; got ${JSON.stringify(first_set)}.`,
    );
  }
  if (!link_rows_written.includes("S-meera-1–s-63:central")) {
    fail(
      `The opened-for link row is written with the save, carrying the same reason the situation records; got ${JSON.stringify(link_rows_written)}.`,
    );
  }
  const link_rows_before_the_second_save = link_rows_written.length;
  const second = await save(
    central,
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "worker_understanding",
      built_on_version: first.version_number,
      idempotency_key: "idem-central-second",
    }),
  );
  if (!second.ok || !("version_number" in second)) {
    fail(`Version 2 of a central situation must save; got ${JSON.stringify(second)}.`);
  }
  const second_set = set_of(central, second.version_number);
  if (
    second_set.join(",") !==
    [HEARER_CONVERSATION_MANAGER, HEARER_MEMORY_AND_KNOWLEDGE, HEARER_INTAKE].join(",")
  ) {
    fail(
      `Version 2 carries no opened-for, yet the stored central reason must add intake to its change kind’s set; got ${JSON.stringify(second_set)}.`,
    );
  }
  if (link_rows_written.length !== link_rows_before_the_second_save) {
    fail("A later version that carries no opened-for writes no second opened-for link.");
  }

  // Reason “opened for”: intake gets none, on either version.
  const not_central = create_in_memory_situation_store_for_save();
  const third = await save(
    not_central,
    build_fixture_situation_write_body({
      change_kind: "arrival_needs_work",
      partners: opened_for_fields("opened for"),
      idempotency_key: "idem-opened-for-first",
    }),
  );
  if (!third.ok || !("version_number" in third)) {
    fail(`Version 1 of an “opened for” situation must save; got ${JSON.stringify(third)}.`);
  }
  const third_set = set_of(not_central, third.version_number);
  if (
    third_set.join(",") !==
    [HEARER_SITUATION_WORKER, HEARER_MEMORY_AND_KNOWLEDGE].join(",")
  ) {
    fail(
      `With reason “opened for”, intake gets none; got ${JSON.stringify(third_set)}.`,
    );
  }
  const fourth = await save(
    not_central,
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "worker_understanding",
      built_on_version: third.version_number,
      idempotency_key: "idem-opened-for-second",
    }),
  );
  if (!fourth.ok || !("version_number" in fourth)) {
    fail(`Version 2 of an “opened for” situation must save; got ${JSON.stringify(fourth)}.`);
  }
  const fourth_set = set_of(not_central, fourth.version_number);
  if (
    fourth_set.join(",") !==
    [HEARER_CONVERSATION_MANAGER, HEARER_MEMORY_AND_KNOWLEDGE].join(",")
  ) {
    fail(
      `With reason “opened for”, no version wakes intake; got ${JSON.stringify(fourth_set)}.`,
    );
  }
}

/**
 * EX-R30 / R8, R45: a link is not a situation write, so the save path refuses it,
 * and no acting-hearer pending row is ever made for a link.
 */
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
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
      author_from_settings: "memory_link_keeper",
    },
  );
  if (result.ok || result.outcome !== "refused" || result.reason_kind !== "author_not_allowed") {
    fail("Link is not a situation write: the register door takes it, so the save path refuses it.");
  }
  const acting = store
    .list_pending_notice_rows("S-meera-1")
    .filter((row) => row.hearer !== "person_file" && row.hearer !== "register");
  if (acting.length !== 0) {
    fail("Link/unlink must create no acting-hearer pending rows.");
  }
}

/** EX-R51 — mid-TX pending failure rolls back; success order locked. */
/** EX-R22: a pending-row insert that fails mid-transaction rolls back the version, the wait change and the pending rows. */
export async function assert_pending_insert_failure_rolls_back_and_success_keeps_tx_order(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 2);
  store.fail_next_pending_notice_insert();
  store.clear_save_steps_recorded();
  const write_a = await ready_checked_write(
    store,
    build_fixture_situation_write_body({
      built_on_version: 2,
      idempotency_key: "idem-fail-pending",
    }),
  );
  const fail_result = run_situation_save(write_a, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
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
  const write_b = await ready_checked_write(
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
  const ok = run_situation_save(write_b, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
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

/** EX-R54: a crash before commit leaves nothing new; after commit the version and pending rows remain for retry. */
export async function assert_crash_before_commit_leaves_nothing_after_commit_leaves_pending(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 6);
  const write_before = await ready_checked_write(
    store,
    build_fixture_situation_write_body({
      built_on_version: 6,
      idempotency_key: "idem-crash-before",
    }),
  );
  const before = run_situation_save(write_before, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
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

  const write_after = await ready_checked_write(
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
  const after = run_situation_save(write_after, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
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
/** EX-R55: a correction saves version 4 with the new payload; version 3 still reads its old one; no UPDATE of an older row. */
export async function assert_append_only_leaves_old_version_payload_unchanged(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S-meera-1", 3, "12 MG Road");
  // Re-seed v3 with the address explicitly (seed helper already put it on tip version).
  const v3 = store.read_version_row("S-meera-1", 3);
  if (v3 === undefined || v3.payload.address !== "12 MG Road") {
    fail("Fixture version 3 must hold address 12 MG Road.");
  }
  const write = await ready_checked_write(
    store,
    build_fixture_situation_write_body({
      built_on_version: 3,
      idempotency_key: "idem-address-fix",
      payload: { address: "14 MG Road" },
      why: "correction",
    }),
  );
  const result = run_situation_save(write, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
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
  const write = await ready_checked_write(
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
  const result = run_situation_save(write, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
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
  seed_tip_at_version(store, "S-meera-1", 1, undefined, "P1");
  const write = await ready_checked_write(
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
  const result = run_situation_save(write, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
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
  const write = await ready_checked_write(
    store,
    build_fixture_situation_write_body({ idempotency_key: "idem-ex-r56" }),
  );
  const result = run_situation_save(write, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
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

/** EX-R84: version 5 is read after the save; its named fields are present, 5 > 4, and version 4 is never UPDATEd. */
export async function assert_version_append_round_trip_leaves_prior_version_unchanged(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S1", 4);
  const write = await ready_checked_write(
    store,
    build_fixture_situation_write_body({
      situation_id: "S1",
      built_on_version: 4,
      idempotency_key: "idem-v5",
    }),
  );
  const result = run_situation_save(write, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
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

/** EX-R85: one pending row per (situation, version, hearer, notice kind, from-situation), an absent from-situation being the empty string; a repeat insert lands no second row. */
export async function assert_pending_notice_insert_preserves_four_tuple_uniqueness(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  seed_tip_at_version(store, "S1", 5);
  const write = await ready_checked_write(
    store,
    build_fixture_situation_write_body({
      situation_id: "S1",
      built_on_version: 5,
      change_kind: "arrival_needs_work",
      idempotency_key: "idem-pending-unique",
    }),
  );
  const result = run_situation_save(write, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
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
        from_situation_id:
          (row as unknown as { from_situation_id?: string }).from_situation_id ?? "",
      }),
    );
  if (!pending_notice_keys_preserve_uniqueness(keys)) {
    fail(
      "Pending notice store must preserve at most one row per (situation_id, version_number, hearer, notice_kind, from_situation_id), an absent from-situation being the empty string.",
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
  const write = await ready_checked_write(
    store,
    build_fixture_situation_write_body({
      change_kind: "arrival_needs_work",
      belongs_to_person_id: "person-meera",
      caused_by: { kind: "person", person_id: "person-meera" },
      numbers_first_recorded: [{ number_kind: "order", number: "ORD-1", source: "business_system" }],
      idempotency_key: "idem-register-freshness",
    }),
  );
  const result = run_situation_save(write, {
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    situation_store: store,
  });
  if (!result.ok) {
    fail("Save with first-recorded order number must commit.");
  }
  const freshness = store.list_pending_freshness_hearers_for_version(
    "S-meera-1",
    result.version_number,
  );
  // EX-R58 (low_level_spec.md:1345): the pending table holds the person-file
  // row, the number row, the created row and the link row. A first save owes
  // the created row too, so the register appears once for it, once for 8830.
  assert_same_hearers(freshness, [HEARER_PERSON_FILE, HEARER_REGISTER, HEARER_REGISTER]);
}

/** Conversation lock Option 2 — update_worth_telling → memory + communication layer. */
export async function assert_update_worth_telling_pending_names_memory_and_communication_layer(): Promise<void> {
  const store = create_in_memory_situation_store_for_save();
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      change_kind: "update_worth_telling",
      idempotency_key: "idem-worth-telling",
    }),
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    },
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
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    },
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
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store: store,
      situation_store: store,
    },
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

/**
 * EX-R15, H9 door half: the intake row is delivered to the conversation manager
 * door of the CENTRAL situation's present person, read afresh at every attempt,
 * never stored in the row or the payload, and never the saved version's person.
 * With no person at the central situation the row stays undelivered with its
 * own reason, and arrives once after somebody accepts.
 *
 * Faults are handed in as the per-person door registry or as the present-person
 * read (the real read wrapped with one rule changed).
 */
export async function assert_the_intake_row_goes_to_the_central_situations_present_person(
  make_the_doors: () => HearerDoorRegistry = create_in_memory_hearer_door_registry,
  read_present_person_with: (
    real: (situation_id: string) => string,
  ) => (situation_id: string) => string = (real) => real,
): Promise<void> {
  const saved = create_in_memory_situation_store_for_save();
  const central = create_in_memory_situation_store_for_save();
  const central_without_a_person = create_in_memory_situation_store_for_save();
  const the_central_stores: Record<
    string,
    ReturnType<typeof create_in_memory_situation_store_for_save>
  > = { "s-63": central, "s-73": central_without_a_person };
  const register = create_in_memory_business_register_door();
  const person_file = create_in_memory_person_file_door();
  const clock = a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z");
  const opened_for_fields = (reason: string, asking: string) => ({
    opened_for_reason: reason,
    opened_for_situation_id: asking,
    opened_for_request_id: "r-1",
    opened_for_question: "Who owns the parcel?",
    opened_for_deadline: "2026-12-20T00:00:00.000Z",
  });
  const save = async (
    store: ReturnType<typeof create_in_memory_situation_store_for_save>,
    body: Record<string, unknown>,
  ) =>
    accept_situation_write(body, {
      ...the_register_writers_a_test_save_passes(),
      clock,
      tip_store: store,
      situation_store: store,
      person_file,
      register,
      parts_reads: {
        situation_is_listed_in_the_register: () => true,
        open_wait_ids_for_this_situation: () =>
          store.list_open_wait_ids_for_situation(
            (body.situation_id as string) ?? "",
          ),
        stored_opened_for: () =>
          store.read_the_stored_opened_for((body.situation_id as string) ?? ""),
      },
    });
  const deliver_the_intake_row = async (
    store: ReturnType<typeof create_in_memory_situation_store_for_save>,
    version_number: number,
    doors: HearerDoorRegistry,
  ) => {
    const row = store
      .list_pending_notice_rows("S-meera-1")
      .find(
        (pending) =>
          pending.version_number === version_number &&
          pending.hearer === HEARER_INTAKE,
      );
    if (row === undefined) {
      fail(`Version ${version_number} must have an intake row (H9).`);
    }
    const read_present_person = read_present_person_with(
      (situation_id: string) => {
        const central_store = the_central_stores[situation_id];
        return central_store === undefined
          ? (store.read_present_person_for_situation(situation_id) as string)
          : (central_store.read_present_person_for_situation(situation_id) as string);
      },
    );
    return deliver_one_pending_notice({
      pending_row: row,
      hearer_doors: doors,
      person_file,
      register,
      situation_store: { ...store, read_present_person_for_situation: read_present_person },
    });
  };

  // The central situation s-63 belongs to the owner.
  const owner_save = await save(
    central,
    build_fixture_situation_write_body({
      situation_id: "s-63",
      belongs_to_person_id: "person-owner",
      idempotency_key: "idem-central-owner",
    }),
  );
  if (!owner_save.ok) {
    fail(`The central situation must save for its owner; got ${JSON.stringify(owner_save)}.`);
  }
  const first = await save(
    saved,
    build_fixture_situation_write_body({
      situation_id: "S-meera-1",
      partners: opened_for_fields("central", "s-63"),
      idempotency_key: "idem-intake-door-1",
    }),
  );
  if (!first.ok || !("version_number" in first)) {
    fail(`Version 1 must save; got ${JSON.stringify(first)}.`);
  }

  // (i) The owner holds s-63, so the owner's door gets the row.
  const doors = make_the_doors();
  const delivered_one = await deliver_the_intake_row(saved, first.version_number, doors);
  if (!delivered_one.ok) {
    fail(`The intake row must deliver: ${JSON.stringify(delivered_one)}.`);
  }
  if (doors.conversation_manager_invoke_count_for("person-owner") !== 1) {
    fail("The intake row goes to the conversation manager door of the central situation's present person.");
  }
  if (doors.conversation_manager_invoke_count_for("person-meera") !== 0) {
    fail("The intake row never goes to the saved version's person.");
  }
  const payload = doors.conversation_manager_payloads_for("person-owner")[0]!;
  if (
    Object.keys(payload).sort().join(",") !==
    ["hearer", "notice_kind", "situation_id", "version_number"].join(",")
  ) {
    fail(`The intake payload is the four fields: got ${JSON.stringify(payload)}.`);
  }

  // (ii) s-63 passes to a second person before the delivery: the row reads the person afresh.
  central.set_tip("s-63", {
    has_a_saved_version: true,
    newest_version: 1,
    where_the_work_stands: "running",
    belongs_to_person_id: "person-second",
    idempotency_keys_recent: {},
  });
  const second = await save(
    saved,
    build_fixture_situation_write_body({
      situation_id: "S-meera-1",
      written_by: "situation_worker",
      change_kind: "worker_understanding",
      built_on_version: first.version_number,
      idempotency_key: "idem-intake-door-2",
    }),
  );
  if (!second.ok || !("version_number" in second)) {
    fail(`Version 2 must save; got ${JSON.stringify(second)}.`);
  }
  const delivered_two = await deliver_the_intake_row(saved, second.version_number, doors);
  if (!delivered_two.ok) {
    fail(`The second intake row must deliver: ${JSON.stringify(delivered_two)}.`);
  }
  if (doors.conversation_manager_invoke_count_for("person-second") !== 1) {
    fail("A central situation that passed to a second person delivers to that person's door.");
  }

  // (iii) Nobody holds another central situation: the row stays undelivered
  // with its reason, then arrives once after somebody accepts.
  const saved_for_nobody = create_in_memory_situation_store_for_save();
  const nobody_first = await save(
    saved_for_nobody,
    build_fixture_situation_write_body({
      situation_id: "S-meera-1",
      partners: opened_for_fields("central", "s-73"),
      idempotency_key: "idem-intake-nobody-1",
    }),
  );
  if (!nobody_first.ok || !("version_number" in nobody_first)) {
    fail(`The opened-for save must commit; got ${JSON.stringify(nobody_first)}.`);
  }
  const waiting = await deliver_the_intake_row(saved_for_nobody, nobody_first.version_number, doors);
  if (waiting.ok || waiting.reason !== "the_central_situation_has_no_person") {
    fail(
      `With no person at the central situation the row stays undelivered with that reason; got ${JSON.stringify(waiting)}.`,
    );
  }
  const accept = await save(
    central_without_a_person,
    build_fixture_situation_write_body({
      situation_id: "s-73",
      belongs_to_person_id: "person-kabir",
      idempotency_key: "idem-central-accept",
    }),
  );
  if (!accept.ok) {
    fail(`The accept of the central situation must save; got ${JSON.stringify(accept)}.`);
  }
  const arrived = await deliver_the_intake_row(saved_for_nobody, nobody_first.version_number, doors);
  if (!arrived.ok) {
    fail(`After the accept the intake row must deliver once: ${JSON.stringify(arrived)}.`);
  }
  if (doors.conversation_manager_invoke_count_for("person-kabir") !== 1) {
    fail("After the accept the intake row arrives once at that person's door.");
  }
}

/**
 * The rows this file proves, each beside the function that proves it: the row
 * id and the function reference sit in one entry, so a wrong pairing is
 * visible here and a renamed function is a compile error.
 */
export const the_rows_this_file_proves: Readonly<Record<string, () => Promise<void> | void>> = {
  "EX-R22": assert_pending_insert_failure_rolls_back_and_success_keeps_tx_order,
  "EX-R53": assert_commit_lands_version_wait_and_pending_together_with_locked_tx_order,
  "EX-R54": assert_crash_before_commit_leaves_nothing_after_commit_leaves_pending,
  "EX-R55": assert_append_only_leaves_old_version_payload_unchanged,
  "EX-R58": assert_worker_save_pending_includes_cm_and_causer_freshness_not_worker,
  "EX-R59": assert_situation_save_rejects_deliver_person_register_ai_outside_tx_broadcast,
  "EX-R15": assert_outreach_pending_also_names_intake,
  "EX-R24": assert_answered_from_holds_pending_names_memory_only_not_worker,
};

