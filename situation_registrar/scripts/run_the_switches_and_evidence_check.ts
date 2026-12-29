/**
 * The switches and evidence check: Level A survives a real restart, stop saving
 * stops one business only, and pausing notice delivery keeps pending rows while
 * saving continues.
 *
 * It starts the real watched registrar entry (the built copy of
 * registrar_watched_worker_entry.ts under the real wrangler.toml) as two
 * businesses, each under `wrangler dev`, each on its own private port with its
 * own persist folder under one run folder and one shared Wrangler registry
 * (never the owner's ports 8787-8790, never the owner's saved Wrangler state):
 *   - Bloom (TEND_SHOP from wrangler.toml), on --bloom-port;
 *   - Bob (`--var TEND_SHOP:bob` on the same wrangler.toml), on --bob-port.
 *
 * Then it drives real HTTP requests through the watched entry routes:
 *   1. saves version 1 for Bloom, reads a stale built_on_version=0 refusal with
 *      its returned rule_id, stops Bloom's process and starts it again on the
 *      same state, and reads GET /situation/read_product_evidence: the
 *      A-version row is there and the A-refuse row's rule_id equals the
 *      rule_id the refusal returned (never a literal guess);
 *   2. throws stop_saving for Bloom from its configurator through
 *      POST /situation/throw_stop_switch with the stop-switch settings header,
 *      reads GET /situation/read_stop_switches and the recorded use, proves a
 *      Bloom save refuses `stopped` while reads still answer and nothing was
 *      saved, proves Bob still saves and reads its answer, then lifts the
 *      switch and proves Bloom saves again;
 *   3. throws pause_notice_delivery for Bloom, saves two Bloom situations while
 *      paused, reads their pending notice rows before and after a wait longer
 *      than one hearer try: the rows stay, no try is counted and none has a
 *      next-try time, and saving continues; then lifts the pause and reads the
 *      final switch state and all recorded uses.
 *
 * Arguments, all required with no default:
 *   npx tsx situation_registrar/scripts/run_the_switches_and_evidence_check.ts \
 *     --bloom-port 28789 --bob-port 28790 --run-folder <folder>
 *
 * Both ports must be distinct members of the private range 28787-28790. The
 * run folder must be new or empty, must not be under the system temp folder
 * and must not touch the owner's ~/.wrangler state. The check creates
 * persist_bloom/, persist_bob/ and wrangler_registry/ under the run folder.
 *
 * Cleanup: it only ever stops the process sets it started (SIGTERM, then
 * SIGKILL, waiting for each port to close). On success it removes the run
 * folder; on failure it keeps the run folder and prints its path so the live
 * failure can be examined. It exits 0 only when every assertion passes.
 */

import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { createConnection } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WATCHED_ENTRY = ".workbench-instrumented/registrar_watched_worker_entry.ts";
const REAL_WRANGLER_TOML = "wrangler.toml";
const INSPECTOR_PORT_OFFSET = 1_000;

const SWITCH_SETTINGS_HEADER_NAME = "x-tend-private-door-settings";
const CONFIGURATOR_PERSON_ID = "person-bloom-configurator";
const CONFIGURATOR_ROLE = "configurator";
const BLOOM_PERSON_ID = "person-bloom-meera";
const BOB_PERSON_ID = "person-bob-ada";

const SITUATION_EVIDENCE = "S-switches-evidence-bloom";
const SITUATION_STOPPED = "S-switches-stopped-bloom";
const SITUATION_BOB = "S-switches-bob-saves";
const SITUATION_PAUSED_A = "S-switches-paused-a";
const SITUATION_PAUSED_B = "S-switches-paused-b";

/** Longer than one hearer try's longest wait (10 s), so an armed alarm would show. */
const PAUSE_OBSERVATION_WAIT_MS = 11_500;

function say(message: string): void {
  console.log(message);
}

class CheckFailed extends Error {}

/** Stops the check; throws so main's finally still stops the programs it started. */
function fail(message: string): never {
  throw new CheckFailed(message);
}

/** For the argument section, before any program runs: print and exit. */
function refuse_now(message: string): never {
  console.error(message);
  process.exit(1);
}

function required_argument(name: string): string {
  const index = process.argv.indexOf(name);
  const value = index === -1 ? undefined : process.argv[index + 1];
  if (value === undefined || value.startsWith("--")) {
    refuse_now(
      `This check needs ${name} <value>; it has no default. Usage: --bloom-port 28789 --bob-port 28790 --run-folder <folder>`,
    );
  }
  return value;
}

const BLOOM_PORT = Number(required_argument("--bloom-port"));
const BOB_PORT = Number(required_argument("--bob-port"));
const RUN_FOLDER = resolve(required_argument("--run-folder"));

function validate_port(name: string, port: number): void {
  if (!Number.isInteger(port) || port <= 0) {
    refuse_now(`${name} must be a whole port number. Got ${String(port)}.`);
  }
  if (port >= 8787 && port <= 8790) {
    refuse_now(
      `${name} never uses the owner’s ports 8787-8790 (the workbench answers there). Got ${port}.`,
    );
  }
  if (port < 28787 || port > 28790) {
    refuse_now(
      `${name} must be one of this check’s private ports 28787-28790. Got ${port}.`,
    );
  }
}

validate_port("--bloom-port", BLOOM_PORT);
validate_port("--bob-port", BOB_PORT);
if (BLOOM_PORT === BOB_PORT) {
  refuse_now(
    `Bloom and Bob run at the same time, so they never share a port; both are ${BLOOM_PORT}.`,
  );
}

