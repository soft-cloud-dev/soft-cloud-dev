#!/usr/bin/env python3
"""Unit and specification checks for SoftCloud Visual Identity rc.4 and Reference Platform routes."""

from __future__ import annotations

import importlib.util
import json
import re
import unittest
from pathlib import Path
from urllib.parse import urlsplit

import yaml

ROOT = Path(__file__).resolve().parent.parent
ASSET_DIR = ROOT / "assets" / "static" / "identity" / "rc.4"

_spec = importlib.util.spec_from_file_location(
    "verify_identity_assets", ROOT / "scripts" / "verify-identity-assets.py"
)
assert _spec and _spec.loader
_via = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_via)


def _toc_files(entries: list[dict]) -> list[str]:
    out: list[str] = []
    for entry in entries:
        if "file" in entry:
            out.append(entry["file"])
        if "children" in entry:
            out.extend(_toc_files(entry["children"]))
    return out


class TestIdentitySystemIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.myst = yaml.safe_load((ROOT / "myst.yml").read_text(encoding="utf-8"))
        cls.toc_files = _toc_files(cls.myst["project"]["toc"])

    def test_identity_assets_pass_integrity_geometry_and_contrast_gates(self) -> None:
        errors = _via.verify_assets(ASSET_DIR)
        self.assertEqual(errors, [], f"Identity asset verification failed: {errors[:10]}")

    def test_reference_platform_routes_exist_and_are_registered_in_myst(self) -> None:
        expected_docs = [
            "identity.md",
            "identity/marks.md",
            "identity/geometry.md",
            "identity/primitives.md",
            "identity/patterns.md",
            "identity/typography.md",
            "identity/palettes.md",
            "identity/motion.md",
            "identity/specimen.md",
            "identity/applications.md",
            "design-system.md",
            "design-system/tokens.md",
            "design-system/component-architecture.md",
            "design-system/layouts.md",
            "design-system/accessibility.md",
            "design-system/integration.md",
            "notebooks/identity-geometry.ipynb",
        ]
        for rel in expected_docs:
            with self.subTest(doc=rel):
                self.assertTrue((ROOT / rel).is_file(), f"Missing doc: {rel}")
                self.assertIn(rel, self.toc_files, f"Doc not registered in myst.yml: {rel}")

    def test_local_markdown_and_static_links_resolve(self) -> None:
        docs = [
            "identity.md",
            "design-system.md",
            *(p.relative_to(ROOT).as_posix() for p in (ROOT / "identity").glob("*.md")),
            *(p.relative_to(ROOT).as_posix() for p in (ROOT / "design-system").glob("*.md")),
        ]
        for rel in docs:
            text = (ROOT / rel).read_text(encoding="utf-8")
            for target in re.findall(r"\]\(([^\s)]+)(?:\s+[^)]*)?\)", text):
                parsed = urlsplit(target)
                if parsed.scheme or parsed.netloc or target.startswith("#"):
                    continue
                if parsed.path.startswith("/static/"):
                    candidate = ROOT / "assets" / parsed.path.lstrip("/")
                else:
                    candidate = (ROOT / rel).parent / parsed.path
                with self.subTest(doc=rel, target=target):
                    self.assertTrue(candidate.is_file(), f"Broken link in {rel}: {target}")

    def test_geometric_construction_notebook_has_valid_kernelspec(self) -> None:
        nb_path = ROOT / "notebooks" / "identity-geometry.ipynb"
        nb = json.loads(nb_path.read_text(encoding="utf-8"))
        ks = nb["metadata"]["kernelspec"]
        self.assertEqual(ks["name"], "jb2-python")
        self.assertEqual(ks["display_name"], "Python (JB2)")
        self.assertEqual(ks["language"], "python")
        for cell in nb["cells"]:
            tags = cell.get("metadata", {}).get("tags", [])
            self.assertNotIn("skip-execution", tags)
            self.assertNotIn("raises-exception", tags)


if __name__ == "__main__":
    unittest.main()
