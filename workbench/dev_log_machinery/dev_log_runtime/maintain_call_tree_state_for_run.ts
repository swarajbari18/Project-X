import { AsyncLocalStorage } from "async_hooks";

import { mint_time_ordered_unique_string } from "./mint_time_ordered_unique_string";

/** Where a program entered through the recording door hangs under the call that made the crossing. */
export type CrossingIntoAnotherProgram = {
  calling_call_id: string;
  position_under_calling_call: number;
};

const CALL_ID_THAT_MEANS_NO_CALL = "0";

/**
 * The fault a gate row switches on to prove its check: the call tree is the real one, with one
 * law broken on purpose. Only a gate row calls the switch; a watched run never does.
 */
export type CallTreeFaultForOneGateRow =
  | "none"
  | "hang_a_callback_under_the_root"
  | "skip_to_the_nearest_named_frame"
  | "hang_a_callback_under_the_frame_that_made_the_outside_call"
  | "give_both_calls_one_id"
  | "count_a_level_across_every_open_call"
  | "reuse_the_first_start_id";

let call_tree_fault_for_the_gate_row: CallTreeFaultForOneGateRow = "none";

/** The fault's own counters, reset when the fault is switched off. */
let one_call_id_given_to_every_call_for_the_gate_fault: string | null = null;
let running_level_for_the_gate_fault = 0;

export function switch_the_call_tree_fault_for_one_gate_row(fault: CallTreeFaultForOneGateRow): void {
  call_tree_fault_for_the_gate_row = fault;
  if (fault === "none") {
    one_call_id_given_to_every_call_for_the_gate_fault = null;
    running_level_for_the_gate_fault = 0;
  }
}

/** The start id the fault repeats in every process, as if a restart kept the old isolate's id. */
const REPEATED_START_ID_FOR_THE_GATE_FAULT = "01a28d1d-0000-7000-8000-000000000000";

/**
 * The start id of this isolate: a UUID version 7 made when the isolate starts, on first use.
 * It is part of the program prefix, so a restarted isolate never repeats a (`program`, `number`)
 * pair that the store already holds.
 */
let start_id_of_this_isolate: string | undefined;

export function start_id_of_the_watched_program_isolate(): string {
  if (!start_id_of_this_isolate) {
    start_id_of_this_isolate = mint_time_ordered_unique_string();
  }
  return start_id_of_this_isolate;
}

/**
 * One call, as the flow of execution that runs it sees it. A frame never changes who made it,
 * at which position, or for which part. `next_position` counts the lines made inside it, in the
 * order they are made (DL11), shared by its own lines and the calls it makes. `level` counts how
 * many frames of the same function are already open on its chain, so the outermost is 1 and a
 * function inside itself is 2, 3.
 */
export type CallFrame = {
  readonly call_id: string;
  readonly called_by: string;
  readonly position: string;
  readonly part: string;
  readonly function_name: string;
  readonly level: number;
  readonly parent: CallFrame | undefined;
  readonly state: CallTreeStateForRun;
  readonly counts_as_open_work: boolean;
  /** True for the frame of a call into code that is not watched. */
  readonly whether_opened_for_outside_code: boolean;
  next_position: number;
  closed: boolean;
};

/** Where a line that is not the opening of a call is written: the call it belongs to. */
export type PlaceOfALine = {
  call: string;
  called_by: string;
  position: string;
  part: string;
};

/**
 * Call tree of one recording scope in one program.
 *
 * Call ids are unique in the whole recording. A program's prefix carries the start id of its
 * isolate (UUID version 7 made when the isolate starts), so a restarted isolate never repeats a
 * number. The program that opened the recording numbers its calls 1, 2, 3 under the prefix; a
 * program entered through the recording door numbers its calls
 * `<calling call>.<position>-<start id>-1`, and so on, so two programs never share an id.
 *
 * The state holds numbering, the next child position under each call, the count of open work
 * and a change signal. It does not hold "the current call": that belongs to each flow of
 * execution and lives in `frameStorage`.
 */
export class CallTreeStateForRun {
  private next_call_number = 1;
  private open_work = 0;
  private change_generation = 0;
  private waiting_for_a_change: Array<() => void> = [];