const SYSTEM_TEMP = resolve(tmpdir());
if (RUN_FOLDER === SYSTEM_TEMP || RUN_FOLDER.startsWith(SYSTEM_TEMP + sep)) {
  refuse_now(
    `--run-folder must not be the system temp folder; work files live where the owner can read them. Got ${RUN_FOLDER}.`,
  );
}
if (RUN_FOLDER.includes(join(homedir(), ".wrangler"))) {
  refuse_now(
    `--run-folder must never touch the owner’s saved Wrangler state. Got ${RUN_FOLDER}.`,
  );
}
if (existsSync(RUN_FOLDER)) {
  let existing: string[];
  try {
    existing = readdirSync(RUN_FOLDER);
  } catch {
    refuse_now(
      `--run-folder must be a new or empty folder; this check removes it on success. Got ${RUN_FOLDER}, which cannot be read as a folder.`,
    );
  }
  if (existing.length > 0) {
    refuse_now(
      `--run-folder must be new or empty because this check removes it on success. Got ${RUN_FOLDER} with ${existing.length} entry/entries.`,
    );
  }
}

const PERSIST_BLOOM = join(RUN_FOLDER, "persist_bloom");
const PERSIST_BOB = join(RUN_FOLDER, "persist_bob");
const WRANGLER_REGISTRY_PATH = join(RUN_FOLDER, "wrangler_registry");

function port_is_open(port: number): Promise<boolean> {
  return new Promise((resolve_port) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.destroy();
      resolve_port(true);
    });
    socket.once("error", () => {
      resolve_port(false);
    });
  });
}

async function wait_until(
  check: () => Promise<boolean>,
  timeout_ms: number,
  what: string,
): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeout_ms) {
    if (await check()) return;
    await new Promise((resolve_wait) => setTimeout(resolve_wait, 250));
  }
  fail(`Timed out after ${timeout_ms} ms waiting for ${what}.`);
}

async function wait_milliseconds(milliseconds: number): Promise<void> {
  await new Promise((resolve_wait) => setTimeout(resolve_wait, milliseconds));
}

/** One request that never waits forever: a live run must always end. */
async function fetch_with_timeout(
  url: string,
  what: string,
  timeout_ms: number,
  init?: RequestInit,
): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeout_ms) });
  } catch (error) {
    return fail(
      `${what} did not answer within ${timeout_ms} ms: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

type StartedProgram = {
  what: string;
  child: ChildProcess;
  /** The first line that reads as an error, else the last lines printed. */
  why_it_stopped: () => string;
};

type StartedEntry = {
  what: string;
  program: StartedProgram;
  port: number;
};

function start_the_program(input: {
  what: string;
  folder: string;
  args: string[];
}): StartedProgram {
  let first_error_line: string | undefined;
  const recent_lines: string[] = [];
  const any_line = /error|warn|fail|✘|refus|unable|cannot|already in use/i;
  const remember_line = (line: string): void => {
    recent_lines.push(line);
    if (recent_lines.length > 40) recent_lines.shift();
    if (first_error_line === undefined && any_line.test(line)) {
      first_error_line = line;
    }
  };
  const child = spawn("npx", input.args, {
    cwd: input.folder,
    env: {
      ...process.env,
      WRANGLER_REGISTRY_PATH,
      WRANGLER_SEND_METRICS: "false",
      NO_COLOR: "1",
      CLOUDFLARE_API_TOKEN:
        process.env.CLOUDFLARE_API_TOKEN ??
        "fake_token_for_local_wrangler_dev_only",
    },
    stdio: ["ignore", "pipe", "pipe"],
    // Its own program set: wrangler and workerd are its children, and the stop
    // below ends the whole set this check started, never another program.
    detached: true,
  });
  child.once("error", (error) => {
    remember_line(`the program could not start: ${error.message}`);
  });
  const forward = (chunk: Buffer): void => {
    for (const line of chunk.toString().split("\n")) {
      const trimmed = line.trim();
      if (trimmed.length === 0) continue;
      remember_line(trimmed);
      if (any_line.test(trimmed) || /ready on/i.test(trimmed)) {
        say(`${input.what}: ${trimmed}`);
      }
    }
  };
  child.stdout?.on("data", (chunk: Buffer) => forward(chunk));
  child.stderr?.on("data", (chunk: Buffer) => forward(chunk));
  return {
    what: input.what,
    child,
    why_it_stopped: () =>
      first_error_line ??
      (recent_lines.length === 0
        ? "no output"
        : recent_lines.slice(-5).join(" | ")),
  };
}

function start_the_registrar(input: {
  started: StartedEntry[];
  what: string;
  port: number;
  persist_to: string;
  /** Bloom uses the real wrangler.toml value; Bob overrides TEND_SHOP only. */
  shop: "bloom" | "bob";
}): StartedProgram {
  const args = [
    "wrangler",
    "dev",
    WATCHED_ENTRY,
    "--config",
    REAL_WRANGLER_TOML,
    "--ip",
    "127.0.0.1",
    "--port",
    String(input.port),
    "--inspector-port",
    String(input.port + INSPECTOR_PORT_OFFSET),
    "--persist-to",
    input.persist_to,
  ];
  if (input.shop === "bob") {
    // Overrides TEND_SHOP in the real wrangler.toml; the other vars stay.
    args.push("--var", "TEND_SHOP:bob");
  }
  const program = start_the_program({
    what: `${input.what} registrar wrangler`,
    folder: COMPONENT_ROOT,
    args,
  });
  input.started.push({ what: input.what, program, port: input.port });
  return program;
}

/** Resolves true when the program has ended, by exit code or by signal. */
function wait_for_program_end(
  child: ChildProcess,
  timeout_ms: number,
): Promise<boolean> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve(true);
  }
  return new Promise((resolve_end) => {
    const timer = setTimeout(() => resolve_end(false), timeout_ms);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve_end(true);
    });
  });
}

async function stop_the_program(
  program: StartedProgram,
  port: number,
  what: string,
): Promise<void> {
  const child = program.child;
  if (child.exitCode !== null || child.signalCode !== null) return;
  // The child leads its own program set (detached): signal the set, so the
  // wrangler and workerd it started end too - and nothing outside it is touched.
  const signal_the_set = (signal: NodeJS.Signals): void => {
    try {
      if (child.pid !== undefined) process.kill(-child.pid, signal);
      else child.kill(signal);
    } catch {
      try {
        child.kill(signal);
      } catch {
        // Already gone.
      }
    }
  };
  signal_the_set("SIGTERM");
  if (!(await wait_for_program_end(child, 10_000))) {
    signal_the_set("SIGKILL");
    await wait_for_program_end(child, 10_000);
  }
  await wait_until(
    async () => !(await port_is_open(port)),
    10_000,
    `${what}’s port ${port} to close`,
  );
}

async function wait_for_health(
  program: StartedProgram,
  port: number,
  what: string,
): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < 90_000) {
    if (program.child.exitCode !== null || program.child.signalCode !== null) {
      fail(
        `${what} did not start: wrangler exited (code ${String(program.child.exitCode)}, signal ${String(program.child.signalCode)}). Reason: ${program.why_it_stopped()}.`,
      );
    }
    try {
      if (
        (
          await fetch(`http://127.0.0.1:${port}/health`, {
            signal: AbortSignal.timeout(5_000),
          })
        ).ok
      ) {
        return;
      }
    } catch {
      // Not up yet.
    }
    await new Promise((resolve_wait) => setTimeout(resolve_wait, 250));
  }
  fail(
    `Timed out after 90000 ms waiting for ${what}’s health route on port ${port}; the reason reported was: ${program.why_it_stopped()}.`,
  );
}

