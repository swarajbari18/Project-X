import {
  KEY_OF_THE_PIECE_OF_PAYLOAD_TEXT_IN_A_FRAGMENT,
  MOST_UTF8_BYTES_OF_PAYLOAD_TEXT_IN_ONE_FRAGMENT,
} from "./sizes_one_dev_log_fragment_and_one_delivery_must_stay_within";
import type { DevLogLineRow } from "./types_for_dev_log_line_and_envelope";

const encoder = new TextEncoder();
// `ignoreBOM: true` keeps a byte order mark (U+FEFF) that starts a piece as a character of the text;
// by default the decoder would drop it, and a piece starting with one would come back three bytes short.
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/**
 * Cuts one line whose payload text is longer than one fragment holds into fragments, so that no
 * stored row reaches the platform's limit of 2 MB. A line that fits is returned as it is (the same
 * object). The text cut is the JSON text of the payload, cut on the byte count of its UTF-8
 * encoding and never inside a character: a cut that would fall inside a character is moved back
 * to where that character starts. Every fragment repeats the line's `logical_line_id`, call,
 * `called_by`, position, part, `where` and moment, and carries its own `fragment_index` and the
 * `fragment_count`. Each fragment's payload has one key, holding that fragment's piece of the
 * text, so the pieces joined in fragment order are the payload text again.
 */
export function cut_one_dev_log_line_into_fragments_that_each_fit(row: DevLogLineRow): DevLogLineRow[] {
  const text = JSON.stringify(row.payload);
  // A UTF-16 unit takes at most three bytes in UTF-8, so a text this short cannot need a cut.
  if (text.length * 3 <= MOST_UTF8_BYTES_OF_PAYLOAD_TEXT_IN_ONE_FRAGMENT) {
    return [row];
  }
  const bytes = encoder.encode(text);
  if (bytes.length <= MOST_UTF8_BYTES_OF_PAYLOAD_TEXT_IN_ONE_FRAGMENT) {
    return [row];
  }
  const pieces: string[] = [];
  let start = 0;
  while (start < bytes.length) {
    let end = Math.min(start + MOST_UTF8_BYTES_OF_PAYLOAD_TEXT_IN_ONE_FRAGMENT, bytes.length);
    if (end < bytes.length) {
      // A byte of the form 10xxxxxx continues a character: the cut would fall inside it.
      while (end > start && (bytes[end]! & 0xc0) === 0x80) {
        end -= 1;
      }
    }
    pieces.push(decoder.decode(bytes.subarray(start, end)));
    start = end;
  }
  return pieces.map((piece, index) => ({
    ...row,
    fragment_index: index,
    fragment_count: pieces.length,
    payload: { [KEY_OF_THE_PIECE_OF_PAYLOAD_TEXT_IN_A_FRAGMENT]: piece },
  }));
}