  private constructor(
    /** The program prefix of this isolate, ending in `-`; it carries the start id. */
    readonly program_prefix: string,
    /** The call the door program hangs under; `0` in the program that opened the recording. */
    private readonly call_above_the_first_call: string,
    /** The position the first calls take under that call; `0` in the program that opened the recording. */
    private readonly position_of_first_calls: string,
  ) {}

  static createEmpty(): CallTreeStateForRun {
    return new CallTreeStateForRun(
      `${start_id_of_the_watched_program_isolate()}-`,
      CALL_ID_THAT_MEANS_NO_CALL,
      "0",
    );
  }

  static createForProgramEnteredThroughRecordingDoor(
    door: CrossingIntoAnotherProgram,
  ): CallTreeStateForRun {
    return new CallTreeStateForRun(
      `${door.calling_call_id}.${door.position_under_calling_call}-${start_id_of_the_watched_program_isolate()}-`,
      door.calling_call_id,
      String(door.position_under_calling_call),
    );
  }

  /** The frame this flow of execution is running in, when that frame belongs to this recording. */
  current_frame_of_this_flow(): CallFrame | undefined {
    const frame = frameStorage.getStore();
    return frame && frame.state === this ? frame : undefined;
  }

  /** The next position in one call's counter for a line made inside it (DL11). */
  take_the_next_position_inside(frame: CallFrame): string {
    const position = frame.next_position;
    frame.next_position += 1;
    return String(position);
  }

  /**
   * Opens a call: its id, the call that made it (the current frame of this flow, or the call
   * above this program when the flow has no open frame), the position it takes under that
   * caller, and its level (how many frames of the same function are already open on its chain).
   */
  open_a_call(
    part: string,
    function_name: string,
    counts_as_open_work: boolean,
    whether_opened_for_outside_code = false,
  ): CallFrame {
    const caller = this.caller_frame_for_a_new_call();
    let call_id = `${this.program_prefix}${this.next_call_number++}`;
    if (call_tree_fault_for_the_gate_row === "give_both_calls_one_id") {
      // The fault: every call gets the first call's id.
      one_call_id_given_to_every_call_for_the_gate_fault ??= call_id;
      call_id = one_call_id_given_to_every_call_for_the_gate_fault;
    }
    let level = 1;
    if (call_tree_fault_for_the_gate_row === "count_a_level_across_every_open_call") {
      // The fault: one level counter for the whole run, across different functions.
      running_level_for_the_gate_fault += 1;
      level = running_level_for_the_gate_fault;
    } else {
      for (let frame = caller; frame; frame = frame.parent) {
        if (frame.function_name === function_name) {
          level += 1;
        }
      }
    }
    const frame: CallFrame = {
      call_id,
      called_by: caller ? caller.call_id : this.call_above_the_first_call,
      // DL11: one counter per call. Opening a child takes the caller's next position, the same
      // counter its own lines take.
      position: caller
        ? String(caller.next_position++)
        : this.position_of_first_calls,
      part,
      function_name,
      level,
      parent: caller,
      state: this,
      counts_as_open_work,
      whether_opened_for_outside_code,
      next_position: 1,
      closed: false,
    };
    if (counts_as_open_work) {
      this.open_work += 1;
    }
    return frame;
  }

  /**
   * The frame a new call hangs under: the frame this flow is truly running in, so a call made
   * inside a callback hangs under the callback's box, the callback under the outside call that
   * runs it (MK3), and that under the function that made it. The tree shows what truly ran.
   */
  private caller_frame_for_a_new_call(): CallFrame | undefined {
    const current = this.current_frame_of_this_flow();
    if (call_tree_fault_for_the_gate_row === "hang_a_callback_under_the_root" && current?.whether_opened_for_outside_code) {
      // The fault: a callback the outside code runs hangs under the root, not under the outside call.
      let root = current;
      while (root.parent) {
        root = root.parent;
      }
      return root;
    }
    if (call_tree_fault_for_the_gate_row === "skip_to_the_nearest_named_frame" && current) {
      // The fault: the old behaviour, where a call made inside a callback (or inside the
      // outside call that runs it) was hung under the nearest named function, not its parent.
      let above: CallFrame | undefined = current;
      while (above && (above.whether_opened_for_outside_code || above.parent?.whether_opened_for_outside_code)) {
        above = above.parent;
      }
      return above ?? current;
    }
    if (
      current?.whether_opened_for_outside_code &&
      call_tree_fault_for_the_gate_row === "hang_a_callback_under_the_frame_that_made_the_outside_call"
    ) {
      // The fault: a callback hangs under the call that made the outside call, skipping it.
      return current.parent ?? current;
    }
    return current;
  }

