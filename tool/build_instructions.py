#!/usr/bin/env python3
"""Build generated instruction files from core/ and skills/.

Generated outputs:
  AGENTS.md
  agent_memory/MEMORY.md
  opencode.json
  .agents/skills/<id>/SKILL.md
  .cursor/skills/<id>/SKILL.md
  .claude/skills/<id>/SKILL.md

Usage:
  python3 tool/build_instructions.py            # write generated files
  python3 tool/build_instructions.py --check    # nonzero exit on drift
"""
from __future__ import annotations

import argparse
import re
import shutil
import sys
from pathlib import Path

try:
    import yaml
except Exception as exc:  # pragma: no cover
    print(f"build_instructions: PyYAML is required: {exc}", file=sys.stderr)
    raise

REPO_ROOT = Path(__file__).resolve().parent.parent

CORE_FILES = [
    "core/law.md",
    "core/collaboration.md",
    "core/workflow.md",
    "core/environments.md",
]

ROLES = [
    ("lead", "Owner-facing proxy; verifies raw evidence, no product code, no pushes."),
    ("orchestrator", "Optional disjoint-domain co-agent; durable equal partner, never a relay."),
    ("builder", "Implements a locked spec piece in scope; waits for module audits; reports evidence."),
    ("coder", "Code-only writer when tests and code are authored separately."),
    ("tester", "Writes tests from law before code; real broken versions; reports product gaps."),
    ("reviewer", "Cold read-only reviewer; law first, closed question, mechanism/visual audits."),
    ("auditor", "Read-only mechanism, claim/law, root-cause, partitioned extract, crawl-only audits."),
    ("reflection", "Fresh reply/handoff/plan reflection angles before Swaraj-facing messages."),
    ("memory-curator", "One owning file per rule, note provenance, generated index, instruction tools."),
]

SKILL_IDS = ["code", "create-implementation-pieces", "product-design-loop"]
SKILL_COPY_ROOTS = [".agents/skills", ".cursor/skills", ".claude/skills"]
LEGACY_SKILL_DIRS = [".claude/skills/build-piece-with-cursor-agents"]
REQUIRED_NOTE_FIELDS = ["name", "description", "type", "applies_to", "taught_by", "status"]


def parse_frontmatter(text: str) -> tuple[dict, str]:
    """Return (frontmatter dict, body). Empty dict if no frontmatter."""
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", text, re.S)
    if not m:
        return {}, text
    try:
        data = yaml.safe_load(m.group(1)) or {}
    except Exception:
        data = {}
    return data if isinstance(data, dict) else {}, m.group(2)


def read_note(path: Path) -> tuple[dict, str]:
    return parse_frontmatter(path.read_text(encoding="utf-8"))


def load_notes(root: Path) -> list[dict]:
    notes_dir = root / "agent_memory" / "notes"
    notes = []
    if not notes_dir.is_dir():
        return notes
    for path in sorted(notes_dir.glob("*.md")):
        data, body = read_note(path)
        notes.append({"path": path, "rel": path.relative_to(root).as_posix(), "meta": data, "body": body})
    return notes


def render_agents(root: Path) -> str:
    parts = [
        "<!-- GENERATED FILE — do not edit by hand. Source: core/. Run python3 tool/build_instructions.py -->",
        "# Project-X — generated universal instructions",
        "",
        "This file is built from `core/law.md`, `core/collaboration.md`, `core/workflow.md`, and `core/environments.md`. "
        "It is the universal core for harnesses that auto-read `AGENTS.md`. Role-specific contracts are in `core/roles/`; "
        "task required reads come from `python3 tool/load_context.py --role <role> --task <task> --harness <harness> --model <model>`. "
        "The generated note index is `agent_memory/MEMORY.md`; canonical skills are in `skills/`.",
        "",
    ]
    for rel in CORE_FILES:
        p = root / rel
        if not p.exists():
            raise FileNotFoundError(f"missing core file: {rel}")
        text = p.read_text(encoding="utf-8").strip()
        parts.append(f"<!-- BEGIN {rel} -->")
        parts.append(text)
        parts.append(f"<!-- END {rel} -->")
        parts.append("")
    parts.append("## Role map and bootstrap")
    parts.append("")
    parts.append("Every agent reads this generated core, then its role file and task manifest in full.")
    parts.append("")
    parts.append("| Role | File | Purpose |")
    parts.append("|---|---|---|")
    for role, purpose in ROLES:
        parts.append(f"| {role} | `core/roles/{role}.md` | {purpose} |")
    parts.append("")
    parts.append("Bootstrap:")
    parts.append("1. Read this `AGENTS.md` and `agent_memory/MEMORY.md` (the generated index).")
    parts.append("2. Run `python3 tool/load_context.py --role <role> --task <task> --harness <harness> --model <model> [--scope path]` and read the role file and every required read in full.")
    parts.append("3. Read a skill from `skills/<id>/SKILL.md` when the task names one; do not use stale copies.")
    parts.append("4. Use `knowledge_base/STRUCTURE.md` and `knowledge_base/implementation_specs/ROUTING.md` only for product knowledge and task law; they are not rule sources.")
    parts.append("5. Never hand-edit generated files. Edit `core/`, `skills/`, or `harness/adapters/`, update `core/rules.yaml`, then run build, lint, and self-test.")
    parts.append("")
    return "\n".join(parts)


