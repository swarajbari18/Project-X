import type { MinimalElement } from "./minimal_dom_for_whiteboard_tests";

/**
 * Attach a click handler for Vitest minimal DOM and a real browser node.
 * One user click must run the handler once. Real browsers fire both `onclick`
 * and `addEventListener("click")`; a same-turn latch collapses that to one run.
 */
export function wire_click_on_whiteboard_element(
  element: MinimalElement,
  on_click: () => void,
): void {
  let already_ran_this_turn = false;
  const run_once_per_user_click = () => {
    if (already_ran_this_turn) {
      return;
    }
    already_ran_this_turn = true;
    try {
      on_click();
    } finally {
      queueMicrotask(() => {
        already_ran_this_turn = false;
      });
    }
  };
  element.onclick = run_once_per_user_click;
  element.addEventListener("click", run_once_per_user_click);
}