type RouteAnswer = {
  status: number;
  ok: boolean;
  text: string;
  body: unknown;
};

async function call_route(input: {
  port: number;
  method: "GET" | "POST";
  path: string;
  what: string;
  body?: unknown;
  headers?: Record<string, string>;
}): Promise<RouteAnswer> {
  const headers: Record<string, string> = { ...(input.headers ?? {}) };
  if (input.body !== undefined) {
    headers["content-type"] = "application/json";
  }
  const response = await fetch_with_timeout(
    `http://127.0.0.1:${input.port}${input.path}`,
    input.what,
    60_000,
    {
      method: input.method,
      headers,
      ...(input.body !== undefined ? { body: JSON.stringify(input.body) } : {}),
    },
  );
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  return { status: response.status, ok: response.ok, text, body };
}

function body_as_object(body: unknown, what: string): Record<string, unknown> {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    fail(
      `${what} did not answer a JSON object: ${JSON.stringify(body)}.`,
    );
  }
  return body as Record<string, unknown>;
}

function require_ok(answer: RouteAnswer, what: string, path: string): void {
  if (answer.status === 404) {
    fail(
      `${what} answered HTTP 404 at ${path}; the watched entry route is missing (piece 6.4 must add it). Body: ${answer.text}`,
    );
  }
  if (!answer.ok) {
    fail(`${what} answered HTTP ${answer.status}: ${answer.text}`);
  }
}

function first_write(
  situation_id: string,
  person_id: string,
  idempotency_key: string,
  built_on_version = 0,
): Record<string, unknown> {
  return {
    shape_version: 3,
    situation_id,
    built_on_version,
    idempotency_key,
    written_by: "conversation_manager",
    change_kind: "arrival_needs_work",
    belongs_to_person_id: person_id,
    caused_by: { kind: "person", person_id },
    numbers_first_recorded: [],
    why: "new_arrival",
    partners: {},
    payload: { arrival_reference: `arr-${situation_id}` },
  };
}

async function send_save(
  port: number,
  what: string,
  write: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const situation_id = String(write.situation_id ?? "");
  const path = `/situation/accept_write?situation_id=${encodeURIComponent(situation_id)}`;
  const answer = await call_route({
    port,
    method: "POST",
    path,
    what,
    body: { raw_write: write },
  });
  require_ok(answer, what, path);
  say(`${what}: ${answer.text}`);
  return body_as_object(answer.body, what);
}

function result_of(
  outer: Record<string, unknown>,
  what: string,
): Record<string, unknown> {
  return body_as_object(outer.result, `${what} result`);
}

function expect_save_done(
  outer: Record<string, unknown>,
  what: string,
  expected_version: number,
): void {
  const result = result_of(outer, what);
  if (result.ok !== true || result.outcome !== "situation_write_save_done") {
    fail(
      `${what} must answer ok:true outcome situation_write_save_done; got ${JSON.stringify(result)}.`,
    );
  }
  if (Number(result.version_number) !== expected_version) {
    fail(
      `${what} must save version ${expected_version}; got ${JSON.stringify(result)}.`,
    );
  }
}

async function read_tip(
  port: number,
  situation_id: string,
  what: string,
): Promise<Record<string, unknown>> {
  const path = `/situation/read_tip?situation_id=${encodeURIComponent(situation_id)}`;
  const answer = await call_route({ port, method: "GET", path, what });
  require_ok(answer, what, path);
  say(`${what}: ${answer.text}`);
  return body_as_object(answer.body, what);
}

function tip_object(
  tip_read: Record<string, unknown>,
  what: string,
): Record<string, unknown> {
  return body_as_object(tip_read.tip, `${what} tip`);
}

function tip_newest_version(
  tip_read: Record<string, unknown>,
  what: string,
): number {
  const tip = tip_object(tip_read, what);
  const newest = tip.newest_version;
  if (newest === null || newest === undefined) return 0;
  if (typeof newest !== "number") {
    fail(`${what}: tip.newest_version must be a number; got ${JSON.stringify(tip)}.`);
  }
  return newest;
}

