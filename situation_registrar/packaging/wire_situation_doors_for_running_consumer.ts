/**
 * The packaging wiring for the running consumer, on the four real stores.
 *
 * The person file and the business register are reached through their real
 * Durable Object classes: the caller supplies the object stub for one person
 * or for the one register, and this file wraps it in its door.
 *
 * The hearer doors are STAND-INS until the hearer stand-in program is bound,
 * except a hearer named `situation_store:<destination>`: that is the
 * destination situation’s own object, reached through the SITUATION_STORE
 * binding at its `/store_an_owed_arrival` route (R17).
 *
 * The delivery-retry alarm is the object’s own alarm when the caller hands it
 * (R73); the in-memory double is only for a caller that has none.
 */

import {
  create_business_register_door_calling_a_durable_object,
  create_person_file_door_calling_a_durable_object,
  type BusinessRegisterDoor,
  type BusinessRegisterObjectStub,
  type PersonFileDoor,
  type PersonFileObjectStub,
} from "../save_path_freshness/run_save_path_freshness";
import {
  create_hearer_door_registry_reaching_the_situation_stores,
  create_in_memory_delivery_retry_alarm_door,
  create_in_memory_hearer_door_registry,
  type DeliveryRetryAlarmDoor,
  type HearerApplyResult,
  type HearerDoorRegistry,
  type HearerStandInBindings,
} from "../notice_delivery/run_deliver_pending_notices";
import {
  create_product_review_recorder,
  stage_from_configuration,
  type ProductEvidencePoint,
  type ProductReviewRecorder,
} from "../review_evidence/product_review_recorder";
import {
  set_the_private_door_settings_header_on,
  type ThePrivateDoorSettings,
} from "../the_private_doors_settings";

export {
  arm_retry_alarm,
  create_in_memory_delivery_retry_alarm_door,
  create_the_objects_own_alarm_door,
  run_deliver_pending_notices,
  type DeliveryRetryAlarmDoor,
  type HearerApplyResult,
  type HearerDoorRegistry,
  type HearerServiceBinding,
  type HearerStandInBindings,
} from "../notice_delivery/run_deliver_pending_notices";
export {
  HEARER_PERSON_FILE,
  HEARER_REGISTER,
} from "../situation_save/run_situation_save";
export type {
  BusinessRegisterDoor,
  BusinessRegisterObjectStub,
  PersonFileDoor,
  PersonFileObjectStub,
  WriteCreatedRowIntoRegister,
  WriteLinkRowsIntoRegister,
} from "../save_path_freshness/run_save_path_freshness";

export type RunningConsumerSituationDoors = {
  person_file: PersonFileDoor;
  register: BusinessRegisterDoor;
  /** Stand-in until the hearer stand-in program is bound; the destination store is real. */
  hearer_doors: HearerDoorRegistry;
  /** The object’s own alarm (R73) when the caller hands it; a double otherwise. */
  delivery_retry_alarm: DeliveryRetryAlarmDoor;
  review: ProductReviewRecorder;
};

/**
 * Call the destination situation’s own object at its `/store_an_owed_arrival`
 * route (R17). The door answers ok only when that object stored the arrival;
 * a destination that cannot be reached, cannot be let in, or did not store it
 * answers failed, so the sender’s row stays pending and retries.
 */
async function call_the_destination_store_an_owed_arrival(input: {
  destination_situation_id: string;
  sender_situation_id: string;
  version_number: number;
  notice_kind: string;
  situation_store_object_for: (
    situation_id: string,
  ) => DurableObjectStub | undefined;
  settings?: ThePrivateDoorSettings;
}): Promise<HearerApplyResult> {
  const destination = input.situation_store_object_for(
    input.destination_situation_id,
  );
  if (destination === undefined) {
    return { ok: false, reason: "hearer_apply_failed" };
  }
  const headers = new Headers({ "content-type": "application/json" });
  if (input.settings !== undefined) {
    set_the_private_door_settings_header_on(headers, input.settings);
  }
  try {
    const answer = await destination.fetch(
      new Request(
        `https://situation-store/store_an_owed_arrival?situation_id=${encodeURIComponent(
          input.destination_situation_id,
        )}`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            situation_id: input.sender_situation_id,
            from_situation_id: input.sender_situation_id,
            version_number: input.version_number,
            notice_kind: input.notice_kind,
          }),
        },
      ),
    );
    if (!answer.ok) {
      return { ok: false, reason: "hearer_apply_failed" };
    }
    const body = (await answer.json()) as {
      ok?: boolean;
      already_stored?: boolean;
    };
    return body.ok === true
      ? { ok: true, already_applied: body.already_stored === true }
      : { ok: false, reason: "hearer_apply_failed" };
  } catch {
    return { ok: false, reason: "hearer_apply_failed" };
  }
}

export function wire_situation_doors_for_running_consumer(input: {
  shop: string;
  person_file_object_for: (person_id: string) => PersonFileObjectStub;
  register_object: () => BusinessRegisterObjectStub;
  /** This shop’s situation object, by situation id, for an owed arrival (R17). */
  situation_store_object_for?: (
    situation_id: string,
  ) => DurableObjectStub | undefined;
  /** The settings an outgoing call carries; absent means it cannot be let in. */
  settings?: ThePrivateDoorSettings;
  /** The running configuration the stage is read from (TEND_STAGE). */
  configuration?: { TEND_STAGE?: unknown };
  /** Level A sink writing each point beside the situation. */
  append_level_a?: (point: ProductEvidencePoint) => void;
  /**
   * The hearer stand-in bindings found on this object’s env. When one is bound,
   * memory and knowledge is the stand-in program; when none is (the Vitest
   * pool), the local door answers, as hearer_door.ts decides.
   */
  hearer_stand_in_bindings?: HearerStandInBindings;
  hearer_doors?: HearerDoorRegistry;
  delivery_retry_alarm?: DeliveryRetryAlarmDoor;
  review?: ProductReviewRecorder;
}): RunningConsumerSituationDoors {
  const local_hearers =
    input.hearer_doors ??
    create_in_memory_hearer_door_registry(input.hearer_stand_in_bindings);
  const hearer_doors =
    input.situation_store_object_for === undefined
      ? local_hearers
      : create_hearer_door_registry_reaching_the_situation_stores({
          local: local_hearers,
          call_the_destination_store: (owed) =>
            call_the_destination_store_an_owed_arrival({
              ...owed,
              situation_store_object_for: input.situation_store_object_for!,
              settings: input.settings,
            }),
        });
  return {
    person_file: create_person_file_door_calling_a_durable_object({
      person_file_object_for: input.person_file_object_for,
    }),
    register: create_business_register_door_calling_a_durable_object({
      register_object: input.register_object,
    }),
    hearer_doors,
    delivery_retry_alarm:
      input.delivery_retry_alarm ?? create_in_memory_delivery_retry_alarm_door(),
    review:
      input.review ??
      create_product_review_recorder({
        stage: stage_from_configuration(input.configuration ?? {}),
        level_b_recording: true,
        ...(input.append_level_a !== undefined
          ? { append_level_a: input.append_level_a }
          : {}),
      }),
  };
}
