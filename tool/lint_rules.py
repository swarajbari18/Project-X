#!/usr/bin/env python3
"""Lint the instruction system.

Checks:
  - core/rules.yaml schema, ownership, anchors, provenance, duplicate rules
  - all normative core/role/skill/adapter files have an owning rule
  - duplicate long paragraphs across core/roles/skills
  - notes frontmatter, provenance, duplicate-rule heuristic/table, legacy root files
  - generated MEMORY.md includes every note exactly once and matches the generator
  - generated files / skill copies / opencode config match build_instructions
  - stale references to removed instruction paths and broken local references
  - dirty instruction files (warning by default, failure with --strict)

Usage:
  python3 tool/lint_rules.py [--root DIR] [--strict]
"""
from __future__ import annotations

import argparse
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

TOOL_DIR = Path(__file__).resolve().parent
if str(TOOL_DIR) not in sys.path:
    sys.path.insert(0, str(TOOL_DIR))
import build_instructions as bi  # noqa: E402

try:
    import yaml
except Exception as exc:  # pragma: no cover
    print(f"lint_rules: PyYAML is required: {exc}", file=sys.stderr)
    raise SystemExit(2)

VALID_ROLES = {r for r, _ in bi.ROLES}
VALID_HARNESSES = {"all", "opencode", "claude", "cursor", "grok", "codex"}
VALID_RULE_STATUS = {"active"}
VALID_NOTE_TYPES = {"project", "feedback", "habit", "reference"}

STALE_PATTERNS = [
    r"conversation with swaraj\.md",
    r"knowledge_base/software_factory_with_coding_agents\.md",
    r"agent_memory/feedback_",
    r"agent_memory/project_[a-z0-9_]+\.md",
    r"agent_memory/work-env-",
    r"consultation_prompt_template\.md",
    r"implementation_prompt_template\.md",
    r"handoff_writing_instructions\.md",
    r"file_writing_instruction\.md",
    r"environments_simulation_and_whiteboard\.md",
    r"stage2_phase_e_subagent_handoff_template\.md",
    r"stage2_spec_handoff_prompt_template\.md",
    r"knowledge_base/skills/",
    r"running_notes_workbench_and_registrar_build\.md",
    r"todo_notes_to_remove_after_piece_10\.md",
    r"feedback_orchestrator_asks_never_reads",
    r"project_subagent_effort_check",
]
HISTORICAL_ALLOW = re.compile(r"\b(removed|archived|historical|old|previously|superseded|no longer|retired|legacy)\b", re.I)

NOTE_DUPLICATE_PHRASES = {
    "never try to move fast": "core/law.md (Principle and product frame: Never try to move fast)",
    "the conversation holds the spec": "core/collaboration.md (The conversation holds the spec)",
    "one spec and many implementation pieces": "core/workflow.md (Stages: one rolling spec)",
    "cursor agents started by an orchestrator use `--model auto`": "harness/adapters/cursor/README.md (Cursor adapter)",
    "userpromptsubmit": "core/law.md (No hidden rules)",
    "feedback note is only for what no file covers": "core/roles/memory-curator.md (Correction routing)",
    "never use or install playwright": "core/law.md (Git, tools, and safety: No Playwright)",
}

NORMATIVE_GLOBS = [
    "core/law.md",
    "core/collaboration.md",
    "core/workflow.md",
    "core/environments.md",
    "core/roles/*.md",
    "skills/*/SKILL.md",
    "harness/adapters/*/README.md",
]
ALLOWED_MEMORY_ROOT = {"MEMORY.md", "notes", "teachings", "running_notes.md", "improvement_log.md"}


