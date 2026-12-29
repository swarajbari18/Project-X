/**
 * T1 and T2 (low_level_spec.md:1398-1399), the production bundle rows of DL8 (:251): "A beta or
 * production build is made from the originals. No file under `workbench/` is among its sources."
 *
 * T1 builds the Situation Registrar with the real `wrangler deploy --dry-run --minify`, run in
 * the registrar folder with its own `wrangler.toml` and build hook, `WRANGLER_COMMAND=deploy`
 * and no `WORKBENCH_STAGE` (a production-shaped deploy, DL31). A machine then reads:
 *  - the build's esbuild metafile, which names every source module of the built file: no file
 *    under `workbench/` may be among them;
 *  - the built file itself: none of the locked dev log texts may appear in it.
 *
 * T2 runs that same built file in the Workers runtime and sends it one request, counting every
 * request the dev log service receives: 0.
 *
 * The broken version of both rows is "Today's entry file" (T1) / "A product file imports a
 * workbench module" (T2): the registrar entry as the laptop used to run it, importing the
 * workbench and wrapping its fetch. It is made only in a temporary copy of the registrar, never
 * in the real folder: the copy's entry text is replaced, the copy is built by the same real
 * `wrangler deploy --dry-run --minify`, and both rows must then fail by their own words.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { LIST_OF_MOMENT_KINDS } from "../../dev_log_machinery/moment_kinds/list_of_moment_kinds";

/** The failure of a row's own check: a broken version is proved only by this, never by a crash. */
export class TheProductionBundleRowsOwnCheckFailure extends Error {}

/** The rows' own checks in order: a broken version after today's first red proves nothing. */
export const joints_of_the_production_bundle_rows_in_order: readonly string[] = [
  "The dry-run build:",
  "0 workbench files among its sources:",
  "The locked texts:",
  "The log service:",
];

/**
 * T1: the locked texts that must not appear in a beta or production bundle (:1398). They are the
 * dev log's own names, and every moment-kind name the list holds.
 */
export const FORBIDDEN_TEXTS_IN_A_PRODUCTION_BUNDLE: readonly string[] = [
  "DEV_LOG_SERVICE",
  "workbench-dev-log-service",
  "x-workbench-recording-door",
  "recording_context_snapshot",
  "make_one_line",
  "watch_a_program_entry",
  "ReceiveDevLogLines",
  "$stored_value",
  ...LIST_OF_MOMENT_KINDS.map((entry) => entry.moment_kind),
];

export type OneProductionDryRun = {
  exit_code: number | null;
  output: string;
  /** The one built file Wrangler wrote into the output folder. */
  built_file_absolute: string;
  metafile_absolute: string;
};

/**
 * Runs the real production-shaped dry-run of the registrar: `wrangler deploy --dry-run
 * --minify` with the output and the esbuild metafile in the caller's folder. Nothing under
 * `.wrangler/state` is read or written; Wrangler may make its own transient `.wrangler/tmp`
 * beside the registrar config, which is not state.
 */
export function run_one_production_dry_run(options: {
  registrar_root_absolute: string;
  output_folder_absolute: string;
}): OneProductionDryRun {
  fs.mkdirSync(options.output_folder_absolute, { recursive: true });
  const metafile_absolute = path.join(options.output_folder_absolute, "metafile.json");
  const environment: NodeJS.ProcessEnv = { ...process.env, WRANGLER_COMMAND: "deploy" };
  delete environment.WORKBENCH_STAGE;
  const run = spawnSync(
    "npx",
    [
      "wrangler",
      "deploy",
      "--dry-run",
      "--minify",
      "--outdir",
      options.output_folder_absolute,
      "--metafile",
      metafile_absolute,
    ],
    {
      cwd: options.registrar_root_absolute,
      env: environment,
      encoding: "utf8",
      timeout: 5 * 60 * 1000,
      killSignal: "SIGKILL",
    },
  );
  const written = fs.existsSync(options.output_folder_absolute)
    ? fs.readdirSync(options.output_folder_absolute)
    : [];
  const built_files = written.filter(
    (name) => name.endsWith(".js") && !name.endsWith(".js.map"),
  );
  return {
    exit_code: run.status,
    output: `${run.stdout ?? ""}${run.stderr ?? ""}`,
    built_file_absolute:
      built_files.length === 1
        ? path.join(options.output_folder_absolute, built_files[0]!)
        : "",
    metafile_absolute,
  };
}

