/**
 * The save-flow check: the save as one flow, run live.
 *
 * Starts the registrar under `wrangler dev` on a private port with its own
 * `--persist-to` folder and `WRANGLER_REGISTRY_PATH` (never the owner’s saved
 * state), under this check’s own entry and wrangler file
 * (tests/gate/save_flow_check_entry.ts, tests/gate/wrangler_for_save_flow_check.toml),
 * then runs the four things the piece names:
 *   1. two situations record one order number, and the register lists both;
 *   2. a save whose register write fails answers “saved, not finished”;
 *   3. the same-key retry finishes the owed write and answers “done”, or finds
 *      the object’s own alarm already finished it and answers “already saved”;
 *      the register row is listed under that number and no second version was
 *      appended;
 *   4. Meera’s second message finds the first situation through her file.
 *
 * The one register failure is injected by this check’s own test entry
 * (tests/gate/save_flow_check_entry.ts, tests/gate/wrangler_for_save_flow_check.toml):
 * product code has no switch and imports nothing from it (R96).
 *
 * The port, the persist folder and the registry folder are required arguments
 * with no default:
 *   npx tsx situation_registrar/scripts/run_the_save_flow_check.ts \
 *     --port 28788 --persist-to <folder> --wrangler-registry <folder>
 * It refuses the owner’s ports 8787-8789 and any state folder inside the
 * owner’s saved state or the system temp folder. It only ever stops the process
 * it started.
 */

import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createConnection } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITUATION_A = "S-save-flow-a";
const SITUATION_B = "S-save-flow-b";
const PERSON_ID = "person-bloom-meera";
const ORDER_NUMBER = "8830";

function say(message: string): void {
  console.log(message);
}

function fail(message: string): never {
  throw new Error(message);
}

function required_argument(name: string): string {
  const index = process.argv.indexOf(name);
  const value = index === -1 ? undefined : process.argv[index + 1];
  if (value === undefined || value.startsWith("--")) {
    fail(
      `This check needs ${name} <value>; it has no default. Usage: --port 28788 --persist-to <folder> --wrangler-registry <folder>`,
    );
  }
  return value;
}

let PORT = 0;
let PERSIST_TO = "";
let WRANGLER_REGISTRY_PATH = "";

function read_the_arguments(): void {
  PORT = Number(required_argument("--port"));
  PERSIST_TO = required_argument("--persist-to");
  WRANGLER_REGISTRY_PATH = required_argument("--wrangler-registry");

  if (!Number.isInteger(PORT) || PORT <= 0) {
    fail(`--port must be a whole port number. Got ${String(PORT)}.`);
  }
  if (PORT >= 8787 && PORT <= 8789) {
    fail(
      `This check never uses the owner’s ports 8787-8789 (his saved state answers there). Got ${PORT}.`,
    );
  }
  for (const [name, folder] of [
    ["--persist-to", PERSIST_TO],
    ["--wrangler-registry", WRANGLER_REGISTRY_PATH],
  ] as const) {
    if (folder.startsWith(tmpdir())) {
      fail(
        `${name} must not be the system temp folder; work files live where the owner can read them. Got ${folder}.`,
      );
    }
    if (folder.includes(join(homedir(), ".wrangler"))) {
      fail(
        `${name} must never touch the owner’s saved Wrangler state. Got ${folder}.`,
      );
    }
  }
}

function port_is_open(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => {
      resolve(false);
    });
  });
}

async function wait_until(check: () => Promise<boolean>, timeout_ms: number, what: string): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeout_ms) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  fail(`Timed out after ${timeout_ms} ms waiting for ${what}.`);
}

function start_the_registrar(): ChildProcess {
  const child = spawn(
    "npx",
    [
      "wrangler",
      "dev",
      "tests/gate/save_flow_check_entry.ts",
      "--config",
      "tests/gate/wrangler_for_save_flow_check.toml",
      "--ip",
      "127.0.0.1",
      "--port",
      String(PORT),
      "--persist-to",
      PERSIST_TO,
    ],
    {
      cwd: COMPONENT_ROOT,
      env: {
        ...process.env,
        WRANGLER_REGISTRY_PATH,
        WRANGLER_SEND_METRICS: "false",
      },
      stdio: ["ignore", "pipe", "pipe"],
      // Its own program set: wrangler and workerd are its children, and the
      // stop below ends the whole set this check started, never another program.
      detached: true,
    },
  );
  child.stdout?.on("data", (chunk: Buffer) => {
    for (const line of chunk.toString().split("\n")) {
      if (line.trim().length > 0 && /ready on|error|Error/.test(line)) {
        say(`wrangler: ${line.trim()}`);
      }
    }
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    for (const line of chunk.toString().split("\n")) {
      if (line.trim().length > 0 && /error|Error/.test(line)) {
        say(`wrangler error: ${line.trim()}`);
      }
    }
  });
  return child;
}

