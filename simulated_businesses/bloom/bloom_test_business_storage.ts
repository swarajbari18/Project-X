/**
 * Bloom-only in-memory record store (TS1 — no shared table with a business column).
 */

export type BloomStoredRecordPayload = {
  record_id: string;
  payload_json: string;
};

let bloomRecordsById = new Map<string, BloomStoredRecordPayload>();

export function reset_bloom_test_business_storage_for_gate(): void {
  bloomRecordsById = new Map();
}

export function write_record_in_bloom_storage(
  record_id: string,
  payload_json: string,
): void {
  bloomRecordsById.set(record_id, { record_id, payload_json });
}

export function read_record_from_bloom_storage(
  record_id: string,
): BloomStoredRecordPayload | undefined {
  return bloomRecordsById.get(record_id);
}

export function bloom_storage_has_record_id(record_id: string): boolean {
  return bloomRecordsById.has(record_id);
}