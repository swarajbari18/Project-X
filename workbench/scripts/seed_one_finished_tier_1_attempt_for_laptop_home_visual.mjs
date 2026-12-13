/**
 * Seed one attempt against a running workbench program, through the real ceremony.
 *   node scripts/seed_one_finished_tier_1_attempt_for_laptop_home_visual.mjs        the first seed story
 *   node scripts/seed_one_finished_tier_1_attempt_for_laptop_home_visual.mjs tour   the whiteboard tour story
 * The tour goes through the same route as the home row's "Run again" button. Its attempts take
 * turns at four shapes: finishes; finishes differently; ends in an error; stopped while a call waits.
 * Default URL: http://localhost:8787 (set WORKBENCH_ON_LAPTOP_URL for another).
 */
const base =
  process.env.WORKBENCH_ON_LAPTOP_URL?.replace(/\/$/, "") ??
  "http://localhost:8787";
const tour = process.argv[2] === "tour";
const path = tour
  ? "/workbench/run_again"
  : "/workbench/seed_one_finished_tier_1_attempt_for_laptop_home_visual";
const url = `${base}${path}`;

const response = await fetch(url, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: tour ? JSON.stringify({ thing_name: "whiteboard_tour_seed_story" }) : "{}",
});
const text = await response.text();
if (!response.ok) {
  console.error(`Seed failed (${response.status}) at ${url}: ${text}`);
  process.exit(1);
}
console.log(`Seed ok at ${url}:`);
console.log(text);
