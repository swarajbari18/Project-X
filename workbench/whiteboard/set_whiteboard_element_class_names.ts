import type { MinimalElement } from "./minimal_dom_for_whiteboard_tests";

/**
 * Put CSS class names on a whiteboard node so the real browser stylesheet matches
 * and the Vitest minimal DOM can still query by `.class` via dataset.class.
 */
export function set_whiteboard_element_class_names(
  element: MinimalElement,
  class_names: string,
): void {
  element.dataset.class = class_names;
  element.setAttribute("class", class_names);
  // Real SVG nodes expose className as SVGAnimatedString — assigning a string throws.
  const with_class_name = element as MinimalElement & { className?: unknown };
  if (typeof with_class_name.className === "string") {
    with_class_name.className = class_names;
  }
}
