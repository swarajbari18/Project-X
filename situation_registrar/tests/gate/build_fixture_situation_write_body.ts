import { CURRENT_SITUATION_WRITE_SHAPE_VERSION } from "../../shapes/write_shape_versions";

/**
 * Fixture write body for gate and stories.
 *
 * The old `causer_person_id` override is still accepted and turned into the
 * shape-3 fields (`belongs_to_person_id` + `caused_by.person_id`) so shared
 * story files that send it keep working until they change in piece 6.1’s
 * second phase.
 */
export function build_fixture_situation_write_body(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  const { causer_person_id, ...rest } = overrides;
  const person =
    typeof causer_person_id === "string" ? causer_person_id : "person-meera";
  return {
    shape_version: CURRENT_SITUATION_WRITE_SHAPE_VERSION,
    situation_id: "S-meera-1",
    built_on_version: 0,
    idempotency_key: "idem-meera-1",
    written_by: "conversation_manager",
    change_kind: "arrival_needs_work",
    belongs_to_person_id: person,
    caused_by: { kind: "person", person_id: person },
    numbers_first_recorded: [],
    why: "new_arrival",
    partners: {},
    payload: { arrival_reference: "arr-1" },
    ...rest,
  };
}