  /** Closes a call once. Returns false when it was already closed. */
  close_a_call(frame: CallFrame): boolean {
    if (frame.closed) {
      return false;
    }
    frame.closed = true;
    if (frame.counts_as_open_work) {
      this.open_work -= 1;
    }
    this.signal_a_change();
    return true;
  }

  /** A generator or async generator resume that is running now keeps the recording open. */
  begin_a_resume_that_is_running(): void {
    this.open_work += 1;
  }

  end_a_resume_that_was_running(): void {
    this.open_work -= 1;
    this.signal_a_change();
  }

  /**
   * Where a line made now by this flow is written: the current call, or, when no call of this
   * program is open, the call above this program (the calling call of a door program; call 0 in
   * the program that opened the recording), at position 0.
   */
  place_of_a_line_made_now(part_hint: string): PlaceOfALine {
    const frame = this.current_frame_of_this_flow();
    if (!frame) {
      return {
        call: this.call_above_the_first_call,
        called_by: this.call_above_the_first_call,
        position: "0",
        part: part_hint,
      };
    }
    return {
      call: frame.call_id,
      called_by: frame.called_by,
      position: this.take_the_next_position_inside(frame),
      part: frame.part,
    };
  }

  /** Where this program's first calls hang under the calling program, for the delivery. */
  hangs_under_of_this_program(): { call: string; position: number } {
    return {
      call: this.call_above_the_first_call,
      position: Number(this.position_of_first_calls),
    };
  }

  /** The next child position under the current call (or under `0` when no call is open). */
  reserve_position_for_call_into_another_program(): CrossingIntoAnotherProgram {
    const frame = this.current_frame_of_this_flow();
    if (!frame) {
      return {
        calling_call_id: CALL_ID_THAT_MEANS_NO_CALL,
        position_under_calling_call: Math.max(1, Number(this.position_of_first_calls)),
      };
    }
    return {
      calling_call_id: frame.call_id,
      position_under_calling_call: Number(this.take_the_next_position_inside(frame)),
    };
  }

  /* ---- what the drain reads ---- */

  count_of_open_work(): number {
    return this.open_work;
  }

  /** Changes so far: it goes up whenever a call closes or a resume ends or a line is added. */
  generation_of_changes(): number {
    return this.change_generation;
  }

  signal_a_change(): void {
    this.change_generation += 1;
    const waiting = this.waiting_for_a_change;
    this.waiting_for_a_change = [];
    for (const wake_up of waiting) {
      wake_up();
    }
  }

  /** Resolves when something changed after the given generation (at once when it already has). */
  wait_for_a_change_after(generation: number): Promise<void> {
    if (this.change_generation !== generation) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.waiting_for_a_change.push(resolve);
    });
  }

  clear(): void {
    this.next_call_number = 1;
    this.open_work = 0;
    this.signal_a_change();
  }
}

/** The tree of the recording this flow belongs to. */
const treeStorage = new AsyncLocalStorage<CallTreeStateForRun>();
/** The frame of the call this flow of execution is running in. One value per flow, never shared. */
const frameStorage = new AsyncLocalStorage<CallFrame | undefined>();

/** The program prefix of the isolate this flow runs in: it carries the start id (table 1.2). */
export function program_prefix_of_this_isolate(): string {
  if (call_tree_fault_for_the_gate_row === "reuse_the_first_start_id") {
    // The fault: the prefix repeats one start id, as if a restart kept the old isolate's.
    return `${REPEATED_START_ID_FOR_THE_GATE_FAULT}-`;
  }
  return (
    treeStorage.getStore()?.program_prefix ??
    frameStorage.getStore()?.state.program_prefix ??
    `${start_id_of_the_watched_program_isolate()}-`
  );
}

