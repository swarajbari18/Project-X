/**
 * Bob-only in-memory record store (TS1 — no shared table with a business column).
 */

export type BobStoredRecordPayload = {
  record_id: string;
  payload_json: string;
};

let bobRecordsById = new Map<string, BobStoredRecordPayload>();

export function reset_bob_test_business_storage_for_gate(): void {
  bobRecordsById = new Map();
}

export function write_record_in_bob_storage(
  record_id: string,
  payload_json: string,
): void {
  bobRecordsById.set(record_id, { record_id, payload_json });
}

export function read_record_from_bob_storage(
  record_id: string,
): BobStoredRecordPayload | undefined {
  return bobRecordsById.get(record_id);
}

export function bob_storage_has_record_id(record_id: string): boolean {
  return bobRecordsById.has(record_id);
}