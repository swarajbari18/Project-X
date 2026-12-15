/**
 * Door into one person’s Durable Object file (real isolate or local double).
 * Holds which situation versions that person already has taken in.
 */

export type PersonFileWriteResult =
  | { ok: true; already_held: boolean }
  | { ok: false; reason: "person_file_write_failed" };

export type PersonFileDoor = {
  /**
   * Put this situation’s version into the person’s file.
   * A second write of the same version is a harmless no-op.
   */
  write_taken_in_situation_version: (input: {
    person_id: string;
    situation_id: string;
    version_number: number;
  }) => PersonFileWriteResult;
  /**
   * Version this person already holds for the situation, if any.
   */
  version_held_for_situation: (
    person_id: string,
    situation_id: string,
  ) => number | undefined;
  /** Situations this person file has been written for (gate / probe). */
  situation_ids_written_for_person: (person_id: string) => string[];
  write_attempt_count: () => number;
};

export type InMemoryPersonFileDoor = PersonFileDoor & {
  fail_next_write: () => void;
  clear_fail_next_write: () => void;
};

/**
 * Local double that obeys Spec no-op / fail shapes for person-file freshness.
 */
export function create_in_memory_person_file_door(): InMemoryPersonFileDoor {
  const held = new Map<string, Map<string, number>>();
  let attempts = 0;
  let fail_once = false;

  function person_map(person_id: string): Map<string, number> {
    let map = held.get(person_id);
    if (map === undefined) {
      map = new Map();
      held.set(person_id, map);
    }
    return map;
  }

  return {
    write_taken_in_situation_version(input) {
      attempts += 1;
      if (fail_once) {
        fail_once = false;
        return { ok: false, reason: "person_file_write_failed" };
      }
      const map = person_map(input.person_id);
      const existing = map.get(input.situation_id);
      if (existing === input.version_number) {
        return { ok: true, already_held: true };
      }
      map.set(input.situation_id, input.version_number);
      return { ok: true, already_held: false };
    },
    version_held_for_situation(person_id, situation_id) {
      return held.get(person_id)?.get(situation_id);
    },
    situation_ids_written_for_person(person_id) {
      return [...(held.get(person_id)?.keys() ?? [])];
    },
    write_attempt_count() {
      return attempts;
    },
    fail_next_write() {
      fail_once = true;
    },
    clear_fail_next_write() {
      fail_once = false;
    },
  };
}
