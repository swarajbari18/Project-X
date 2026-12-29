import { CURRENT_SITUATION_WRITE_SHAPE_VERSION } from "../../shapes/write_shape_versions";

export function build_fixture_situation_write_body(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    shape_version: CURRENT_SITUATION_WRITE_SHAPE_VERSION,
    situation_id: "S-meera-1",
    built_on_version: 0,
    idempotency_key: "idem-meera-1",
    written_by: "conversation_manager",
    change_kind: "arrival_needs_work",
    causer_person_id: "person-meera",
    numbers_first_recorded: [],
    why: "new_arrival",
    partners: {},
    payload: { arrival_reference: "arr-1" },
    ...overrides,
  };
}
