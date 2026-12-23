#!/usr/bin/env python3
"""Unit tests for the externalized SoftCloud Overview homepage renderer and assets."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
TOOLS_DIR = ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

import build_locales as bl  # noqa: E402
import render_overview_pages as rop  # noqa: E402
from i18n_utils import load_locales_config, load_yaml_file  # noqa: E402


class TestOverviewRenderer(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.locales_cfg = load_locales_config(ROOT)
        cls.base_myst = load_yaml_file(ROOT / "myst.yml")

    def test_externalized_overview_assets_are_complete_and_valid(self) -> None:
        ov_dir = ROOT / "assets" / "static" / "overview"
        for rel in (
            "overview.css",
            "overview.mjs",
            "fonts/inter.woff2",
            "fonts/jetbrains-mono.woff2",
            "fonts/LICENSE-Inter-OFL.txt",
            "fonts/LICENSE-JetBrainsMono-OFL.txt",
            "icons/LICENSE-Tabler-MIT.txt",
        ):
            self.assertTrue((ov_dir / rel).is_file(), f"Missing Overview asset: {rel}")

        inter_bytes = (ov_dir / "fonts" / "inter.woff2").read_bytes()
        mono_bytes = (ov_dir / "fonts" / "jetbrains-mono.woff2").read_bytes()
        self.assertEqual(inter_bytes[:4], b"wOF2")
        self.assertEqual(mono_bytes[:4], b"wOF2")

        svg_icons = sorted((ov_dir / "icons").glob("*.svg"))
        self.assertEqual(len(svg_icons), 24)
        for icon in svg_icons:
            ET.fromstring(icon.read_text(encoding="utf-8"))

        css = (ov_dir / "overview.css").read_text(encoding="utf-8")
        for icon in svg_icons:
            self.assertIn(f'url("./icons/{icon.name}")', css)
        self.assertNotIn("data:", css)
        self.assertIn("overscroll-behavior: contain", css)

    def test_render_overview_pages_all_locales_and_base_url(self) -> None:
        for base_url in ("", "/preview"):
            with tempfile.TemporaryDirectory(prefix="test_overview_") as td:
                out_dir = Path(td)
                manifest = bl.build_route_manifest(
                    ROOT, self.locales_cfg, self.base_myst, outer_base_url=base_url
                )
                written = rop.render_overview_pages(
                    root=ROOT,
                    output_html_dir=out_dir,
                    route_manifest=manifest,
                    locales_cfg=self.locales_cfg,
                    base_myst=self.base_myst,
                    outer_base_url=base_url,
                )
                self.assertEqual(len(written), 5)

                # Verify English & Polish rendered outputs
                for code, expected_prefix, expected_h1 in (
                    ("en", "", "Executable Handbook"),
                    ("pl", "/pl", "Podręcznik wykonywalny"),
                    ("de", "/de", "Ausführbares Handbuch"),
                    ("es", "/es", "Manual ejecutable"),
                    ("fr", "/fr", "Manuel exécutable"),
                ):
                    html_path = out_dir / "index.html" if code == "en" else out_dir / code / "index.html"
                    self.assertTrue(html_path.is_file())
                    raw = html_path.read_text(encoding="utf-8")
                    soup = BeautifulSoup(raw, "html.parser")
                    html_el = soup.find("html")
                    self.assertEqual(html_el.get("lang"), code)
                    self.assertEqual(html_el.get("data-sc-overview-shell"), "1")
                    calendar = soup.select_one("#sidebar a.entry:has(.icon.calendar)")
                    self.assertIsNotNone(calendar)
                    self.assertEqual(calendar["href"], f"{base_url}{expected_prefix}/calendar/")
                    self.assertIn(expected_h1, soup.select_one("main h1").get_text(" ", strip=True))
                    self.assertIsNotNone(soup.select_one("#dock #sidebar"))
                    self.assertIsNone(soup.select_one(".overview-projects"))
                    directory = soup.select("#identity-showcase-host a.project-directory")
                    self.assertEqual(len(directory), 1)
                    self.assertEqual(directory[0]["href"], f"{base_url}{expected_prefix}/projects/")
                    self.assertTrue(directory[0].get_text(strip=True))
                    self.assertIsNotNone(soup.select_one("dialog#drawer[closedby='any']"))
                    self.assertIsNotNone(soup.select_one("dialog#finder[closedby='any']"))
                    self.assertIsNotNone(soup.select_one("[data-sc-lang-switcher='1']"))
                    self.assertIsNotNone(soup.select_one("script#softcloud-i18n-manifest"))
                    self.assertEqual(
                        soup.select_one("link[rel='stylesheet']").get("href"),
                        f"{base_url}/static/overview/overview.css",
                    )
                    self.assertEqual(
                        soup.select_one("#theme") is not None,
                        True,
                    )
                    for tag_name, attr in (("img", "src"), ("audio", "src"), ("link", "href")):
                        for tag in soup.find_all(tag_name):
                            self.assertFalse(str(tag.get(attr) or "").startswith("data:"))

                    # Verify audio fallback file was staged cleanly
                    audio_el = soup.select_one("audio#audio")
                    self.assertTrue(audio_el.get("src").startswith(f"{base_url}/audio/"))
                    rel_audio = audio_el.get("src")[len(base_url):].lstrip("/")
                    self.assertTrue((out_dir / rel_audio).is_file())

                    # Verify search catalog starts with priority slugs and respects BASE_URL
                    cat_js = (out_dir / "static" / "overview" / f"catalog-{code}.js").read_text(encoding="utf-8")
                    prefix_tok = "window.__SC_OVERVIEW_CATALOG__ = "
                    self.assertTrue(cat_js.startswith(prefix_tok))
                    rows = json.loads(cat_js[len(prefix_tok):].rstrip(";\n"))
                    self.assertGreater(len(rows), 100)
                    self.assertEqual([r[0] for r in rows[:8]], list(rop.PRIORITY_SLUGS))
                    for row in rows[:8]:
                        self.assertTrue(row[3].startswith(f"{base_url}/"), f"Bad href {row[3]} for {base_url}")

                    # Quick links should point to locale-prefixed routes when translated
                    quick_guides = soup.select_one("nav.quick a").get("href")
                    self.assertEqual(quick_guides, f"{base_url}{expected_prefix}/guides/")

                    if code == "en":
                        self.assertEqual(len(soup.select("[data-sc-en-only]")), 0)
                    else:
                        en_links = soup.select("a[data-sc-en-only='1']")
                        self.assertGreaterEqual(len(en_links), 6)
                        for el_a in en_links:
                            self.assertEqual(el_a.get("hreflang"), "en")
                            badge = el_a.select_one(".lang-tag")
                            self.assertIsNotNone(badge)
                            self.assertEqual(badge.get_text(strip=True), "EN")
                        self.assertIsNone(soup.select_one(f'a[href="{base_url}{expected_prefix}/guides/"] .lang-tag'))
                        self.assertIsNone(soup.select_one(f'a[href="{base_url}{expected_prefix}/linux/"] .lang-tag'))

                    # Authoritative Edit This Page link
                    edit_href = soup.select_one('a[title="Edit This Page"]').get("href")
                    expected_edit_suffix = "/README.md" if code == "en" else f"/i18n/{code}/README.md"
                    self.assertTrue(edit_href.endswith(expected_edit_suffix))


if __name__ == "__main__":
    unittest.main()