async function read_product_evidence(
  port: number,
  situation_id: string,
  what: string,
): Promise<Array<Record<string, unknown>>> {
  const path = `/situation/read_product_evidence?situation_id=${encodeURIComponent(situation_id)}`;
  const answer = await call_route({ port, method: "GET", path, what });
  require_ok(answer, what, path);
  const body = body_as_object(answer.body, what);
  if (body.ok !== true) {
    fail(`${what} must answer ok:true; got ${answer.text}`);
  }
  if (!Array.isArray(body.rows)) {
    fail(`${what} must answer rows as an array; got ${answer.text}`);
  }
  const rows = body.rows.map((row, index) =>
    body_as_object(row, `${what} row ${index + 1}`),
  );
  say(`${what}: ${rows.length} evidence row(s)`);
  for (const row of rows) {
    say(`  evidence row: ${JSON.stringify(row)}`);
  }
  return rows;
}

function evidence_point_of(
  row: Record<string, unknown>,
  what: string,
): Record<string, unknown> {
  return body_as_object(row.point, `${what} point`);
}

function stop_switch_settings_header(input: {
  shop: string;
  person_id: string;
  role: string;
  second_person_id?: string;
}): Record<string, string> {
  const settings: Record<string, string> = {
    TEND_SHOP: input.shop,
    TEND_PERSON_ID: input.person_id,
    TEND_ROLE: input.role,
  };
  if (input.second_person_id !== undefined) {
    settings.TEND_SECOND_PERSON_ID = input.second_person_id;
  }
  return {
    [SWITCH_SETTINGS_HEADER_NAME]: JSON.stringify(settings),
  };
}

type SwitchThrowBody = {
  switch_name: string;
  scope: string;
  turned_on: boolean;
};

async function throw_a_stop_switch(input: {
  port: number;
  shop: string;
  body: SwitchThrowBody;
  what: string;
}): Promise<Record<string, unknown>> {
  const path = "/situation/throw_stop_switch";
  const headers = stop_switch_settings_header({
    shop: input.shop,
    person_id: CONFIGURATOR_PERSON_ID,
    role: CONFIGURATOR_ROLE,
  });
  const answer = await call_route({
    port: input.port,
    method: "POST",
    path,
    what: input.what,
    body: input.body,
    headers,
  });
  require_ok(answer, input.what, path);
  say(`${input.what}: HTTP ${answer.status} ${answer.text}`);
  const body = body_as_object(answer.body, input.what);
  if (body.ok !== true) {
    fail(`${input.what} must be accepted; got ${answer.text}`);
  }
  if (
    body.switch_name !== input.body.switch_name ||
    body.scope !== input.body.scope ||
    body.turned_on !== input.body.turned_on
  ) {
    fail(
      `${input.what} must echo switch_name, scope and turned_on; got ${answer.text}`,
    );
  }
  if (
    typeof body.stop_saving !== "boolean" ||
    typeof body.pause_notice_delivery !== "boolean"
  ) {
    fail(
      `${input.what} must answer boolean stop_saving and pause_notice_delivery; got ${answer.text}`,
    );
  }
  return body;
}

async function read_stop_switches(
  port: number,
  what: string,
): Promise<Record<string, unknown>> {
  const path = "/situation/read_stop_switches";
  const answer = await call_route({ port, method: "GET", path, what });
  require_ok(answer, what, path);
  say(`${what}: ${answer.text}`);
  const body = body_as_object(answer.body, what);
  if (body.ok !== true) {
    fail(`${what} must answer ok:true; got ${answer.text}`);
  }
  if (
    typeof body.stop_saving !== "boolean" ||
    typeof body.pause_notice_delivery !== "boolean"
  ) {
    fail(
      `${what} must answer boolean stop_saving and pause_notice_delivery; got ${answer.text}`,
    );
  }
  if (!Array.isArray(body.uses)) {
    fail(`${what} must answer uses as an array; got ${answer.text}`);
  }
  return body;
}

function expect_switch_flags(
  body: Record<string, unknown>,
  expected: { stop_saving: boolean; pause_notice_delivery: boolean },
  what: string,
): void {
  if (
    body.stop_saving !== expected.stop_saving ||
    body.pause_notice_delivery !== expected.pause_notice_delivery
  ) {
    fail(
      `${what}: expected stop_saving=${String(expected.stop_saving)} and pause_notice_delivery=${String(expected.pause_notice_delivery)}; got ${JSON.stringify(body)}.`,
    );
  }
}

type ExpectedUse = {
  switch_name: string;
  scope: string;
  turned_on: boolean;
};

function turned_on_matches(value: unknown, expected: boolean): boolean {
  return value === expected || (expected ? value === 1 : value === 0);
}

function expect_recorded_uses(
  body: Record<string, unknown>,
  expected: ExpectedUse[],
  what: string,
): void {
  const uses = body.uses;
  if (!Array.isArray(uses)) {
    fail(`${what}: uses must be an array; got ${JSON.stringify(body)}.`);
  }
  if (uses.length !== expected.length) {
    fail(
      `${what}: expected ${expected.length} recorded use(s), got ${uses.length}: ${JSON.stringify(uses)}.`,
    );
  }
  const use_objects = uses.map((use, index) =>
    body_as_object(use, `${what} use ${index + 1}`),
  );
  const use_numbers = new Set<string>();
  for (const use of use_objects) {
    if (use.use_number === undefined || use.use_number === null) {
      fail(`${what}: a recorded use has no use_number: ${JSON.stringify(use)}.`);
    }
    const key = String(use.use_number);
    if (use_numbers.has(key)) {
      fail(`${what}: duplicate use_number ${key}: ${JSON.stringify(uses)}.`);
    }
    use_numbers.add(key);
    if (use.thrown_by_person_id !== CONFIGURATOR_PERSON_ID) {
      fail(
        `${what}: a recorded use names the wrong thrower ${JSON.stringify(use.thrown_by_person_id)}; got ${JSON.stringify(use)}.`,
      );
    }
    if (use.thrown_by_role !== CONFIGURATOR_ROLE) {
      fail(
        `${what}: a recorded use names the wrong role ${JSON.stringify(use.thrown_by_role)}; got ${JSON.stringify(use)}.`,
      );
    }
    if (typeof use.thrown_at !== "string" || use.thrown_at.length === 0) {
      fail(
        `${what}: a recorded use has no thrown_at: ${JSON.stringify(use)}.`,
      );
    }
  }
  for (const want of expected) {
    const found = use_objects.some(
      (use) =>
        use.switch_name === want.switch_name &&
        use.scope === want.scope &&
        turned_on_matches(use.turned_on, want.turned_on),
    );
    if (!found) {
      fail(
        `${what}: no recorded use matches switch ${want.switch_name}, scope ${want.scope}, turned_on ${String(want.turned_on)}; uses were ${JSON.stringify(uses)}.`,
      );
    }
  }
}

