# Codex adapter

- The old tracked `.codex/hooks.json` duplicated the hidden "Rules from Swaraj" UserPromptSubmit hook and was never proven to run. It is removed; its rule text lives in `core/law.md` and `core/collaboration.md`.
- If Codex is used, ensure it reads the root generated `AGENTS.md`; pass the task manifest from `python3 tool/load_context.py --role <role> --task <task> --harness codex --model <model>` and the required reads by path.
- Read skills from canonical `skills/*/SKILL.md`. Never add a local hidden hook containing rules; edit the owning core file and regenerate.
