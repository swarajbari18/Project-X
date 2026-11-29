/* Scrappy tries 13a to 13c — made-up things that ran today, the tiny pictures, and the top of the home screen.
   Throwaway. Made-up data only. In the product the workbench program groups rows and draws tiny pictures; here the page does. */
(function () {
  "use strict";

  /* A path is the depth of each call in tree order. The same path always gives the same tiny picture. */
  const paths = {
    new13_full: [0, 1, 1, 1, 2, 2, 3, 4, 2, 3, 1, 2],
    new13_short: [0, 1, 1, 1, 2, 2],
    new13_running: [0, 1, 1, 1, 2],
    mk16_full: [0, 1, 2, 2, 1, 2, 3, 3, 1],
    mk16_running: [0, 1, 2, 2],
    test_two: [0, 1, 1],
    test_chain: [0, 1, 2],
    test_wide: [0, 1, 1, 1, 1],
    test_error: [0, 1, 2],
    file_small: [0, 1, 2, 1],
  };

  function attempt(number, time, calls, seconds, how, path, extra) {
    return Object.assign({ number, time, calls, seconds, how, path, outcome: "finished", has_note: false }, extra || {});
  }

  const things = [
    {
      kind: "story", name: "MK-16", words: "Two messages from one person, a second apart", in_all: 5,
      earlier: { number: 2, day: "Friday 27 November" },
      attempts: [
        attempt(5, "14:31", 4, null, "from a terminal", "mk16_running", { outcome: "running" }),
        attempt(4, "13:40", 10, 1.1, "by a coding agent", "mk16_full"),
        attempt(3, "13:31", 10, 0.9, "from the workbench", "mk16_full", { has_note: true }),
      ],
    },
    {
      kind: "story", name: "NEW-13", words: "Bloom's code path is handed Bob's situation ID", in_all: 14,
      earlier: { number: 7, day: "Thursday 26 November" },
      attempts: [
        attempt(14, "14:27", 35, 0.4, "from a terminal", "new13_full", { has_note: true }),
        attempt(13, "14:20", 35, 0.4, "from a terminal", "new13_full"),
        attempt(12, "14:12", 21, 0.2, "from VS Code", "new13_short", { outcome: "error" }),
        attempt(11, "14:05", 35, 0.4, "from VS Code", "new13_full"),
        attempt(10, "13:58", 35, 0.5, "from VS Code", "new13_full"),
        attempt(9, "13:51", 35, 0.4, "from a terminal", "new13_full"),
        attempt(8, "13:44", 21, 0.2, "from a terminal", "new13_short", { outcome: "stopped" }),
      ],
    },
  ];

  const gate_tests = [
    ["WB13-a", "Pressing next changes the screen within a tenth of a second", "test_error", "error"],
    ["RS4-a", "Asked what comes after line 1, the store gives lines 2 and 3", "test_two"],
    ["CL3-a", "Moving one clock leaves the other clock alone", "test_chain"],
    ["CL3-b", "Only the follow-up tied to the moved clock fires", "test_chain"],
    ["CL2-a", "A follow-up fires when its clock reaches its time", "test_two"],
    ["CL6-a", "A clock cannot move backward without a story allowing it", "test_chain"],
    ["TS4-a", "Bloom's context cannot read Bob's record", "test_wide"],
    ["DL1-a", "A logged call lands in the run store with the right fields", "test_wide"],
    ["DL4-a", "The caller's answer is the same when the dev log service is down", "test_two"],
    ["DL8-a", "A production build holds no dev log code", "test_two"],
    ["DL11-a", "Lines are ordered by the tree, not by arrival", "test_wide"],
    ["RS3-a", "Component code never imports the run store", "test_two"],
    ["RS6-a", "300 lines sent, 300 stored, none twice", "test_chain"],
    ["WB10-a", "The same answer when the run store cannot be reached", "test_two"],
    ["CFG2-a", "The simulation controls hide on the quiet profile", "test_two"],
  ];
  gate_tests.forEach(([name, words, path, outcome], index) => {
    const minute = String(10 + Math.floor(index / 2)).padStart(2, "0");
    const runs_of_it = index === 0 ? 3 : 1 + (index % 2);
    const list = [];
    for (let k = 0; k < runs_of_it; k++) {
      const number = 9 - k - (index % 3);
      list.push(attempt(number, `14:${String(Number(minute) - k * 3).padStart(2, "0")}`, path === "test_wide" ? 5 : 3, 0.1, "by a coding agent", path, k === 0 && outcome ? { outcome } : {}));
    }
    things.push({ kind: "test", name, words, in_all: list[0].number, attempts: list, earlier: { number: list[list.length - 1].number - 1, day: "Friday 27 November" } });
  });
  things.push({
    kind: "file", name: "main.ts", words: "situation_registrar/main.ts", in_all: 2, first_today: true,
    attempts: [attempt(2, "11:40", 4, 0.1, "from VS Code", "file_small"), attempt(1, "11:32", 4, 0.1, "from a terminal", "file_small")],
  });

  /* Two more attempts that "arrive" while the home screen is open, to show that rows do not move by themselves. */
  const arriving = [
    { name: "NEW-13", attempt: attempt(15, "14:33", 35, 0.4, "from the workbench", "new13_full") },
    { name: "RS4-a", attempt: attempt(10, "14:33", 3, 0.1, "by a coding agent", "test_two") },
  ];

  /* ---------- the tiny picture: the run page's map, made small, with its input and output dots ---------- */
  function tiny_picture_svg(path_name, outcome, size) {
    const depths = paths[path_name];
    const rows = [];
    let row = 0;
    depths.forEach((depth, i) => {
      if (i > 0 && depth <= depths[i - 1]) row++;
      rows.push(row);
    });
    const columns = Math.max(...depths) + 1;
    const BOX_W = 26, BOX_H = 8, COL = 36, ROW = 12, LEFT = 22, TOP = 6;
    const width = LEFT + columns * COL + 4;
    const height = Math.max(TOP + (row + 1) * ROW + 4, 46);
    const x = (i) => LEFT + depths[i] * COL;
    const y = (i) => TOP + rows[i] * ROW;
    let lines = "";
    let boxes = "";
    depths.forEach((depth, i) => {
      if (i > 0) {
        let parent = i - 1;
        while (depths[parent] !== depth - 1) parent--;
        lines += `<path d="M ${x(parent) + BOX_W} ${y(parent) + BOX_H / 2} C ${x(parent) + BOX_W + 5} ${y(parent) + BOX_H / 2}, ${x(i) - 5} ${y(i) + BOX_H / 2}, ${x(i)} ${y(i) + BOX_H / 2}" />`;
      }
      const failed = outcome === "error" && i === depths.length - 1;
      boxes += `<rect x="${x(i)}" y="${y(i)}" width="${BOX_W}" height="${BOX_H}" rx="1.5" class="${failed ? "is-failed" : ""}" />`;
    });
    const dots = `<circle cx="9" cy="${TOP + BOX_H / 2}" r="4.5" class="dot-in" /><path d="M 13.5 ${TOP + BOX_H / 2} L ${LEFT} ${TOP + BOX_H / 2}" class="io-line" />
      ${outcome === "running" ? "" : `<circle cx="9" cy="${TOP + BOX_H / 2 + 16}" r="4.5" class="dot-out" /><path d="M ${LEFT} ${TOP + BOX_H} C ${LEFT - 4} ${TOP + BOX_H + 6}, 16 ${TOP + BOX_H / 2 + 16}, 13.5 ${TOP + BOX_H / 2 + 16}" class="io-line" />`}`;
    return `<svg class="tiny-picture" viewBox="0 0 ${width} ${height}" style="${size ? `height:${size}px` : ""}" preserveAspectRatio="xMinYMin meet" aria-hidden="true">
      <g class="tiny-lines">${lines}</g>${dots}<g class="tiny-boxes">${boxes}</g></svg>`;
  }

  function esc(text) {
    return String(text).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  }

  function outcome_word(a) {
    if (a.outcome === "finished") return "";
    if (a.outcome === "running") return `<span class="state-word">running</span>`;
    return `<span class="state-word is-outlined">${a.outcome}</span>`;
  }

  function facts(a) {
    return a.outcome === "running" ? `${a.time} · ${a.calls} calls so far` : `${a.time} · ${a.calls} calls · ${a.seconds} s`;
  }

  function newest_first() {
    /* The row whose latest attempt is newest is on top. A running attempt counts as newest. */
    return things.slice().sort((p, q) => (q.attempts[0].outcome === "running") - (p.attempts[0].outcome === "running") || q.attempts[0].time.localeCompare(p.attempts[0].time));
  }

  function count_line(thing) {
    return `${thing.attempts.length} attempt${thing.attempts.length === 1 ? "" : "s"} today · ${thing.in_all} in all`;
  }

  /* ---------- the top of the home screen: the bar (version A), the note, the line above the rows ---------- */
  function render_top(options) {
    document.getElementById("top").innerHTML = `
      <header class="tab-bar">
        <span class="home-tab is-current">⌂ Home</span>
        <span class="opened-tab"><span class="tab-thing">NEW-13</span><span class="tab-facts">attempt 14</span><span class="tab-close">×</span></span>
        <span class="opened-tab is-scratch"><span class="scratch-word">scratch</span><span class="mono">GET /orders/12</span><span class="tab-close">×</span></span>
        <span class="running-group"><span class="running-count">1 running</span>
          <span class="running-tab"><span class="state-word">running</span><span class="tab-thing">MK-16</span><span class="tab-facts">attempt 5 · 0:04 · from a terminal</span></span></span>
      </header>
      <div class="try-note"><strong>${options.title}</strong> ${options.what_to_try}
        <button class="small-button" id="simulate-arrivals" type="button">make 2 new attempts arrive</button>
        <span class="breaks">${options.breaks}</span></div>
      <div class="day-line">
        <span class="row-choices"><strong>what ran today</strong> · all stories · other tests · files</span>
        <span class="day-step">‹</span><span class="day-shown">Monday 30 November 2026 · today</span><span class="day-step is-off">›</span>
        <span class="calendar-button">calendar ▾</span>
      </div>
      <div class="new-attempts-line" id="new-attempts-line" hidden></div>`;
  }

  /* Rows never move by themselves. New attempts wait behind one quiet line until it is clicked. */
  function wire_arrivals(redraw) {
    const line = document.getElementById("new-attempts-line");
    let waiting = 0;
    document.getElementById("simulate-arrivals").addEventListener("click", () => {
      waiting = arriving.length;
      line.hidden = false;
      line.innerHTML = `<button type="button" class="quiet-link">${waiting} new attempts, show them</button>`;
    });
    line.addEventListener("click", () => {
      arriving.forEach((arrival) => {
        const thing = things.find((t) => t.name === arrival.name);
        if (!thing.attempts.some((a) => a.number === arrival.attempt.number)) {
          thing.attempts.unshift(arrival.attempt);
          thing.in_all = Math.max(thing.in_all, arrival.attempt.number);
        }
      });
      line.hidden = true;
      redraw();
    });
  }

  window.home_made_up = { things, newest_first, tiny_picture_svg, esc, outcome_word, facts, count_line, render_top, wire_arrivals };
})();