function expect(condition: unknown, words: string): void {
  if (!condition) {
    throw new TheProductionBundleRowsOwnCheckFailure(words);
  }
}

/** The source modules the real build bundled, exactly as the esbuild metafile names them. */
export function source_paths_named_by_the_metafile(metafile_absolute: string): string[] {
  const parsed = JSON.parse(fs.readFileSync(metafile_absolute, "utf8")) as {
    inputs?: Record<string, unknown>;
  };
  return Object.keys(parsed.inputs ?? {});
}

/**
 * The sources that are files of the workbench: each source path is resolved the way esbuild
 * wrote it, from the folder the build ran in, and counts when it lands inside `workbench/`.
 */
export function workbench_files_among_the_sources(options: {
  source_paths: readonly string[];
  registrar_root_absolute: string;
  workbench_root_absolute: string;
}): string[] {
  const found: string[] = [];
  for (const written of options.source_paths) {
    const absolute = path.resolve(options.registrar_root_absolute, written);
    const relative = path.relative(options.workbench_root_absolute, absolute);
    const inside =
      relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
    if (inside) {
      found.push(`${written} (${absolute})`);
    }
  }
  return found;
}

/**
 * Whether a locked text stands in the built file as its own name, not inside a longer word.
 * `caught`, one moment kind, is also inside `Uncaught`, which the Node stand-ins of the Workers
 * runtime hold in their error text; the law means the dev log's name, never that word.
 */
export function text_stands_as_its_own_name(text: string, wanted: string): boolean {
  const is_part_of_a_longer_name = (character: string): boolean =>
    /[A-Za-z0-9_$]/.test(character);
  let from = 0;
  for (;;) {
    const at = text.indexOf(wanted, from);
    if (at === -1) {
      return false;
    }
    const before = at === 0 ? "" : text[at - 1]!;
    const after = at + wanted.length >= text.length ? "" : text[at + wanted.length]!;
    if (!is_part_of_a_longer_name(before) && !is_part_of_a_longer_name(after)) {
      return true;
    }
    from = at + 1;
  }
}

/**
 * T1: the dry-run must have succeeded, no workbench file may be among its sources, and none of
 * the locked texts may stand in the built file.
 */
export function assert_the_production_bundle_row(options: {
  dry_run: OneProductionDryRun;
  registrar_root_absolute: string;
  workbench_root_absolute: string;
}): void {
  const { dry_run } = options;
  expect(
    dry_run.exit_code === 0 &&
      dry_run.built_file_absolute !== "" &&
      fs.existsSync(dry_run.metafile_absolute),
    `The dry-run build: the real \`wrangler deploy --dry-run --minify\` must exit 0 and write one built file and its metafile; exit ${dry_run.exit_code}; built file ${dry_run.built_file_absolute || "(none)"}; metafile ${dry_run.metafile_absolute} (exists: ${fs.existsSync(dry_run.metafile_absolute)}):\n${dry_run.output.slice(-2000)}`,
  );

  const source_paths = source_paths_named_by_the_metafile(dry_run.metafile_absolute);
  expect(source_paths.length > 0, "0 workbench files among its sources: the metafile names no source at all, so it proves nothing");
  const workbench_files = workbench_files_among_the_sources({
    source_paths,
    registrar_root_absolute: options.registrar_root_absolute,
    workbench_root_absolute: options.workbench_root_absolute,
  });
  expect(
    workbench_files.length === 0,
    `0 workbench files among its sources: ${workbench_files.length} workbench file(s) are sources of the production bundle: ${workbench_files.join(", ")}`,
  );

  const built_text = fs.readFileSync(dry_run.built_file_absolute, "utf8");
  const texts_found = FORBIDDEN_TEXTS_IN_A_PRODUCTION_BUNDLE.filter((wanted) =>
    text_stands_as_its_own_name(built_text, wanted),
  );
  expect(
    texts_found.length === 0,
    `The locked texts: ${texts_found.length} locked dev log text(s) stand in the production bundle: ${texts_found.map((text) => JSON.stringify(text)).join(", ")}`,
  );
}

