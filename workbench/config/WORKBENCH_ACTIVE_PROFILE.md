# Active workbench profile (piece 2)

The bench reads **one** profile per process start. Profile files live under `workbench/config/profiles/` (PR4). They are **not** the consumer `workbench.toml`.

## Canonical switch

Set the environment variable **`WORKBENCH_ACTIVE_PROFILE`** to:

| Value | File on disk |
|-------|----------------|
| `laptop_quiet` | `profiles/profile_for_laptop_with_quiet_simulation.jsonc` |
| `full_simulation` | `profiles/profile_for_full_simulation_on_laptop_or_cloud.jsonc` |

If the variable is unset, the loader defaults to `laptop_quiet` (local convenience only).

## Gate

From the repository root:

```bash
npm run workbench-gate
```

The gate loads and validates **both** profile files (CFG3, CFG5, CFG6) regardless of `WORKBENCH_ACTIVE_PROFILE`.

To exercise the active-profile loader under a specific profile:

```bash
WORKBENCH_ACTIVE_PROFILE=full_simulation npm run workbench-gate
```

## Local laptop (`wrangler dev`)

When starting the workbench on the laptop:

```bash
WORKBENCH_ACTIVE_PROFILE=laptop_quiet npm run workbench-on-laptop
```

or:

```bash
WORKBENCH_ACTIVE_PROFILE=full_simulation npm run workbench-on-laptop
```

Changing profile requires restarting the process (CFG4).

## Optional duplicate (not canonical)

`workbench/config/which_profile_is_active.env` may copy the variable for local tools; **`WORKBENCH_ACTIVE_PROFILE` in the shell or Wrangler env** remains the source of truth.