def norm_text(s: str) -> str:
    s = s.lower()
    s = re.sub(r"[`*_>#\[\]()]", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def iter_files(root: Path, patterns: list[str]) -> list[Path]:
    out = []
    for pat in patterns:
        out.extend(sorted(root.glob(pat)))
    return out


def active_reference_files(root: Path) -> list[Path]:
    files = []
    for pat in [
        "core/*.md", "core/roles/*.md", "core/templates/*.md",
        "skills/*/SKILL.md", "harness/README.md", "harness/adapters/*/*",
        "AGENTS.md", "opencode.json", "agent_memory/MEMORY.md",
        "knowledge_base/STRUCTURE.md", "knowledge_base/implementation_specs/ROUTING.md",
        "knowledge_base/implementation_specs/README.md",
    ]:
        files.extend(sorted(root.glob(pat)))
    return [p for p in files if p.is_file() and p.name != "settings.template.json"]


def check_rules(root: Path, errors: list[str]) -> list[dict]:
    path = root / "core" / "rules.yaml"
    if not path.exists():
        errors.append("missing core/rules.yaml")
        return []
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    except Exception as exc:
        errors.append(f"core/rules.yaml invalid YAML: {exc}")
        return []
    rules = data.get("rules") if isinstance(data, dict) else None
    if not isinstance(rules, list) or not rules:
        errors.append("core/rules.yaml must contain a non-empty top-level 'rules' list")
        return []
    seen_ids = set()
    seen_summaries = defaultdict(list)
    owners = set()
    required = ["id", "summary", "owner", "anchor", "roles", "harnesses", "taught_by", "status"]
    for idx, rule in enumerate(rules):
        if not isinstance(rule, dict):
            errors.append(f"rules[{idx}] is not a mapping")
            continue
        rid = str(rule.get("id", f"#{idx}"))
        for field in required:
            if field not in rule or rule[field] in (None, "", []):
                errors.append(f"rule {rid}: missing required field '{field}'")
        if rid in seen_ids:
            errors.append(f"duplicate rule id: {rid}")
        seen_ids.add(rid)
        summary = norm_text(str(rule.get("summary", "")))
        if summary:
            seen_summaries[summary].append(rid)
        roles = rule.get("roles", [])
        if not isinstance(roles, list) or not roles:
            errors.append(f"rule {rid}: roles must be a non-empty list")
        else:
            for r in roles:
                if r not in VALID_ROLES:
                    errors.append(f"rule {rid}: unknown role '{r}'")
        harnesses = rule.get("harnesses", [])
        if not isinstance(harnesses, list) or not harnesses:
            errors.append(f"rule {rid}: harnesses must be a non-empty list")
        else:
            for h in harnesses:
                if h not in VALID_HARNESSES:
                    errors.append(f"rule {rid}: unknown harness '{h}'")
        status = rule.get("status")
        if status not in VALID_RULE_STATUS:
            errors.append(f"rule {rid}: status '{status}' is not active (stale rule?)")
        owner = str(rule.get("owner", ""))
        owner_path = root / owner
        if not owner or not owner_path.is_file():
            errors.append(f"rule {rid}: owner file missing: {owner}")
        else:
            owners.add(owner)
            anchor = str(rule.get("anchor", ""))
            text = owner_path.read_text(encoding="utf-8")
            if anchor and anchor not in text:
                errors.append(f"rule {rid}: anchor '{anchor}' not found in {owner}")
        taught = str(rule.get("taught_by", "")).strip()
        if len(taught) < 3:
            errors.append(f"rule {rid}: taught_by provenance is missing or too short")
        if "todo" in taught.lower() or "unknown" == taught.lower():
            errors.append(f"rule {rid}: taught_by looks like a placeholder: {taught}")
    for summary, ids in seen_summaries.items():
        if len(ids) > 1:
            errors.append(f"duplicate canonical rule summary in rules {ids}: {summary[:90]}")
    # Every normative file needs an owning rule.
    for f in sorted(iter_files(root, NORMATIVE_GLOBS)):
        rel = f.relative_to(root).as_posix()
        if rel not in owners:
            errors.append(f"unowned normative file (no rules.yaml owner): {rel}")
    return rules


def check_duplicate_paragraphs(root: Path, errors: list[str]) -> None:
    paragraphs = defaultdict(list)
    for f in sorted(iter_files(root, ["core/law.md", "core/collaboration.md", "core/workflow.md", "core/environments.md", "core/roles/*.md", "skills/*/SKILL.md"])):
        rel = f.relative_to(root).as_posix()
        text = f.read_text(encoding="utf-8")
        # Drop code fences and generated/prompt skeleton blocks are not in these files.
        in_code = False
        buf = []
        blocks = []
        for line in text.splitlines():
            if line.strip().startswith("```"):
                in_code = not in_code
                continue
            if in_code:
                continue
            if not line.strip():
                if buf:
                    blocks.append("\n".join(buf)); buf = []
            else:
                buf.append(line)
        if buf:
            blocks.append("\n".join(buf))
        for block in blocks:
            if block.lstrip().startswith("#"):
                # Include heading text only if with body; skip pure headings.
                if len(block.splitlines()) == 1:
                    continue
            n = norm_text(block)
            if len(n) >= 140:
                paragraphs[n].append(rel)
    for n, files in paragraphs.items():
        if len(files) > 1:
            errors.append(f"duplicate paragraph in {sorted(set(files))}: {n[:120]}...")


def check_notes(root: Path, errors: list[str], warnings: list[str]) -> None:
    mem_dir = root / "agent_memory"
    if not mem_dir.is_dir():
        errors.append("missing agent_memory/")
        return
    for entry in sorted(mem_dir.iterdir()):
        if entry.name not in ALLOWED_MEMORY_ROOT:
            errors.append(f"legacy/unexpected entry in agent_memory/: {entry.name}")
    notes_dir = mem_dir / "notes"
    notes = bi.load_notes(root)
    note_rels = {n["rel"] for n in notes}
    if not notes:
        errors.append("no notes found in agent_memory/notes/")
    seen_names = set()
    for n in notes:
        meta = n["meta"]
        rel = n["rel"]
        if not meta:
            errors.append(f"note missing frontmatter: {rel}")
            continue
        for field in bi.REQUIRED_NOTE_FIELDS:
            if field not in meta or meta[field] in (None, "", []):
                errors.append(f"note {rel}: missing frontmatter field '{field}'")
        typ = str(meta.get("type", ""))
        if typ not in VALID_NOTE_TYPES:
            errors.append(f"note {rel}: invalid type '{typ}'")
        if str(meta.get("status", "")) != "active":
            errors.append(f"note {rel}: status must be active")
        applies = meta.get("applies_to")
        if not isinstance(applies, list) or not applies:
            errors.append(f"note {rel}: applies_to must be a non-empty list")
        else:
            for a in applies:
                if a != "all" and a not in VALID_ROLES:
                    errors.append(f"note {rel}: applies_to has unknown role '{a}'")
        taught = str(meta.get("taught_by", "")).strip()
        if len(taught) < 3:
            errors.append(f"note {rel}: taught_by provenance missing")
        name = str(meta.get("name", ""))
        if name in seen_names:
            errors.append(f"note {rel}: duplicate note name '{name}'")
        seen_names.add(name)
        body_norm = norm_text(n["body"] + " " + str(meta.get("description", "")))
        for phrase, owner in NOTE_DUPLICATE_PHRASES.items():
            if phrase in body_norm:
                errors.append(f"note {rel} restates an owning file rule ({owner}): phrase '{phrase}'")
        # Generic duplicate check against rule summaries (long exact phrase).
        rules_path = root / "core" / "rules.yaml"
        if rules_path.exists():
            try:
                rules = (yaml.safe_load(rules_path.read_text(encoding="utf-8")) or {}).get("rules", [])
            except Exception:
                rules = []
            for rule in rules:
                s = norm_text(str(rule.get("summary", "")))
                if len(s) >= 45 and s in body_norm and str(rule.get("owner", "")) != rel:
                    errors.append(f"note {rel} contains rule {rule.get('id')} summary owned by {rule.get('owner')}")
    # Check generated MEMORY.md includes every note exactly once.
    mem_path = mem_dir / "MEMORY.md"
    if not mem_path.exists():
        errors.append("missing generated agent_memory/MEMORY.md")
    else:
        text = mem_path.read_text(encoding="utf-8")
        for rel in sorted(note_rels):
            count = text.count(rel)
            if count != 1:
                errors.append(f"MEMORY.md note {rel} appears {count} times (must be exactly once)")
        for m in re.finditer(r"agent_memory/notes/[A-Za-z0-9_.-]+\.md", text):
            if m.group(0) not in note_rels:
                errors.append(f"MEMORY.md indexes missing note: {m.group(0)}")
        expected = bi.render_memory(root)
        if text != expected:
            errors.append("agent_memory/MEMORY.md is hand-edited or drifted from generator")


def check_generated(root: Path, errors: list[str]) -> None:
    try:
        expected = bi.expected_outputs(root)
    except Exception as exc:
        errors.append(f"build output error: {exc}")
        return
    for rel, want in expected.items():
        p = root / rel
        if not p.exists():
            errors.append(f"missing generated file: {rel}")
        elif p.read_bytes() != want:
            errors.append(f"generated drift: {rel} (run build_instructions.py)")
    for rel in bi.legacy_generated_paths(root):
        errors.append(f"obsolete skill/legacy generated path present: {rel}")
    for legacy in ["knowledge_base/skills", "agent_memory/feedback_orchestrator_asks_never_reads.md",
                   ".codex/hooks.json", "consultation_prompt_template.md", "implementation_prompt_template.md",
                   "handoff_writing_instructions.md", "file_writing_instruction.md",
                   "environments_simulation_and_whiteboard.md", "stage2_phase_e_subagent_handoff_template.md",
                   "stage2_spec_handoff_prompt_template.md", "conversation with swaraj.md",
                   "knowledge_base/software_factory_with_coding_agents.md"]:
        if (root / legacy).exists():
            errors.append(f"removed/obsolete instruction path still exists: {legacy}")


def check_references(root: Path, errors: list[str]) -> None:
    stale_res = [re.compile(p) for p in STALE_PATTERNS]
    path_re = re.compile(r"(?:@|`)((?:core|skills|harness|tool|agent_memory|knowledge_base)/[A-Za-z0-9_./-]+\.(?:md|py|json))`?")
    for f in active_reference_files(root):
        rel = f.relative_to(root).as_posix()
        try:
            lines = f.read_text(encoding="utf-8").splitlines()
        except Exception:
            continue
        for num, line in enumerate(lines, 1):
            if HISTORICAL_ALLOW.search(line):
                continue
            for sr in stale_res:
                if sr.search(line):
                    errors.append(f"stale reference in {rel}:{num}: {line.strip()[:140]}")
            for m in path_re.finditer(line):
                ref = m.group(1)
                if any(ch in ref for ch in ["…", "<", ">", "*", "{", "}"]):
                    continue
                if not (root / ref).exists():
                    errors.append(f"broken reference in {rel}:{num}: {ref}")


def check_dirty(root: Path, warnings: list[str], strict: bool, errors: list[str]) -> None:
    paths = [
        "core", "skills", "harness", "tool", "AGENTS.md", "opencode.json",
        "agent_memory/MEMORY.md", "agent_memory/notes", "agent_memory/running_notes.md",
        "agent_memory/improvement_log.md", ".agents", ".cursor", ".claude", ".codex", ".opencode",
        "knowledge_base/STRUCTURE.md", "knowledge_base/implementation_specs/ROUTING.md",
    ]
    existing = [p for p in paths if (root / p).exists()]
    if not existing:
        return
    try:
        proc = subprocess.run(["git", "-C", str(root), "status", "--porcelain", "--"] + existing,
                              capture_output=True, text=True, timeout=20)
    except Exception:
        return
    if proc.returncode != 0:
        return
    dirty = [l for l in proc.stdout.splitlines() if l.strip()]
    if dirty:
        msg = f"{len(dirty)} dirty instruction path(s) not committed"
        if strict:
            errors.append(msg + " (strict mode)")
        else:
            warnings.append(msg + " (run with --strict before commit)")

    # Hidden rule check in local settings files.
    local_claude = root / ".claude" / "settings.local.json"
    if local_claude.exists():
        text = local_claude.read_text(encoding="utf-8", errors="ignore")
        if "Rules from Swaraj" in text or "UserPromptSubmit" in text:
            errors.append(".claude/settings.local.json still carries hidden rule hook text")
    codex_hook = root / ".codex" / "hooks.json"
    if codex_hook.exists():
        text = codex_hook.read_text(encoding="utf-8", errors="ignore")
        if "Rules from Swaraj" in text or "UserPromptSubmit" in text:
            errors.append(".codex/hooks.json still carries hidden rule hook text")
    # Global forced model check (only when present on this machine).
    home_settings = Path.home() / ".claude" / "settings.json"
    if home_settings.exists():
        try:
            hs = yaml.safe_load(home_settings.read_text(encoding="utf-8")) or {}
            env = hs.get("env", {}) if isinstance(hs, dict) else {}
            if isinstance(env, dict) and (env.get("CLAUDE_CODE_SUBAGENT_MODEL_FORCE") or env.get("CLAUDE_CODE_SUBAGENT_MODEL")):
                errors.append("~/.claude/settings.json still forces a subagent model/effort")
        except Exception:
            pass


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Lint instruction ownership, notes, generated files, and references.")
    parser.add_argument("--root", default=str(bi.REPO_ROOT))
    parser.add_argument("--strict", action="store_true", help="fail on dirty instruction files")
    args = parser.parse_args(argv)
    root = Path(args.root).resolve()
    errors: list[str] = []
    warnings: list[str] = []

    rules = check_rules(root, errors)
    check_duplicate_paragraphs(root, errors)
    check_notes(root, errors, warnings)
    check_generated(root, errors)
    check_references(root, errors)
    check_dirty(root, warnings, args.strict, errors)

    for w in warnings:
        print(f"lint_rules: WARNING: {w}", file=sys.stderr)
    if errors:
        for e in errors:
            print(f"lint_rules: ERROR: {e}", file=sys.stderr)
        print(f"lint_rules: FAILED ({len(errors)} errors, {len(rules)} rules, {len(warnings)} warnings)", file=sys.stderr)
        return 1
    print(f"lint_rules: OK ({len(rules)} rules, {len(warnings)} warnings)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