def render_memory(root: Path) -> str:
    notes = load_notes(root)
    groups: dict[str, list[dict]] = {
        "Project decisions and facts": [],
        "Habits with no owning file": [],
        "Other notes": [],
    }
    for n in notes:
        typ = str(n["meta"].get("type", "")).lower()
        if typ == "project":
            groups["Project decisions and facts"].append(n)
        elif typ in {"feedback", "habit"}:
            groups["Habits with no owning file"].append(n)
        else:
            groups["Other notes"].append(n)
    lines = [
        "<!-- GENERATED FILE — do not edit by hand. Source: agent_memory/notes/*.md frontmatter. Run python3 tool/build_instructions.py -->",
        "# Agent memory index",
        "",
        "Generated from `agent_memory/notes/`. This index is for finding notes; the owning core files hold the rules. "
        "Never hand-edit this file. Running notes (`agent_memory/running_notes.md`) are working state and excluded from auto-load.",
        "",
    ]
    for heading, items in groups.items():
        if not items:
            continue
        lines.append(f"## {heading}")
        lines.append("")
        for n in sorted(items, key=lambda x: x["rel"]):
            meta = n["meta"]
            name = str(meta.get("name", n["path"].stem)).replace("\n", " ").strip()
            desc = str(meta.get("description", "")).replace("\n", " ").strip()
            applies = meta.get("applies_to", [])
            if isinstance(applies, list):
                applies_s = ", ".join(str(a) for a in applies)
            else:
                applies_s = str(applies)
            taught = str(meta.get("taught_by", "")).replace("\n", " ").strip()
            line = f"- [{name}]({n['rel']}) — {desc}"
            extra = []
            if applies_s:
                extra.append(f"applies to: {applies_s}")
            if taught:
                extra.append(f"taught by: {taught}")
            if extra:
                line += f" ({'; '.join(extra)})"
            lines.append(line)
        lines.append("")
    lines.append("## Other memory")
    lines.append("")
    lines.append("- `agent_memory/teachings/` — Swaraj's learning record and lessons; not agent instructions.")
    lines.append("- `agent_memory/improvement_log.md` — real mistake → root cause → rule change → recurrence check entries.")
    lines.append("- `agent_memory/running_notes.md` — current working state, excluded from auto-load.")
    lines.append("")
    return "\n".join(lines)


def skill_sources(root: Path) -> list[tuple[str, Path]]:
    out = []
    for skill_id in SKILL_IDS:
        p = root / "skills" / skill_id / "SKILL.md"
        if not p.exists():
            raise FileNotFoundError(f"missing canonical skill: skills/{skill_id}/SKILL.md")
        out.append((skill_id, p))
    return out


def expected_outputs(root: Path) -> dict[str, bytes]:
    outputs: dict[str, bytes] = {}
    outputs["AGENTS.md"] = render_agents(root).encode("utf-8")
    outputs["agent_memory/MEMORY.md"] = render_memory(root).encode("utf-8")
    adapter = root / "harness" / "adapters" / "opencode" / "opencode.json"
    if not adapter.exists():
        raise FileNotFoundError("missing harness/adapters/opencode/opencode.json")
    outputs["opencode.json"] = adapter.read_bytes()
    for skill_id, src in skill_sources(root):
        data = src.read_bytes()
        for copy_root in SKILL_COPY_ROOTS:
            outputs[f"{copy_root}/{skill_id}/SKILL.md"] = data
    return outputs


def legacy_generated_paths(root: Path) -> list[str]:
    present = []
    for rel in LEGACY_SKILL_DIRS:
        p = root / rel
        if p.exists():
            present.append(rel)
    return present


def check(root: Path) -> int:
    problems = []
    expected = expected_outputs(root)
    for rel, want in expected.items():
        p = root / rel
        if not p.exists():
            problems.append(f"missing generated file: {rel}")
        elif p.read_bytes() != want:
            problems.append(f"drift: {rel}")
    for rel in legacy_generated_paths(root):
        problems.append(f"obsolete generated/legacy path still present: {rel}")
    if problems:
        for msg in problems:
            print(f"build_instructions: {msg}", file=sys.stderr)
        print(
            "build_instructions: run python3 tool/build_instructions.py to regenerate, then review the diff.",
            file=sys.stderr,
        )
        return 1
    print(f"build_instructions: OK ({len(expected)} generated files match)")
    return 0


def build(root: Path) -> int:
    expected = expected_outputs(root)
    for rel in legacy_generated_paths(root):
        p = root / rel
        if p.is_dir():
            shutil.rmtree(p)
        else:
            p.unlink()
    for rel, data in expected.items():
        p = root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        if not p.exists() or p.read_bytes() != data:
            p.write_bytes(data)
    print(f"build_instructions: wrote {len(expected)} generated files")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build generated instruction files from core/ and skills/.")
    parser.add_argument("--check", action="store_true", help="verify generated files match; nonzero on drift")
    parser.add_argument("--root", default=str(REPO_ROOT), help=argparse.SUPPRESS)
    args = parser.parse_args(argv)
    root = Path(args.root).resolve()
    try:
        return check(root) if args.check else build(root)
    except Exception as exc:
        print(f"build_instructions: ERROR: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
