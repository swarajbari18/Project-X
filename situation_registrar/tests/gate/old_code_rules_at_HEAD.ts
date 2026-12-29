/**
 * Old rules, kept as test code (R96: product code holds no test switch; a
 * gate row injects each of these as its broken version). None is imported by
 * product code.
 */
import type { StoreSqlExecutor } from "../../shapes/store_sql_executor";
import type { LookConditions } from "../../situation_store/look_at_another_situation";
import {
  read_the_unassigned_situations_for_a_team,
  write_a_created_row_into_the_register,
  write_the_number_row_appending,
  type NumberSource,
} from "../../business_register_store/business_register_store_sqlite";

export function delete_the_link_row_instead(input: {
  executor: StoreSqlExecutor;
  link_number: number;
}): void {
  input.executor.run("DELETE FROM link_rows WHERE link_number = ?", input.link_number);
}


export function delete_the_number_row_instead(input: {
  executor: StoreSqlExecutor;
  row: { number_kind: "order" | "incident"; number: string; situation_id: string };
}): void {
  input.executor.run(
    "DELETE FROM number_rows WHERE number_kind = ? AND number = ? AND situation_id = ?",
    input.row.number_kind,
    input.row.number,
    input.row.situation_id,
  );
}


export function write_the_number_row_replacing_the_bucket(input: {
  executor: StoreSqlExecutor;
  entry: {
    number_kind: "order" | "incident";
    number: string;
    situation_id: string;
    source: NumberSource;
    raised_by: string;
    raised_at: string;
  };
}): void {
  input.executor.run(
    "DELETE FROM number_rows WHERE number_kind = ? AND number = ?",
    input.entry.number_kind,
    input.entry.number,
  );
  write_the_number_row_appending(input);
}


export function look_is_allowed_by_the_table_at_HEAD(
  conditions: LookConditions,
): boolean {
  return conditions.shares_a_person;
}


export function compose_the_opened_for_id_at_HEAD(input: {
  asking_situation_id: string;
  request_id: string;
}): string {
  return `of:${input.request_id}`;
}


/**
 * The pass-on read at HEAD, kept as test code: it ignores the reopen, because
 * it answers the last version that ever named a continues-in target instead of
 * reading the newest version's outcome.
 */
