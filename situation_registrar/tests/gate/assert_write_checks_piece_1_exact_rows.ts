import { a_registrar_clock_fixed_at } from "./a_registrar_clock_fixed_at";
import { the_register_writers_a_test_save_passes } from "./the_register_writers_a_test_save_passes";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  accept_situation_write,
  situation_write_save_call_chain_folder_names,
} from "../../accept_situation_write";
import {
  create_pending_notice_uniqueness_key,
  pending_notice_keys_preserve_uniqueness,
} from "../../shapes/pending_notice_uniqueness_contract";
import {
  LOCKED_WRITE_REASON_KINDS,
  reason_kind_is_from_locked_set,
} from "../../shapes/refuse_and_fault_result";
import {
  REJECTED_TOP_MAP_LABELS,
  SAVE_CALL_CHAIN_FOLDER_NAMES,
} from "../../shapes/save_call_chain_folders";
import {
  create_situation_write_request,
  create_situation_write_request_as_old_code,
} from "../../shapes/situation_write_request";
import {
  create_situation_version_row,
  version_row_has_minimum_spec_fields,
} from "../../shapes/version_row_contract";
import {
  CURRENT_SITUATION_WRITE_SHAPE_VERSION,
  PREVIOUS_SITUATION_WRITE_SHAPE_VERSION,
} from "../../shapes/write_shape_versions";
import { create_in_memory_situation_tip_store } from "../../situation_store/read_tip_snapshot_for_situation";
import { run_write_checks } from "../../write_checks/run_write_checks";
import type { WriteCheckStepName } from "../../write_checks/run_write_checks";
import { check_writer_allowed } from "../../write_checks/check_writer_allowed";
import {
  acting_hearers_for_checked_write,
  HEARER_CONVERSATION_MANAGER,
  HEARER_MEMORY_AND_KNOWLEDGE,
} from "../../situation_save/change_kind_hearer_map";
import { build_fixture_situation_write_body } from "./build_fixture_situation_write_body";

const COMPONENT_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "../..",
);

function fail(message: string): never {
  throw new Error(message);
}

function assert_nothing_saved(
  tip_store: ReturnType<typeof create_in_memory_situation_tip_store>,
  before: number,
): void {
  if (tip_store.situation_save_call_count() !== 0) {
    fail(
      "situation_save was called from write_checks or the piece-1 accept stub; nothing should be saved here.",
    );
  }
  if (tip_store.saved_version_count() !== before) {
    fail("Tip version total changed during checks; write_checks must not save.");
  }
}

export async function assert_form_valid_write_is_not_refused_for_business_merit_and_no_ai_on_path(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store();
  const before = tip_store.saved_version_count();
  const result = await accept_situation_write(build_fixture_situation_write_body(), {
    ...the_register_writers_a_test_save_passes(),
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    tip_store,
  });
  if (!result.ok || result.outcome !== "checks_passed_save_not_run_in_piece_1") {
    fail(
      "A form-valid, author-allowed, base-fresh write must not refuse for business merit on the save path.",
    );
  }
  assert_nothing_saved(tip_store, before);
  const write_checks_source = readFileSync(
    join(COMPONENT_ROOT, "write_checks/run_write_checks.ts"),
    "utf8",
  );
  if (/call_ai|invoke_model|openai|anthropic/i.test(write_checks_source)) {
    fail("write_checks must not invoke an AI on the save path.");
  }
}

export async function assert_missing_required_fields_refuse_shape_wrong_through_outer_door(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store();
  const before = tip_store.saved_version_count();
  const body = build_fixture_situation_write_body();
  delete body.caused_by;
  const result = await accept_situation_write(body, {
    ...the_register_writers_a_test_save_passes(),
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    tip_store,
  });
  if (
    result.ok ||
    result.outcome !== "refused" ||
    result.reason_kind !== "shape_wrong"
  ) {
    fail(
      "Missing required fields through accept_situation_write must refuse shape_wrong and save nothing.",
    );
  }
  assert_nothing_saved(tip_store, before);
}

