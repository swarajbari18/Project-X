/**
 * Piece 5 packaging: Spec-shaped in-isolate doubles for neighbours that are
 * not finished on the laptop yet (person-file / register / hearers / retry
 * alarm). Tip and situation store also use the in-memory store double until a
 * later piece lands Durable Object SQLite. Named as doubles — not production
 * neighbour claims.
 */

import { create_in_memory_business_register_door } from "../save_path_freshness/business_register_door";
import { create_in_memory_person_file_door } from "../save_path_freshness/person_file_door";
import { create_in_memory_situation_store_for_save } from "../situation_store/situation_store_for_save";
import { create_in_memory_delivery_retry_alarm_door } from "../notice_delivery/delivery_retry_alarm_door";
import { create_in_memory_hearer_door_registry } from "../notice_delivery/hearer_door";
import { create_product_review_recorder } from "../review_evidence/product_review_recorder";

export type WatchedConsumerSituationDoors = {
  /** In-memory tip + situation store double for the watched consumer. */
  situation_store_double: ReturnType<typeof create_in_memory_situation_store_for_save>;
  /** Person-file neighbour double (not a finished person-file Durable Object). */
  person_file_double: ReturnType<typeof create_in_memory_person_file_door>;
  /** Business-register neighbour double. */
  register_double: ReturnType<typeof create_in_memory_business_register_door>;
  /** Acting-hearer doubles (not live conversation-manager email / memory index). */
  hearer_doors_double: ReturnType<typeof create_in_memory_hearer_door_registry>;
  /** Delivery-retry alarm double (records arm/clear; not wait due-times). */
  delivery_retry_alarm_double: ReturnType<
    typeof create_in_memory_delivery_retry_alarm_door
  >;
  review: ReturnType<typeof create_product_review_recorder>;
};

export function wire_situation_doors_as_named_doubles_for_watched_consumer(): WatchedConsumerSituationDoors {
  return {
    situation_store_double: create_in_memory_situation_store_for_save(),
    person_file_double: create_in_memory_person_file_door(),
    register_double: create_in_memory_business_register_door(),
    hearer_doors_double: create_in_memory_hearer_door_registry(),
    delivery_retry_alarm_double: create_in_memory_delivery_retry_alarm_door(),
    review: create_product_review_recorder({
      stage: "local",
      level_b_recording: true,
    }),
  };
}
