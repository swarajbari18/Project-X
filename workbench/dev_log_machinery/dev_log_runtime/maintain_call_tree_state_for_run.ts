import { AsyncLocalStorage } from "async_hooks";

type Frame = { call_id: number; part: string; depth: number };

class CallTreeStateForRun {
  private next_call_id = 1;
  private stack: Frame[] = [];
  private child_count = new Map<number, number>();

  static createEmpty(): CallTreeStateForRun {
    return new CallTreeStateForRun();
  }

  on_moment(
    moment_kind: string,
    partHint: string,
  ):
    | {
        ok: true;
        call: string;
        called_by: string;
        position: string;
        part: string;
        call_tree_scope_id: number;
      }
    | { ok: false; inconsistent_stack: true } {
    if (moment_kind === "function_went_in") {
      const call_id = this.next_call_id++;
      const parent = this.stack.at(-1);
      const called_by = parent ? String(parent.call_id) : "0";
      const position = parent
        ? String((this.child_count.get(parent.call_id) ?? 0) + 1)
        : "0";
      if (parent) {
        this.child_count.set(
          parent.call_id,
          (this.child_count.get(parent.call_id) ?? 0) + 1,
        );
      }
      const part = partHint || "consumer";
      this.stack.push({ call_id, part, depth: this.stack.length });
      return {
        ok: true,
        call: String(call_id),
        called_by,
        position,
        part,
        call_tree_scope_id: call_id,
      };
    }
    if (moment_kind === "function_came_out") {
      if (this.stack.length === 0) {
        return { ok: false, inconsistent_stack: true };
      }
      const frame = this.stack.pop()!;
      return {
        ok: true,
        call: String(frame.call_id),
        called_by:
          this.stack.length > 0 ? String(this.stack.at(-1)!.call_id) : "0",
        position: "0",
        part: frame.part,
        call_tree_scope_id: frame.call_id,
      };
    }
    const current = this.stack.at(-1);
    if (!current) {
      return {
        ok: true,
        call: "0",
        called_by: "0",
        position: "0",
        part: partHint || "consumer",
        call_tree_scope_id: 0,
      };
    }
    return {
      ok: true,
      call: String(current.call_id),
      called_by:
        this.stack.length > 1
          ? String(this.stack.at(-2)!.call_id)
          : "0",
      position: "0",
      part: current.part,
      call_tree_scope_id: current.call_id,
    };
  }

  clear(): void {
    this.stack = [];
    this.child_count.clear();
    this.next_call_id = 1;
  }
}

const treeStorage = new AsyncLocalStorage<CallTreeStateForRun>();

export function with_call_tree_for_recording_scope<T>(work: () => T): T {
  const existing = treeStorage.getStore();
  if (existing) {
    return work();
  }
  const state = CallTreeStateForRun.createEmpty();
  return treeStorage.run(state, work);
}

export function maintain_call_tree_state_for_run(
  moment_kind: string,
  partHint = "",
):
  | {
      call: string;
      called_by: string;
      position: string;
      part: string;
      call_tree_scope_id: number;
    }
  | { inconsistent_stack: true } {
  let state = treeStorage.getStore();
  if (!state) {
    state = CallTreeStateForRun.createEmpty();
  }
  const result = state.on_moment(moment_kind, partHint);
  if (!result.ok) {
    return { inconsistent_stack: true };
  }
  return {
    call: result.call,
    called_by: result.called_by,
    position: result.position,
    part: result.part,
    call_tree_scope_id: result.call_tree_scope_id,
  };
}

export function clear_call_tree_state_for_run(): void {
  treeStorage.getStore()?.clear();
}