/**
 * Door into one person’s Durable Object file (real isolate or local double).
 * Holds which situation versions that person already has taken in.
 *
 * Every door to another Durable Object is asynchronous: the caller gets its
 * answer only after the door settles, and a door that answers after a delay
 * is not treated as failed.
 */

export type PersonFileWriteResult =
  | { ok: true; already_held: boolean }
  | {
      ok: false;
      reason: "person_file_write_failed";
      /** R86/R67: the told-before-send person-file door fault carries its rule id. */
      outcome?: "fault";
      reason_kind?: "store_unavailable";
      rule_id?: string;
      detail?: string;
    };

/** A read that could not answer: typed, never undefined standing in for it. */
export type PersonFileCannotRead = {
  ok: false;
  reason: "cannot_read";
  detail: string;
};

export type PersonFileDoor = {
  /**
   * Put this situation’s version into the person’s file.
   * A second write of the same version is a harmless no-op.
   */
  write_taken_in_situation_version: (input: {
    person_id: string;
    situation_id: string;
    version_number: number;
    kind_of_last_change?: string;
    status?: string;
    last_movement_time?: string;
    numbers?: { number_kind: "order" | "incident"; number: string }[];
    waits?: string[];
    questions_asked_of_this_person?: string[];
    current_understanding?: string;
    closed_or_open?: "open" | "closed";
  }) => Promise<PersonFileWriteResult>;
  /**
   * Version this person already holds for the situation, if any.
   * A store that cannot answer returns the typed cannot-read, never
   * undefined (which would read as “holds nothing”).
   */
  version_held_for_situation: (
    person_id: string,
    situation_id: string,
  ) => Promise<number | undefined | PersonFileCannotRead>;
};

/** The part of a Durable Object stub this door needs. */
export type PersonFileObjectStub = {
  fetch: (request: Request) => Promise<Response>;
};

/**
 * The real door: calls the Person file Durable Object that owns this person.
 */
export function create_person_file_door_calling_a_durable_object(input: {
  person_file_object_for: (person_id: string) => PersonFileObjectStub;
}): PersonFileDoor {
  return {
    async write_taken_in_situation_version(write) {
      const response = await input
        .person_file_object_for(write.person_id)
        .fetch(
          new Request(
            "https://person-file/write_taken_in_situation_version",
            {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(write),
            },
          ),
        );
      if (!response.ok) {
        return { ok: false, reason: "person_file_write_failed" };
      }
      const outcome = (await response.json()) as {
        ok?: boolean;
        already_held?: boolean;
      };
      if (outcome.ok !== true) {
        return { ok: false, reason: "person_file_write_failed" };
      }
      return { ok: true, already_held: outcome.already_held === true };
    },
    async version_held_for_situation(person_id, situation_id) {
      let response: Response;
      try {
        response = await input.person_file_object_for(person_id).fetch(
          new Request(
            `https://person-file/read_person_file_hold?situation_id=${encodeURIComponent(situation_id)}`,
          ),
        );
      } catch (error) {
        return {
          ok: false,
          reason: "cannot_read",
          detail: `The person-file object for ${person_id} could not be reached: ${
            error instanceof Error ? error.message : String(error)
          }`,
        };
      }
      if (!response.ok) {
        return {
          ok: false,
          reason: "cannot_read",
          detail: `The person-file object for ${person_id} answered HTTP ${response.status}; its held version cannot be read.`,
        };
      }
      const body = (await response.json()) as { version_held?: number | null };
      return body.version_held ?? undefined;
    },
  };
}