async function read_undelivered_notice_rows(
  port: number,
  situation_id: string,
  what: string,
): Promise<Array<Record<string, unknown>>> {
  const path = `/situation/read_undelivered_notice_rows?situation_id=${encodeURIComponent(situation_id)}`;
  const answer = await call_route({ port, method: "GET", path, what });
  require_ok(answer, what, path);
  const body = body_as_object(answer.body, what);
  if (!Array.isArray(body.rows)) {
    fail(`${what} must answer rows as an array; got ${answer.text}`);
  }
  const rows = body.rows.map((row, index) =>
    body_as_object(row, `${what} row ${index + 1}`),
  );
  say(`${what}: ${rows.length} pending row(s)`);
  for (const row of rows) {
    say(`  pending row: ${JSON.stringify(row)}`);
  }
  return rows;
}

function pending_row_key(row: Record<string, unknown>): string {
  return [
    row.situation_id,
    row.version_number,
    row.hearer,
    row.notice_kind,
    row.from_situation_id ?? "",
  ]
    .map((part) => String(part))
    .join("|");
}

function expect_paused_pending_rows(
  rows: Array<Record<string, unknown>>,
  version_number: number,
  what: string,
): void {
  const memory_row = rows.find(
    (row) =>
      Number(row.version_number) === version_number &&
      String(row.hearer) === "memory_and_knowledge",
  );
  if (memory_row === undefined) {
    fail(
      `${what}: expected an undelivered memory_and_knowledge row for version ${version_number}; got ${JSON.stringify(rows)}.`,
    );
  }
  for (const row of rows) {
    if (Number(row.attempt_count ?? 0) !== 0) {
      fail(
        `${what}: a pending row was tried while delivery was paused: ${JSON.stringify(row)}.`,
      );
    }
    const next_try = row.next_delivery_try_time;
    if (!(next_try === undefined || next_try === null || next_try === "")) {
      fail(
        `${what}: a pending row has a next try time while delivery was paused: ${JSON.stringify(row)}.`,
      );
    }
  }
}

function expect_same_pending_rows(
  before: Array<Record<string, unknown>>,
  after: Array<Record<string, unknown>>,
  what: string,
): void {
  const before_keys = before.map(pending_row_key).sort();
  const after_keys = after.map(pending_row_key).sort();
  if (
    before_keys.length !== after_keys.length ||
    before_keys.some((key, index) => key !== after_keys[index])
  ) {
    fail(
      `${what}: pending rows changed while delivery was paused. Before: ${JSON.stringify(before_keys)}; after: ${JSON.stringify(after_keys)}.`,
    );
  }
}

