import { describe, it } from "vitest";
import { assert_simulation_controls_hidden_under_quiet_and_shown_under_full } from "./simulation_controls_hidden_on_quiet_shown_on_full_profile";

describe("simulation controls by workbench profile", () => {
  it("hides controls on quiet laptop profile and shows them on full simulation, including paint", () => {
    assert_simulation_controls_hidden_under_quiet_and_shown_under_full();
  });
});