const COUNTING_LOG_SERVICE_SOURCE = `
import { WorkerEntrypoint } from "cloudflare:workers";
export class ReceiveDevLogLines extends WorkerEntrypoint {
  async fetch(request) {
    await this.env.LOG_SERVICE_REQUESTS.put(
      "request-" + Date.now() + "-" + Math.random(),
      await request.text(),
    );
    return new Response("the counting log service received one request");
  }
}
export default {
  async fetch(request, env) {
    const listed = await env.LOG_SERVICE_REQUESTS.list();
    return new Response(String(listed.keys.length));
  },
};
`;

const HEARER_STAND_IN_SOURCE = `
export default {
  async fetch() {
    return new Response("hearer stand-in");
  },
};
`;

const NAME_OF_THE_REGISTRAR_UNDER_TEST = "the-registrar-under-test";
const NAME_OF_THE_COUNTING_LOG_SERVICE = "counting-log-service";
const NAME_OF_THE_HEARER_STAND_IN = "hearer-stand-in";

/** The part of a Worker's Fetcher this row uses: one request in, one answer out. */
type FetchingWorker = {
  fetch(
    input: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string },
  ): Promise<{ status: number; text(): Promise<string> }>;
};

/**
 * T2: runs the built file in the Workers runtime (Miniflare, the same workerd the gate's Vitest
 * pool runs), sends it one request, and counts every request that reached the dev log service.
 *
 * The bindings are the ones the registrar's own `wrangler.toml` declares: the four stores as
 * Durable Objects of the bundle's own classes, the dev log service as a service binding whose
 * `ReceiveDevLogLines` entrypoint counts each request, and the hearer stand-in.
 */
