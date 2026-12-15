# Simulation deploy target (one environment)

This repository deploys the workbench to **one** Cloudflare target: the **simulation**.

## What it is

- **Name in product words:** the simulation — made-up data only, movable named clocks, full whiteboard profile.
- **Not beta.** **Not production.** Those environments are out of plan 1 and must never share this target’s Workers, Durable Object namespaces, databases, or API tokens.

## How to deploy (commands)

From the repository root, after Wrangler is logged into the Cloudflare account used only for simulation:

```bash
npm run workbench-deploy-simulation -w @project-x/workbench
```

That script deploys:

1. `workbench/dev_log_service/` as the simulation dev log service Worker (sole owner of the run-store Durable Object class and its sqlite migration)  
2. `workbench/workbench_program/` as the simulation workbench program Worker (whiteboard + facade; `RUN_STORE` binds to the log service’s run-store class via `script_name` so append and poll share one store; the program does not keep a local run-store class — historical local ownership is deleted in a later migration)

Use the Wrangler configs under this folder (`wrangler.simulation.*.toml`) so resource names stay simulation-prefixed and never collide with a future beta or production name.

## Addresses after deploy

Set for gate rows tagged `requires_simulation`:

```bash
export WORKBENCH_SIMULATION_BASE_URL="https://<simulation-workbench-program-host>"
npm run workbench-gate
```

When `WORKBENCH_SIMULATION_BASE_URL` is unset, those simulation-only rows skip and the laptop gate still runs.

## Secrets

No Cloudflare API token, account id, or other secret belongs in this public repository. Configure secrets with Wrangler / the Cloudflare dashboard for the simulation account only.

## Load

Load is not measured on this deploy (SD5).
