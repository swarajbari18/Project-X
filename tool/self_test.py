#!/usr/bin/env python3
"""Self-test the instruction system: generated files, adapters, skills, loader, lint.

Runs static checks plus real probes:
  - build_instructions.py --check
  - lint_rules.py on the real tree
  - load_context.py for lead, workbench-piece, reviewer
  - failure-detection tests on a temporary copy: duplicate rule, missing owner,
    duplicated note phrase, generated drift
  - optional safe OpenCode config parse (opencode debug config --standalone)

Usage:
  python3 tool/self_test.py [--root DIR] [--no-opencode]
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

TOOL_DIR = Path(__file__).resolve().parent
REPO_ROOT = TOOL_DIR.parent
if str(TOOL_DIR) not in sys.path:
    sys.path.insert(0, str(TOOL_DIR))
import build_instructions as bi  # noqa: E402
import load_context as lc  # noqa: E402

try:
    import yaml
except Exception as exc:  # pragma: no cover
    print(f"self_test: PyYAML is required: {exc}", file=sys.stderr)
    raise SystemExit(2)

FAILS: list[str] = []
PASSES: list[str] = []


def check(cond: bool, msg: str) -> None:
    if cond:
        PASSES.append(msg)
    else:
        FAILS.append(msg)
        print(f"self_test: FAIL: {msg}", file=sys.stderr)


def run(cmd: list[str], root: Path, timeout: int = 60, env: dict | None = None) -> subprocess.CompletedProcess:
    e = dict(os.environ)
    if env:
        e.update(env)
    return subprocess.run(cmd, cwd=str(root), capture_output=True, text=True, timeout=timeout, env=e)


def make_temp_copy(root: Path) -> Path:
    base = Path("/tmp/opencode")
    base.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix="instruction_selftest_", dir=str(base)))
    for name in ["core", "skills", "harness", "tool", "agent_memory", ".agents", ".cursor", ".claude", ".opencode"]:
        if (root / name).exists():
            shutil.copytree(root / name, tmp / name)
    for name in ["AGENTS.md", "opencode.json"]:
        if (root / name).exists():
            shutil.copy2(root / name, tmp / name)
    # Symlink large product knowledge only for reference-existence checks.
    if (root / "knowledge_base").exists():
        os.symlink(root / "knowledge_base", tmp / "knowledge_base")
    return tmp


def test_static(root: Path) -> None:
    # Adapter/config files exist and are non-empty.
    adapter_files = [
        "harness/README.md",
        "harness/adapters/opencode/opencode.json",
        "harness/adapters/opencode/README.md",
        "harness/adapters/claude/README.md",
        "harness/adapters/claude/settings.template.json",
        "harness/adapters/claude/CLAUDE.md",
        "harness/adapters/cursor/README.md",
        "harness/adapters/grok/README.md",
        "harness/adapters/codex/README.md",
    ]
    for rel in adapter_files:
        p = root / rel
        check(p.is_file() and p.stat().st_size > 0, f"adapter file exists non-empty: {rel}")

    # opencode config valid JSON and sources canonical skills.
    try:
        oc = json.loads((root / "opencode.json").read_text(encoding="utf-8"))
        check("skills" in oc and "skills" in oc["skills"], "opencode.json registers canonical skills path")
        check("agent_memory/MEMORY.md" in oc.get("instructions", []), "opencode.json loads generated MEMORY index")
        check("code" in oc.get("commands", {}), "opencode.json defines code command")
    except Exception as exc:
        check(False, f"opencode.json parses and wires skills/commands: {exc}")

    # hidden hook gone from repo/local settings and global forced model removed.
    codex = root / ".codex" / "hooks.json"
    check(not codex.exists() or "Rules from Swaraj" not in codex.read_text(encoding="utf-8", errors="ignore"),
          "no hidden rule hook in .codex/hooks.json")
    local = root / ".claude" / "settings.local.json"
    if local.exists():
        text = local.read_text(encoding="utf-8", errors="ignore")
        check("Rules from Swaraj" not in text and "UserPromptSubmit" not in text,
              "no hidden rule hook in .claude/settings.local.json")
    home_settings = Path.home() / ".claude" / "settings.json"
    if home_settings.exists():
        try:
            hs = yaml.safe_load(home_settings.read_text(encoding="utf-8")) or {}
            env = hs.get("env", {}) if isinstance(hs, dict) else {}
            check(not (isinstance(env, dict) and (env.get("CLAUDE_CODE_SUBAGENT_MODEL_FORCE") or env.get("CLAUDE_CODE_SUBAGENT_MODEL"))),
                  "~/.claude/settings.json no longer forces subagent model")
        except Exception:
            pass

    # roles present and non-empty with required headings.
    for role in lc.ROLE_FILES:
        p = root / lc.ROLE_FILES[role]
        check(p.is_file() and p.stat().st_size > 100, f"role file exists: {lc.ROLE_FILES[role]}")
        text = p.read_text(encoding="utf-8") if p.is_file() else ""
        check("## Mission" in text and "## Self-check" in text, f"role file has Mission and Self-check: {role}")
        check(role in {r for r, _ in bi.ROLES}, f"role listed in generated AGENTS role map: {role}")

    # canonical skills and generated copies
    for skill_id in bi.SKILL_IDS:
        canonical = root / "skills" / skill_id / "SKILL.md"
        check(canonical.is_file() and canonical.stat().st_size > 100, f"canonical skill exists: skills/{skill_id}/SKILL.md")
        if canonical.exists():
            text = canonical.read_text(encoding="utf-8")
            check(text.startswith("---\n") and f"name: {skill_id}" in text and "description:" in text,
                  f"skill frontmatter has name and description: {skill_id}")
        for copy_root in bi.SKILL_COPY_ROOTS:
            copy = root / copy_root / skill_id / "SKILL.md"
            check(copy.is_file() and canonical.is_file() and copy.read_bytes() == canonical.read_bytes(),
                  f"generated skill copy matches canonical: {copy_root}/{skill_id}/SKILL.md")
    check(not (root / "knowledge_base" / "skills").exists(), "no legacy knowledge_base/skills folder")
    check(not (root / ".claude" / "skills" / "build-piece-with-cursor-agents").exists(),
          "retired Cursor build-piece skill removed")
    for legacy in ["conversation with swaraj.md", "consultation_prompt_template.md", "implementation_prompt_template.md",
                   "handoff_writing_instructions.md", "file_writing_instruction.md",
                   "environments_simulation_and_whiteboard.md", "stage2_phase_e_subagent_handoff_template.md",
                   "stage2_spec_handoff_prompt_template.md", "knowledge_base/software_factory_with_coding_agents.md"]:
        check(not (root / legacy).exists(), f"removed old instruction path: {legacy}")

    # generated files present and non-empty.
    for rel in ["AGENTS.md", "agent_memory/MEMORY.md", "opencode.json"]:
        p = root / rel
        check(p.is_file() and p.stat().st_size > 100, f"generated file non-empty: {rel}")
    agents_text = (root / "AGENTS.md").read_text(encoding="utf-8") if (root / "AGENTS.md").exists() else ""
    check("never try to move fast" in agents_text.lower(), "generated AGENTS.md includes universal law")
    check("core/roles/lead.md" in agents_text, "generated AGENTS.md includes role map")
    mem_text = (root / "agent_memory" / "MEMORY.md").read_text(encoding="utf-8") if (root / "agent_memory" / "MEMORY.md").exists() else ""
    notes = bi.load_notes(root)
    check(len(notes) >= 15, f"notes exist: {len(notes)}")
    for n in notes:
        check(mem_text.count(n["rel"]) == 1, f"note indexed exactly once: {n['rel']}")
    check("project_experimentation_programme.md" in mem_text, "generated MEMORY includes experimentation note")
    check("project_builder_behaviour_observations.md" in mem_text, "generated MEMORY includes builder observations note")

    # design verification no placeholder
    imp = root / "agent_memory" / "improvement_log.md"
    check(imp.is_file() and "2026-12-29" in imp.read_text(encoding="utf-8"), "improvement log has real entries")
    rn = root / "agent_memory" / "running_notes.md"
    check(rn.is_file() and rn.stat().st_size > 1000, "running notes preserved at agent_memory/running_notes.md")
    check(not (root / "agent_memory" / "running_notes_workbench_and_registrar_build.md").exists(),
          "old running notes path removed")


def test_loader(root: Path) -> None:
    samples = [
        ("lead", "lead-general"),
        ("builder", "workbench-piece"),
        ("reviewer", "review"),
        ("memory-curator", "memory-update"),
        ("auditor", "stage2-phase-e"),
    ]
    base = Path("/tmp/opencode")
    base.mkdir(parents=True, exist_ok=True)
    for role, task in samples:
        try:
            r = run([sys.executable, "tool/load_context.py", "--role", role, "--task", task,
                     "--harness", "opencode", "--model", "test-model", "--date", "2026-12-29"], root)
            ok = r.returncode == 0
            data = json.loads(r.stdout) if ok else {}
            check(ok and data.get("role") == role and data.get("task") == task,
                  f"load_context valid JSON for {role}/{task}")
            if ok:
                check(len(data.get("instruction_version", "")) == 64, f"instruction hash present for {role}")
                check(all((root / p).is_file() for p in data.get("required_reads", [])),
                      f"all required reads exist for {role}/{task}")
                check("allowed_write_scope" in data and "forbidden_scope" in data,
                      f"scope fields present for {role}/{task}")
                check(data.get("model") == "test-model" and data.get("harness") == "opencode" and data.get("date") == "2026-12-29",
                      f"model/harness/date fields present for {role}/{task}")
        except Exception as exc:
            check(False, f"load_context {role}/{task}: {exc}")
    # Write mode produces valid JSON file.
    out = base / "self_test_session_context.json"
    if out.exists():
        out.unlink()
    r = run([sys.executable, "tool/load_context.py", "--role", "lead", "--task", "lead-general",
             "--harness", "opencode", "--model", "test-model", "--out", str(out)], root)
    check(r.returncode == 0 and out.is_file(), "load_context --out writes SESSION_CONTEXT.json")
    if out.is_file():
        try:
            json.loads(out.read_text(encoding="utf-8"))
            check(True, "written SESSION_CONTEXT.json is valid JSON")
        except Exception as exc:
            check(False, f"written SESSION_CONTEXT.json parses: {exc}")
        out.unlink()


def test_failure_detection(root: Path) -> None:
    tmp = make_temp_copy(root)
    try:
        # 1. Build --check must pass on clean copy and fail on drift.
        r = run([sys.executable, "tool/build_instructions.py", "--root", str(tmp), "--check"], tmp)
        check(r.returncode == 0, "temp copy build --check passes before mutation")
        agents = tmp / "AGENTS.md"
        agents.write_text(agents.read_text(encoding="utf-8") + "\nDRIFT\n", encoding="utf-8")
        r = run([sys.executable, "tool/build_instructions.py", "--root", str(tmp), "--check"], tmp)
        check(r.returncode != 0, "build --check detects generated drift")
        shutil.copy2(root / "AGENTS.md", agents)

        # 2. Lint duplicate rule detection.
        rules_path = tmp / "core" / "rules.yaml"
        original_rules = rules_path.read_text(encoding="utf-8")
        data = yaml.safe_load(original_rules)
        dup = dict(data["rules"][0])
        data["rules"].append(dup)
        rules_path.write_text(yaml.safe_dump(data, sort_keys=False), encoding="utf-8")
        r = run([sys.executable, "tool/lint_rules.py", "--root", str(tmp)], tmp)
        check(r.returncode != 0 and "duplicate rule id" in r.stderr, "lint catches duplicate rule id")
        rules_path.write_text(original_rules, encoding="utf-8")

        # 3. Lint missing owner detection.
        data = yaml.safe_load(original_rules)
        data["rules"][0]["owner"] = "core/does_not_exist.md"
        rules_path.write_text(yaml.safe_dump(data, sort_keys=False), encoding="utf-8")
        r = run([sys.executable, "tool/lint_rules.py", "--root", str(tmp)], tmp)
        check(r.returncode != 0 and "owner file missing" in r.stderr, "lint catches missing rule owner")
        rules_path.write_text(original_rules, encoding="utf-8")

        # 4. Lint note duplicating owning rule and unindexed note.
        note = tmp / "agent_memory" / "notes" / "self_test_duplicate.md"
        note.write_text("---\nname: self-test-duplicate\ndescription: test\ntype: feedback\n"
                        "applies_to: [all]\ntaught_by: test\nstatus: active\n---\n\n"
                        "Never try to move fast.\n", encoding="utf-8")
        r = run([sys.executable, "tool/lint_rules.py", "--root", str(tmp)], tmp)
        check(r.returncode != 0 and ("restates an owning file rule" in r.stderr or "appears" in r.stderr),
              "lint catches note duplicating owning rule / unindexed note")
        note.unlink()

        # 5. Lint stale reference detection.
        target = tmp / "core" / "roles" / "lead.md"
        orig = target.read_text(encoding="utf-8")
        target.write_text(orig + "\nSee `conversation with swaraj.md`.\n", encoding="utf-8")
        r = run([sys.executable, "tool/lint_rules.py", "--root", str(tmp)], tmp)
        check(r.returncode != 0 and "stale reference" in r.stderr, "lint catches stale instruction reference")
        target.write_text(orig, encoding="utf-8")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def test_opencode(root: Path) -> None:
    if not shutil.which("opencode"):
        PASSES.append("opencode probe skipped (binary not found)")
        return
    try:
        r = run(["opencode", "debug", "config", "--standalone"], root, timeout=45)
        check(r.returncode == 0 and "opencode.json" in r.stdout,
              "opencode debug config --standalone parses repository config")
    except Exception as exc:
        check(False, f"opencode config parse probe: {exc}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Self-test the instruction system.")
    parser.add_argument("--root", default=str(REPO_ROOT))
    parser.add_argument("--no-opencode", action="store_true")
    args = parser.parse_args(argv)
    root = Path(args.root).resolve()

    # build --check and lint
    r = run([sys.executable, "tool/build_instructions.py", "--check"], root)
    check(r.returncode == 0, f"build_instructions --check passes: {r.stderr.strip() or r.stdout.strip()}")
    r = run([sys.executable, "tool/lint_rules.py"], root)
    check(r.returncode == 0, f"lint_rules passes: {r.stderr.strip()[-500:] if r.returncode else r.stdout.strip()}")

    test_static(root)
    test_loader(root)
    test_failure_detection(root)
    if not args.no_opencode:
        test_opencode(root)

    print(f"self_test: {len(PASSES)} checks passed, {len(FAILS)} failed")
    if FAILS:
        for f in FAILS:
            print(f"self_test: FAIL: {f}", file=sys.stderr)
        return 1
    print("self_test: OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