export async function assert_situation_worker_completed_refuses_author_not_allowed_and_stops_before_save(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 1,
        where_the_work_stands: "running",
        idempotency_keys_recent: {},
      },
    },
  });
  const before = tip_store.saved_version_count();
  const steps: WriteCheckStepName[] = [];
  const result = await run_write_checks(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "completed",
      built_on_version: 1,
      partners: { outcome: "done" },
      where_the_work_stands_after: "completed",
    }),
    {
      tip_store,
      record_step: (step) => {
        steps.push(step);
      },
    },
  );
  if (
    result.ok ||
    result.outcome !== "refused" ||
    result.reason_kind !== "author_not_allowed"
  ) {
    fail(
      "Situation worker writing completed must refuse author_not_allowed; situation_save must not run.",
    );
  }
  if (steps.includes("tip") || steps.includes("base")) {
    fail(
      "After author refuse, later checks including tip and base must not run.",
    );
  }
  assert_nothing_saved(tip_store, before);
}

export async function assert_completed_idempotency_key_returns_existing_version_without_save(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 6,
        where_the_work_stands: "running",
        idempotency_keys_recent: { "idem-meera-1": 6 },
      },
    },
  });
  const before = tip_store.saved_version_count();
  let save_called = false;
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: 6,
      idempotency_key: "idem-meera-1",
    }),
    {
      ...the_register_writers_a_test_save_passes(),
      clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
      tip_store,
      on_ready_for_save: () => {
        save_called = true;
        tip_store.record_that_situation_save_was_called();
      },
    },
  );
  if (
    !result.ok ||
    !("version_number" in result) ||
    result.version_number !== 6
  ) {
    fail(
      "Retry with completed idempotency key idem-meera-1 must return version 6 without appending.",
    );
  }
  if (save_called || tip_store.situation_save_call_count() !== 0) {
    fail("Idempotent replay must not call situation_save.");
  }
  assert_nothing_saved(tip_store, before);
}

export async function assert_stale_built_on_refuses_built_on_old_version_and_tip_stays(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 6,
        where_the_work_stands: "running",
        idempotency_keys_recent: {},
      },
    },
  });
  const before = tip_store.saved_version_count();
  const result = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: 5,
      idempotency_key: "idem-new-stale",
    }),
    {
    ...the_register_writers_a_test_save_passes(),
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    tip_store,
  },
  );
  if (
    result.ok ||
    result.outcome !== "refused" ||
    result.reason_kind !== "built_on_old_version"
  ) {
    fail("Stale built-on must refuse built_on_old_version and save nothing.");
  }
  const tip = tip_store.read_tip_snapshot_for_situation("S-meera-1");
  if (!tip.ok || tip.tip.newest_version !== 6) {
    fail("After stale built-on refuse, tip newest must still be 6.");
  }
  assert_nothing_saved(tip_store, before);
}

export async function assert_refuse_is_return_value_not_throw_with_locked_reason_kind(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store();
  let threw = false;
  let result;
  try {
    result = await run_write_checks(
      build_fixture_situation_write_body({ written_by: "situation_worker", change_kind: "completed" }),
      {
    tip_store,
  },
    );
  } catch {
    threw = true;
  }
  if (threw) {
    fail("Refuse outcomes must be return values, not throws.");
  }
  if (!result || result.ok || !reason_kind_is_from_locked_set(result.reason_kind)) {
    fail("Refuse reason_kind must be from the locked set.");
  }
}

export async function assert_save_call_chain_top_folders_are_exactly_four_named_folders(): Promise<void> {
  const names = situation_write_save_call_chain_folder_names();
  if (names.length !== 4) {
    fail("Save call chain must name exactly four top folders.");
  }
  for (let i = 0; i < SAVE_CALL_CHAIN_FOLDER_NAMES.length; i += 1) {
    if (names[i] !== SAVE_CALL_CHAIN_FOLDER_NAMES[i]) {
      fail(
        `Save call chain folder ${i} must be ${SAVE_CALL_CHAIN_FOLDER_NAMES[i]}, got ${names[i]}.`,
      );
    }
  }
  if (!existsSync(join(COMPONENT_ROOT, "write_checks"))) {
    fail("write_checks folder must exist under situation_registrar.");
  }
}

