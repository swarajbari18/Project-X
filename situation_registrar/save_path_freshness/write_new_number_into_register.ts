import type { NumberFirstRecorded } from "../shapes/situation_write_request";
import type {
  BusinessRegisterDoor,
  BusinessRegisterWriteResult,
} from "./business_register_door";

export type WriteNewNumberIntoRegisterInput = {
  situation_id: string;
  numbers_first_recorded: NumberFirstRecorded[];
  register: BusinessRegisterDoor;
};

export type WriteNewNumberIntoRegisterResult =
  | { ok: true }
  | { ok: false; reason: "register_write_failed"; failed_number: string };

/**
 * List this situation under each order or incident number this version first
 * records for it, before this save counts as done.
 * Create the number’s bucket if needed; if the number already lists other
 * situations, append this situation. If this situation is already listed,
 * do not block. “Do not block” never means skip appending when this version
 * first records the number for this situation and it is not yet listed.
 * Does not own full register module APIs; does not update business index;
 * does not merge situations or person ids.
 */
export async function write_new_number_into_register(
  input: WriteNewNumberIntoRegisterInput,
): Promise<WriteNewNumberIntoRegisterResult> {
  for (const entry of input.numbers_first_recorded) {
    const result: BusinessRegisterWriteResult =
      await input.register.list_this_situation_under_number({
        number_kind: entry.number_kind,
        number: entry.number,
        situation_id: input.situation_id,
        source: entry.source,
      });
    if (!result.ok) {
      return {
        ok: false,
        reason: "register_write_failed",
        failed_number: entry.number,
      };
    }
  }
  return { ok: true };
}
