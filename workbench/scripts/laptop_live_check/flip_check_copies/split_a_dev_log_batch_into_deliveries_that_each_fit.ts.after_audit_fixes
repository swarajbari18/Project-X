import { MOST_UTF8_BYTES_IN_THE_BODY_OF_ONE_DELIVERY } from "./sizes_one_dev_log_fragment_and_one_delivery_must_stay_within";
import type { DevLogBatchEnvelope } from "./types_for_dev_log_line_and_envelope";

const encoder = new TextEncoder();

function utf8_bytes_of(text: string): number {
  return encoder.encode(text).length;
}

/**
 * Splits a batch into deliveries, in order, so that the body of each delivery (the JSON text of
 * its envelope, counted in UTF-8 bytes) is at most 2 MiB. Lines are taken in the order they are
 * held and are never reordered; a delivery is closed when the next line would not fit. Each
 * delivery is one envelope that repeats the batch's context and carries the next sequence number.
 * A line that does not fit even alone is sent alone and not refused (a fragment never needs that).
 */
export function split_a_dev_log_batch_into_deliveries_that_each_fit(envelope: DevLogBatchEnvelope): DevLogBatchEnvelope[] {
  if (envelope.lines.length === 0) {
    return [envelope];
  }
  // Measured with the highest sequence number any delivery of this batch can carry (one delivery
  // per line at most), so a delivery whose sequence number has one more digit still fits.
  const bytes_of_an_envelope_without_lines = utf8_bytes_of(
    JSON.stringify({
      ...envelope,
      batch_sequence_in_request: envelope.batch_sequence_in_request + envelope.lines.length - 1,
      lines: [],
    }),
  );
  const deliveries: DevLogBatchEnvelope["lines"][] = [];
  let current: DevLogBatchEnvelope["lines"] = [];
  let bytes_so_far = bytes_of_an_envelope_without_lines;
  for (const line of envelope.lines) {
    const bytes_of_the_line = utf8_bytes_of(JSON.stringify(line));
    const bytes_to_add = bytes_of_the_line + (current.length > 0 ? 1 : 0);
    if (current.length > 0 && bytes_so_far + bytes_to_add > MOST_UTF8_BYTES_IN_THE_BODY_OF_ONE_DELIVERY) {
      deliveries.push(current);
      current = [line];
      bytes_so_far = bytes_of_an_envelope_without_lines + bytes_of_the_line;
    } else {
      current.push(line);
      bytes_so_far += bytes_to_add;
    }
  }
  deliveries.push(current);
  return deliveries.map((lines, index) => ({
    ...envelope,
    lines,
    batch_sequence_in_request: envelope.batch_sequence_in_request + index,
  }));
}
