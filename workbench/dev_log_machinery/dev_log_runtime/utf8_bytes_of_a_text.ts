/**
 * The one measure of a text's size in bytes, shared by the sender and the log service: a text's
 * length in UTF-8 bytes.
 *
 * DL15 counts and cuts a value's text in UTF-8 bytes, never inside a character, and WR11's
 * memory cap counts the bytes the log service holds. `String.length` and
 * `JSON.stringify(...).length` are not this: they count UTF-16 code units, one per `é` and two
 * per emoji, so non-ASCII text would be under-counted on one side and not the other.
 */
const utf8_encoder = new TextEncoder();

export function utf8_bytes_of_text(text: string): number {
  return utf8_encoder.encode(text).length;
}

/** The UTF-8 bytes of one thing as its JSON text: how a line, a value piece or a record part travels. */
export function utf8_bytes_of_json(value: unknown): number {
  return utf8_bytes_of_text(JSON.stringify(value));
}
