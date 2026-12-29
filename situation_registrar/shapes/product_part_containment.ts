/**
 * Product containment map for Tend parts this Spec names.
 * Conversation manager holds intake, its arrival and update loops, and
 * communication. The situation worker is a separate part outside it.
 * Communication does not contain the conversation manager.
 */

export const CONVERSATION_MANAGER_HELD_PARTS = [
  "intake",
  "arrival_and_update_loops",
  "communication_layer",
] as const;

export const SITUATION_WORKER_IS_OUTSIDE_CONVERSATION_MANAGER = true;

export const COMMUNICATION_DOES_NOT_CONTAIN_CONVERSATION_MANAGER = true;
