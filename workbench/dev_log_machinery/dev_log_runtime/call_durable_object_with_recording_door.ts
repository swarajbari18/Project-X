import { build_recording_door_wire } from "./build_recording_door_wire";
import { RECORDING_DOOR_HEADER_NAME } from "./restore_recording_context_at_durable_object_door";

type DurableObjectStubLike = {
  fetch(request: Request): Promise<Response>;
};

/**
 * The only way the Worker calls the situation Durable Object. It removes any recording door
 * header that arrived from outside, then sets the header only from the recording that is active
 * here. With no active recording it sends no wire. Accepts a Request or a plain URL string.
 */
export async function call_durable_object_with_recording_door(
  stub: DurableObjectStubLike,
  request_or_url: Request | string,
): Promise<Response> {
  const request = typeof request_or_url === "string" ? new Request(request_or_url) : request_or_url;
  const headers = new Headers(request.headers);
  headers.delete(RECORDING_DOOR_HEADER_NAME);
  const wire = build_recording_door_wire();
  if (wire !== undefined) {
    try {
      headers.set(RECORDING_DOOR_HEADER_NAME, wire);
    } catch {
      // A wire that cannot travel in a header means this call is not linked into the recording;
      // the business call still goes through unchanged.
    }
  }
  return stub.fetch(new Request(request, { headers }));
}
