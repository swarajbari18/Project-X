/**
 * Ready for a real business check.
 *
 * Reads every connection the registrar uses and lists each stand-in still in
 * place with the piece that replaces it. It searches the whole product tree
 * (never only one file) for each stand-in, so a stand-in is listed where it
 * really lives. It is red while any stand-in remains, and it is not part of
 * registrar-gate.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const COMPONENT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

type StandIn = {
  what_it_is: string;
  where: string;
  replaced_by: string;
};

/** Folders that are not the product: the tests, the build’s copy, dependencies. */
const NOT_THE_PRODUCT = ["tests", ".workbench-instrumented", "node_modules", ".wrangler"];
/** This check names the stand-ins, so it is not itself a place where one lives. */
const THIS_CHECK = "scripts/run_the_ready_for_a_real_business_check.ts";

function every_product_file(folder = "", suffix = ".ts"): string[] {
  const path = join(COMPONENT_ROOT, folder);
  if (!existsSync(path)) return [];
  const found: string[] = [];
  for (const name of readdirSync(path)) {
    if (NOT_THE_PRODUCT.includes(name)) continue;
    const full = join(path, name);
    if (statSync(full).isDirectory()) {
      for (const nested of every_product_file(join(folder, name), suffix)) {
        found.push(nested);
      }
    } else if (name.endsWith(suffix)) {
      found.push(join(folder, name));
    }
  }
  return found;
}

/**
 * The named stand-ins and the piece that replaces each. They are searched for
 * across the whole product tree, because each one lives in the file that
 * declares or wires it, not in one guessed file.
 */
const THE_NAMED_STAND_INS: {
  factory: string;
  what_it_is: string;
  replaced_by: string;
}[] = [
  {
    factory: "create_in_memory_situation_store_for_save",
    what_it_is: "The old in-memory situation store",
    replaced_by:
      "Piece 6.1 phase 2: situation_store/situation_store_sqlite.ts (the Situation store Durable Object)",
  },
  {
    factory: "create_in_memory_person_file_door",
    what_it_is: "The in-memory person-file neighbour door",
    replaced_by:
      "Piece 6.1 phase 2: the Person file Durable Object door (save_path_freshness/person_file_door.ts)",
  },
  {
    factory: "create_in_memory_business_register_door",
    what_it_is: "The in-memory business-register neighbour door",
    replaced_by:
      "Piece 6.1 phase 2: the Business register Durable Object door (save_path_freshness/business_register_door.ts)",
  },
  {
    factory: "create_in_memory_hearer_door_registry",
    what_it_is: "The in-memory acting-hearer doors",
    replaced_by:
      "Piece 6.3: the hearer stand-in program under neighbour_stand_ins/",
  },
  {
    factory: "create_in_memory_delivery_retry_alarm_door",
    what_it_is: "The in-memory delivery-retry alarm",
    replaced_by:
      "Piece 6.3: the object’s own alarm, armed only by arm_retry_alarm",
  },
];

function the_stand_ins_in_place(): StandIn[] {
  const stand_ins: StandIn[] = [];

  // Every named stand-in, wherever it really lives in the product tree.
  for (const file of every_product_file()) {
    if (file === THIS_CHECK) continue;
    const source = readFileSync(join(COMPONENT_ROOT, file), "utf8");
    for (const named of THE_NAMED_STAND_INS) {
      if (new RegExp(`\\b${named.factory}\\b`).test(source)) {
        stand_ins.push({
          what_it_is: named.what_it_is,
          where: file,
          replaced_by: named.replaced_by,
        });
      }
    }
  }

  // Stand-in programs bound into the registrar’s configuration.
  if (existsSync(join(COMPONENT_ROOT, "neighbour_stand_ins"))) {
    const wrangler = existsSync(join(COMPONENT_ROOT, "wrangler.toml"))
      ? readFileSync(join(COMPONENT_ROOT, "wrangler.toml"), "utf8")
      : "";
    for (const file of every_product_file("neighbour_stand_ins", ".toml")) {
      stand_ins.push({
        what_it_is: `A neighbour stand-in program declared by ${file}`,
        where: file,
        replaced_by: wrangler.includes("HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN")
          ? "Piece 6.3: the real memory and knowledge hearer door"
          : "The neighbour named by the binding that replaces it",
      });
    }
  }

  // Dedupe: one entry per stand-in and file.
  const seen = new Set<string>();
  return stand_ins.filter((stand_in) => {
    const key = `${stand_in.what_it_is}\0${stand_in.where}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const stand_ins = the_stand_ins_in_place();
if (stand_ins.length === 0) {
  console.log(
    "Ready for a real business: every connection the registrar uses is a real Tend part.",
  );
  process.exit(0);
}
console.error(
  `Not ready for a real business: ${stand_ins.length} stand-in(s) remain in place.`,
);
for (const stand_in of stand_ins) {
  console.error(`stand-in: ${stand_in.what_it_is}`);
  console.error(`  where: ${stand_in.where}`);
  console.error(`  replaced by: ${stand_in.replaced_by}`);
}
process.exit(1);