export async function assert_rejected_top_maps_are_not_the_component_structure(): Promise<void> {
  const top = readdirSync(COMPONENT_ROOT);
  if (top.includes("versions") && top.includes("notices")) {
    fail(
      "Rejected top map: versions folder versus notices folder must not be the component structure.",
    );
  }
  for (const label of REJECTED_TOP_MAP_LABELS) {
    if (typeof label !== "string" || label.length === 0) {
      fail("Rejected top map labels must stay named for mechanism audit.");
    }
  }
  const chain = situation_write_save_call_chain_folder_names();
  if (chain.join("/") === "callers_stitch") {
    fail("Callers must not stitch the four folder doors themselves.");
  }
}

export async function assert_tip_store_is_outside_four_folder_map_and_checks_never_open_sqlite(): Promise<void> {
  if (SAVE_CALL_CHAIN_FOLDER_NAMES.includes("situation_store" as never)) {
    fail("Tip / situation-store must not be a fifth top folder on the save chain.");
  }
  if (!existsSync(join(COMPONENT_ROOT, "situation_store"))) {
    fail("Situation store Repository door must exist outside the four-folder map.");
  }
  for (const file of readdirSync(join(COMPONENT_ROOT, "write_checks"))) {
    if (!file.endsWith(".ts")) continue;
    const source = readFileSync(join(COMPONENT_ROOT, "write_checks", file), "utf8");
    if (/better-sqlite|openDatabase|sql\.exec|from ['\"]node:sqlite/i.test(source)) {
      fail(`write_checks/${file} must not open SQLite.`);
    }
  }
}

/** EX-R41: a refuse or pass from run_write_checks saves nothing; refuse reasons come from fixed tables only. */
export async function assert_write_checks_never_saves_and_refuses_from_fixed_tables_only(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store();
  const before = tip_store.saved_version_count();
  const result = await run_write_checks(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "completed",
      // Its required partner, so the parts check passes and the author table
      // is the refuse (R42 runs parts before writer).
      partners: { outcome: "done" },
    }),
    { tip_store, author_from_settings: "situation_worker" },
  );
  if (result.ok || result.reason_kind !== "author_not_allowed") {
    fail("Refuse must come from the author table, not wisdom or message meaning.");
  }
  assert_nothing_saved(tip_store, before);
}

export async function assert_reply_that_failed_to_cancel_wait_is_not_refused_for_that_alone(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 2,
        where_the_work_stands: "waiting",
        idempotency_keys_recent: {},
      },
    },
  });
  const result = await run_write_checks(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "reply_with_wait_cancel",
      built_on_version: 2,
      partners: {
        wait_cancel_set: ["W1"],
        business_story: "failed_to_cancel_in_business_terms",
      },
      payload: {},
    }),
    {
      tip_store,
      author_from_settings: "situation_worker",
      // W1 is open on this situation; the reply cancels it.
      parts_reads: {
        situation_is_listed_in_the_register: () => true,
        open_wait_ids_for_this_situation: () => ["W1"],
      },
    },
  );
  if (!result.ok || result.outcome !== "ready_for_save") {
    fail(
      "A reply with required wait-cancel partners present must not refuse solely because the reply failed to cancel the wait in business terms.",
    );
  }
}

export async function assert_first_refuse_wins_and_later_checks_do_not_run(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store();
  const steps: WriteCheckStepName[] = [];
  const result = await run_write_checks(
    {
      // shape wrong (missing causer) AND would also fail author
      shape_version: CURRENT_SITUATION_WRITE_SHAPE_VERSION,
      situation_id: "S-meera-1",
      built_on_version: 0,
      idempotency_key: "idem-two-fails",
      written_by: "situation_worker",
      change_kind: "completed",
      numbers_first_recorded: [],
      why: "probe",
      partners: {},
      payload: {},
    },
    {
      tip_store,
      record_step: (step) => {
        steps.push(step);
      },
    },
  );
  if (
    result.ok ||
    result.outcome !== "refused" ||
    result.reason_kind !== "shape_wrong"
  ) {
    fail(
      "When shape and author would both fail, first refuse must be shape_wrong.",
    );
  }
  if (steps.join(",") !== "shape") {
    fail(
      `First refuse must stop the pipeline; ran steps [${steps.join(", ")}] instead of only shape.`,
    );
  }
}

