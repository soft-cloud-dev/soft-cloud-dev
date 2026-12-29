#!/usr/bin/env python3
"""Unit tests for the canonical SoftCloud route map and validation invariants (UX-04)."""

from __future__ import annotations

import copy
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS_DIR = ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

import build_locales as bl  # noqa: E402
import render_overview_pages as rop  # noqa: E402
import route_map as rm  # noqa: E402
from i18n_utils import load_locales_config, load_yaml_file  # noqa: E402


class TestCanonicalRouteMap(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.locales_cfg = load_locales_config(ROOT)
        cls.base_myst = load_yaml_file(ROOT / "myst.yml")

    def test_ux04_canonical_titles_parents_and_filenames_all_locales(self) -> None:
        for base_url in ("", "/docs"):
            rmap = rm.build_canonical_route_map(
                root=ROOT,
                locales_cfg=self.locales_cfg,
                base_myst=self.base_myst,
                outer_base_url=base_url,
            )
            errors = rm.validate_route_map(
                rmap,
                locale_codes=("en", "pl", "de", "es", "fr"),
                base_url=base_url,
                raise_on_error=False,
            )
            self.assertEqual(errors, [], f"Unexpected route map errors for base_url={base_url!r}: {errors}")

            # Verify UX-04 canonical titles, parents, and filename
            self.assertEqual(rmap["experiment"]["parent"], "notebooks")
            self.assertEqual(rmap["experiment"]["filename"], "experiment.ipynb")
            self.assertEqual(rmap["experiment"]["titles"]["en"], "Verify your Python environment")
            self.assertEqual(rmap["experiment"]["titles"]["pl"], "Zweryfikuj środowisko Python")
            self.assertEqual(rmap["experiment"]["titles"]["de"], "Python-Umgebung überprüfen")
            self.assertEqual(rmap["experiment"]["titles"]["es"], "Verifica tu entorno Python")
            self.assertEqual(rmap["experiment"]["titles"]["fr"], "Vérifier votre environnement Python")

            self.assertEqual(rmap["projects"]["parent"], "root")
            self.assertEqual(rmap["projects"]["titles"]["en"], "Projects")
            self.assertEqual(rmap["projects"]["titles"]["pl"], "Projekty")
            self.assertEqual(rmap["projects"]["titles"]["de"], "Projekte")
            self.assertEqual(rmap["projects"]["titles"]["es"], "Proyectos")
            self.assertEqual(rmap["projects"]["titles"]["fr"], "Projets")

            self.assertEqual(rmap["projects/registries"]["parent"], "projects")
            self.assertEqual(rmap["projects/registries"]["titles"]["en"], "Internet Registries (NSDB & RIRDB)")
            self.assertIn("Computational Verification", rmap["experiment"]["search_aliases"])
            self.assertIn("Systems & Laboratories", rmap["projects"]["search_aliases"])
            self.assertIn("NSDB", rmap["projects/registries"]["search_aliases"])
            self.assertIn("RIRDB", rmap["projects/registries"]["search_aliases"])

            # Verify BASE_URL and locale prefix handling without double prefixes
            self.assertEqual(rmap["experiment"]["urls"]["en"], f"{base_url}/experiment")
            self.assertEqual(rmap["experiment"]["urls"]["pl"], f"{base_url}/pl/experiment")
            self.assertEqual(rmap["projects/registries"]["urls"]["de"], f"{base_url}/de/projects/registries")

    def test_ux04_breadcrumbs_and_search_agree_with_route_map(self) -> None:
        with tempfile.TemporaryDirectory(prefix="test_rm_agree_") as td:
            out_dir = Path(td)
            for rel in ("experiment/index.html", "projects/index.html", "projects/registries/index.html", "components/index.html"):
                p = out_dir / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text("<html><body><main></main></body></html>", encoding="utf-8")
            manifest = bl.build_route_manifest(ROOT, self.locales_cfg, self.base_myst, output_html_dir=out_dir)
        exp_trail = bl._resolve_trail_from_manifest(manifest, "en", "experiment")
        self.assertIsNotNone(exp_trail)
        self.assertEqual(
            [(i["label"], i["href"], i["current"]) for i in exp_trail[2]],
            [
                ("SoftCloud Hub", "/", False),
                ("Notebooks", "/notebooks", False),
                ("Verify your Python environment", "/experiment", True),
            ],
        )
        reg_trail = bl._resolve_trail_from_manifest(manifest, "en", "projects/registries")
        self.assertIsNotNone(reg_trail)
        self.assertEqual(
            [(i["label"], i["href"], i["current"]) for i in reg_trail[2]],
            [
                ("SoftCloud Hub", "/", False),
                ("Projects", "/projects", False),
                ("Internet Registries (NSDB & RIRDB)", "/projects/registries", True),
            ],
        )
        self.assertEqual(manifest["aliases"].get("notebooks/experiment"), "experiment")
        self.assertEqual(manifest["aliases"].get("linux"), "projects/linux")
        self.assertEqual(manifest["aliases"].get("freeipa"), "projects/freeipa")

        search = rop.build_search_index(
            root=ROOT,
            base_myst=self.base_myst,
            route_manifest=manifest,
            locale_code="en",
            locale_info=self.locales_cfg["locales"]["en"],
            locales_cfg=self.locales_cfg,
            base_url="",
        )
        exp_nb = next(n for n in search["notebooks"] if n["slug"] == "experiment")
        self.assertEqual(exp_nb["title"], "Verify your Python environment")
        self.assertIn("Computational Verification", exp_nb["aliases"])

        proj_pg = next(p for p in search["pages"] if p["slug"] == "projects")
        self.assertEqual(proj_pg["title"], "Projects")
        self.assertIn("Systems & Laboratories", proj_pg["aliases"])

        reg_pg = next(p for p in search["pages"] if p["slug"] == "projects/registries")
        self.assertEqual(reg_pg["title"], "Internet Registries (NSDB & RIRDB)")

    def test_validate_rejects_duplicate_ids_and_urls(self) -> None:
        base = {
            "root": {"id": "root", "parent": None, "urls": {"en": "/"}},
            "a": {"id": "dup", "parent": "root", "urls": {"en": "/a/"}},
            "b": {"id": "dup", "parent": "root", "urls": {"en": "/b/"}},
        }
        with self.assertRaises(rm.RouteMapValidationError) as ctx:
            rm.validate_route_map(base, locale_codes=("en",))
        self.assertTrue(any("Duplicate route map ID" in e for e in ctx.exception.errors))

        dup_url = {
            "root": {"id": "root", "parent": None, "urls": {"en": "/"}},
            "a": {"id": "a", "parent": "root", "urls": {"en": "/same/"}},
            "b": {"id": "b", "parent": "root", "urls": {"en": "/same"}},
        }
        with self.assertRaises(rm.RouteMapValidationError) as ctx:
            rm.validate_route_map(dup_url, locale_codes=("en",))
        self.assertTrue(any("Duplicate canonical URL" in e for e in ctx.exception.errors))

    def test_validate_rejects_parent_cycles(self) -> None:
        cyclic = {
            "root": {"id": "root", "parent": None, "urls": {"en": "/"}},
            "a": {"id": "a", "parent": "b", "urls": {"en": "/a/"}},
            "b": {"id": "b", "parent": "a", "urls": {"en": "/b/"}},
        }
        with self.assertRaises(rm.RouteMapValidationError) as ctx:
            rm.validate_route_map(cyclic, locale_codes=("en",))
        self.assertTrue(any("Parent cycle" in e for e in ctx.exception.errors))

    def test_validate_rejects_broken_parents(self) -> None:
        broken = {
            "root": {"id": "root", "parent": None, "urls": {"en": "/"}},
            "orphan": {"id": "orphan", "parent": "does-not-exist", "urls": {"en": "/orphan/"}},
        }
        with self.assertRaises(rm.RouteMapValidationError) as ctx:
            rm.validate_route_map(broken, locale_codes=("en",))
        self.assertTrue(any("Broken parent reference" in e for e in ctx.exception.errors))

    def test_validate_rejects_stale_fragments(self) -> None:
        with tempfile.TemporaryDirectory(prefix="test_rm_frag_") as td:
            out_dir = Path(td)
            (out_dir / "projects").mkdir(parents=True)
            (out_dir / "index.html").write_text("<html><body><h1 id='home'>Home</h1></body></html>", encoding="utf-8")
            (out_dir / "projects" / "index.html").write_text(
                "<html><body><h2 id='real-heading'>Real</h2></body></html>", encoding="utf-8"
            )
            rmap = {
                "root": {"id": "root", "parent": None, "urls": {"en": "/"}},
                "projects": {"id": "projects", "parent": "root", "urls": {"en": "/projects/#missing-id"}},
            }
            with self.assertRaises(rm.RouteMapValidationError) as ctx:
                rm.validate_route_map(rmap, locale_codes=("en",), output_html_dir=out_dir)
            self.assertTrue(any("Stale fragment #missing-id" in e for e in ctx.exception.errors))

    def test_validate_rejects_double_locale_and_base_prefixes(self) -> None:
        double_loc = {
            "root": {"id": "root", "parent": None, "urls": {"en": "/", "pl": "/pl/pl/"}},
        }
        with self.assertRaises(rm.RouteMapValidationError) as ctx:
            rm.validate_route_map(double_loc, locale_codes=("en", "pl"))
        self.assertTrue(any("double locale prefix" in e for e in ctx.exception.errors))

        double_base = copy.deepcopy(
            {
                "root": {"id": "root", "parent": None, "urls": {"en": "/docs/docs/", "pl": "/docs/pl/"}},
            }
        )
        with self.assertRaises(rm.RouteMapValidationError) as ctx:
            rm.validate_route_map(double_base, locale_codes=("en", "pl"), base_url="/docs")
        self.assertTrue(any("double base prefix" in e for e in ctx.exception.errors))


if __name__ == "__main__":
    unittest.main()
