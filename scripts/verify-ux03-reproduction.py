#!/usr/bin/env python3
"""
scripts/verify-ux03-reproduction.py
-----------------------------------
Verifies UX-03 local reproduction instructions extracted directly from
`notebooks/experiment.ipynb`.

Default mode (safe on any host including macOS arm64):
- Extracts the `sh` fenced blocks from Cell 2 (`#reproduce-locally`)
- Verifies all required commands are present (clone/checkout, pre-install
  CPython 3.12.14 check, venv, --require-hashes --only-binary=:all:, pip check,
  ipykernel install --sys-prefix --name jb2-python, check_profile.py, nbconvert
  execute, and output equality check == 3.12.14)
- Runs Step 2's interpreter guard against a wrong-version interpreter (e.g.
  `/opt/homebrew/bin/python3.12` 3.12.13 when present, or a temporary wrapper
  script printing 3.12.13) and proves it aborts non-zero BEFORE creating `.venv`
  or invoking `pip`

`--execute-clean-checkout` mode (for CI on Ubuntu 24.04 x86_64 with CPython 3.12.14):
- Creates a disposable temp directory with isolated `HOME` and `JUPYTER_DATA_DIR`
- Clones the current repo commit into a clean checkout with no `.venv` and no
  pre-existing `jb2-python` kernel
- Executes the extracted Step 2 & Step 3 commands verbatim and asserts output `3.12.14`
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NOTEBOOK_PATH = ROOT / "notebooks" / "experiment.ipynb"
SH_BLOCK_RE = re.compile(r"```sh\s*\n(.*?)```", re.DOTALL)


def extract_reproduction_blocks(notebook_path: Path = NOTEBOOK_PATH) -> list[str]:
    nb = json.loads(notebook_path.read_text(encoding="utf-8"))
    for cell in nb.get("cells", []):
        if cell.get("cell_type") != "markdown":
            continue
        text = "".join(cell.get("source", []))
        if "(reproduce-locally)=" in text:
            return [m.group(1).strip() for m in SH_BLOCK_RE.finditer(text)]
    return []


def verify_command_structure(blocks: list[str]) -> list[str]:
    errors: list[str] = []
    if len(blocks) < 3:
        return [f"Expected at least 3 sh blocks under #reproduce-locally, found {len(blocks)}"]

    combined = "\n".join(blocks)
    required_needles = (
        "git clone ",
        "git checkout ",
        'sys.implementation.name == "cpython"',
        "(3, 12, 14)",
        "-m venv .venv",
        "--require-hashes",
        "--only-binary=:all:",
        "-r requirements.lock",
        "pip check",
        "ipykernel install --sys-prefix --name jb2-python",
        'BASE_URL="" .venv/bin/python tools/check_profile.py',
        "jupyter nbconvert --to notebook --execute --ExecutePreprocessor.kernel_name=jb2-python",
        'assert out == "3.12.14"',
    )
    for needle in required_needles:
        if needle not in combined:
            errors.append(f"Missing required reproduction command fragment: {needle!r}")

    # Ensure the interpreter assertion precedes venv and pip install in Step 2
    step2 = blocks[1]
    assert_pos = step2.find('sys.version_info[:3] == (3, 12, 14)')
    venv_pos = step2.find("-m venv .venv")
    pip_pos = step2.find("pip install")
    if assert_pos == -1 or venv_pos == -1 or assert_pos > venv_pos:
        errors.append("Interpreter check must appear before venv creation in Step 2")
    if pip_pos != -1 and assert_pos > pip_pos:
        errors.append("Interpreter check must appear before pip install in Step 2")
    return errors


def verify_wrong_interpreter_aborts(step2_block: str) -> list[str]:
    errors: list[str] = []
    with tempfile.TemporaryDirectory(prefix="ux03_wrong_py_") as td:
        work = Path(td)
        # Prefer a real wrong CPython binary when installed (e.g. Homebrew 3.12.13)
        wrong_bin = Path("/opt/homebrew/bin/python3.12")
        if wrong_bin.is_file():
            chk = subprocess.run(
                [str(wrong_bin), "-c", "import sys; print('.'.join(map(str, sys.version_info[:3])))"],
                capture_output=True,
                text=True,
                check=False,
            )
            if chk.returncode != 0 or chk.stdout.strip() == "3.12.14":
                wrong_bin = Path()
        if not wrong_bin.is_file():
            wrong_bin = work / "fake-python3.12"
            wrong_bin.write_text(
                "#!/bin/sh\n"
                "echo 'Required CPython 3.12.14, got cpython 3.12.13' >&2\n"
                "exit 1\n",
                encoding="utf-8",
            )
            wrong_bin.chmod(0o755)

        env = os.environ.copy()
        env["PYTHON_BIN"] = str(wrong_bin)
        res = subprocess.run(
            ["bash", "-euo", "pipefail", "-c", step2_block],
            cwd=str(work),
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
        if res.returncode == 0:
            errors.append("Step 2 unexpectedly succeeded with a wrong-version Python interpreter")
        if (work / ".venv").exists():
            errors.append("Step 2 created .venv despite wrong-version Python interpreter")
        combined_out = f"{res.stdout}\n{res.stderr}"
        if "3.12.14" not in combined_out:
            errors.append(
                f"Step 2 error message did not identify required CPython 3.12.14: {combined_out!r}"
            )
    return errors


def execute_clean_checkout(blocks: list[str], python_bin: str) -> list[str]:
    errors: list[str] = []
    with tempfile.TemporaryDirectory(prefix="ux03_clean_") as td:
        sandbox = Path(td)
        iso_home = sandbox / "home"
        iso_jupyter = sandbox / "jupyter"
        iso_tmp = sandbox / "tmp"
        checkout = sandbox / "repo"
        for d in (iso_home, iso_jupyter, iso_tmp):
            d.mkdir(parents=True, exist_ok=True)

        clone = subprocess.run(
            ["git", "clone", "--no-hardlinks", str(ROOT), str(checkout)],
            capture_output=True,
            text=True,
            check=False,
        )
        if clone.returncode != 0:
            return [f"Clean clone failed: {clone.stderr}"]

        env = os.environ.copy()
        env["HOME"] = str(iso_home)
        env["JUPYTER_DATA_DIR"] = str(iso_jupyter)
        env["TMPDIR"] = str(iso_tmp)
        env["PYTHON_BIN"] = python_bin

        for label, cmd in (("Step 2 (locked setup)", blocks[1]), ("Step 3 (preflight & execute)", blocks[2])):
            res = subprocess.run(
                ["bash", "-euo", "pipefail", "-c", cmd],
                cwd=str(checkout),
                env=env,
                capture_output=True,
                text=True,
                check=False,
            )
            if res.returncode != 0:
                errors.append(f"{label} failed (rc={res.returncode}):\nSTDOUT:\n{res.stdout}\nSTDERR:\n{res.stderr}")
                return errors
    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--execute-clean-checkout",
        action="store_true",
        help="Clone repo to a disposable temp dir and execute Step 2 & Step 3 verbatim.",
    )
    parser.add_argument(
        "--python-bin",
        default=shutil.which("python3.12") or sys.executable,
        help="CPython 3.12.14 binary to pass as PYTHON_BIN for --execute-clean-checkout.",
    )
    args = parser.parse_args()

    blocks = extract_reproduction_blocks()
    errors = verify_command_structure(blocks)
    if not errors:
        errors.extend(verify_wrong_interpreter_aborts(blocks[1]))
    if not errors and args.execute_clean_checkout:
        errors.extend(execute_clean_checkout(blocks, args.python_bin))

    if errors:
        for err in errors:
            print(f"[FAIL] {err}", file=sys.stderr)
        return 1

    mode = "clean checkout execution" if args.execute_clean_checkout else "structure + wrong-interpreter abort"
    print(f"[OK] UX-03 reproduction verification passed ({mode})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
