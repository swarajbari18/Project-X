import { reserve_position_for_call_into_another_program } from "./maintain_call_tree_state_for_run";
import { read_watched_recording_context } from "./read_watched_recording_context";
import type { RecordingDoorWire } from "./restore_recording_context_at_durable_object_door";

/**
 * Builds the wire a call into another program carries: the active recording, the call making
 * the crossing, and the position that crossing reserved under that call. Each crossing reserves
 * its own position. With no active recording there is no wire (returns nothing).
 */
export function build_recording_door_wire(): string | undefined {
  const recording = read_watched_recording_context();
  if (!recording) {
    return undefined;
  }
  const crossing = reserve_position_for_call_into_another_program();
  const wire: RecordingDoorWire = {
    watched_recording_context: recording.toSnapshot(),
    calling_call_id: crossing.calling_call_id,
    position_under_calling_call: crossing.position_under_calling_call,
  };
  // A header value holds only single-byte characters. Every other character is written as its
  // \uXXXX escape, which is still the same JSON and reads back as the same text.
  return JSON.stringify(wire).replace(
    /[\u0080-\uffff]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}
