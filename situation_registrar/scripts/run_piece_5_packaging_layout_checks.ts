/**
 * Piece 5 packaging layout: consumer owns wrangler.toml + workbench.toml + main
 * outside the workbench package; the situation Durable Object calls
 * accept_situation_write; the hearer and alarm stand-ins are named as
 * stand-ins; no invent of publish-into-Wrangler Exact rows.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function assert_consumer_owns_packaging_files(): void {
  for (const file of [
    "wrangler.toml",
    "workbench.toml",
    "registrar_watched_worker_entry.ts",
    "situation_durable_object.ts",
  ]) {
    if (!existsSync(join(COMPONENT_ROOT, file))) {
      fail(
        `Watched consumer packaging is missing ${file} under situation_registrar/.`,
      );
    }
  }
}

function assert_wrangler_build_and_bindings(): void {
  const text = readFileSync(join(COMPONENT_ROOT, "wrangler.toml"), "utf8");
  if (!text.includes("run_workbench_compile_pipeline_before_wrangler")) {
    fail(
      "Consumer wrangler.toml must set [build].command to the workbench compile pipeline bin.",
    );
  }
  if (!/cwd\s*=\s*"\."/.test(text)) {
    fail("Consumer wrangler.toml must set [build].cwd to the consumer root.");
  }
  if (!text.includes('main = "registrar_watched_worker_entry.ts"')) {
    fail("Consumer wrangler.toml must name registrar_watched_worker_entry.ts as main.");
  }
  for (const class_name of [
    "SituationStoreDurableObject",
    "PersonFileStoreDurableObject",
    "AddressEntryStoreDurableObject",
    "BusinessRegisterStoreDurableObject",
  ]) {
    if (!text.includes(class_name)) {
      fail(`Consumer wrangler.toml must bind ${class_name}.`);
    }
  }
  if (!text.includes("DEV_LOG_SERVICE")) {
    fail(
      "Consumer wrangler.toml must declare DEV_LOG_SERVICE service binding (workbench DL35 pattern).",
    );
  }
  // The word scan reads settings, not comment prose: a comment that says the
  // toml carries no publish-into-Wrangler Exact is not itself an invented row.
  const setting_lines = text
    .split("\n")
    .filter((line) => !line.trim().startsWith("#"));
  if (
    /vars\s*=|\[vars\]/.test(text) &&
    setting_lines.some((line) => /publish|allow.?list|safety.?margin/i.test(line))
  ) {
    fail(
      "Do not invent publish-into-Wrangler-vars Exact in consumer wrangler.toml.",
    );
  }
}

function assert_workbench_toml_is_instrumentation_only(): void {
  const text = readFileSync(join(COMPONENT_ROOT, "workbench.toml"), "utf8");
  if (!text.includes("whether_instrumentation_runs")) {
    fail("workbench.toml must say whether instrumentation runs.");
  }
}

function assert_entry_is_plain_product_code_and_product_folders_do_not_import_workbench(): void {
  const entry = readFileSync(
    join(COMPONENT_ROOT, "registrar_watched_worker_entry.ts"),
    "utf8",
  );
  if (entry.includes("from \"../workbench/") || entry.includes("@project-x/workbench")) {
    fail(
      "Worker entry must be plain product code: the build step writes the marks into its copy, so the original imports nothing from the workbench (PR11).",
    );
  }
  for (const class_name of [
    "SituationStoreDurableObject",
    "PersonFileStoreDurableObject",
    "AddressEntryStoreDurableObject",
    "BusinessRegisterStoreDurableObject",
  ]) {
    if (!entry.includes(class_name)) {
      fail(`Worker entry must export ${class_name} for Wrangler.`);
    }
  }

  for (const folder of [
    "write_checks",
    "situation_save",
    "save_path_freshness",
    "notice_delivery",
  ]) {
    const dir = join(COMPONENT_ROOT, folder);
    const files = readdirSync(dir).filter((name) => name.endsWith(".ts"));
    for (const file of files) {
      const source = readFileSync(join(dir, file), "utf8");
      if (
        source.includes("from \"../workbench/") ||
        source.includes("from '@project-x/workbench") ||
        source.includes('from "@project-x/workbench') ||
        source.includes("watch_one_fetch_handler")
      ) {
        fail(
          `Product folder ${folder}/${file} must not import workbench (PR11).`,
        );
      }
    }
  }
}

function assert_durable_object_calls_accept_not_restitch(): void {
  const source = readFileSync(
    join(COMPONENT_ROOT, "situation_durable_object.ts"),
    "utf8",
  );
  if (!source.includes("accept_situation_write")) {
    fail("SituationDurableObject must call accept_situation_write.");
  }
  if (
    source.includes("run_write_checks(") ||
    source.includes("run_situation_save(") ||
    source.includes("run_save_path_freshness(")
  ) {
    fail(
      "SituationDurableObject must not restitch write_checks / situation_save / save_path_freshness outside accept_situation_write.",
    );
  }
}

function assert_stand_ins_are_named_as_stand_ins(): void {
  const wire = readFileSync(
    join(
      COMPONENT_ROOT,
      "packaging/wire_situation_doors_for_running_consumer.ts",
    ),
    "utf8",
  );
  if (!wire.toLowerCase().includes("stand-in")) {
    fail(
      "Packaging door wiring must name the hearer doors and the delivery-retry alarm as stand-ins.",
    );
  }
  if (!existsSync(join(COMPONENT_ROOT, "tests/stories"))) {
    fail("Piece 5 requires registrar stories under tests/stories/.");
  }
}

assert_consumer_owns_packaging_files();
assert_wrangler_build_and_bindings();
assert_workbench_toml_is_instrumentation_only();
assert_entry_is_plain_product_code_and_product_folders_do_not_import_workbench();
assert_durable_object_calls_accept_not_restitch();
assert_stand_ins_are_named_as_stand_ins();
console.log(
  "Piece 5 packaging layout checks passed: consumer wrangler.toml + workbench.toml + main, SituationDurableObject calls accept_situation_write, stand-ins named as stand-ins, no Wrangler-vars Exact invent.",
);