async function stop_the_registrar(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  // The child leads its own program set (detached): signal the set, so the
  // wrangler and workerd it started end too - and nothing outside it is touched.
  const signal_the_set = (signal: NodeJS.Signals): void => {
    try {
      if (child.pid !== undefined) process.kill(-child.pid, signal);
      else child.kill(signal);
    } catch {
      child.kill(signal);
    }
  };
  signal_the_set("SIGTERM");
  const stopped = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), 10_000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
  if (!stopped) {
    signal_the_set("SIGKILL");
    await new Promise((resolve) => child.once("exit", resolve));
  }
  await wait_until(async () => !(await port_is_open(PORT)), 10_000, "the port to close");
}

type SaveAnswer = {
  result?: {
    ok?: boolean;
    outcome?: string;
    version_number?: number;
    missing?: string[];
    reason_kind?: string;
  };
  tip_newest_version?: number | null;
  outer_chain_steps?: string[];
};

async function save(
  situation_id: string,
  body: Record<string, unknown>,
): Promise<SaveAnswer> {
  const response = await fetch(
    `http://127.0.0.1:${PORT}/situation/accept_write?situation_id=${encodeURIComponent(situation_id)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ raw_write: body }),
    },
  );
  if (!response.ok) {
    fail(`The save answered HTTP ${response.status}: ${await response.text()}`);
  }
  return (await response.json()) as SaveAnswer;
}

function a_first_write(input: {
  situation_id: string;
  idempotency_key: string;
  number?: string;
}): Record<string, unknown> {
  return {
    shape_version: 3,
    situation_id: input.situation_id,
    built_on_version: 0,
    idempotency_key: input.idempotency_key,
    written_by: "conversation_manager",
    change_kind: "arrival_needs_work",
    belongs_to_person_id: PERSON_ID,
    caused_by: { kind: "person", person_id: PERSON_ID },
    numbers_first_recorded:
      input.number === undefined
        ? []
        : [{ number_kind: "order", number: input.number, source: "business_system" }],
    why: "new_arrival",
    partners: {},
    payload: { arrival_reference: "arr-save-flow" },
  };
}

async function read_the_register_listing(
  number: string,
): Promise<{ situation_ids?: string[] }> {
  const response = await fetch(
    `http://127.0.0.1:${PORT}/situation/read_situations_under_number?number_kind=order&number=${encodeURIComponent(number)}`,
  );
  if (!response.ok) {
    fail(`The register listing answered HTTP ${response.status}.`);
  }
  return (await response.json()) as { situation_ids?: string[] };
}

async function read_the_tips_newest_version(situation_id: string): Promise<number | null> {
  const response = await fetch(
    `http://127.0.0.1:${PORT}/situation/read_tip?situation_id=${encodeURIComponent(situation_id)}`,
  );
  if (!response.ok) {
    fail(`The tip read answered HTTP ${response.status}.`);
  }
  const body = (await response.json()) as { tip?: { newest_version?: number | null } };
  return body.tip?.newest_version ?? null;
}

async function read_the_person_file_hold(situation_id: string): Promise<number | null> {
  const response = await fetch(
    `http://127.0.0.1:${PORT}/situation/read_person_file_hold?situation_id=${encodeURIComponent(situation_id)}&person_id=${encodeURIComponent(PERSON_ID)}`,
  );
  if (!response.ok) {
    fail(`The person-file hold answered HTTP ${response.status}.`);
  }
  const body = (await response.json()) as { version_held?: number | null };
  return body.version_held ?? null;
}

