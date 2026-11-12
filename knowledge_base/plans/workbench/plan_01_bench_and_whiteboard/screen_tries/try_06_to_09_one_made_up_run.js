/* Scrappy tries 06 to 09 — the one made-up run that all four tries draw, and the small helpers they share.
   Throwaway, like every file in screen_tries/. Made-up data only. This is not the product's code.
   In the product, the workbench program works out layout on the server; here the page does it, because a try has no server.
   This is a plain script, not a module: browsers refuse to load module scripts from a file:// address,
   and these tries are opened straight from the disk. */
(function () {
  "use strict";

  const parts = {
    story_runner: { name: "story runner", kind: "workbench machinery, not Tend", is_tend: false },
    test_businesses: { name: "test businesses", kind: "workbench machinery, not Tend", is_tend: false },
    situation_registrar: { name: "situation registrar", kind: "a component of Tend", is_tend: true },
  };

  /* One entry per call. A stacked box (the same function called more than 5 times in a row) is one entry with pile_count. */
  const calls = [
    {
      number: 1, made_by: 0, class_name: "StoryRunner", function_name: "run_one_story_on_the_bench", part: "story_runner",
      file: "workbench/story_runner/StoryRunner.ts", lines: [21, 33],
      went_in: { story_id: "NEW-13", business_the_caller_acts_for: "bloom", situation_id_handed_to_the_call: "B-1" },
      came_out: { story_passed: false, reason: "the answer hinted that B-1 exists" },
      code: [
        [21, "async run_one_story_on_the_bench(story: StoryToRun): Promise<StoryVerdict> {"],
        [22, "  await this.test_businesses.load_bloom_and_bob();", "calls 2"],
        [23, "  const context = this.test_businesses.create_context_for_one_business(", "calls 15"],
        [24, "    story.business_the_caller_acts_for,"],
        [25, "  );"],
        [26, "  const answer = await this.situation_registrar.read_one_situation(", "calls 16"],
        [27, "    context,"],
        [28, "    story.situation_id_handed_to_the_call,"],
        [29, "  );"],
        [30, "  const verdict = this.check_the_answer_against_the_story(story, answer);", "calls 29"],
        [31, "  await this.clean_up_made_up_customers(story.business_the_caller_acts_for);", "calls 35"],
        [32, "  return verdict;", "came out"],
        [33, "}"],
      ],
    },
    {
      number: 2, made_by: 1, class_name: "TestBusinesses", function_name: "load_bloom_and_bob", part: "test_businesses",
      file: "simulated_businesses/TestBusinesses.ts", lines: [9, 15],
      went_in: {},
      changed: { field: "businesses_loaded", from: [], to: ["bloom", "bob"] },
      came_out: { loaded: ["bloom", "bob"], made_up_customers: 12 },
      code: [
        [9, "async load_bloom_and_bob(): Promise<WhichBusinessesAreLoaded> {"],
        [10, "  this.businesses_loaded = [\"bloom\", \"bob\"];", "changed businesses_loaded"],
        [11, "  for (let customer_number = 1; customer_number <= 12; customer_number++) {"],
        [12, "    this.create_one_made_up_customer(\"bloom\", customer_number);", "calls 3 to 14"],
        [13, "  }"],
        [14, "  return { loaded: this.businesses_loaded, made_up_customers: 12 };", "came out"],
        [15, "}"],
      ],
    },
    {
      number: 3, pile_count: 12, pile_last: 14, made_by: 2, class_name: "TestBusinesses", function_name: "create_one_made_up_customer", part: "test_businesses",
      file: "simulated_businesses/TestBusinesses.ts", lines: [18, 24],
      went_in: { business: "bloom", customer_number: 1 },
      came_out: { customer_id: "C-0001" },
    },
    {
      number: 15, made_by: 1, class_name: "TestBusinesses", function_name: "create_context_for_one_business", part: "test_businesses",
      file: "simulated_businesses/TestBusinesses.ts", lines: [27, 31],
      went_in: { business: "bloom" },
      came_out: { acts_for_business: "bloom" },
    },
    {
      number: 16, made_by: 1, class_name: "SituationRegistrar", function_name: "read_one_situation", part: "situation_registrar",
      file: "situation_registrar/SituationRegistrar.ts", lines: [12, 27],
      went_in: { context: { acts_for_business: "bloom" }, situation_id: "B-1" },
      came_out: { situation: null, reason: "not_found", hint: "belongs to another business" },
      code: [
        [12, "async read_one_situation("],
        [13, "  context: ContextOfOneBusiness,"],
        [14, "  situation_id: string,"],
        [15, "): Promise<AnswerToReadOneSituation> {"],
        [16, "  const shape = this.check_the_shape_of_the_situation_id(situation_id);", "calls 17"],
        [17, "  const storage = this.open_the_storage_of_the_calling_business(context);", "calls 18"],
        [18, "  const row = await storage.find_the_situation_row_by_id(situation_id);", "calls 23"],
        [19, "  const may_see = this.check_the_caller_may_see_this_situation(context, situation_id);", "calls 26"],
        [20, "  if (!shape.shape_is_valid || row === null || !may_see.may_see) {"],
        [21, "    return this.build_an_answer_that_hints_nothing(\"not_found\");", "calls 28, and came out"],
        [22, "  }"],
        [23, "  return this.build_an_answer_with_the_situation(row);"],
        [24, "}"],
      ],
    },
    {
      number: 17, made_by: 16, class_name: "SituationRegistrar", function_name: "check_the_shape_of_the_situation_id", part: "situation_registrar",
      file: "situation_registrar/SituationRegistrar.ts", lines: [31, 35],
      went_in: { situation_id: "B-1" },
      came_out: { shape_is_valid: true },
    },
    {
      number: 18, made_by: 16, class_name: "SituationRegistrar", function_name: "open_the_storage_of_the_calling_business", part: "situation_registrar",
      file: "situation_registrar/SituationRegistrar.ts", lines: [38, 44],
      went_in: { context: { acts_for_business: "bloom" } },
      came_out: { storage_of_business: "bloom" },
    },
    {
      number: 19, made_by: 18, class_name: "StorageOfOneBusiness", function_name: "connect_to_the_business_database", part: "situation_registrar",
      file: "situation_registrar/StorageOfOneBusiness.ts", lines: [10, 16],
      went_in: { business: "bloom" },
      came_out: { connected: true },
    },
    {
      number: 20, made_by: 19, class_name: "StorageOfOneBusiness", function_name: "read_the_schema_version", part: "situation_registrar",
      file: "situation_registrar/StorageOfOneBusiness.ts", lines: [19, 24],
      went_in: {},
      came_out: { schema_version: 7 },
    },
    {
      number: 21, made_by: 20, class_name: "StorageOfOneBusiness", function_name: "compare_schema_version_with_expected", part: "situation_registrar",
      file: "situation_registrar/StorageOfOneBusiness.ts", lines: [27, 33],
      went_in: { found: 7, expected: 8 },
      came_out: { matches: false },
    },
    {
      number: 22, made_by: 21, class_name: "StorageOfOneBusiness", function_name: "record_a_schema_version_mismatch_warning", part: "situation_registrar",
      file: "situation_registrar/StorageOfOneBusiness.ts", lines: [36, 40],
      went_in: { found: 7, expected: 8 },
      changed: { field: "warnings_for_this_business", from: [], to: ["schema 7, expected 8"] },
      came_out: { warning_recorded: true },
    },
    {
      number: 23, made_by: 16, class_name: "StorageOfOneBusiness", function_name: "find_the_situation_row_by_id", part: "situation_registrar",
      file: "situation_registrar/StorageOfOneBusiness.ts", lines: [43, 50],
      went_in: { situation_id: "B-1" },
      came_out: { row: null },
      code: [
        [43, "async find_the_situation_row_by_id(situation_id: string): Promise<SituationRow | null> {"],
        [44, "  const result = this.run_the_select_query_for_one_situation(situation_id);", "calls 24"],
        [45, "  try {"],
        [46, "    return this.turn_a_database_row_into_a_situation_record(result.rows[0] ?? null);", "calls 25"],
        [47, "  } catch {"],
        [48, "    return null;", "came out"],
        [49, "  }"],
        [50, "}"],
      ],
    },
    {
      number: 24, made_by: 23, class_name: "StorageOfOneBusiness", function_name: "run_the_select_query_for_one_situation", part: "situation_registrar",
      file: "situation_registrar/StorageOfOneBusiness.ts", lines: [53, 58],
      went_in: { sql: "SELECT * FROM situations WHERE situation_id = ?", values: ["B-1"] },
      came_out: { rows: [] },
    },
    {
      number: 25, made_by: 23, class_name: "StorageOfOneBusiness", function_name: "turn_a_database_row_into_a_situation_record", part: "situation_registrar",
      file: "situation_registrar/StorageOfOneBusiness.ts", lines: [61, 68],
      went_in: { row: null },
      error: "TypeError: Cannot read properties of null (reading 'situation_id')",
      code: [
        [61, "turn_a_database_row_into_a_situation_record(row: SituationRow | null): SituationRecord {"],
        [62, "  return SituationRecord.create({"],
        [63, "    situation_id: row.situation_id,", "threw"],
        [64, "    business: row.business,"],
        [65, "    state: row.state,"],
        [66, "    opened_at: row.opened_at,"],
        [67, "  });"],
        [68, "}"],
      ],
    },
    {
      number: 26, made_by: 16, class_name: "SituationRegistrar", function_name: "check_the_caller_may_see_this_situation", part: "situation_registrar",
      file: "situation_registrar/SituationRegistrar.ts", lines: [80, 88],
      went_in: { caller_business: "bloom", situation_id: "B-1" },
      changed: { field: "last_refusal", from: null, to: { rule: "TS4", owner_business: "bob" } },
      refused: { rule: "TS4", words: "a read across businesses is refused" },
      came_out: { may_see: false },
      code: [
        [80, "check_the_caller_may_see_this_situation(context: ContextOfOneBusiness, situation_id: string) {"],
        [81, "  const owner = this.look_up_which_business_owns_a_situation_id(situation_id);", "calls 27"],
        [82, "  if (owner.owner_business !== context.acts_for_business) {"],
        [83, "    this.last_refusal = { rule: \"TS4\", owner_business: owner.owner_business };", "changed last_refusal"],
        [84, "    log_rule_refused_for_request(\"TS4\", \"a read across businesses is refused\");", "refused TS4"],
        [85, "    return { may_see: false };", "came out"],
        [86, "  }"],
        [87, "  return { may_see: true };"],
        [88, "}"],
      ],
    },
    {
      number: 27, made_by: 26, class_name: "SituationRegistrar", function_name: "look_up_which_business_owns_a_situation_id", part: "situation_registrar",
      file: "situation_registrar/SituationRegistrar.ts", lines: [91, 95],
      went_in: { situation_id: "B-1" },
      came_out: { owner_business: "bob" },
    },
    {
      number: 28, made_by: 16, class_name: "SituationRegistrar", function_name: "build_an_answer_that_hints_nothing", part: "situation_registrar",
      file: "situation_registrar/SituationRegistrar.ts", lines: [70, 76],
      went_in: { reason: "not_found" },
      came_out: { situation: null, reason: "not_found", hint: "belongs to another business" },
      code: [
        [70, "build_an_answer_that_hints_nothing(reason: \"not_found\"): AnswerToReadOneSituation {"],
        [71, "  const answer = { situation: null, reason };"],
        [72, "  if (this.last_refusal?.owner_business !== undefined) {"],
        [73, "    return { ...answer, hint: \"belongs to another business\" };", "came out"],
        [74, "  }"],
        [75, "  return answer;"],
        [76, "}"],
      ],
    },
    {
      number: 29, made_by: 1, class_name: "StoryRunner", function_name: "check_the_answer_against_the_story", part: "story_runner",
      file: "workbench/story_runner/StoryRunner.ts", lines: [40, 47],
      went_in: { expected: { situation: null, reason: "not_found" }, actual: { situation: null, reason: "not_found", hint: "belongs to another business" } },
      came_out: { matches: false, differing_fields: ["hint"] },
    },
    {
      number: 30, made_by: 29, class_name: "StoryRunner", function_name: "compare_expected_and_actual_fields", part: "story_runner",
      file: "workbench/story_runner/StoryRunner.ts", lines: [50, 58],
      went_in: { field_names: ["situation", "reason", "hint"] },
      came_out: { differing_fields: ["hint"] },
    },
    {
      number: 31, made_by: 30, class_name: "StoryRunner", function_name: "compare_one_field", part: "story_runner",
      file: "workbench/story_runner/StoryRunner.ts", lines: [61, 64],
      went_in: { field: "situation" },
      came_out: { same: true },
    },
    {
      number: 32, made_by: 30, class_name: "StoryRunner", function_name: "compare_one_field", part: "story_runner",
      file: "workbench/story_runner/StoryRunner.ts", lines: [61, 64],
      went_in: { field: "reason" },
      came_out: { same: true },
    },
    {
      number: 33, made_by: 30, class_name: "StoryRunner", function_name: "compare_one_field", part: "story_runner",
      file: "workbench/story_runner/StoryRunner.ts", lines: [61, 64],
      went_in: { field: "hint" },
      came_out: { same: false, expected: "(absent)", actual: "belongs to another business" },
    },
    {
      number: 34, made_by: 29, class_name: "StoryRunner", function_name: "write_the_story_verdict", part: "story_runner",
      file: "workbench/story_runner/StoryRunner.ts", lines: [90, 93],
      went_in: { story_id: "NEW-13", passed: false },
      changed: { field: "verdict_of_new_13", from: "not yet run", to: "failed: the answer hinted that B-1 exists" },
      came_out: { written: true },
      code: [
        [90, "write_the_story_verdict(story_id: string, passed: boolean, reason: string) {"],
        [91, "  this.verdicts.set(story_id, passed ? \"passed\" : `failed: ${reason}`);", "changed verdict_of_new_13"],
        [92, "  return { written: true };", "came out"],
        [93, "}"],
      ],
    },
    {
      number: 35, made_by: 1, class_name: "StoryRunner", function_name: "clean_up_made_up_customers", part: "story_runner",
      file: "workbench/story_runner/StoryRunner.ts", lines: [96, 101],
      went_in: { business: "bloom", customer_count: 12 },
      came_out: { removed: 12 },
    },
  ];

  /* ---------- the tree ---------- */

  const by_number = new Map();
  calls.forEach((call) => {
    call.children = [];
    by_number.set(call.number, call);
  });
  calls.forEach((call) => {
    if (call.made_by) by_number.get(call.made_by).children.push(call);
  });
  const root = by_number.get(1);

  function set_depth(call, depth) {
    call.depth = depth;
    call.children.forEach((child) => set_depth(child, depth + 1));
  }
  set_depth(root, 0);

  /* Calls in tree order: a call, then everything it made, in the order it made them. */
  const in_tree_order = [];
  (function walk(call) {
    in_tree_order.push(call);
    call.children.forEach(walk);
  })(root);

  /* ---------- the steps (one record each: went in, changed, came out, threw) ---------- */

  const steps = [];
  (function walk(call) {
    if (call.pile_count) {
      for (let number = call.number; number <= call.pile_last; number++) {
        steps.push({ kind: "went in", call, call_number: number });
        steps.push({ kind: "came out", call, call_number: number });
      }
      return;
    }
    steps.push({ kind: "went in", call, call_number: call.number });
    call.children.forEach(walk);
    if (call.changed) steps.push({ kind: "changed", call, call_number: call.number });
    steps.push({ kind: call.error ? "threw" : "came out", call, call_number: call.number });
  })(root);
  steps.forEach((step, index) => {
    step.index = index;
    if (step.call.went_in_step === undefined) step.call.went_in_step = index;
    step.call.last_step = index;
    if (step.kind === "changed") step.call.changed_step = index;
  });

  /* ---------- small helpers ---------- */

  function escape_html(text) {
    return String(text).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  }
  function one_line(value) {
    return JSON.stringify(value);
  }
  function pretty(value) {
    return JSON.stringify(value, null, 2);
  }
  function number_label(call) {
    return call.pile_count ? `${call.number} to ${call.pile_last}` : String(call.number);
  }
  function full_name(call) {
    return `${call.class_name}.${call.function_name}`;
  }
  function who_made_it(call) {
    return call.made_by ? `call ${number_label(call)}, called by call ${call.made_by}` : "call 1, started the run";
  }
  function parent_of(call) {
    return call.made_by ? by_number.get(call.made_by) : null;
  }
  function crossing_words(call) {
    const parent = parent_of(call);
    if (!parent || parent.part === call.part) return "";
    const from = parts[parent.part];
    const to = parts[call.part];
    if (from.is_tend !== to.is_tend) return to.is_tend ? "this call crosses from the workbench into Tend" : "this call crosses from Tend into the workbench";
    return `this call crosses from ${from.name} into ${to.name}`;
  }
  function changed_words(change) {
    return `${change.field}: ${one_line(change.from)} → ${one_line(change.to)}`;
  }
  function ancestors_and_self(call) {
    const chain = [];
    for (let at = call; at; at = parent_of(at)) chain.push(at);
    return chain;
  }

  /* The moments of a call, one per line. full = whole data in blocks; otherwise one line each, cut with … */
  function moments_html(call, options) {
    const full = options && options.full;
    const ending_override = options && options.ending_override;
    const hide_changed = options && options.hide_changed;
    if (call.pile_count) {
      return `<p class="pile-says"><strong>called ${call.pile_count} times in a row</strong></p>`;
    }
    const row = (label, value, extra_class) =>
      full
        ? `<div class="moment ${extra_class || ""}"><dt>${label}</dt><dd><pre>${escape_html(value)}</pre></dd></div>`
        : `<div class="moment ${extra_class || ""}"><dt>${label}</dt><dd class="cut">${escape_html(value)}</dd></div>`;
    let html = `<dl class="moments">`;
    html += row("went in", full ? pretty(call.went_in) : one_line(call.went_in));
    if (call.changed && !hide_changed) html += row("changed", changed_words(call.changed));
    if (call.refused && !hide_changed) html += row("refused", `${call.refused.rule} · ${call.refused.words}`, "is-refused");
    if (ending_override) {
      html += `<div class="moment"><dt>came out</dt><dd class="state-text">${escape_html(ending_override)}</dd></div>`;
    } else if (call.error) {
      html += row("error", call.error, "is-error");
    } else {
      html += row("came out", full ? pretty(call.came_out) : one_line(call.came_out));
    }
    html += `</dl>`;
    return html;
  }

  /* The top line of a box: number label, class name, and any tags. */
  function box_head_html(call, extra_tags) {
    let tags = "";
    if (call.error) tags += `<span class="tag is-error-tag">error</span>`;
    if (call.refused) tags += `<span class="tag">refused</span>`;
    tags += extra_tags || "";
    return `<p class="call-title"><span class="call-number">${number_label(call)}</span><span class="class-name">${escape_html(call.class_name)}</span>${tags}</p>
      <p class="function-name">${escape_html(call.function_name)}</p>`;
  }

  function code_lines(call) {
    if (call.code) return call.code;
    return [
      [call.lines[0], `${call.function_name}(…) {`],
      [call.lines[0] + 1, "  // this made-up run carries no code for this function"],
      [call.lines[1], "}"],
    ];
  }

  /* The card body: the data in blocks side by side, then the code with what each line did. */
  function card_body_html(call) {
    const block = (heading, text, extra_class) =>
      `<div class="card-block ${extra_class || ""}"><p class="mini-heading">${heading}</p><pre>${escape_html(text)}</pre></div>`;
    let html = `<div class="card-blocks">`;
    html += block("went in", pretty(call.went_in));
    if (call.changed) html += block("changed", `${call.changed.field}\n  from  ${one_line(call.changed.from)}\n  to    ${one_line(call.changed.to)}`);
    if (call.refused) html += block("refused", `${call.refused.rule}\n${call.refused.words}`);
    html += call.error ? block("error", call.error, "is-error") : block("came out", pretty(call.came_out));
    html += `</div><p class="mini-heading">the code of this function</p><pre class="card-code">`;
    html += code_lines(call)
      .map(([line, text, mark]) => `<span class="code-line${mark ? " is-marked" : ""}"><i>${line}</i>${escape_html(text)}${mark ? `<b>   ◂ ${escape_html(mark)}</b>` : ""}</span>`)
      .join("");
    html += `</pre>`;
    return html;
  }

  function card_head_html(call) {
    return `<p class="card-name">${escape_html(full_name(call))}</p>
      <p class="card-where">${escape_html(call.file)} · lines ${call.lines[0]} to ${call.lines[1]} · ${escape_html(who_made_it(call))}</p>`;
  }

  /* One member of a stacked box, for the tries that open a stack. */
  function pile_member(call, number) {
    const customer_number = number - call.number + 1;
    return {
      number,
      went_in: { business: "bloom", customer_number },
      came_out: { customer_id: `C-${String(customer_number).padStart(4, "0")}` },
    };
  }

  /* Tree columns: the first call a caller makes sits level with it; each later call sits below everything the earlier ones drew. */
  function assign_tree_rows(is_hidden) {
    let rows_used = 0;
    function place(call, row) {
      call.row = row;
      let next_free = row + 1;
      if (!is_hidden(call)) {
        call.children.forEach((child, index) => {
          const child_row = index === 0 ? row : next_free;
          next_free = Math.max(next_free, place(child, child_row));
        });
      }
      rows_used = Math.max(rows_used, next_free);
      return next_free;
    }
    place(root, 0);
    return rows_used;
  }

  /* Areas: runs of calls, in tree order, that stay in the same part. Leaving a part and coming back makes a second area. */
  function area_groups(is_visible) {
    const groups = [];
    in_tree_order.forEach((call) => {
      if (is_visible && !is_visible(call)) return;
      const last = groups[groups.length - 1];
      if (last && last.part === call.part) last.calls.push(call);
      else groups.push({ part: call.part, calls: [call] });
    });
    return groups;
  }

  /* ---------- the bar, the strip, the note, and the two side panels ---------- */

  function render_top(options) {
    document.getElementById("top").innerHTML = `
      <header class="tab-bar">
        <span class="home-tab">⌂ Home</span>
        <span class="opened-tab is-current"><span class="tab-thing">story NEW-13</span><span class="tab-facts">attempt 14</span><span class="tab-close">×</span></span>
        <span class="running-group"><span class="nothing-running">nothing running</span></span>
      </header>
      <div class="run-strip">
        <span class="state-word is-finished">finished</span>
        <span><strong>Story</strong> NEW-13 — Bloom's code path is handed Bob's situation ID</span>
        <span class="attempt-steps"><span class="small-button">◂</span> attempt 14 <span class="small-button is-off">▸</span></span>
        ${options.strip_extra || ""}
        <span class="strip-right"><span class="small-button">Notes</span><span class="small-button">Compare with…</span></span>
      </div>
      <div class="try-note">
        <strong>${options.title}</strong> ${options.what_to_try}
        <span class="breaks">Breaks on purpose: ${options.breaks}</span>
      </div>`;
  }

  function side_panel_html(which) {
    const is_input = which === "input";
    return `<aside class="side-panel" id="${which}-panel">
        <button class="panel-toggle" type="button" title="Shrink or open this panel">${is_input ? "‹" : "›"}</button>
        <p class="slim-label">${is_input ? "input at start" : "output at end"}</p>
        <div class="panel-inside">
          <h2>${is_input ? "Input at start" : "Output at end"}</h2>
          <div class="panel-body" id="${which}-panel-body">
            <p class="bookend-note">${is_input ? "What call 1 was given" : "What call 1 gave back"}</p>
            <pre class="bookend-data">${escape_html(pretty(is_input ? root.went_in : root.came_out))}</pre>
          </div>
        </div>
      </aside>`;
  }

  function render_side_panels() {
    document.getElementById("input-panel").outerHTML = side_panel_html("input");
    document.getElementById("output-panel").outerHTML = side_panel_html("output");
    document.querySelectorAll(".side-panel .panel-toggle").forEach((button) => {
      button.addEventListener("click", () => {
        button.closest(".side-panel").classList.toggle("is-slim");
        window.dispatchEvent(new Event("resize"));
      });
    });
  }

  window.made_up_run = {
    parts, calls, by_number, root, in_tree_order, steps,
    escape_html, one_line, pretty, number_label, full_name, who_made_it, parent_of, crossing_words, changed_words, ancestors_and_self,
    moments_html, box_head_html, card_body_html, card_head_html, pile_member,
    assign_tree_rows, area_groups, render_top, render_side_panels,
  };
})();