export function where_an_arrival_should_go_ignoring_the_reopen(input: {
  situation_id: string;
  versions: {
    partners: Record<string, unknown>;
    where_the_work_stands: string;
  }[];
}): string {
  const named = input.versions
    .map((version) => version.partners.continues_in_situation_id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  return named.length > 0 ? named[named.length - 1]! : input.situation_id;
}

/**
 * The created-row write at HEAD, kept as test code: it drops the unassigned
 * mark, so an unassigned situation's row looks assigned.
 */
export function write_the_created_row_without_the_unassigned_mark(
  executor: StoreSqlExecutor,
  row: {
    created_kind: "situation" | "person";
    created_id: string;
    created_time: string;
    team: string;
    unassigned_mark: boolean;
    opened_for_situation_id: string;
    open: boolean;
  },
): void {
  write_a_created_row_into_the_register(executor, { ...row, unassigned_mark: false });
}

/**
 * The team read at HEAD, kept as test code: it lists every unassigned
 * situation whatever its team.
 */
export function read_unassigned_ignoring_the_team(
  executor: StoreSqlExecutor,
  _team: string,
): ReturnType<typeof read_the_unassigned_situations_for_a_team> {
  const rows = executor.read_all<{
    created_kind: string;
    created_id: string;
    created_time: string;
    team: string;
    unassigned_mark: number;
    opened_for_situation_id: string;
    open: number;
  }>(
    `SELECT * FROM created_rows WHERE created_kind = 'situation' AND unassigned_mark = 1 ORDER BY created_id`,
  );
  return {
    ok: true,
    value: rows.map((row) => ({
      created_kind: row.created_kind as "situation" | "person",
      created_id: row.created_id,
      created_time: row.created_time,
      team: row.team,
      unassigned_mark: row.unassigned_mark === 1,
      opened_for_situation_id: row.opened_for_situation_id,
      open: row.open === 1,
    })),
  };
}

/**
 * The replay at HEAD, kept as test code: it compares no content, so a used
 * key with a different write answers already_saved (R44).
 */
export function the_replay_without_the_content_compare(
  write: { idempotency_key: string },
  tip: { idempotency_keys_recent: Record<string, number> },
): { ok: true; outcome: "already_saved"; version_number: number } | { ok: true; continue_pipeline: true } {
  const existing = tip.idempotency_keys_recent[write.idempotency_key];
  if (typeof existing === "number") {
    return { ok: true, outcome: "already_saved", version_number: existing };
  }
  return { ok: true, continue_pipeline: true };
}

/**
 * The state check with version 1's exception applied whatever the version,
 * kept as test code: any version the conversation manager proposes running
 * for is allowed, so a later version is wrongly let through.
 */
export function the_state_check_applying_version_ones_exception_to_every_version(
  write: {
    written_by: string;
    where_the_work_stands_after?: string;
    built_on_version: number;
  },
  tip: { where_the_work_stands?: string },
):
  | { ok: true }
  | { ok: false; outcome: "refused"; reason_kind: string; rule_id: string; detail: string } {
  if (
    write.where_the_work_stands_after === "running" &&
    write.written_by === "conversation_manager"
  ) {
    return { ok: true };
  }
  if (write.where_the_work_stands_after === undefined) {
    return { ok: true };
  }
  const proposed = write.where_the_work_stands_after;
  const allowed =
    proposed === "completed"
      ? write.written_by === "conversation_manager"
      : write.written_by === "situation_worker";
  if (allowed) {
    return { ok: true };
  }
  return {
    ok: false,
    outcome: "refused",
    reason_kind: "state_move_not_allowed",
    rule_id: "R47",
    detail: `${write.written_by} may not move from ${String(tip.where_the_work_stands)} to ${proposed}.`,
  };
}

/**
 * The author table at HEAD, kept as test code: it names `split_merge_reroute`
 * and `outreach_person_situation_version`, has no `split_reroute`, and gives
 * `link`/`unlink` to the memory link keeper. It is the broken version the law
 * names for the reroute row ("today's author table").
 */
const AUTHOR_TABLE_AT_HEAD: Record<string, Set<string>> = {
  conversation_manager: new Set([
    "arrival_needs_work",
    "answered_from_holds",
    "opt_in",
    "opt_out",
    "update_worth_telling",
    "platform_rule_version",
    "completed",
  ]),
  situation_worker: new Set([
    "worker_understanding",
    "plan",
    "facts",
    "conflicts",
    "next_step",
    "what_should_be_said",
    "waits",
    "outcomes",
    "work_item",
    "split_merge_reroute",
    "reopened",
    "outreach_person_situation_version",
    "handoff",
    "reply_with_wait_cancel",
    "step_started_unknown",
  ]),
  memory_link_keeper: new Set(["link", "unlink"]),
  memory_cleaner: new Set<string>(),
};

/**
 * The writer check with HEAD's author table, kept as test code. The body
 * author is still compared with the settings, but `split_reroute` is refused
 * and the old names are let through.
 */
export function the_writer_with_the_old_author_table(
  write: {
    written_by: string;
    change_kind: string;
    built_on_version: number;
    where_the_work_stands_after?: string;
  },
  author_from_settings: string,
):
  | { ok: true }
  | { ok: false; outcome: "refused"; reason_kind: string; rule_id: string; detail: string } {
  if (write.written_by !== author_from_settings) {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "author_not_allowed",
      rule_id: "R34",
      detail: "The body author is not the settings author.",
    };
  }
  const kinds = AUTHOR_TABLE_AT_HEAD[author_from_settings];
  if (kinds === undefined || !kinds.has(write.change_kind)) {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "author_not_allowed",
      rule_id: "R45",
      detail: `${author_from_settings} may not write change_kind ${write.change_kind}.`,
    };
  }
  return { ok: true };
}

/**
 * The writer check at HEAD, kept as test code: it has no R51 rule, so a
 * situation worker may write version 1.
 */
export function the_writer_without_the_r51_branch(
  write: {
    written_by: string;
    change_kind: string;
    built_on_version: number;
    where_the_work_stands_after?: string;
  },
  author_from_settings: string,
):
  | { ok: true }
  | { ok: false; outcome: "refused"; reason_kind: string; rule_id: string; detail: string } {
  if (write.written_by !== author_from_settings) {
    return {
      ok: false,
      outcome: "refused",
      reason_kind: "author_not_allowed",
      rule_id: "R34",
      detail: "The body author is not the settings author.",
    };
  }
  return { ok: true };
}
