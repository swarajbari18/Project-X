/**
 * The two sizes that keep a large dev log line from reaching the platform's limit of 2 MB for one
 * stored row, and a delivery from being larger than the service should be asked to read.
 */

/**
 * The most UTF-8 bytes of a line's payload text that one fragment holds (512 KiB). The payload
 * text is the JSON text of the payload; a line whose text is longer is cut into fragments.
 */
export const MOST_UTF8_BYTES_OF_PAYLOAD_TEXT_IN_ONE_FRAGMENT = 524_288;

/** The most UTF-8 bytes in the body of one delivery to the dev log service (2 MiB). */
export const MOST_UTF8_BYTES_IN_THE_BODY_OF_ONE_DELIVERY = 2_097_152;

/**
 * A line that was cut carries, in each fragment, a payload with this one key, whose value is that
 * fragment's piece of the payload text. A line that was not cut carries its own payload.
 */
export const KEY_OF_THE_PIECE_OF_PAYLOAD_TEXT_IN_A_FRAGMENT = "piece_of_the_payload_text_of_a_long_line";
