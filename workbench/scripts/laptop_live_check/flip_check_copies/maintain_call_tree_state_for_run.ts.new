import { AsyncLocalStorage } from "async_hooks";

/** Where a program entered through the recording door hangs under the call that made the crossing. */
export type CrossingIntoAnotherProgram = {
  calling_call_id: string;
  position_under_calling_call: number;
};

const CALL_ID_THAT_MEANS_NO_CALL = "0";

/**
 * One call, as the flow of execution that runs it sees it. A frame never changes after the call
 * opened: who made the call, at which position, and for which part of the product. The call runs
 * its whole body inside its frame, so an `await`, a `.then` callback or any callback it hands
 * out finds this frame as the caller of whatever it calls next.
 */
export type CallFrame = {
  readonly call_id: string;
  readonly called_by: string;
  readonly position: string;
  readonly part: string;
  readonly state: CallTreeStateForRun;
  /** Whether this call keeps the recording open until it has come out (generator calls do not). */
  readonly counts_as_open_work: boolean;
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
 * Call ids are opaque strings, unique in the whole recording. The program that opened the
 * recording numbers its calls 1, 2, 3. A program entered through the recording door numbers
 * its calls `<calling call>.<position>-<n>` (for example `7.2-1`), so two programs never
 * share an id.
 *
 * The state holds numbering, the next child position under each call, the count of open work
 * and a change signal. It does not hold "the current call": that belongs to each flow of
 * execution and lives in `frameStorage`.
 */
export class CallTreeStateForRun {
  private next_call_number = 1;
  private child_count = new Map<string, number>();
  private open_work = 0;
  private change_generation = 0;
  private waiting_for_a_change: Array<() => void> = [];

  private constructor(
    /** Empty for the program that opened the recording; `7.2-` for a door program entered under call 7 at position 2. */
    private readonly id_prefix: string,
    /** The call the door program hangs under; `0` in the program that opened the recording. */
    private readonly call_above_the_first_call: string,
    /** The position the first calls take under that call; `0` in the program that opened the recording. */
    private readonly position_of_first_calls: string,
  ) {}

  static createEmpty(): CallTreeStateForRun {
    return new CallTreeStateForRun("", CALL_ID_THAT_MEANS_NO_CALL, "0");
  }

  static createForProgramEnteredThroughRecordingDoor(
    door: CrossingIntoAnotherProgram,
  ): CallTreeStateForRun {
    return new CallTreeStateForRun(
      `${door.calling_call_id}.${door.position_under_calling_call}-`,
      door.calling_call_id,
      String(door.position_under_calling_call),
    );
  }

  /** The frame this flow of execution is running in, when that frame belongs to this recording. */
  current_frame_of_this_flow(): CallFrame | undefined {
    const frame = frameStorage.getStore();
    return frame && frame.state === this ? frame : undefined;
  }

  private count_one_more_child_under(call_id: string): number {
    const next = (this.child_count.get(call_id) ?? 0) + 1;
    this.child_count.set(call_id, next);
    return next;
  }

  /**
   * Opens a call: its id, the call that made it (the current frame of this flow, or the call
   * above this program when the flow has no open frame) and its position under that caller.
   */
  open_a_call(part: string, counts_as_open_work: boolean): CallFrame {
    const call_id = `${this.id_prefix}${this.next_call_number++}`;
    const caller = this.current_frame_of_this_flow();
    const frame: CallFrame = {
      call_id,
      called_by: caller ? caller.call_id : this.call_above_the_first_call,
      position: caller
        ? String(this.count_one_more_child_under(caller.call_id))
        : this.position_of_first_calls,
      part,
      state: this,
      counts_as_open_work,
      closed: false,
    };
    if (counts_as_open_work) {
      this.open_work += 1;
    }
    return frame;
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
    return place_of_a_line_inside(frame);
  }

  /** The next child position under the current call (or under `0` when no call is open). */
  reserve_position_for_call_into_another_program(): CrossingIntoAnotherProgram {
    const frame = this.current_frame_of_this_flow();
    const calling_call_id = frame ? frame.call_id : CALL_ID_THAT_MEANS_NO_CALL;
    return {
      calling_call_id,
      position_under_calling_call: this.count_one_more_child_under(calling_call_id),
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
    this.child_count.clear();
    this.next_call_number = 1;
    this.open_work = 0;
    this.signal_a_change();
  }
}

function place_of_a_line_inside(frame: CallFrame): PlaceOfALine {
  return {
    call: frame.call_id,
    called_by: frame.called_by,
    position: "0",
    part: frame.part,
  };
}

/** The tree of the recording this flow belongs to. */
const treeStorage = new AsyncLocalStorage<CallTreeStateForRun>();
/** The frame of the call this flow of execution is running in. One value per flow, never shared. */
const frameStorage = new AsyncLocalStorage<CallFrame | undefined>();

export function with_call_tree_for_recording_scope<T>(work: () => T): T {
  const existing = treeStorage.getStore();
  if (existing) {
    return work();
  }
  const state = CallTreeStateForRun.createEmpty();
  return treeStorage.run(state, () => frameStorage.run(undefined, work));
}

/**
 * Opens the call tree of a program that was entered through the recording door. Always a new
 * tree: its ids carry the calling call and position, and its first calls hang under the calling
 * call. The flow starts with no open frame, so no frame of the calling program is current here.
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
export function open_a_call_in_this_flow(part: string, counts_as_open_work = true): CallFrame {
  const state = read_call_tree_state_of_this_flow() ?? CallTreeStateForRun.createEmpty();
  return state.open_a_call(part, counts_as_open_work);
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

export function place_of_a_line_inside_a_frame(frame: CallFrame): PlaceOfALine {
  return place_of_a_line_inside(frame);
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
