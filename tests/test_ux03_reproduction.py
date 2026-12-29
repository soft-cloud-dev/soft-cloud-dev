#!/usr/bin/env python3
"""Unit tests for UX-03 reproduction documentation and pre-install guard."""

from __future__ import annotations

import json
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERIFIER = ROOT / "scripts" / "verify-ux03-reproduction.py"


class TestUX03Reproduction(unittest.TestCase):
    def test_notebook_preserves_anchor_and_exact_assertion_across_all_locales(self) -> None:
        nb_paths = [
            ROOT / "notebooks" / "experiment.ipynb",
            ROOT / "i18n" / "pl" / "notebooks" / "experiment.ipynb",
            ROOT / "i18n" / "de" / "notebooks" / "experiment.ipynb",
            ROOT / "i18n" / "es" / "notebooks" / "experiment.ipynb",
            ROOT / "i18n" / "fr" / "notebooks" / "experiment.ipynb",
        ]
        for path in nb_paths:
            with self.subTest(path=str(path.relative_to(ROOT))):
                nb = json.loads(path.read_text(encoding="utf-8"))
                code_cells = [c for c in nb["cells"] if c["cell_type"] == "code"]
                self.assertEqual(len(code_cells), 1)
                self.assertEqual(
                    "".join(code_cells[0]["source"]),
                    "import sys\nprint(sys.version.split()[0])\nassert sys.version_info[:3] == (3, 12, 14)",
                )
                md_text = "\n".join("".join(c["source"]) for c in nb["cells"] if c["cell_type"] == "markdown")
                self.assertIn("(reproduce-locally)=", md_text)
                self.assertIn("SOFTCLOUD_PUBLISHED_REV", md_text)
                self.assertIn("https://www.python.org/downloads/release/python-31214/", md_text)
                self.assertIn("requirements.lock", md_text)
                self.assertIn("tools/check_profile.py", md_text)

    def test_verify_ux03_script_passes_structure_and_wrong_interpreter_abort(self) -> None:
        res = subprocess.run(
            [sys.executable, str(VERIFIER)],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(res.returncode, 0, msg=f"STDOUT:\n{res.stdout}\nSTDERR:\n{res.stderr}")
        self.assertIn("[OK] UX-03 reproduction verification passed", res.stdout)


if __name__ == "__main__":
    unittest.main()