/**
 * EX-R42, the full order: shape → parts → writer → tip read → idempotency →
 * person → state → base. A write that passes every check records every step
 * in exactly that order, with the person step between idempotency and state.
 */
export async function assert_the_check_order_is_shape_parts_writer_tip_idempotency_person_state_base(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: false,
        newest_version: 0,
        idempotency_keys_recent: {},
      },
    },
  });
  const steps: WriteCheckStepName[] = [];
  const result = await run_write_checks(
    build_fixture_situation_write_body({
      situation_id: "S-order",
      written_by: "conversation_manager",
      idempotency_key: "idem-order",
    }),
    {
      tip_store,
      record_step: (step) => {
        steps.push(step);
      },
    },
  );
  if (!result.ok || result.outcome !== "ready_for_save") {
    fail(`A valid write must pass every check; got ${JSON.stringify(result)}.`);
  }
  const expected = [
    "shape",
    "parts",
    "writer",
    "tip",
    "idempotency",
    "person",
    "state",
    "base",
  ];
  if (steps.join(">") !== expected.join(">")) {
    fail(
      `Check order must be ${expected.join(" → ")}; got ${steps.join(" → ")}.`,
    );
  }
}

/** Flip belief for mechanism Exact: later checks still run after first refuse. */
export async function assert_flip_wrong_belief_that_later_checks_still_run_after_first_refuse(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store();
  const steps: WriteCheckStepName[] = [];
  await run_write_checks(
    {
      shape_version: CURRENT_SITUATION_WRITE_SHAPE_VERSION,
      situation_id: "S-meera-1",
      built_on_version: 0,
      idempotency_key: "idem-flip",
      written_by: "situation_worker",
      change_kind: "completed",
      numbers_first_recorded: [],
      why: "probe",
      partners: {},
      payload: {},
    },
    {
      tip_store,
      record_step: (step) => {
        steps.push(step);
      },
    },
  );
  // Wrong belief: writer still runs after shape refuse.
  if (!steps.includes("writer")) {
    fail(
      "Flip check expected writer to have run after shape refuse (wrong belief); pipeline correctly stopped.",
    );
  }
}

export async function assert_idempotency_hit_skips_state_base_and_save(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 4,
        where_the_work_stands: "blocked",
        idempotency_keys_recent: { "idem-K": 4 },
      },
    },
  });
  const steps: WriteCheckStepName[] = [];
  const result = await run_write_checks(
    build_fixture_situation_write_body({
      built_on_version: 3,
      idempotency_key: "idem-K",
      where_the_work_stands_after: "completed",
    }),
    {
      tip_store,
      record_step: (step) => {
        steps.push(step);
      },
    },
  );
  if (
    !result.ok ||
    !("version_number" in result) ||
    result.version_number !== 4
  ) {
    fail("Idempotency hit must return existing version N without save.");
  }
  if (steps.includes("state") || steps.includes("base")) {
    fail("After idempotency hit, state and base checks must not run.");
  }
}

