import type {
  PersonFileDoor,
  PersonFileWriteResult,
} from "./person_file_door";

export type WriteVersionIntoPersonFileInput = {
  person_id: string;
  situation_id: string;
  version_number: number;
  person_file: PersonFileDoor;
  /** Copy-row fields; the situation’s understanding is its stored value. */
  kind_of_last_change?: string;
  status?: string;
  last_movement_time?: string;
  numbers?: { number_kind: "order" | "incident"; number: string }[];
  waits?: string[];
  questions_asked_of_this_person?: string[];
  current_understanding?: string;
  closed_or_open?: "open" | "closed";
};

/**
 * Put this version into one person’s file so their next question or a
 * told-before-send check can see it.
 * Used on the save path for the situation’s person, and on the send path for
 * told-before-send. The person-file door is asynchronous: the answer comes
 * only after the other object settles.
 * Does not append situation versions; does not open register tables.
 * Does not write every watcher of the situation on the save path.
 */
export async function write_version_into_person_file(
  input: WriteVersionIntoPersonFileInput,
): Promise<PersonFileWriteResult> {
  const written = await input.person_file.write_taken_in_situation_version({
    person_id: input.person_id,
    situation_id: input.situation_id,
    version_number: input.version_number,
    kind_of_last_change: input.kind_of_last_change,
    status: input.status,
    last_movement_time: input.last_movement_time,
    numbers: input.numbers,
    waits: input.waits,
    questions_asked_of_this_person: input.questions_asked_of_this_person,
    current_understanding: input.current_understanding,
    closed_or_open: input.closed_or_open,
  });
  if (written.ok) return written;
  // R67 / R86: a told-before-send person-file door that is down is a typed
  // fault with the rule id this answer follows.
  return {
    ...written,
    outcome: "fault",
    reason_kind: "store_unavailable",
    rule_id: "R67",
    ...(written.detail === undefined
      ? {
          detail: `The person-file door for ${input.person_id} could not write version ${input.version_number} of ${input.situation_id}.`,
        }
      : {}),
  };
}
