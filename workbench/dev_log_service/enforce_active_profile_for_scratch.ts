export type ScratchProfileEnv = {
  WORKBENCH_ACTIVE_PROFILE?: string;
};

export function enforce_active_profile_for_scratch(
  tier: "tier_1" | "tier_2",
  env: ScratchProfileEnv,
): { ok: true } | { ok: false; status: 403 } {
  if (tier !== "tier_2") {
    return { ok: true };
  }
  const profile = env.WORKBENCH_ACTIVE_PROFILE ?? "laptop_quiet";
  if (profile === "full_simulation") {
    return { ok: false, status: 403 };
  }
  return { ok: true };
}