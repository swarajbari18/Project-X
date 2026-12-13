import type { MinimalElement } from "./minimal_dom_for_whiteboard_tests";

/**
 * Patch one screen region in place from freshly built markup (screen §1.5 "Nothing jumps").
 *
 * The page asks for news about twice a second. Rebuilding a region from scratch each time throws
 * away the element under the pointer, so the browser loses the hover and a click can land on an
 * element that no longer exists. This walks the new markup beside the elements already on screen
 * and changes only what differs: an element with the same `data-key` (or, without keys, the same tag
 * in the same place) is kept and only its attributes and text are updated.
 *
 * Rejected: `innerHTML = ""` then rebuild on every poll (loses hover, pin, focus and typed text).
 */

export function escape_html(text: unknown): string {
  return String(text ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string,
  );
}

/** The few parts of a browser node this walk touches (the workbench's type settings carry no browser types). */
type PageNode = {
  nodeType: number;
  nodeValue: string | null;
  tagName?: string;
  firstChild: PageNode | null;
  nextSibling: PageNode | null;
  childNodes: ArrayLike<PageNode>;
  attributes?: ArrayLike<{ name: string; value: string }>;
  getAttribute?: (name: string) => string | null;
  setAttribute?: (name: string, value: string) => void;
  removeAttribute?: (name: string) => void;
  hasAttribute?: (name: string) => boolean;
  insertBefore: (node: PageNode, before: PageNode | null) => PageNode;
  removeChild: (node: PageNode) => PageNode;
  cloneNode: (deep: boolean) => PageNode;
};

function key_of(node: PageNode): string | null {
  return node.nodeType === 1 && node.getAttribute ? node.getAttribute("data-key") : null;
}

function same_kind(a: PageNode, b: PageNode): boolean {
  if (a.nodeType !== b.nodeType) {
    return false;
  }
  if (a.nodeType !== 1) {
    return true;
  }
  return a.tagName === b.tagName && key_of(a) === key_of(b);
}

function patch_attributes(target: PageNode, source: PageNode): void {
  for (const attr of Array.from(source.attributes ?? [])) {
    if (target.getAttribute?.(attr.name) !== attr.value) {
      target.setAttribute?.(attr.name, attr.value);
    }
  }
  for (const attr of Array.from(target.attributes ?? [])) {
    if (!source.hasAttribute?.(attr.name)) {
      target.removeAttribute?.(attr.name);
    }
  }
}

function patch_node(target: PageNode, source: PageNode, inserted: PageNode[]): void {
  if (target.nodeType !== 1) {
    if (target.nodeValue !== source.nodeValue) {
      target.nodeValue = source.nodeValue;
    }
    return;
  }
  patch_attributes(target, source);
  // A text box keeps what the person typed in it (screen §12.7).
  if (target.tagName === "TEXTAREA" || target.tagName === "INPUT") {
    return;
  }
  patch_children(target, source, inserted);
}

function patch_children(target: PageNode, source: PageNode, inserted: PageNode[]): void {
  const wanted = Array.from(source.childNodes);
  const keyed = new Map<string, PageNode>();
  for (const child of Array.from(target.childNodes)) {
    const key = key_of(child);
    if (key !== null) {
      keyed.set(key, child);
    }
  }
  let cursor: PageNode | null = target.firstChild;
  for (const want of wanted) {
    const key = key_of(want);
    let match: PageNode | null = null;
    if (key !== null) {
      const found = keyed.get(key);
      if (found && same_kind(found, want)) {
        match = found;
        keyed.delete(key);
      }
    } else if (cursor && key_of(cursor) === null && same_kind(cursor, want)) {
      match = cursor;
    }
    if (match) {
      if (match !== cursor) {
        target.insertBefore(match, cursor);
      } else {
        cursor = cursor.nextSibling;
      }
      patch_node(match, want, inserted);
    } else {
      const fresh = want.cloneNode(true);
      target.insertBefore(fresh, cursor);
      inserted.push(fresh);
    }
  }
  while (cursor) {
    const next: PageNode | null = cursor.nextSibling;
    target.removeChild(cursor);
    cursor = next;
  }
}

/**
 * Make `mount`'s children match `html`, keeping every element that can be kept.
 * Returns the elements that were newly inserted (a live run fades those in, screen §8.1).
 * In the Vitest stand-in document (no HTML parser) the markup is stored as text.
 */
export function patch_whiteboard_region_in_place_from_html(
  mount: MinimalElement,
  html: string,
): unknown[] {
  const real = mount as unknown as PageNode & {
    ownerDocument?: { createElement?: (tag: string) => { innerHTML: string; content?: PageNode } };
  };
  const doc = real.ownerDocument;
  if (!doc?.createElement || typeof real.insertBefore !== "function") {
    mount.innerHTML = html;
    return [];
  }
  const holder = doc.createElement("template");
  holder.innerHTML = html;
  const inserted: PageNode[] = [];
  if (holder.content) {
    patch_children(real, holder.content, inserted);
  }
  return inserted;
}
