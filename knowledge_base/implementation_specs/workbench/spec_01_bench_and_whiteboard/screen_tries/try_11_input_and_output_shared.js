/* Scrappy tries 11a to 11d — the input and output content all four share, and editing the input to run again.
   Throwaway. Made-up data. Runs nothing: "Run with this input" only checks the text is valid JSON and says what would happen. */
(function () {
  "use strict";
  const run = window.made_up_run;
  const esc = run.escape_html;

  function peek(value) {
    return run.one_line(value);
  }

  function input_block_html(options) {
    const compact = options && options.compact;
    const no_edit = options && options.no_edit;
    return `<div class="io-block" data-io="input">
      <p class="io-heading">Input at start <span class="io-sub">what call 1 was given</span></p>
      <pre class="io-data${compact ? " is-compact" : ""}">${esc(run.pretty(run.root.went_in))}</pre>
      ${no_edit ? "" : `<p class="io-actions"><button class="small-button" type="button" data-edit-input>Edit</button></p>`}
    </div>`;
  }

  function output_block_html(step_index, options) {
    const compact = options && options.compact;
    const done = run.root.last_step <= step_index;
    return `<div class="io-block" data-io="output">
      <p class="io-heading">Output at end <span class="io-sub">what call 1 gave back</span></p>
      ${done
        ? `<pre class="io-data${compact ? " is-compact" : ""}">${esc(run.pretty(run.root.came_out))}</pre>`
        : `<p class="not-yet-says">Not yet, at this step. Call 1 comes out at step ${run.root.last_step + 1}.</p>`}
    </div>`;
  }

  /* Edit turns the input into a text box. "Run with this input" checks it is valid JSON. */
  function wire_edit(container) {
    container.addEventListener("click", (event) => {
      const edit = event.target.closest("[data-edit-input]");
      if (edit) {
        edit.closest('[data-io="input"]').innerHTML = `
          <p class="io-heading">Input at start <span class="io-sub">editing · attempt 14 itself never changes</span></p>
          <textarea class="io-edit" spellcheck="false">${esc(run.pretty(run.root.went_in))}</textarea>
          <p class="io-actions"><button class="small-button is-main" type="button" data-run-input>Run with this input</button>
            <button class="small-button" type="button" data-cancel-edit>Cancel</button></p>
          <p class="io-message" hidden></p>`;
        return;
      }
      const go = event.target.closest("[data-run-input]");
      if (go) {
        const block = go.closest('[data-io="input"]');
        const message = block.querySelector(".io-message");
        message.hidden = false;
        try {
          JSON.parse(block.querySelector(".io-edit").value);
          message.classList.remove("is-wrong");
          message.textContent = "This try runs nothing. In the workbench, this starts attempt 15 of NEW-13 with this input, and this tab shows it live in place of attempt 14.";
        } catch (error) {
          message.classList.add("is-wrong");
          message.textContent = "This is not valid JSON, so nothing would start: " + error.message;
        }
        return;
      }
      const cancel = event.target.closest("[data-cancel-edit]");
      if (cancel) cancel.closest('[data-io="input"]').outerHTML = input_block_html();
    });
  }

  window.input_and_output = { peek, input_block_html, output_block_html, wire_edit };
})();
