export type DepthGateDecision =
  | { decision: "allowed"; redacted_payload?: Record<string, unknown> }
  | { decision: "dropped" };

export type DevLogProfileGateInput = {
  whether_all_moment_kinds_are_recorded: boolean;
  whether_scratch_watches_are_allowed: boolean;
};

const defaultProfile: DevLogProfileGateInput = {
  whether_all_moment_kinds_are_recorded: true,
  whether_scratch_watches_are_allowed: true,
};

let activeProfile: DevLogProfileGateInput = { ...defaultProfile };

export function set_dev_log_profile_for_gate_tests(
  profile: DevLogProfileGateInput,
): void {
  activeProfile = { ...profile };
}

export function reset_dev_log_profile_for_gate_tests(): void {
  activeProfile = { ...defaultProfile };
}

export function apply_dev_log_depth_and_stage_gate(
  moment_kind: string,
  payload: Record<string, unknown> | undefined,
  tier: "tier_1" | "tier_2",
): DepthGateDecision {
  if (!activeProfile.whether_all_moment_kinds_are_recorded) {
    return { decision: "dropped" };
  }
  if (tier === "tier_2" && !activeProfile.whether_scratch_watches_are_allowed) {
    return { decision: "dropped" };
  }
  if (!moment_kind.trim()) {
    return { decision: "dropped" };
  }
  const redacted = payload ? { ...payload } : {};
  return { decision: "allowed", redacted_payload: redacted };
}