/**
 * Doors into Tend hearer parts that receive a pending notice.
 * Second copy of an already-applied notice is a harmless no-op.
 */

import { HEARER_MEMORY_AND_KNOWLEDGE } from "../situation_save/run_situation_save";

export type TypedNoticePayload = {
  situation_id: string;
  version_number: number;
  notice_kind: string;
  hearer: string;
};

export type HearerApplyResult =
  | { ok: true; already_applied: boolean }
  | { ok: false; reason: "hearer_apply_failed" };

export type HearerDoor = {
  apply_pending_notice: (
    payload: TypedNoticePayload,
  ) => Promise<HearerApplyResult>;
};

export type HearerDoorRegistry = {
  get_hearer: (hearer_name: string) => HearerDoor | undefined;
  /**
   * The conversation manager door of one person (R26): there is one
   * conversation manager per person, so the door is asked for by person id,
   * never by the shared hearer name.
   */
  get_conversation_manager_door: (person_id: string) => HearerDoor | undefined;
};

function notice_key(payload: TypedNoticePayload): string {
  return `${payload.situation_id}|${payload.version_number}|${payload.hearer}|${payload.notice_kind}`;
}

/**
 * A service binding the running consumer holds for a hearer that is not built
 * yet. It is an environment binding, never an import: the product reaches the
 * stand-in program only through it (R31’s stand-in folder).
 */
export type HearerServiceBinding = {
  fetch: (request: Request) => Promise<Response>;
};

/** The hearer stand-in bindings this consumer’s environment may hold. */
export type HearerStandInBindings = {
  HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN?: HearerServiceBinding;
};

/**
 * The stand-in program’s door for memory and knowledge: one apply over the
 * service binding. A stopped program throws, which is a failed try, never a
 * crash of the drain.
 */
function the_memory_and_knowledge_stand_in_door(
  binding: HearerServiceBinding,
): HearerDoor {
  return {
    async apply_pending_notice(payload) {
      let answer: Response;
      try {
        answer = await binding.fetch(
          new Request("https://hearer-stand-in-program/apply_pending_notice", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
          }),
        );
      } catch {
        return { ok: false, reason: "hearer_apply_failed" };
      }
      if (!answer.ok) {
        return { ok: false, reason: "hearer_apply_failed" };
      }
      let body: { ok?: boolean; already_applied?: boolean };
      try {
        body = (await answer.json()) as { ok?: boolean; already_applied?: boolean };
      } catch {
        return { ok: false, reason: "hearer_apply_failed" };
      }
      if (body.ok !== true) {
        return { ok: false, reason: "hearer_apply_failed" };
      }
      return { ok: true, already_applied: body.already_applied === true };
    },
  };
}

/** One local hearer door that applies a notice once and no-ops a second copy. */
function create_a_local_hearer_door(): HearerDoor {
  const applied_keys = new Set<string>();
  return {
    async apply_pending_notice(payload) {
      const key = notice_key(payload);
      if (applied_keys.has(key)) {
        return { ok: true, already_applied: true };
      }
      applied_keys.add(key);
      return { ok: true, already_applied: false };
    },
  };
}

/**
 * The local hearer doors for acting hearers not yet built. Freshness
 * destinations (person_file / register) are delivered through their own doors
 * in deliver_one.
 *
 * When the environment holds the hearer stand-in binding, memory and
 * knowledge resolves to that stand-in program; every other hearer (and memory
 * and knowledge when the binding is absent) is the local door.
 */
export function create_the_local_hearer_door_registry(
  bindings?: HearerStandInBindings,
): HearerDoorRegistry {
  const by_name = new Map<string, HearerDoor>();
  const by_person = new Map<string, HearerDoor>();

  function ensure(hearer_name: string): HearerDoor {
    let door = by_name.get(hearer_name);
    if (door === undefined) {
      door = create_a_local_hearer_door();
      by_name.set(hearer_name, door);
    }
    return door;
  }

  function ensure_person(person_id: string): HearerDoor {
    let door = by_person.get(person_id);
    if (door === undefined) {
      door = create_a_local_hearer_door();
      by_person.set(person_id, door);
    }
    return door;
  }

  return {
    get_hearer(hearer_name) {
      if (
        hearer_name === HEARER_MEMORY_AND_KNOWLEDGE &&
        bindings?.HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN !== undefined
      ) {
        return the_memory_and_knowledge_stand_in_door(
          bindings.HEARER_MEMORY_AND_KNOWLEDGE_STAND_IN,
        );
      }
      return ensure(hearer_name);
    },
    get_conversation_manager_door(person_id) {
      return person_id.length === 0 ? undefined : ensure_person(person_id);
    },
  };
}

/** The hearer-name prefix that addresses another situation’s own store (R17). */
export const THE_SITUATION_STORE_HEARER_PREFIX = "situation_store:";

/**
 * The running consumer’s hearer registry: every name is the local registry’s
 * door (including the stand-in for memory and knowledge), except
 * `situation_store:<destination>`, which is the destination situation’s own
 * object. R17: "The alarm delivers it to the destination situation's
 * `store_an_owed_arrival` door, which writes one pending row in the
 * destination's own table". The door answers ok only when the destination
 * stored the arrival, so the sender’s row is marked delivered only then.
 */
export function create_hearer_door_registry_reaching_the_situation_stores(input: {
  local: HearerDoorRegistry;
  call_the_destination_store: (owed: {
    destination_situation_id: string;
    sender_situation_id: string;
    version_number: number;
    notice_kind: string;
  }) => Promise<HearerApplyResult>;
}): HearerDoorRegistry {
  return {
    ...input.local,
    get_hearer(hearer_name) {
      if (hearer_name.startsWith(THE_SITUATION_STORE_HEARER_PREFIX)) {
        const destination_situation_id = hearer_name.slice(
          THE_SITUATION_STORE_HEARER_PREFIX.length,
        );
        if (destination_situation_id.length > 0) {
          return {
            async apply_pending_notice(payload) {
              return input.call_the_destination_store({
                destination_situation_id,
                sender_situation_id: payload.situation_id,
                version_number: payload.version_number,
                notice_kind: payload.notice_kind,
              });
            },
          };
        }
      }
      return input.local.get_hearer(hearer_name);
    },
  };
}