export function with_call_tree_for_recording_scope<T>(work: () => T): T {
  const existing = treeStorage.getStore();
  if (existing) {
    return work();
  }
  const state = CallTreeStateForRun.createEmpty();
  return treeStorage.run(state, () => frameStorage.run(undefined, work));
}

/**
 * Opens the call tree of a program entered through the recording door. Always a new tree: its
 * ids carry the calling call, the position and this isolate's start id, and its first calls hang
 * under the calling call. The flow starts with no open frame, so no frame of the calling program
 * is current here.
 */
export function with_call_tree_entered_through_recording_door<T>(
  door: CrossingIntoAnotherProgram,
  work: () => T,
): T {
  return treeStorage.run(
    CallTreeStateForRun.createForProgramEnteredThroughRecordingDoor(door),
    () => frameStorage.run(undefined, work),
  );
}

/** The tree this flow records into: the recording's tree, else the tree of the frame it runs in. */
export function read_call_tree_state_of_this_flow(): CallTreeStateForRun | undefined {
  return treeStorage.getStore() ?? frameStorage.getStore()?.state;
}

/**
 * Opens a call in the current flow. With no tree in scope (code that was never given a
 * recording scope) the call gets a tree of its own.
 */
export function open_a_call_in_this_flow(
  part: string,
  function_name: string,
  counts_as_open_work = true,
  whether_opened_for_outside_code = false,
): CallFrame {
  const state = read_call_tree_state_of_this_flow() ?? CallTreeStateForRun.createEmpty();
  return state.open_a_call(part, function_name, counts_as_open_work, whether_opened_for_outside_code);
}

/** Runs `body` with `frame` as the frame of this flow: everything `body` starts runs inside it. */
export function run_inside_the_frame_of_a_call<T>(frame: CallFrame, body: () => T): T {
  return frameStorage.run(frame, body);
}

export function close_the_frame_of_a_call(frame: CallFrame): boolean {
  return frame.state.close_a_call(frame);
}

export function read_current_frame_of_this_flow(): CallFrame | undefined {
  return read_call_tree_state_of_this_flow()?.current_frame_of_this_flow();
}

/** The next position for a line made now inside the current call (DL11). */
export function take_the_next_position_in_this_flow(): string {
  const state = read_call_tree_state_of_this_flow();
  const frame = state?.current_frame_of_this_flow();
  return frame && state ? state.take_the_next_position_inside(frame) : "0";
}

/** Where a line that is not the opening of a call goes: inside the current call, else no call. */
export function place_of_a_line_made_now_in_this_flow(part_hint: string): PlaceOfALine {
  const state = read_call_tree_state_of_this_flow();
  return state ? state.place_of_a_line_made_now(part_hint) : {
    call: CALL_ID_THAT_MEANS_NO_CALL,
    called_by: CALL_ID_THAT_MEANS_NO_CALL,
    position: "0",
    part: part_hint,
  };
}

/**
 * The call id of the open frame that declares a changed name: the nearest frame on this flow's
 * chain whose function declares it. `undefined` when no frame does (the build step resolves the
 * declaring function; the runtime matches it to the open frame).
 */
export function owner_call_of_a_declared_name(declaring_function_name: string): string | undefined {
  for (let frame = read_current_frame_of_this_flow(); frame; frame = frame.parent) {
    if (frame.function_name === declaring_function_name) {
      return frame.call_id;
    }
  }
  return undefined;
}

export function place_of_a_line_inside_a_frame(frame: CallFrame): PlaceOfALine {
  return {
    call: frame.call_id,
    called_by: frame.called_by,
    position: frame.state.take_the_next_position_inside(frame),
    part: frame.part,
  };
}

/**
 * Takes the next child position under the current call for a call that leaves this program
 * through a recording door, and returns the calling call and that position for the door wire.
 * Each crossing reserves its own position. With no call tree in scope the crossing hangs under
 * call `0` at position 1.
 */
export function reserve_position_for_call_into_another_program(): CrossingIntoAnotherProgram {
  const state = treeStorage.getStore();
  if (!state) {
    return { calling_call_id: CALL_ID_THAT_MEANS_NO_CALL, position_under_calling_call: 1 };
  }
  return state.reserve_position_for_call_into_another_program();
}

export function clear_call_tree_state_for_run(): void {
  treeStorage.getStore()?.clear();
}