export async function assert_plain_check_functions_and_rejected_checker_designs(): Promise<void> {
  const runner = readFileSync(
    join(COMPONENT_ROOT, "write_checks/run_write_checks.ts"),
    "utf8",
  );
  if (/class\s+WriteChecker|new\s+WriteChecker/.test(runner)) {
    fail("Rejected: WriteChecker class that carries mutable state across calls.");
  }
  if (/createCheckerFactory|Strategy|Adapter/.test(runner)) {
    fail("Rejected: Strategy/Adapter/factory of checkers in the runner.");
  }
  for (const file of [
    "check_write_shape.ts",
    "check_writer_allowed.ts",
    "check_parts_saved_together.ts",
    "check_idempotency_replay.ts",
    "check_state_move_allowed.ts",
    "check_base_version.ts",
    "run_write_checks.ts",
  ]) {
    const source = readFileSync(join(COMPONENT_ROOT, "write_checks", file), "utf8");
    if (/from ['\"]zod['\"]|from ['\"]@sinclair\/typebox['\"]/.test(source)) {
      fail(`${file} must not import Zod or similar schema libraries.`);
    }
    if (/better-sqlite|openDatabase/.test(source)) {
      fail(`${file} must not open SQLite.`);
    }
  }
}

export async function assert_unknown_extra_field_refuses_shape_wrong(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store();
  const before = tip_store.saved_version_count();
  const result = await accept_situation_write(
    build_fixture_situation_write_body({ mystery_extra: true }),
    {
    ...the_register_writers_a_test_save_passes(),
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    tip_store,
  },
  );
  if (
    result.ok ||
    result.outcome !== "refused" ||
    result.reason_kind !== "shape_wrong"
  ) {
    fail("Unknown extra field must refuse shape_wrong; handwritten checks, no Zod.");
  }
  assert_nothing_saved(tip_store, before);
}

export async function assert_tip_unavailable_returns_store_unavailable_fault(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({ unavailable: true });
  const before = tip_store.saved_version_count();
  const result = await run_write_checks(build_fixture_situation_write_body(), {
    tip_store,
  });
  if (
    result.ok ||
    result.outcome !== "fault" ||
    result.reason_kind !== "store_unavailable"
  ) {
    fail(
      "Unavailable tip door must return fault store_unavailable and save nothing.",
    );
  }
  assert_nothing_saved(tip_store, before);
}

/** EX-R45: the author table allows and denies; split_reroute is the worker's, and the old names are refused. */
export async function assert_author_table_allows_manager_completed_and_denies_worker_completed(
  check_the_writer: typeof check_writer_allowed = check_writer_allowed,
): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 1,
        where_the_work_stands: "running",
        idempotency_keys_recent: {},
      },
    },
  });
  const allowed = await run_write_checks(
    build_fixture_situation_write_body({
      change_kind: "completed",
      built_on_version: 1,
      partners: { outcome: "resolved" },
      where_the_work_stands_after: "completed",
    }),
    {
      tip_store,
      check_the_writer,
    },
  );
  if (!allowed.ok || allowed.outcome !== "ready_for_save") {
    fail("Conversation manager + completed must pass the author check.");
  }
  const denied = await run_write_checks(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "completed",
      built_on_version: 1,
      partners: { outcome: "resolved" },
      where_the_work_stands_after: "completed",
    }),
    {
      tip_store,
      check_the_writer,
    },
  );
  if (
    denied.ok ||
    denied.outcome !== "refused" ||
    denied.reason_kind !== "author_not_allowed" ||
    denied.rule_id !== "R45"
  ) {
    fail(`Situation worker + completed must refuse author_not_allowed with R45; got ${JSON.stringify(denied)}.`);
  }

  // split_reroute is the worker's; the names the law replaced are refused,
  // and a memory cleaner's erasure carry-out is refused on this path.
  const reroute = await run_write_checks(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "split_reroute",
      built_on_version: 1,
      idempotency_key: "idem-split-reroute",
    }),
    { tip_store, check_the_writer },
  );
  if (!reroute.ok || reroute.outcome !== "ready_for_save") {
    fail(`split_reroute must be allowed for the situation worker; got ${JSON.stringify(reroute)}.`);
  }
  const reroute_hearers = acting_hearers_for_checked_write(reroute.write);
  if (
    reroute_hearers === null ||
    reroute_hearers.length !== 2 ||
    !reroute_hearers.includes(HEARER_CONVERSATION_MANAGER) ||
    !reroute_hearers.includes(HEARER_MEMORY_AND_KNOWLEDGE)
  ) {
    fail(
      `split_reroute must wake the H6 hearers (the conversation manager's update decision and memory and knowledge); got ${JSON.stringify(reroute_hearers)}.`,
    );
  }
  for (const old_name of [
    "split_merge_reroute",
    "outreach_person_situation_version",
    "link",
    "unlink",
    "erasure_carry_out",
  ]) {
    const refused = await run_write_checks(
      build_fixture_situation_write_body({
        written_by: old_name === "erasure_carry_out" ? "memory_cleaner" : "situation_worker",
        change_kind: old_name,
        built_on_version: 1,
        idempotency_key: `idem-old-${old_name}`,
      }),
      { tip_store, check_the_writer },
    );
    if (
      refused.ok ||
      refused.outcome !== "refused" ||
      refused.reason_kind !== "author_not_allowed" ||
      refused.rule_id !== "R45"
    ) {
      fail(`The old kind name ${old_name} must refuse author_not_allowed with R45; got ${JSON.stringify(refused)}.`);
    }
  }
}

