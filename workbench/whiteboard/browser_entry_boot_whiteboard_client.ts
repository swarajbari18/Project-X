/**
 * Browser-only entry for the whiteboard shell script tag (PR2).
 * Bundled to JavaScript by scripts/bundle_whiteboard_client_for_workbench_program.ts.
 */
import { boot_whiteboard_client_on_first_load } from "./boot_whiteboard_client_on_first_load";
import { register_walk_and_map_keyboard_from_boot } from "./handle_walk_and_map_keyboard";
import type { MinimalDocument } from "./minimal_dom_for_whiteboard_tests";

const page_document = (globalThis as { document?: MinimalDocument }).document;
const page_fetch = (globalThis as { fetch?: typeof fetch }).fetch;

if (!page_document || !page_fetch) {
  throw new Error(
    "Whiteboard boot entry needs a browser document and fetch on the page.",
  );
}

void boot_whiteboard_client_on_first_load(
  page_document,
  page_fetch.bind(globalThis),
);
register_walk_and_map_keyboard_from_boot(page_document);
