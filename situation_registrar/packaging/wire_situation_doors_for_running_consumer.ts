/**
 * The packaging wiring for the running consumer, on the four real stores.
 *
 * The person file and the business register are reached through their real
 * Durable Object classes: the caller supplies the object stub for one person
 * or for the one register, and this file wraps it in its door.
 *
 * The hearer doors and the delivery-retry alarm are STAND-INS until piece 6.3
 * builds the hearer stand-in program and the object’s own alarm. They are
 * named as stand-ins here, never as finished neighbours.
 */

import {
  create_business_register_door_calling_a_durable_object,
  type BusinessRegisterDoor,
  type BusinessRegisterObjectStub,
} from "../save_path_freshness/business_register_door";
import {
  create_person_file_door_calling_a_durable_object,
  type PersonFileDoor,
  type PersonFileObjectStub,
} from "../save_path_freshness/person_file_door";
import {
  create_in_memory_delivery_retry_alarm_door,
  type DeliveryRetryAlarmDoor,
} from "../notice_delivery/delivery_retry_alarm_door";
import {
  create_in_memory_hearer_door_registry,
  type HearerDoorRegistry,
} from "../notice_delivery/hearer_door";
import {
  create_product_review_recorder,
  type ProductReviewRecorder,
} from "../review_evidence/product_review_recorder";

export type RunningConsumerSituationDoors = {
  person_file: PersonFileDoor;
  register: BusinessRegisterDoor;
  /** Stand-in until piece 6.3: the hearer stand-in program. */
  hearer_doors: HearerDoorRegistry;
  /** Stand-in until piece 6.3: the object’s own alarm. */
  delivery_retry_alarm: DeliveryRetryAlarmDoor;
  review: ProductReviewRecorder;
};

export function wire_situation_doors_for_running_consumer(input: {
  shop: string;
  person_file_object_for: (person_id: string) => PersonFileObjectStub;
  register_object: () => BusinessRegisterObjectStub;
  hearer_doors?: HearerDoorRegistry;
  delivery_retry_alarm?: DeliveryRetryAlarmDoor;
  review?: ProductReviewRecorder;
}): RunningConsumerSituationDoors {
  return {
    person_file: create_person_file_door_calling_a_durable_object({
      person_file_object_for: input.person_file_object_for,
    }),
    register: create_business_register_door_calling_a_durable_object({
      register_object: input.register_object,
    }),
    hearer_doors: input.hearer_doors ?? create_in_memory_hearer_door_registry(),
    delivery_retry_alarm:
      input.delivery_retry_alarm ?? create_in_memory_delivery_retry_alarm_door(),
    review:
      input.review ??
      create_product_review_recorder({
        stage: "local",
        level_b_recording: true,
      }),
  };
}