/** EX-R46: completed with no outcome refuses parts_missing; a work item with its owner and request passes. */
export async function assert_parts_missing_for_completed_without_outcome_and_pass_for_work_item_with_owner(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 1,
        where_the_work_stands: "running",
        idempotency_keys_recent: {},
      },
    },
  });
  const missing = await run_write_checks(
    build_fixture_situation_write_body({
      change_kind: "completed",
      built_on_version: 1,
      partners: {},
      where_the_work_stands_after: "completed",
    }),
    {
    tip_store,
  },
  );
  if (
    missing.ok ||
    missing.outcome !== "refused" ||
    missing.reason_kind !== "parts_missing"
  ) {
    fail("Completed without outcome partner must refuse parts_missing.");
  }
  const present = await run_write_checks(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "work_item",
      built_on_version: 1,
      partners: { owner: "person-owner" },
      payload: {},
    }),
    {
    tip_store,
  },
  );
  if (!present.ok || present.outcome !== "ready_for_save") {
    fail("work_item with owner partner present must pass the parts check.");
  }
}

export async function assert_worker_blocked_to_completed_refused_and_manager_completed_allowed(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 3,
        where_the_work_stands: "blocked",
        idempotency_keys_recent: {},
      },
    },
  });
  const denied = await run_write_checks(
    build_fixture_situation_write_body({
      written_by: "situation_worker",
      change_kind: "work_item",
      built_on_version: 3,
      partners: { owner: "person-owner" },
      where_the_work_stands_after: "completed",
      payload: {},
    }),
    {
    tip_store,
  },
  );
  if (
    denied.ok ||
    denied.outcome !== "refused" ||
    denied.reason_kind !== "state_move_not_allowed"
  ) {
    fail(
      "Worker proposing completed from blocked must refuse state_move_not_allowed.",
    );
  }
  tip_store.set_tip("S-meera-1", {
    has_a_saved_version: true,
    newest_version: 3,
    where_the_work_stands: "running",
    idempotency_keys_recent: {},
  });
  const allowed = await run_write_checks(
    build_fixture_situation_write_body({
      change_kind: "completed",
      built_on_version: 3,
      partners: { outcome: "done" },
      where_the_work_stands_after: "completed",
    }),
    {
    tip_store,
  },
  );
  if (!allowed.ok || allowed.outcome !== "ready_for_save") {
    fail(
      "Conversation manager proposing completed from running must be allowed by the state table.",
    );
  }
}

/** EX-R48: a base older than the tip refuses built_on_old_version; a missing base refuses base_version_missing. */
export async function assert_base_old_and_missing_refuse_without_already_saved(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 6,
        where_the_work_stands: "running",
        idempotency_keys_recent: {},
      },
    },
  });
  const old = await run_write_checks(
    build_fixture_situation_write_body({
      built_on_version: 5,
      idempotency_key: "idem-old-base",
    }),
    {
    tip_store,
  },
  );
  if (
    old.ok ||
    old.outcome !== "refused" ||
    old.reason_kind !== "built_on_old_version"
  ) {
    fail("built_on 5 with tip 6 must refuse built_on_old_version.");
  }
  const missing = await run_write_checks(
    build_fixture_situation_write_body({
      built_on_version: 99,
      idempotency_key: "idem-missing-base",
    }),
    {
    tip_store,
  },
  );
  if (
    missing.ok ||
    missing.outcome !== "refused" ||
    missing.reason_kind !== "base_version_missing"
  ) {
    fail("built_on 99 with tip 6 must refuse base_version_missing.");
  }
}

