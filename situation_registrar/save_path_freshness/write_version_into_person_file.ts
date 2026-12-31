import type { PersonFileDoor, PersonFileWriteResult } from "./person_file_door";

export type WriteVersionIntoPersonFileInput = {
  person_id: string;
  situation_id: string;
  version_number: number;
  person_file: PersonFileDoor;
};

/**
 * Put this version into one person’s file so their next question or a
 * told-before-send check can see it.
 * Used on the save path for the causer, and on the send path for told-before-send.
 * Does not append situation versions; does not open register tables.
 * Does not write every watcher of the situation on the save path.
 */
export function write_version_into_person_file(
  input: WriteVersionIntoPersonFileInput,
): PersonFileWriteResult {
  return input.person_file.write_taken_in_situation_version({
    person_id: input.person_id,
    situation_id: input.situation_id,
    version_number: input.version_number,
  });
}
