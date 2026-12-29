#!/usr/bin/env python3
"""Build and print/write SESSION_CONTEXT.json for a role and task.

Usage:
  python3 tool/load_context.py --role lead --task lead-general --harness opencode --model deepseek-v4.1-flash
  python3 tool/load_context.py --role builder --task workbench-piece --harness opencode --model <model> --scope workbench/whiteboard
  python3 tool/load_context.py --role reviewer --task review --out /tmp/opencode/session_context.json
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

ROLE_FILES = {
    "lead": "core/roles/lead.md",
    "orchestrator": "core/roles/orchestrator.md",
    "builder": "core/roles/builder.md",
    "coder": "core/roles/coder.md",
    "tester": "core/roles/tester.md",
    "reviewer": "core/roles/reviewer.md",
    "auditor": "core/roles/auditor.md",
    "reflection": "core/roles/reflection.md",
    "memory-curator": "core/roles/memory-curator.md",
}

CORE_READS = [
    "core/law.md",
    "core/collaboration.md",
    "core/workflow.md",
    "core/environments.md",
    "agent_memory/MEMORY.md",
]

WB = "knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard"
WB_SPEC = f"{WB}/low_level_spec.md"
WB_PIECES = f"{WB}/implementation_pieces.md"
WB_MANIFEST = "workbench/tests/gate/gate_test_manifest.tsv"
WB_DEFERRALS = "workbench/tests/gate/gate_test_deferrals.tsv"

TASK_ROUTES = {
    "lead-general": {
        "required": CORE_READS + [
            "core/README.md", "core/rules.yaml", "core/roles/reflection.md",
            "agent_memory/running_notes.md", "agent_memory/improvement_log.md",
        ],
        "templates": ["core/templates/handoff.md"],
        "skills": [],
        "scope": ["agent_memory/running_notes.md", "agent_memory/improvement_log.md", "agent_memory/notes/"],
        "forbidden": ["product code", "tests", "product specs", "commits without Swaraj's ask", "pushes/deploys"],
    },
    "workbench-piece": {
        "required": CORE_READS + [
            "core/roles/builder.md", "skills/code/SKILL.md", "core/templates/implementation.md",
            "knowledge_base/implementation_specs/ROUTING.md", WB_SPEC, WB_PIECES,
            WB_MANIFEST, WB_DEFERRALS,
        ],
        "templates": ["core/templates/implementation.md", "core/templates/consultation.md"],
        "skills": ["code", "create-implementation-pieces"],
        "scope": ["workbench/", "simulated_businesses/", WB + "/"],
        "forbidden": ["agent_memory/", "knowledge_base/architecture/", "unrelated dirty files", "commits/pushes"],
    },
    "workbench-coder": {
        "required": CORE_READS + [
            "core/roles/coder.md", "skills/code/SKILL.md", "core/templates/implementation.md",
            "knowledge_base/implementation_specs/ROUTING.md", WB_SPEC, WB_PIECES,
            WB_MANIFEST, WB_DEFERRALS,
        ],
        "templates": ["core/templates/implementation.md"],
        "skills": ["code"],
        "scope": ["product code paths named in the piece scope"],
        "forbidden": ["tests", "gate manifests/deferrals", "law", "agent_memory/", "commits/pushes"],
    },
    "workbench-tester": {
        "required": CORE_READS + [
            "core/roles/tester.md", "skills/code/SKILL.md", "core/templates/implementation.md",
            "knowledge_base/implementation_specs/ROUTING.md", WB_SPEC, WB_PIECES,
            WB_MANIFEST, WB_DEFERRALS,
        ],
        "templates": ["core/templates/implementation.md"],
        "skills": ["code"],
        "scope": ["tests paths named in the piece scope"],
        "forbidden": ["product code", "law", "agent_memory/", "commits/pushes"],
    },
    "review": {
        "required": CORE_READS + [
            "core/roles/reviewer.md", "skills/code/SKILL.md", "core/templates/consultation.md",
            "knowledge_base/implementation_specs/ROUTING.md", WB_SPEC, WB_PIECES,
            WB_MANIFEST, WB_DEFERRALS,
        ],
        "templates": ["core/templates/consultation.md"],
        "skills": ["code"],
        "scope": [],
        "forbidden": ["all file writes", "web search", "commits/pushes", "spec review"],
    },
    "consultant": {
        "required": CORE_READS + [
            "core/roles/reviewer.md", "core/roles/reflection.md", "skills/code/SKILL.md",
            "skills/create-implementation-pieces/SKILL.md", "core/templates/consultation.md",
            "core/templates/implementation.md", "knowledge_base/STRUCTURE.md",
            "knowledge_base/implementation_specs/ROUTING.md", WB_SPEC, WB_PIECES,
            WB_MANIFEST, WB_DEFERRALS,
        ],
        "templates": ["core/templates/consultation.md", "core/templates/implementation.md", "core/templates/handoff.md"],
        "skills": ["code", "create-implementation-pieces"],
        "scope": [],
        "forbidden": ["product code", "all file writes", "commits/pushes"],
    },
    "stage2-spec": {
        "required": CORE_READS + [
            "core/roles/reflection.md", "core/templates/stage2_spec_handoff.md",
            "core/templates/handoff.md", "knowledge_base/STRUCTURE.md",
            "knowledge_base/implementation_specs/ROUTING.md",
            "knowledge_base/Level1_Problem_Framing_or_Expansion.md",
            "knowledge_base/three_level_framework/3_level_framework.md",
            "knowledge_base/three_level_framework/level2_method.md",
        ],
        "templates": ["core/templates/stage2_spec_handoff.md", "core/templates/handoff.md"],
        "skills": ["product-design-loop"],
        "scope": [],
        "forbidden": ["product code", "spec file write before Swaraj agrees", "commits/pushes"],
    },
    "stage2-phase-e": {
        "required": CORE_READS + [
            "core/roles/auditor.md", "core/templates/stage2_phase_e_handoff.md",
            "core/templates/handoff.md", "knowledge_base/STRUCTURE.md",
            "knowledge_base/implementation_specs/ROUTING.md",
        ],
        "templates": ["core/templates/stage2_phase_e_handoff.md", "core/templates/handoff.md"],
        "skills": [],
        "scope": [],
        "forbidden": ["spec edits", "global rule IDs", "Exact yet? = Yes", "web search", "commits/pushes"],
    },
    "audit": {
        "required": CORE_READS + [
            "core/roles/auditor.md", "knowledge_base/implementation_specs/ROUTING.md",
            "knowledge_base/STRUCTURE.md",
        ],
        "templates": ["core/templates/handoff.md"],
        "skills": [],
        "scope": [],
        "forbidden": ["all file writes", "web search outside crawl-only fetch", "editing spec/code", "commits/pushes"],
    },
    "reflection": {
        "required": CORE_READS + [
            "core/roles/reflection.md", "core/templates/handoff.md",
        ],
        "templates": [],
        "skills": [],
        "scope": [],
        "forbidden": ["all file writes", "web search", "becoming the reply", "commits/pushes"],
    },
    "memory-update": {
        "required": CORE_READS + [
            "core/README.md", "core/roles/memory-curator.md", "core/rules.yaml",
            "agent_memory/improvement_log.md", "agent_memory/running_notes.md",
        ],
        "templates": ["core/templates/handoff.md"],
        "skills": [],
        "scope": ["core/", "skills/", "harness/", "tool/", "agent_memory/notes/", "agent_memory/MEMORY.md",
                  "agent_memory/improvement_log.md", "AGENTS.md", "opencode.json"],
        "forbidden": ["product code", "tests", "product specs", "secrets", "commits/pushes"],
    },
    "product-design": {
        "required": CORE_READS + [
            "core/roles/reflection.md", "skills/product-design-loop/SKILL.md",
            "core/templates/handoff.md", "knowledge_base/STRUCTURE.md",
            "knowledge_base/agent_harness_study.md",
        ],
        "templates": ["core/templates/handoff.md"],
        "skills": ["product-design-loop"],
        "scope": [],
        "forbidden": ["product code", "knowledge_base writes without Swaraj's OK", "commits/pushes"],
    },
}

# Defaults when a role asks for a task without a matching route.
DEFAULT_TASK_BY_ROLE = {
    "lead": "lead-general",
    "orchestrator": "lead-general",
    "builder": "workbench-piece",
    "coder": "workbench-coder",
    "tester": "workbench-tester",
    "reviewer": "review",
    "auditor": "audit",
    "reflection": "reflection",
    "memory-curator": "memory-update",
}


def instruction_files(root: Path) -> list[str]:
    files: set[str] = set()
    for pat in [
        "core/**/*.md", "core/**/*.yaml", "skills/**/SKILL.md", "harness/**/*",
        "tool/*.py", "AGENTS.md", "opencode.json", "agent_memory/MEMORY.md",
        "agent_memory/notes/*.md", "agent_memory/improvement_log.md",
        "knowledge_base/STRUCTURE.md", "knowledge_base/implementation_specs/ROUTING.md",
    ]:
        for p in root.glob(pat):
            if p.is_file():
                files.add(p.relative_to(root).as_posix())
    return sorted(files)


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def instruction_version(root: Path) -> tuple[str, dict[str, str]]:
    hashes = {}
    digest = hashlib.sha256()
    for rel in instruction_files(root):
        h = sha256_file(root / rel)
        hashes[rel] = h
        digest.update(rel.encode("utf-8") + b"\0" + h.encode("ascii") + b"\n")
    return digest.hexdigest(), hashes


def git_head(root: Path) -> str | None:
    try:
        p = subprocess.run(["git", "-C", str(root), "rev-parse", "HEAD"], capture_output=True, text=True, timeout=10)
        return p.stdout.strip() if p.returncode == 0 else None
    except Exception:
        return None


def dirty_instruction_files(root: Path) -> list[str]:
    files = instruction_files(root)
    if not files:
        return []
    try:
        p = subprocess.run(["git", "-C", str(root), "status", "--porcelain", "--"] + files,
                           capture_output=True, text=True, timeout=15)
        if p.returncode != 0:
            return []
        return [line[3:].strip() for line in p.stdout.splitlines() if line.strip()]
    except Exception:
        return []


def build_manifest(root: Path, role: str, task: str, harness: str, model: str,
                   date: str | None = None, scopes: list[str] | None = None) -> dict:
    if role not in ROLE_FILES:
        raise ValueError(f"unknown role '{role}'; valid: {', '.join(sorted(ROLE_FILES))}")
    if task in (None, ""):
        task = DEFAULT_TASK_BY_ROLE[role]
    if task not in TASK_ROUTES:
        raise ValueError(f"unknown task '{task}'; valid: {', '.join(sorted(TASK_ROUTES))}")
    route = TASK_ROUTES[task]
    role_file = ROLE_FILES[role]
    required = []
    for rel in [role_file] + route["required"]:
        full = root / rel
        if not full.is_file():
            raise FileNotFoundError(f"required read missing for role={role} task={task}: {rel}")
        if rel not in required:
            required.append(rel)
    # For a role with a dedicated route, ensure its role file replaces builder's default.
    if role == "coder" and "core/roles/builder.md" in required:
        required.remove("core/roles/builder.md")
    if role == "tester" and "core/roles/builder.md" in required:
        required.remove("core/roles/builder.md")
    iv, files = instruction_version(root)
    scope = list(route["scope"])
    for s in (scopes or []):
        if s not in scope:
            scope.append(s)
    manifest = {
        "schema_version": 1,
        "role": role,
        "role_file": role_file,
        "task": task,
        "harness": harness,
        "model": model,
        "date": date or dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d"),
        "created_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "instruction_version": iv,
        "instruction_file_count": len(files),
        "instruction_files": files,
        "git_head": git_head(root),
        "dirty_instruction_files": dirty_instruction_files(root),
        "required_reads": required,
        "allowed_write_scope": scope,
        "forbidden_scope": route["forbidden"],
        "templates": route["templates"],
        "skills": route["skills"],
        "note": "Read AGENTS.md and every required read in full (chunk to EOF). Report the instruction_version and role in every report/handoff.",
    }
    return manifest


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Write or print SESSION_CONTEXT.json for a role and task.")
    parser.add_argument("--root", default=str(REPO_ROOT), help=argparse.SUPPRESS)
    parser.add_argument("--role", required=True, choices=sorted(ROLE_FILES))
    parser.add_argument("--task", default=None, help=f"task route; default by role: {DEFAULT_TASK_BY_ROLE}")
    parser.add_argument("--harness", default="unspecified")
    parser.add_argument("--model", default="unspecified")
    parser.add_argument("--date", default=None, help="override date field (YYYY-MM-DD)")
    parser.add_argument("--scope", action="append", default=[], help="add an allowed write path/scope")
    parser.add_argument("--out", default=None, help="write JSON to this path instead of stdout")
    args = parser.parse_args(argv)
    try:
        task = args.task or DEFAULT_TASK_BY_ROLE[args.role]
        manifest = build_manifest(Path(args.root).resolve(), args.role, task, args.harness,
                                  args.model, args.date, args.scope)
    except Exception as exc:
        print(f"load_context: ERROR: {exc}", file=sys.stderr)
        return 2
    text = json.dumps(manifest, indent=2, sort_keys=False) + "\n"
    if args.out:
        out = Path(args.out)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text, encoding="utf-8")
        print(f"load_context: wrote {out} (role={manifest['role']} task={manifest['task']} "
              f"instruction_version={manifest['instruction_version'][:16]}…)")
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