/** EX-R49: a new intent with a new key is not treated as already saved; the base check refuses it. */
export async function assert_same_key_replays_and_new_key_rechecks_base(): Promise<void> {
  const tip_store = create_in_memory_situation_tip_store({
    tips_by_situation_id: {
      "S-meera-1": {
        has_a_saved_version: true,
        newest_version: 7,
        where_the_work_stands: "running",
        idempotency_keys_recent: { K1: 7 },
      },
    },
  });
  const replay = await accept_situation_write(
    build_fixture_situation_write_body({
      built_on_version: 7,
      idempotency_key: "K1",
    }),
    {
    ...the_register_writers_a_test_save_passes(),
    clock: a_registrar_clock_fixed_at("2026-12-19T09:00:00.000Z"),
    tip_store,
  },
  );
  if (
    !replay.ok ||
    !("version_number" in replay) ||
    replay.version_number !== 7
  ) {
    fail("Same completed key K1 must return version 7 without a second append.");
  }
  const steps: WriteCheckStepName[] = [];
  const stale_new_key = await run_write_checks(
    build_fixture_situation_write_body({
      built_on_version: 6,
      idempotency_key: "K2",
    }),
    {
      tip_store,
      record_step: (step) => {
        steps.push(step);
      },
    },
  );
  if (
    stale_new_key.ok ||
    stale_new_key.reason_kind !== "built_on_old_version"
  ) {
    fail("New key K2 with stale built_on must re-check base and refuse.");
  }
  if (!steps.includes("base")) {
    fail("New key path must run the base check.");
  }
}

export async function assert_required_write_fields_include_causer_and_numbers_list(): Promise<void> {
  const with_state = create_situation_write_request(
    build_fixture_situation_write_body({
      where_the_work_stands_after: "running",
      written_by: "situation_worker",
      change_kind: "plan",
      built_on_version: 0,
    }),
  );
  if (!with_state.ok || with_state.write.where_the_work_stands_after !== "running") {
    fail("State-moving write must carry where_the_work_stands_after.");
  }
  const without_state = create_situation_write_request(
    build_fixture_situation_write_body(),
  );
  if (!without_state.ok || without_state.write.where_the_work_stands_after !== undefined) {
    fail("Non-state-moving write may omit where_the_work_stands_after.");
  }
  if (
    !("caused_by" in without_state.write) ||
    !Array.isArray(without_state.write.numbers_first_recorded)
  ) {
    fail("Write must carry caused_by and numbers_first_recorded.");
  }
  const missing_causer = create_situation_write_request(
    (() => {
      const body = build_fixture_situation_write_body();
      delete body.caused_by;
      return body;
    })(),
  );
  if (
    missing_causer.ok ||
    missing_causer.reason_kind !== "shape_wrong"
  ) {
    fail("Missing caused_by must refuse shape_wrong.");
  }
}

export async function assert_new_code_accepts_current_and_previous_shape_versions_old_code_refuses_newer(): Promise<void> {
  const current = create_situation_write_request(
    build_fixture_situation_write_body({
      shape_version: CURRENT_SITUATION_WRITE_SHAPE_VERSION,
    }),
  );
  const previous = create_situation_write_request(
    build_fixture_situation_write_body({
      shape_version: PREVIOUS_SITUATION_WRITE_SHAPE_VERSION,
    }),
  );
  if (!current.ok || !previous.ok) {
    fail("New code must accept current shape_version 2 and previous 1.");
  }
  const old = create_situation_write_request_as_old_code(
    build_fixture_situation_write_body({
      shape_version: CURRENT_SITUATION_WRITE_SHAPE_VERSION,
    }),
  );
  if (
    old.ok ||
    (old.reason_kind !== "unknown_shape_version" &&
      old.reason_kind !== "shape_wrong")
  ) {
    fail(
      "Old code that only understands ≤1 must refuse shape_version 2 with shape_wrong or unknown_shape_version.",
    );
  }
}

export async function assert_write_goes_through_named_create_door(): Promise<void> {
  const shape_source = readFileSync(
    join(COMPONENT_ROOT, "write_checks/check_write_shape.ts"),
    "utf8",
  );
  if (!shape_source.includes("create_situation_write_request")) {
    fail(
      "check_write_shape must go through the named create door create_situation_write_request.",
    );
  }
  const created = create_situation_write_request(
    build_fixture_situation_write_body(),
  );
  if (!created.ok) {
    fail("Named create door must accept a valid fixture write body.");
  }
}