async function main(): Promise<void> {
  read_the_arguments();
  mkdirSync(PERSIST_TO, { recursive: true });
  mkdirSync(WRANGLER_REGISTRY_PATH, { recursive: true });
  if (await port_is_open(PORT)) {
    fail(
      `Port ${PORT} is already in use; this check only starts its own process and never takes another’s port.`,
    );
  }

  say(
    `Starting the registrar on port ${PORT} with its own state under persist ${PERSIST_TO} and registry ${WRANGLER_REGISTRY_PATH}.`,
  );
  const child = start_the_registrar();
  try {
    await wait_until(
      async () => {
        try {
          return (await fetch(`http://127.0.0.1:${PORT}/health`)).ok;
        } catch {
          return false;
        }
      },
      90_000,
      "the registrar’s health route",
    );

    // 1. Two situations record one order number; the register lists both.
    for (const situation_id of [SITUATION_A, SITUATION_B]) {
      const answer = await save(
        situation_id,
        a_first_write({
          situation_id,
          idempotency_key: `idem-save-flow-${situation_id}`,
          number: ORDER_NUMBER,
        }),
      );
      if (answer.result?.ok !== true) {
        fail(`The first save of ${situation_id} failed: ${JSON.stringify(answer)}.`);
      }
    }
    const listed = await read_the_register_listing(ORDER_NUMBER);
    if (
      !(listed.situation_ids ?? []).includes(SITUATION_A) ||
      !(listed.situation_ids ?? []).includes(SITUATION_B)
    ) {
      fail(
        `Both situations must be listed under ${ORDER_NUMBER}; got ${JSON.stringify(listed)}.`,
      );
    }

    // 2. A save whose register write fails answers saved, not finished.
    //    The test entry fails exactly one register write, for this number.
    const failing = a_first_write({
      situation_id: SITUATION_A,
      idempotency_key: "idem-save-flow-register-fails",
      number: "REGISTER-WRITE-FAILS-ONCE",
    });
    const built_on = 1;
    const first = await save(SITUATION_A, { ...failing, built_on_version: built_on });
    if (
      first.result?.ok !== true ||
      first.result?.outcome !== "situation_write_saved_not_finished"
    ) {
      fail(
        `A save whose register write fails must answer situation_write_saved_not_finished; got ${JSON.stringify(first)}.`,
      );
    }
    if (first.result?.reason_kind === "store_unavailable") {
      fail("It is never “nothing saved”.");
    }
    if (!(first.result?.missing ?? []).join(",").includes("register")) {
      fail("The answer names the missing register row.");
    }
    const committed_version = first.result?.version_number;
    if (
      typeof committed_version !== "number" ||
      !Number.isInteger(committed_version) ||
      committed_version <= 0
    ) {
      fail(
        `The first answer must name the version it committed; got ${JSON.stringify(first)}.`,
      );
    }

    // 3. The same-key retry finishes the owed write and answers done, or finds
    //    the object’s own alarm already finished it and answers already_saved.
    //    Either way it names the same committed version and appends nothing.
    const retry = await save(SITUATION_A, { ...failing, built_on_version: built_on });
    if (retry.result?.ok !== true) {
      fail(`The same-key retry must answer ok true; got ${JSON.stringify(retry)}.`);
    }
    if (
      retry.result?.outcome !== "situation_write_save_done" &&
      retry.result?.outcome !== "already_saved"
    ) {
      fail(
        `The same-key retry must answer situation_write_save_done or already_saved; got ${JSON.stringify(retry)}.`,
      );
    }
    if (retry.result?.version_number !== committed_version) {
      fail(
        `The same-key retry must name the committed version ${committed_version} and never append a second version; got ${JSON.stringify(retry)}.`,
      );
    }
    const failing_number_listing = await read_the_register_listing(
      "REGISTER-WRITE-FAILS-ONCE",
    );
    if (!(failing_number_listing.situation_ids ?? []).includes(SITUATION_A)) {
      fail(
        `The missing register row must have landed under REGISTER-WRITE-FAILS-ONCE for ${SITUATION_A}; got ${JSON.stringify(failing_number_listing)}.`,
      );
    }
    if (retry.tip_newest_version !== committed_version) {
      fail(
        `The retry answer’s tip must stay at version ${committed_version}, never a second version; got ${String(retry.tip_newest_version)}.`,
      );
    }
    const tip_newest = await read_the_tips_newest_version(SITUATION_A);
    if (tip_newest !== committed_version) {
      fail(
        `The tip route must read newest version ${committed_version}, never a second version; got ${String(tip_newest)}.`,
      );
    }

    // 4. Meera’s second message finds the first situation through her file.
    const held = await read_the_person_file_hold(SITUATION_A);
    const newest = retry.tip_newest_version;
    if (held === null || newest === null || newest === undefined || held < newest - 1) {
      fail(
        `Meera’s file must hold the situation’s version before the save is done; the file holds ${String(held)} and the situation is at ${String(newest)}.`,
      );
    }
    say(
      "Save-flow check passed: both situations under one number, saved-not-finished, the retry done, and Meera’s file holding the version.",
    );
  } finally {
    await stop_the_registrar(child);
  }
}

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
