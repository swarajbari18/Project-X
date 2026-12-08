import { run_inside_watched_recording_context } from "./read_watched_recording_context";
import { deserialize_watched_recording_context_from_do_door } from "./read_watched_recording_context";

export function wrap_durable_object_class_for_recording_door<T extends object>(
  OriginalClass: new (...args: unknown[]) => T,
): new (...args: unknown[]) => T {
  return OriginalClass;
}

export function run_durable_object_method_with_recording_context_from_wire<
  T,
>(wire: string | undefined, work: () => T): T {
  if (!wire) {
    return work();
  }
  try {
    const snapshot = deserialize_watched_recording_context_from_do_door(wire);
    return run_inside_watched_recording_context(snapshot, work);
  } catch {
    return work();
  }
}