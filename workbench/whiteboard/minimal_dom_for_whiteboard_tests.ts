/**
 * Minimal DOM stand-in for Vitest (no real browser, no Playwright).
 * Enough nodes for apply/walk/paint path timing (WB13-a) and profile paint (CFG2-a).
 */

export type MinimalElementStyle = {
  cssText: string;
  position: string;
  left: string;
  top: string;
  width: string;
  height: string;
  zIndex: string;
  setProperty: (name: string, value: string) => void;
};

export type MinimalElement = {
  id: string;
  tagName: string;
  hidden: boolean;
  textContent: string;
  innerHTML: string;
  value: string;
  disabled: boolean;
  title: string;
  children: MinimalElement[];
  dataset: Record<string, string>;
  className: string;
  style: MinimalElementStyle;
  onclick: ((event?: { type: string }) => void) | null;
  addEventListener: (
    type: string,
    listener: (event?: { type: string; key?: string; preventDefault?: () => void }) => void,
  ) => void;
  setAttribute: (name: string, value: string) => void;
  getAttribute: (name: string) => string | null;
  appendChild: (child: MinimalElement) => MinimalElement;
  querySelector: (selector: string) => MinimalElement | null;
  querySelectorAll: (selector: string) => MinimalElement[];
};

function create_element(id: string, tagName = "div"): MinimalElement {
  const listeners = new Map<
    string,
    Array<(event?: { type: string; key?: string; preventDefault?: () => void }) => void>
  >();
  const style_props: Record<string, string> = {
    position: "",
    left: "",
    top: "",
    width: "",
    height: "",
  };
  let class_name = "";
  let own_text = "";
  const el: MinimalElement = {
    id,
    tagName,
    hidden: false,
    get textContent() {
      if (el.children.length === 0) {
        return own_text;
      }
      return el.children.map((child) => child.textContent).join("");
    },
    set textContent(value: string) {
      own_text = value;
      el.children.length = 0;
    },
    get innerHTML() {
      return own_text;
    },
    set innerHTML(value: string) {
      own_text = value;
      if (value === "") {
        el.children.length = 0;
      }
    },
    value: "",
    disabled: false,
    title: "",
    children: [],
    dataset: {},
    get className() {
      return class_name;
    },
    set className(value: string) {
      class_name = value;
      el.dataset.class = value;
    },
    onclick: null,
    style: {
      get cssText() {
        return Object.entries(style_props)
          .filter(([, value]) => value)
          .map(([name, value]) => `${name}: ${value}`)
          .join("; ");
      },
      set cssText(value: string) {
        for (const part of value.split(";")) {
          const [rawName, ...rest] = part.split(":");
          const name = rawName?.trim();
          if (!name) {
            continue;
          }
          style_props[name] = rest.join(":").trim();
        }
      },
      get position() {
        return style_props.position ?? "";
      },
      set position(value: string) {
        style_props.position = value;
      },
      get left() {
        return style_props.left ?? "";
      },
      set left(value: string) {
        style_props.left = value;
      },
      get top() {
        return style_props.top ?? "";
      },
      set top(value: string) {
        style_props.top = value;
      },
      get width() {
        return style_props.width ?? "";
      },
      set width(value: string) {
        style_props.width = value;
      },
      get height() {
        return style_props.height ?? "";
      },
      set height(value: string) {
        style_props.height = value;
      },
      get zIndex() {
        return style_props["z-index"] ?? style_props.zIndex ?? "";
      },
      set zIndex(value: string) {
        style_props["z-index"] = value;
      },
      setProperty(name, value) {
        style_props[name] = value;
      },
    },
    addEventListener(type, listener) {
      const list = listeners.get(type) ?? [];
      list.push(listener);
      listeners.set(type, list);
    },
    setAttribute(name, value) {
      if (name === "hidden") {
        el.hidden = value !== "false";
      }
      if (name === "class") {
        el.className = value;
      }
      if (name === "disabled") {
        el.disabled = value !== "false";
      }
      if (name === "title") {
        el.title = value;
      }
      el.dataset[name] = value;
    },
    getAttribute(name) {
      if (name === "hidden") {
        return el.hidden ? "" : null;
      }
      if (name === "class") {
        return el.className || null;
      }
      if (name === "disabled") {
        return el.disabled ? "" : null;
      }
      return el.dataset[name] ?? null;
    },
    appendChild(child) {
      el.children.push(child);
      return child;
    },
    querySelector(selector) {
      const id = selector.startsWith("#") ? selector.slice(1) : selector;
      if (selector.startsWith("#") && el.id === id) {
        return el;
      }
      if (
        selector.startsWith(".") &&
        el.dataset.class?.includes(selector.slice(1))
      ) {
        return el;
      }
      for (const child of el.children) {
        const found = child.querySelector(selector);
        if (found) {
          return found;
        }
      }
      return null;
    },
    querySelectorAll(selector) {
      const out: MinimalElement[] = [];
      const walk = (node: MinimalElement) => {
        if (
          selector.startsWith(".") &&
          node.dataset.class?.includes(selector.slice(1))
        ) {
          out.push(node);
        }
        if (selector.startsWith("#") && node.id === selector.slice(1)) {
          out.push(node);
        }
        for (const child of node.children) {
          walk(child);
        }
      };
      walk(el);
      return out;
    },
  };
  return el;
}

export type MinimalDocument = {
  getElementById: (id: string) => MinimalElement | null;
  createElement: (tag: string) => MinimalElement;
  createElementNS?: (ns: string, tag: string) => MinimalElement;
  body: MinimalElement;
};

export function create_minimal_whiteboard_document(): MinimalDocument {
  const body = create_element("body");
  const page = create_element("whiteboard-page");
  body.appendChild(page);
  const mounts = [
    "whiteboard-bar",
    "whiteboard-simulation-controls",
    "whiteboard-home",
    "whiteboard-run",
    "whiteboard-run-strip",
    "whiteboard-map-tools",
    "whiteboard-map",
    "whiteboard-compare",
    "whiteboard-reachability",
    "whiteboard-walk-step",
    "whiteboard-pinned-card",
  ];
  const byId = new Map<string, MinimalElement>();
  byId.set("whiteboard-page", page);
  for (const id of mounts) {
    const el = create_element(id);
    if (
      id === "whiteboard-simulation-controls" ||
      id === "whiteboard-run" ||
      id === "whiteboard-compare" ||
      id === "whiteboard-pinned-card"
    ) {
      el.hidden = true;
    }
    if (
      id === "whiteboard-run-strip" ||
      id === "whiteboard-map-tools" ||
      id === "whiteboard-map" ||
      id === "whiteboard-walk-step" ||
      id === "whiteboard-pinned-card"
    ) {
      const run = byId.get("whiteboard-run");
      run?.appendChild(el);
    } else {
      page.appendChild(el);
    }
    byId.set(id, el);
  }
  return {
    body,
    getElementById(id) {
      return byId.get(id) ?? null;
    },
    createElement(tag) {
      return create_element(`${tag}-${Math.random().toString(36).slice(2, 8)}`, tag);
    },
    createElementNS(_ns, tag) {
      return create_element(`${tag}-${Math.random().toString(36).slice(2, 8)}`, tag);
    },
  };
}
