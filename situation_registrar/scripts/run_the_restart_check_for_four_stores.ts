/**
 * The restart check for the four stores.
 *
 * Starts the registrar under `wrangler dev` on a private port with its own
 * `--persist-to` folder and `WRANGLER_REGISTRY_PATH` (never the owner’s saved
 * state), saves one situation with a wait, stops the program, checks the port
 * is closed, starts it again with the same persisted folder, reads the
 * situation back, and stops it.
 *
 * The port, the persist folder and the registry folder are required
 * arguments with no default:
 *   npx tsx situation_registrar/scripts/run_the_restart_check_for_four_stores.ts \
 *     --port 28787 --persist-to <folder> --wrangler-registry <folder>
 * It refuses the owner’s ports 8787-8789 and any state folder inside the
 * owner’s saved state or the system temp folder.
 *
 * It only ever stops the process it started.
 */

import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createConnection } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITUATION_ID = "S-restart-proof-1";
const PERSON_ID = "person-bloom-meera";

function say(message: string): void {
  console.log(message);
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function required_argument(name: string): string {
  const index = process.argv.indexOf(name);
  const value = index === -1 ? undefined : process.argv[index + 1];
  if (value === undefined || value.startsWith("--")) {
    fail(
      `This check needs ${name} <value>; it has no default. Usage: --port 28787 --persist-to <folder> --wrangler-registry <folder>`,
    );
  }
  return value;
}

const PORT = Number(required_argument("--port"));
const PERSIST_TO = required_argument("--persist-to");
const WRANGLER_REGISTRY_PATH = required_argument("--wrangler-registry");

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
      ".workbench-instrumented/registrar_watched_worker_entry.ts",
      "--config",
      "wrangler.toml",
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
    const text = chunk.toString();
    for (const line of text.split("\n")) {
      if (line.trim().length > 0 && /ready on|error|Error/.test(line)) {
        say(`wrangler: ${line.trim()}`);
      }
    }
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    for (const line of text.split("\n")) {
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

async function read_tip(): Promise<{
  newest_version: number;
  where_the_work_stands: string | null;
  belongs_to_person_id: string;
}> {
  const response = await fetch(
    `http://127.0.0.1:${PORT}/situation/read_tip?situation_id=${encodeURIComponent(SITUATION_ID)}`,
  );
  if (!response.ok) {
    fail(`Read tip answered HTTP ${response.status}: ${await response.text()}`);
  }
  const body = (await response.json()) as {
    tip?: {
      newest_version?: number;
      where_the_work_stands?: string | null;
      belongs_to_person_id?: string;
    };
  };
  return {
    newest_version: body.tip?.newest_version ?? -1,
    where_the_work_stands: body.tip?.where_the_work_stands ?? null,
    belongs_to_person_id: body.tip?.belongs_to_person_id ?? "",
  };
}

async function main(): Promise<void> {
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
  let child = start_the_registrar();
  try {
    await wait_until(
      async () => {
        try {
          const response = await fetch(`http://127.0.0.1:${PORT}/health`);
          return response.ok;
        } catch {
          return false;
        }
      },
      90_000,
      "the registrar’s health route",
    );

    const write = await fetch(
      `http://127.0.0.1:${PORT}/situation/accept_write`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          raw_write: {
            shape_version: 3,
            situation_id: SITUATION_ID,
            built_on_version: 0,
            idempotency_key: "idem-restart-proof-1",
            written_by: "conversation_manager",
            change_kind: "arrival_needs_work",
            belongs_to_person_id: PERSON_ID,
            caused_by: { kind: "person", person_id: PERSON_ID },
            numbers_first_recorded: [],
            why: "new_arrival",
            partners: {
              wait_add_set: [
                {
                  wait_id: "W-restart",
                  what_it_waits_on: "carrier_answer",
                  what_ends_it: "carrier_reply",
                  due_time: "2026-12-19T17:00:00.000Z",
                },
              ],
            },
            payload: { arrival_reference: "arr-restart" },
          },
          when: "restart-check-t1",
        }),
      },
    );
    const write_body = (await write.json()) as { result?: { ok?: boolean } };
    if (!write.ok || write_body.result?.ok !== true) {
      fail(`The save before the restart failed: ${JSON.stringify(write_body)}`);
    }
    const before = await read_tip();
    if (before.newest_version !== 1) {
      fail(`Before the restart the tip must be version 1; got ${before.newest_version}.`);
    }
  } finally {
    await stop_the_registrar(child);
  }

  if (await port_is_open(PORT)) {
    fail(`Port ${PORT} is still open after the registrar stopped.`);
  }
  say(`The registrar stopped; port ${PORT} is closed. Starting it again on the same saved state.`);

  child = start_the_registrar();
  try {
    await wait_until(
      async () => {
        try {
          const response = await fetch(`http://127.0.0.1:${PORT}/health`);
          return response.ok;
        } catch {
          return false;
        }
      },
      90_000,
      "the restarted registrar’s health route",
    );
    const after = await read_tip();
    if (after.newest_version !== 1) {
      fail(
        `After the restart the newest version must still be 1; got ${after.newest_version}.`,
      );
    }
    if (after.belongs_to_person_id !== PERSON_ID) {
      fail("After the restart the stored person id must read back.");
    }
    if (after.where_the_work_stands !== "running") {
      fail("After the restart the situation’s state must read back.");
    }
    const waits = await fetch(
      `http://127.0.0.1:${PORT}/situation/read_open_waits?situation_id=${encodeURIComponent(SITUATION_ID)}`,
    );
    if (!waits.ok) {
      fail(`Open waits read answered HTTP ${waits.status} after the restart.`);
    }
    const waits_body = (await waits.json()) as { waits?: unknown[] };
    if ((waits_body.waits ?? []).length !== 1) {
      fail("After the restart the open wait must read back.");
    }
    say(
      "Restart check passed: version 1, its state, its wait and the stored person id read back from the same persisted object.",
    );
  } finally {
    await stop_the_registrar(child);
  }
}

await main();