async function main(): Promise<void> {
  for (const [port, what] of [
    [BLOOM_PORT, "Bloom registrar"],
    [BOB_PORT, "Bob registrar"],
  ] as const) {
    if (await port_is_open(port)) {
      fail(
        `Port ${port} is already in use; this check only starts its own programs and never takes another’s port (the ${what}).`,
      );
    }
  }

  mkdirSync(RUN_FOLDER, { recursive: true });
  mkdirSync(PERSIST_BLOOM, { recursive: true });
  mkdirSync(PERSIST_BOB, { recursive: true });
  mkdirSync(WRANGLER_REGISTRY_PATH, { recursive: true });

  say(`Run folder: ${RUN_FOLDER}`);
  say(
    `Ports: Bloom registrar ${BLOOM_PORT} (persist ${PERSIST_BLOOM}); Bob registrar ${BOB_PORT} (persist ${PERSIST_BOB}); registry ${WRANGLER_REGISTRY_PATH}.`,
  );

  const started: StartedEntry[] = [];
  let ended_well = false;
  try {
    // Start Bloom first so the real wrangler.toml build step runs once before
    // Bob's wrangler dev starts on the same built entry.
    const bloom = start_the_registrar({
      started,
      what: "Bloom",
      port: BLOOM_PORT,
      persist_to: PERSIST_BLOOM,
      shop: "bloom",
    });
    await wait_for_health(bloom, BLOOM_PORT, "Bloom registrar");
    const bob = start_the_registrar({
      started,
      what: "Bob",
      port: BOB_PORT,
      persist_to: PERSIST_BOB,
      shop: "bob",
    });
    await wait_for_health(bob, BOB_PORT, "Bob registrar");

    /* ---------------------------------------------------------------------
     * 1. Level A evidence across a real restart: version, stale refusal,
     *    refusal rule id equals the recorded rule id.
     * ------------------------------------------------------------------- */

    const evidence_save = await send_save(
      BLOOM_PORT,
      "Bloom evidence save version 1",
      first_write(
        SITUATION_EVIDENCE,
        BLOOM_PERSON_ID,
        "idem-switches-evidence-1",
      ),
    );
    expect_save_done(
      evidence_save,
      "Bloom evidence save version 1",
      1,
    );

    const stale_answer = await send_save(
      BLOOM_PORT,
      "Bloom stale built_on_version refusal",
      first_write(
        SITUATION_EVIDENCE,
        BLOOM_PERSON_ID,
        "idem-switches-evidence-stale",
        0,
      ),
    );
    const stale_result = result_of(
      stale_answer,
      "Bloom stale built_on_version refusal",
    );
    if (
      stale_result.ok !== false ||
      stale_result.outcome !== "refused" ||
      stale_result.reason_kind !== "built_on_old_version"
    ) {
      fail(
        `A stale built_on_version write must refuse built_on_old_version; got ${JSON.stringify(stale_result)}.`,
      );
    }
    const returned_rule_id = stale_result.rule_id;
    if (typeof returned_rule_id !== "string" || returned_rule_id.length === 0) {
      fail(
        `The stale refusal must return its rule_id (R86, R89); it returned ${JSON.stringify(stale_result)}.`,
      );
    }
    say(
      `Stale refusal returned rule_id: ${JSON.stringify(returned_rule_id)}`,
    );

    say(
      `Stopping Bloom registrar on port ${BLOOM_PORT} for a real restart; its persisted state stays in ${PERSIST_BLOOM}.`,
    );
    await stop_the_program(bloom, BLOOM_PORT, "Bloom registrar");
    say(
      `Starting Bloom registrar again on port ${BLOOM_PORT} with the same persisted state and registry.`,
    );
    const restarted_bloom = start_the_registrar({
      started,
      what: "Bloom (restarted)",
      port: BLOOM_PORT,
      persist_to: PERSIST_BLOOM,
      shop: "bloom",
    });
    await wait_for_health(
      restarted_bloom,
      BLOOM_PORT,
      "restarted Bloom registrar",
    );

    const evidence_rows = await read_product_evidence(
      BLOOM_PORT,
      SITUATION_EVIDENCE,
      "Bloom Level A after restart (read_product_evidence)",
    );
    const sequence_numbers = evidence_rows.map((row, index) => {
      const n = Number(row.sequence_number);
      if (!Number.isInteger(n)) {
        fail(
          `Evidence row ${index + 1} must hold an integer sequence_number; got ${JSON.stringify(row)}.`,
        );
      }
      return n;
    });
    for (let index = 1; index < sequence_numbers.length; index += 1) {
      if (sequence_numbers[index]! <= sequence_numbers[index - 1]!) {
        fail(
          `Level A rows must read in append order; sequence numbers were ${JSON.stringify(sequence_numbers)}.`,
        );
      }
    }
    const evidence_points = evidence_rows.map((row, index) => ({
      point: evidence_point_of(row, `evidence row ${index + 1}`),
    }));
    const version_index = evidence_points.findIndex(
      ({ point }) =>
        point.kind === "A-version" && Number(point.version_number) === 1,
    );
    if (version_index === -1) {
      fail(
        `Level A after restart must hold the A-version row for version 1; rows were ${JSON.stringify(evidence_rows)}.`,
      );
    }
    const refusal_index = evidence_points.findIndex(
      ({ point }) =>
        point.kind === "A-refuse" &&
        point.reason_kind === "built_on_old_version",
    );
    if (refusal_index === -1) {
      fail(
        `Level A after restart must hold the A-refuse row for built_on_old_version; rows were ${JSON.stringify(evidence_rows)}.`,
      );
    }
    if (version_index >= refusal_index) {
      fail(
        `Level A must read in append order with the saved version before the stale refusal; rows were ${JSON.stringify(evidence_rows)}.`,
      );
    }
    const recorded_rule_id = evidence_points[refusal_index]!.point.rule_id;
    if (
      typeof recorded_rule_id !== "string" ||
      recorded_rule_id.length === 0
    ) {
      fail(
        `The recorded A-refuse row must hold its rule_id; got ${JSON.stringify(evidence_rows[refusal_index])}.`,
      );
    }
    if (recorded_rule_id !== returned_rule_id) {
      fail(
        `The refusal's returned rule_id must equal the recorded rule_id after restart: returned ${JSON.stringify(returned_rule_id)}, recorded ${JSON.stringify(recorded_rule_id)}.`,
      );
    }
    say(
      `Evidence across restart proved: A-version 1 read; recorded A-refuse rule_id ${JSON.stringify(recorded_rule_id)} equals returned rule_id ${JSON.stringify(returned_rule_id)}.`,
    );

    /* ---------------------------------------------------------------------
     * 2. stop_saving for Bloom only: Bloom refuses stopped while reads answer
     *    and Bob still saves and reads its answer.
     * ------------------------------------------------------------------- */

    const expected_uses: ExpectedUse[] = [];

    const stop_saving_on = await throw_a_stop_switch({
      port: BLOOM_PORT,
      shop: "bloom",
      body: {
        switch_name: "stop_saving",
        scope: "one_business",
        turned_on: true,
      },
      what: "Throw stop_saving for Bloom by its configurator",
    });
    expect_switch_flags(
      stop_saving_on,
      { stop_saving: true, pause_notice_delivery: false },
      "Throw stop_saving for Bloom by its configurator",
    );
    expected_uses.push({
      switch_name: "stop_saving",
      scope: "one_business",
      turned_on: true,
    });
    let bloom_switches = await read_stop_switches(
      BLOOM_PORT,
      "Bloom switches after stop_saving is on",
    );
    expect_switch_flags(
      bloom_switches,
      { stop_saving: true, pause_notice_delivery: false },
      "Bloom switches after stop_saving is on",
    );
    expect_recorded_uses(
      bloom_switches,
      expected_uses,
      "Bloom switches after stop_saving is on",
    );

    const tip_while_stopped = await read_tip(
      BLOOM_PORT,
      SITUATION_EVIDENCE,
      "Bloom read_tip while stop_saving is on",
    );
    if (
      tip_newest_version(
        tip_while_stopped,
        "Bloom read_tip while stop_saving is on",
      ) !== 1
    ) {
      fail(
        `Reads must still answer while saving is stopped; read_tip showed ${JSON.stringify(tip_while_stopped)}.`,
      );
    }

    const stopped_write = first_write(
      SITUATION_STOPPED,
      BLOOM_PERSON_ID,
      "idem-switches-stopped-bloom",
    );
    const stopped_answer = await send_save(
      BLOOM_PORT,
      "Bloom save while stop_saving is on",
      stopped_write,
    );
    const stopped_result = result_of(
      stopped_answer,
      "Bloom save while stop_saving is on",
    );
    if (
      stopped_result.ok !== false ||
      stopped_result.outcome !== "refused" ||
      stopped_result.reason_kind !== "stopped"
    ) {
      fail(
        `A Bloom save while stop_saving is on must be refused stopped; got ${JSON.stringify(stopped_result)}.`,
      );
    }
    if (typeof stopped_result.rule_id !== "string" || stopped_result.rule_id.length === 0) {
      fail(
        `The stopped refusal must carry its rule_id; got ${JSON.stringify(stopped_result)}.`,
      );
    }
    if (stopped_result.rule_id !== "R93") {
      fail(
        `The stopped refusal must carry rule_id R93; got ${JSON.stringify(stopped_result)}.`,
      );
    }
    const tip_after_stopped_refusal = await read_tip(
      BLOOM_PORT,
      SITUATION_STOPPED,
      "Bloom read_tip for the situation refused while stopped",
    );
    if (
      tip_newest_version(
        tip_after_stopped_refusal,
        "Bloom read_tip for the situation refused while stopped",
      ) !== 0
    ) {
      fail(
        `A refused stopped save must save nothing; read_tip showed ${JSON.stringify(tip_after_stopped_refusal)}.`,
      );
    }

    await wait_for_health(bob, BOB_PORT, "Bob registrar");
    const bob_save = await send_save(
      BOB_PORT,
      "Bob save while Bloom stop_saving is on",
      first_write(
        SITUATION_BOB,
        BOB_PERSON_ID,
        "idem-switches-bob-saves",
      ),
    );
    expect_save_done(
      bob_save,
      "Bob save while Bloom stop_saving is on",
      1,
    );
    const bob_tip = await read_tip(
      BOB_PORT,
      SITUATION_BOB,
      "Bob read_tip after saving while Bloom is stopped",
    );
    if (
      tip_newest_version(
        bob_tip,
        "Bob read_tip after saving while Bloom is stopped",
      ) !== 1
    ) {
      fail(
        `Bob must still read its saved answer while Bloom is stopped; read_tip showed ${JSON.stringify(bob_tip)}.`,
      );
    }
    const bob_tip_body = tip_object(
      bob_tip,
      "Bob read_tip after saving while Bloom is stopped",
    );
    if (bob_tip_body.belongs_to_person_id !== BOB_PERSON_ID) {
      fail(
        `Bob's saved answer must name its person ${BOB_PERSON_ID}; got ${JSON.stringify(bob_tip)}.`,
      );
    }
    const bob_switches = await read_stop_switches(
      BOB_PORT,
      "Bob switches while Bloom stop_saving is on",
    );
    expect_switch_flags(
      bob_switches,
      { stop_saving: false, pause_notice_delivery: false },
      "Bob switches while Bloom stop_saving is on",
    );
    if ((bob_switches.uses as unknown[]).length !== 0) {
      fail(
        `Bob must have no switch uses while only Bloom's switch was thrown; got ${JSON.stringify(bob_switches)}.`,
      );
    }

    const stop_saving_off = await throw_a_stop_switch({
      port: BLOOM_PORT,
      shop: "bloom",
      body: {
        switch_name: "stop_saving",
        scope: "one_business",
        turned_on: false,
      },
      what: "Lift stop_saving for Bloom by its configurator",
    });
    expect_switch_flags(
      stop_saving_off,
      { stop_saving: false, pause_notice_delivery: false },
      "Lift stop_saving for Bloom by its configurator",
    );
    expected_uses.push({
      switch_name: "stop_saving",
      scope: "one_business",
      turned_on: false,
    });
    bloom_switches = await read_stop_switches(
      BLOOM_PORT,
      "Bloom switches after stop_saving is lifted",
    );
    expect_switch_flags(
      bloom_switches,
      { stop_saving: false, pause_notice_delivery: false },
      "Bloom switches after stop_saving is lifted",
    );
    expect_recorded_uses(
      bloom_switches,
      expected_uses,
      "Bloom switches after stop_saving is lifted",
    );

    const saved_after_unstop = await send_save(
      BLOOM_PORT,
      "Bloom save after stop_saving is lifted",
      stopped_write,
    );
    expect_save_done(
      saved_after_unstop,
      "Bloom save after stop_saving is lifted",
      1,
    );
    say(
      "stop_saving proved: Bloom refused stopped with read still answering, Bob saved and read its answer, and Bloom saved again after the lift.",
    );

    /* ---------------------------------------------------------------------
     * 3. pause_notice_delivery for Bloom: pending rows stay, no alarm try is
     *    counted or next-try time set, and saving continues.
     * ------------------------------------------------------------------- */

    const pause_on = await throw_a_stop_switch({
      port: BLOOM_PORT,
      shop: "bloom",
      body: {
        switch_name: "pause_notice_delivery",
        scope: "one_business",
        turned_on: true,
      },
      what: "Throw pause_notice_delivery for Bloom by its configurator",
    });
    expect_switch_flags(
      pause_on,
      { stop_saving: false, pause_notice_delivery: true },
      "Throw pause_notice_delivery for Bloom by its configurator",
    );
    expected_uses.push({
      switch_name: "pause_notice_delivery",
      scope: "one_business",
      turned_on: true,
    });
    bloom_switches = await read_stop_switches(
      BLOOM_PORT,
      "Bloom switches after pause_notice_delivery is on",
    );
    expect_switch_flags(
      bloom_switches,
      { stop_saving: false, pause_notice_delivery: true },
      "Bloom switches after pause_notice_delivery is on",
    );
    expect_recorded_uses(
      bloom_switches,
      expected_uses,
      "Bloom switches after pause_notice_delivery is on",
    );

    const paused_writes = [
      {
        situation_id: SITUATION_PAUSED_A,
        what: "Bloom save while notice delivery is paused (A)",
        write: first_write(
          SITUATION_PAUSED_A,
          BLOOM_PERSON_ID,
          "idem-switches-paused-a",
        ),
      },
      {
        situation_id: SITUATION_PAUSED_B,
        what: "Bloom save while notice delivery is paused (B)",
        write: first_write(
          SITUATION_PAUSED_B,
          BLOOM_PERSON_ID,
          "idem-switches-paused-b",
        ),
      },
    ] as const;
    for (const paused of paused_writes) {
      const paused_answer = await send_save(
        BLOOM_PORT,
        paused.what,
        paused.write,
      );
      expect_save_done(paused_answer, paused.what, 1);
    }

    const paused_tip = await read_tip(
      BLOOM_PORT,
      SITUATION_PAUSED_A,
      "Bloom read_tip while notice delivery is paused",
    );
    if (
      tip_newest_version(
        paused_tip,
        "Bloom read_tip while notice delivery is paused",
      ) !== 1
    ) {
      fail(
        `Saving must continue while notice delivery is paused; read_tip showed ${JSON.stringify(paused_tip)}.`,
      );
    }

    const rows_before_a = await read_undelivered_notice_rows(
      BLOOM_PORT,
      SITUATION_PAUSED_A,
      "Pending rows while paused (A, before wait)",
    );
    const rows_before_b = await read_undelivered_notice_rows(
      BLOOM_PORT,
      SITUATION_PAUSED_B,
      "Pending rows while paused (B, before wait)",
    );
    expect_paused_pending_rows(
      rows_before_a,
      1,
      "Pending rows while paused (A, before wait)",
    );
    expect_paused_pending_rows(
      rows_before_b,
      1,
      "Pending rows while paused (B, before wait)",
    );

    say(
      `Waiting ${PAUSE_OBSERVATION_WAIT_MS} ms while notice delivery is paused: an armed alarm would deliver or count a try within one hearer wait.`,
    );
    await wait_milliseconds(PAUSE_OBSERVATION_WAIT_MS);

    const rows_after_a = await read_undelivered_notice_rows(
      BLOOM_PORT,
      SITUATION_PAUSED_A,
      "Pending rows while paused (A, after wait)",
    );
    const rows_after_b = await read_undelivered_notice_rows(
      BLOOM_PORT,
      SITUATION_PAUSED_B,
      "Pending rows while paused (B, after wait)",
    );
    expect_same_pending_rows(
      rows_before_a,
      rows_after_a,
      "Pending rows while paused (A)",
    );
    expect_same_pending_rows(
      rows_before_b,
      rows_after_b,
      "Pending rows while paused (B)",
    );
    expect_paused_pending_rows(
      rows_after_a,
      1,
      "Pending rows while paused (A, after wait)",
    );
    expect_paused_pending_rows(
      rows_after_b,
      1,
      "Pending rows while paused (B, after wait)",
    );

    const pause_off = await throw_a_stop_switch({
      port: BLOOM_PORT,
      shop: "bloom",
      body: {
        switch_name: "pause_notice_delivery",
        scope: "one_business",
        turned_on: false,
      },
      what: "Lift pause_notice_delivery for Bloom by its configurator",
    });
    expect_switch_flags(
      pause_off,
      { stop_saving: false, pause_notice_delivery: false },
      "Lift pause_notice_delivery for Bloom by its configurator",
    );
    expected_uses.push({
      switch_name: "pause_notice_delivery",
      scope: "one_business",
      turned_on: false,
    });
    bloom_switches = await read_stop_switches(
      BLOOM_PORT,
      "Bloom final switches after pause_notice_delivery is lifted",
    );
    expect_switch_flags(
      bloom_switches,
      { stop_saving: false, pause_notice_delivery: false },
      "Bloom final switches after pause_notice_delivery is lifted",
    );
    expect_recorded_uses(
      bloom_switches,
      expected_uses,
      "Bloom final switches after pause_notice_delivery is lifted",
    );
    say(
      "pause_notice_delivery proved: two saves committed while paused, pending rows stayed with no try and no next-try time, and the switch lifted cleanly.",
    );

    ended_well = true;
    say(
      "Switches and evidence check passed: refusal rule id persisted across restart; stop_saving stopped only Bloom; pause_notice_delivery kept pending rows while saving continued.",
    );
  } finally {
    const problems: string[] = [];
    for (const entry of [...started].reverse()) {
      try {
        await stop_the_program(entry.program, entry.port, entry.what);
      } catch (error) {
        problems.push(
          `Could not stop ${entry.what}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    if (ended_well && problems.length === 0) {
      rmSync(RUN_FOLDER, { recursive: true, force: true });
      say(`Run folder removed, because the run ended well: ${RUN_FOLDER}`);
    } else {
      say(`Run folder kept, because the run did not end well: ${RUN_FOLDER}`);
    }
    if (problems.length > 0) {
      for (const problem of problems) console.error(problem);
      process.exitCode = 1;
    }
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof CheckFailed ? error.message : error);
  process.exitCode = 1;
}