export async function count_the_requests_to_the_log_service_for_one_request(
  built_file_absolute: string,
): Promise<{ answer_status: number; answer_words: string; requests_to_the_log_service: number }> {
  const { Miniflare } = await import("miniflare");
  const runtime = new Miniflare({
    workers: [
      {
        name: NAME_OF_THE_REGISTRAR_UNDER_TEST,
        modules: [
          {
            type: "ESModule",
            path: path.basename(built_file_absolute),
            contents: fs.readFileSync(built_file_absolute, "utf8"),
          },
        ],
        compatibilityDate: "2024-11-01",
        compatibilityFlags: ["nodejs_compat"],
        bindings: { TEND_SHOP: "bloom", TEND_AUTHOR: "conversation_manager" },
        durableObjects: {
          SITUATION_STORE: { className: "SituationStoreDurableObject", useSQLite: true },
          PERSON_FILE_STORE: { className: "PersonFileStoreDurableObject", useSQLite: true },
          ADDRESS_ENTRY_STORE: { className: "AddressEntryStoreDurableObject", useSQLite: true },
          BUSINESS_REGISTER_STORE: { className: "BusinessRegisterStoreDurableObject", useSQLite: true },
        },
        serviceBindings: {
          DEV_LOG_SERVICE: { name: NAME_OF_THE_COUNTING_LOG_SERVICE, entrypoint: "ReceiveDevLogLines" },
          HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN: NAME_OF_THE_HEARER_STAND_IN,
        },
      },
      {
        name: NAME_OF_THE_COUNTING_LOG_SERVICE,
        modules: [
          { type: "ESModule", path: "counting_log_service.mjs", contents: COUNTING_LOG_SERVICE_SOURCE },
        ],
        kvNamespaces: ["LOG_SERVICE_REQUESTS"],
      },
      {
        name: NAME_OF_THE_HEARER_STAND_IN,
        modules: [
          { type: "ESModule", path: "hearer_stand_in.mjs", contents: HEARER_STAND_IN_SOURCE },
        ],
      },
    ],
  });
  try {
    const app = (await runtime.getWorker(
      NAME_OF_THE_REGISTRAR_UNDER_TEST,
    )) as unknown as FetchingWorker;
    const answer = await app.fetch("http://registrar.test/situation/accept_write", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    const answer_status = answer.status;
    const answer_words = await answer.text();
    // A send handed to waitUntil runs after the answer: read the count until it settles.
    const log_service = (await runtime.getWorker(
      NAME_OF_THE_COUNTING_LOG_SERVICE,
    )) as unknown as FetchingWorker;
    let requests_to_the_log_service = 0;
    for (let tries = 0; tries < 100; tries += 1) {
      const counted = await log_service.fetch("http://counting-log-service.test/count");
      requests_to_the_log_service = Number(await counted.text());
      if (requests_to_the_log_service > 0) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return { answer_status, answer_words, requests_to_the_log_service };
  } finally {
    await runtime.dispose();
  }
}

/** T2: one request must be answered, and the dev log service must receive nothing. */
export async function assert_the_log_service_row(options: {
  built_file_absolute: string;
}): Promise<void> {
  const run = await count_the_requests_to_the_log_service_for_one_request(
    options.built_file_absolute,
  );
  expect(
    run.answer_status === 400 && run.answer_words.includes("situation id"),
    `The log service: the one request sent to the built file was not answered as the registrar answers it (status ${run.answer_status}: ${run.answer_words.slice(0, 300)}), so the run proves nothing`,
  );
  expect(
    run.requests_to_the_log_service === 0,
    `The log service: 0 requests must reach it when one request is sent to the production bundle; it received ${run.requests_to_the_log_service}`,
  );
}

export const FOLDERS_NEVER_COPIED_INTO_A_TEMPORARY_REGISTRAR_COPY: ReadonlySet<string> = new Set([
  "node_modules",
  ".wrangler",
  ".workbench-instrumented",
]);

/** Copies the registrar folder into the caller's folder, without the folders that are built. */
export function copy_the_registrar_into(copy_root_absolute: string, registrar_root_absolute: string): void {
  fs.mkdirSync(copy_root_absolute, { recursive: true });
  for (const entry of fs.readdirSync(registrar_root_absolute, { withFileTypes: true })) {
    const from = path.join(registrar_root_absolute, entry.name);
    const to = path.join(copy_root_absolute, entry.name);
    if (entry.isDirectory()) {
      if (!FOLDERS_NEVER_COPIED_INTO_A_TEMPORARY_REGISTRAR_COPY.has(entry.name)) {
        copy_the_registrar_into(to, from);
      }
    } else if (entry.isFile()) {
      fs.copyFileSync(from, to);
    }
  }
}

/** The entry's default export, exactly as the registrar writes it today. */
const THE_ENTRY_DEFAULT_EXPORT_TODAY = `export default {
  async fetch(
    request: Request,
    env: RegistrarWatchedWorkerEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    return handle_registrar_watched_request(request, env, ctx);
  },
};`;

const THE_BROKEN_ENTRY_HEAD = `import { watch_a_program_entry } from "../workbench/dev_log_machinery/dev_log_runtime/watch_a_program_entry";
import { run_call_inside_its_frame } from "../workbench/dev_log_machinery/dev_log_runtime/run_call_inside_its_frame";

const THE_SETTINGS_OF_THE_BROKEN_ROW = {
  whether_all_moment_kinds_are_recorded: true,
  maximum_moment_lines_per_watched_call: 10000,
  maximum_loop_iterations_logged_per_loop: 500,
  maximum_unsent_bytes_held_by_one_program: 33554432,
  known_secret_field_names_for_redaction: [] as string[],
  names_that_are_not_secrets: [] as string[],
  paths_never_watched: ["/health"],
};

`;

/**
 * Today's entry file: the registrar entry imports the workbench and wraps its fetch, as it did
 * before PR11 made it plain product code. The entry text is replaced only in the temporary copy.
 */
export function put_todays_entry_file_into_the_copy(copy_root_absolute: string): void {
  const entry_absolute = path.join(copy_root_absolute, "registrar_watched_worker_entry.ts");
  const original = fs.readFileSync(entry_absolute, "utf8");
  const occurrences = original.split(THE_ENTRY_DEFAULT_EXPORT_TODAY).length - 1;
  if (occurrences !== 1) {
    throw new Error(
      `Today's entry file cannot be made: the entry's default export occurs ${occurrences} times, not once. Its text is:\n${THE_ENTRY_DEFAULT_EXPORT_TODAY}`,
    );
  }
  const wrapped = original.replace(
    THE_ENTRY_DEFAULT_EXPORT_TODAY,
    `export default watch_a_program_entry({
  async fetch(
    request: Request,
    env: RegistrarWatchedWorkerEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    return run_call_inside_its_frame(
      { went_in_kind: "function_went_in", came_out_kind: "function_came_out" },
      0,
      "handle_registrar_watched_request",
      undefined,
      false,
      () => [],
      () => handle_registrar_watched_request(request, env, ctx),
    );
  },
}, THE_SETTINGS_OF_THE_BROKEN_ROW);`,
  );
  fs.writeFileSync(entry_absolute, `${THE_BROKEN_ENTRY_HEAD}${wrapped}`, "utf8");
}