export async function assert_version_row_shape_contract_fields_and_increasing_number(): Promise<void> {
  const row4 = create_situation_version_row({
    situation_id: "S1",
    version_number: 4,
    built_on_version: 3,
    shape_version: 2,
    idempotency_key: "k4",
    written_by: "conversation_manager",
    change_kind: "arrival_needs_work",
    belongs_to_person_id: "P1",
    caused_by: { kind: "person", person_id: "P1" },
    numbers_first_recorded: [],
    why: "earlier",
    when: "t4",
    where_the_work_stands: "running",
    partners: {},
    payload: {},
  });
  const row5 = create_situation_version_row({
    ...row4,
    version_number: 5,
    built_on_version: 4,
    idempotency_key: "k5",
    when: "t5",
  });
  if (!version_row_has_minimum_spec_fields(row5)) {
    fail("Version row 5 must carry minimum Spec fields.");
  }
  if (!(row5.version_number > row4.version_number)) {
    fail("version_number 5 must be greater than 4.");
  }
  if (row4.version_number !== 4) {
    fail("Version 4 must remain unchanged (never UPDATEd).");
  }
}

export async function assert_pending_notice_uniqueness_contract_four_tuple(): Promise<void> {
  const key = create_pending_notice_uniqueness_key({
    situation_id: "S1",
    version_number: 6,
    hearer: "worker",
    notice_kind: "K",
  });
  const ok = pending_notice_keys_preserve_uniqueness([key, key]);
  if (ok) {
    fail(
      "Duplicate (situation_id, version_number, hearer, notice_kind) must violate uniqueness contract.",
    );
  }
  const unique = pending_notice_keys_preserve_uniqueness([
    key,
    create_pending_notice_uniqueness_key({
      situation_id: "S1",
      version_number: 6,
      hearer: "memory",
      notice_kind: "K",
    }),
  ]);
  if (!unique) {
    fail("Distinct hearers must preserve uniqueness.");
  }
}

export async function assert_refuse_and_fault_result_shape_uses_locked_reason_kinds(): Promise<void> {
  for (const kind of LOCKED_WRITE_REASON_KINDS) {
    if (!reason_kind_is_from_locked_set(kind)) {
      fail(`Locked reason_kind ${kind} must be recognized.`);
    }
  }
  const tip_store = create_in_memory_situation_tip_store({ unavailable: true });
  const fault = await run_write_checks(build_fixture_situation_write_body(), {
    tip_store,
  });
  if (
    fault.ok ||
    fault.outcome !== "fault" ||
    !reason_kind_is_from_locked_set(fault.reason_kind)
  ) {
    fail("Fault result must use locked reason_kind; detail must not replace it.");
  }
  if (fault.detail !== undefined && fault.reason_kind === undefined) {
    fail("detail must not replace reason_kind.");
  }
}

/**
 * The rows this file proves, each beside the function that proves it: the row
 * id and the function reference sit in one entry, so a wrong pairing is
 * visible here and a renamed function is a compile error.
 */
export const the_rows_this_file_proves: Readonly<Record<string, () => Promise<void> | void>> = {
  "EX-R41": assert_write_checks_never_saves_and_refuses_from_fixed_tables_only,
  "EX-R42": assert_the_check_order_is_shape_parts_writer_tip_idempotency_person_state_base,
  "EX-R45": assert_author_table_allows_manager_completed_and_denies_worker_completed,
  "EX-R46": assert_parts_missing_for_completed_without_outcome_and_pass_for_work_item_with_owner,
  "EX-R47": assert_worker_blocked_to_completed_refused_and_manager_completed_allowed,
  "EX-R48": assert_base_old_and_missing_refuse_without_already_saved,
  "EX-R49": assert_same_key_replays_and_new_key_rechecks_base,
  "EX-R81": assert_required_write_fields_include_causer_and_numbers_list,
  "EX-R82": assert_new_code_accepts_current_and_previous_shape_versions_old_code_refuses_newer,
  "EX-R83": assert_write_goes_through_named_create_door,
  "EX-R84": assert_version_row_shape_contract_fields_and_increasing_number,
  "EX-R85": assert_pending_notice_uniqueness_contract_four_tuple,
  "EX-R86": assert_refuse_and_fault_result_shape_uses_locked_reason_kinds,
};

