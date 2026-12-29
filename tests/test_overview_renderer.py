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
        self.assertEqual(len(svg_icons), 26)
        self.assertTrue((ov_dir / "icons" / "calendar.svg").is_file())
        self.assertTrue((ov_dir / "icons" / "eraser.svg").is_file())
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
                    ("pl", "/pl", "Executable Handbook"),
                    ("de", "/de", "Executable Handbook"),
                    ("es", "/es", "Executable Handbook"),
                    ("fr", "/fr", "Executable Handbook"),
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
                    self.assertIsNotNone(soup.select_one("#dock[data-sc-shell-rail='1'] #sidebar"))
                    self.assertIsNotNone(soup.select_one("#sidebar > .sc-nav-scroll[data-sc-shell-nav-list='1']"))
                    self.assertEqual(len(soup.select("#sidebar > .sc-nav-scroll > nav")), 4)
                    self.assertIsNotNone(soup.select_one("header.toolbar[data-sc-shell-header='1']"))
                    self.assertIsNotNone(soup.select_one("main#main[data-sc-shell-article='1']"))
                    self.assertIsNone(soup.select_one(".overview-projects"))
                    directory = soup.select("#identity-showcase-host a.project-directory")
                    self.assertEqual(len(directory), 1)
                    self.assertEqual(directory[0]["href"], f"{base_url}{expected_prefix}/projects/")
                    self.assertTrue(directory[0].get_text(strip=True))
                    self.assertIsNotNone(soup.select_one("dialog#drawer[closedby='any']"))
                    self.assertIsNotNone(soup.select_one("dialog#finder[closedby='any']"))
                    detail_dialog = soup.select_one("dialog#detail[closedby='any']")
                    self.assertIsNotNone(detail_dialog)
                    self.assertIsNotNone(detail_dialog.select_one("button.tool"))
                    self.assertIsNotNone(soup.select_one("[data-sc-lang-switcher='1']"))
                    self.assertIsNotNone(soup.select_one("#softcloud-account-menu-root"))
                    self.assertIsNotNone(soup.select_one(".listenBox"))
                    self.assertIsNotNone(soup.select_one("#copy"))
                    self.assertIsNotNone(soup.select_one("script#softcloud-i18n-manifest"))

                    # Verify prototype v3 DOM integrations
                    feature = soup.select_one("section.feature")
                    self.assertIsNotNone(feature)
                    contours_svg = feature.select_one(".contours svg")
                    self.assertIsNotNone(contours_svg)
                    self.assertEqual(len(contours_svg.find_all("path")), 55)
                    self.assertIsNotNone(soup.select_one(".notebook .result button#compare"))

                    stats_nav = soup.select_one("nav.stats")
                    self.assertIsNotNone(stats_nav)
                    stat_tiles = stats_nav.select("a[data-group]")
                    self.assertEqual([t.get("data-group") for t in stat_tiles], ["0", "1", "2", "3"])
                    self.assertEqual(
                        [t.select_one("strong").get_text(strip=True) for t in stat_tiles],
                        ["3", "3", "6", "90"],
                    )
                    if code != "en":
                        comp_tile = stat_tiles[3]
                        self.assertIsNone(comp_tile.select_one(":scope > .lang-tag"))
                        comp_badge = comp_tile.select_one(":scope > span > .lang-tag")
                        self.assertIsNotNone(comp_badge)
                        self.assertEqual(comp_badge.get_text(strip=True), "EN")

                    # Verify 7-section main#main hierarchy order
                    main_el = soup.select_one("main#main")
                    self.assertIsNotNone(main_el)
                    main_sections = [
                        " ".join(ch.get("class") or [])
                        for ch in main_el.find_all(recursive=False)
                        if ch.name in ("div", "section", "nav")
                    ]
                    self.assertGreaterEqual(len(main_sections), 7)
                    for exp_cls, got_cls in zip(
                        (
                            "intro",
                            "feature",
                            "stats",
                            "overview-showcase",
                            "quick",
                            "design-foundations",
                            "gallery",
                        ),
                        main_sections[:7],
                    ):
                        self.assertIn(exp_cls, got_cls)
                    self.assertIsNotNone(soup.select_one("section.overview-showcase#reference-platform"))
                    self.assertIsNotNone(soup.select_one("section.design-foundations#design-foundations-host"))

                    gallery = soup.select_one("section.gallery#library")
                    self.assertIsNotNone(gallery)
                    all_btn = gallery.select_one("button.catalog-all")
                    self.assertIsNotNone(all_btn)
                    self.assertIn("90", all_btn.get_text(" ", strip=True))
                    cat_cards = gallery.select(".categories button[data-cat]")
                    self.assertEqual(
                        [c.get("data-cat") for c in cat_cards],
                        ["actions", "forms", "layout", "navigation"],
                    )
                    for card in cat_cards:
                        self.assertIsNotNone(card.select_one(".miniature"))
                    cat_pills = gallery.select(".gallery-pills button.gallery-pill[data-cat]")
                    self.assertEqual(
                        [p.get("data-cat") for p in cat_pills],
                        ["feedback", "media", "data-viz", "helpers"],
                    )
                    self.assertEqual(len(gallery.select("button[data-cat]")), 8)

                    footer = soup.select_one("footer.overview-meta")
                    self.assertIsNotNone(footer)
                    footer_links = footer.find_all("a")
                    source_link = footer.select_one("a.source-link")
                    edit_link = footer.select_one('a[title="Edit This Page"]')
                    self.assertIsNotNone(source_link)
                    self.assertIsNotNone(edit_link)
                    self.assertLess(footer_links.index(source_link), footer_links.index(edit_link))
                    stylesheets = [el.get("href") for el in soup.select("link[rel='stylesheet']")]
                    self.assertEqual(
                        stylesheets,
                        [
                            f"{base_url}/static/shell-tokens.css",
                            f"{base_url}/static/overview/overview.css",
                            f"{base_url}/static/account.css",
                        ],
                    )
                    self.assertTrue((out_dir / "static" / "shell-tokens.css").is_file())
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

                    # Verify library-<locale>.js payload and script-safe escaping
                    lib_js = (out_dir / "static" / "overview" / f"library-{code}.js").read_text(encoding="utf-8")
                    lib_prefix = "window.__SC_OVERVIEW_LIBRARY__ = "
                    self.assertTrue(lib_js.startswith(lib_prefix))
                    self.assertTrue(lib_js.endswith(";\n"))
                    self.assertIn(r"<\/script>", lib_js)
                    self.assertNotIn("</script>", lib_js)
                    lib = json.loads(lib_js[len(lib_prefix):-2])
                    self.assertEqual(lib["version"], "3.16.0")
                    self.assertEqual(
                        [c["id"] for c in lib["categories"]],
                        list(rop.LIBRARY_CATEGORY_ORDER),
                    )
                    self.assertEqual(sum(c["count"] for c in lib["categories"]), 90)
                    self.assertEqual(len(lib["components"]), 90)
                    for comp in lib["components"]:
                        self.assertTrue(comp["href"].startswith(f"{base_url}/"))
                        self.assertIsInstance(comp["enOnly"], bool)
                    self.assertIn("button", lib["examples"])
                    self.assertIn("</script>", lib["examples"].get("markdown", ""))

                    groups = lib["groups"]
                    self.assertEqual(len(groups["guides"]), 3)
                    self.assertEqual(len(groups["notebooks"]), 3)
                    self.assertEqual(len(groups["projects"]), 6)
                    for gname in ("guides", "notebooks", "projects"):
                        for item in groups[gname]:
                            self.assertTrue(item["title"])
                            self.assertTrue(item["href"].startswith(f"{base_url}/"))
                            self.assertIsInstance(item["enOnly"], bool)
                            if code == "en":
                                self.assertFalse(item["enOnly"])
                            elif item["enOnly"]:
                                self.assertFalse(item["href"].startswith(f"{base_url}/{code}/"))
                            else:
                                self.assertTrue(item["href"].startswith(f"{base_url}/{code}/"))

                    # Verify search-<locale>.js payload
                    search_js_path = out_dir / "static" / "overview" / f"search-{code}.js"
                    self.assertTrue(search_js_path.is_file())
                    search_js = search_js_path.read_text(encoding="utf-8")
                    search_prefix = "window.__SC_SEARCH_INDEX__ = "
                    self.assertTrue(search_js.startswith(search_prefix))
                    self.assertNotIn("/#verify-your-python-environment", search_js)
                    search_idx = json.loads(search_js[len(search_prefix):-2])
                    self.assertEqual(search_idx["locale"], code)
                    self.assertEqual(search_idx["baseUrl"], base_url)
                    self.assertGreater(len(search_idx["pages"]), 5)
                    self.assertGreater(len(search_idx["sections"]), 3)
                    self.assertEqual(len(search_idx["components"]), 90)
                    self.assertTrue(any(n["slug"] == "notebooks" for n in search_idx["notebooks"]))

                    # Verify shell-<locale>.js and staged experiment-<locale>.ipynb
                    shell_js_path = out_dir / "static" / "overview" / f"shell-{code}.js"
                    self.assertTrue(shell_js_path.is_file())
                    shell_js = shell_js_path.read_text(encoding="utf-8")
                    shell_prefix = "window.__SC_SHELL_DATA__ = "
                    self.assertTrue(shell_js.startswith(shell_prefix))
                    shell_data = json.loads(shell_js[len(shell_prefix):-2])
                    self.assertEqual(shell_data["pinnedPython"], "3.12.14")
                    self.assertEqual(
                        shell_data["notebookAssetHref"],
                        f"{base_url}/static/overview/notebooks/experiment-{code}.ipynb",
                    )
                    self.assertTrue((out_dir / "static" / "overview" / "notebooks" / f"experiment-{code}.ipynb").is_file())
                    sidebar_sections = shell_data["sidebar"]
                    self.assertEqual([sec["id"] for sec in sidebar_sections], ["handbook", "workspace", "projects", "design"])
                    self.assertEqual([it.get("slug") for it in sidebar_sections[1]["items"]], ["calendar"])
                    self.assertEqual(
                        [it.get("id") for it in sidebar_sections[3]["items"]],
                        ["identity", "design-system", "ui-library"],
                    )
                    proj_dossiers = next(
                        it for it in sidebar_sections[2]["items"] if it.get("id") == "project-dossiers"
                    )
                    self.assertEqual(len(proj_dossiers["children"]), 6)
                    self.assertEqual(proj_dossiers["children"][0]["slug"], "projects/linux")
                    self.assertEqual(proj_dossiers["children"][0]["href"], f"{base_url}{expected_prefix}/projects/linux/")
                    self.assertIn("Node Linux" if code == "en" else "", proj_dossiers["children"][0]["title"] if code == "en" else "")

                    # Quick links should point to locale-prefixed routes when translated, with verified #fragment on publish CTA
                    quick_guides = soup.select_one("nav.quick a").get("href")
                    self.assertTrue(
                        quick_guides.startswith(f"{base_url}{expected_prefix}/guides/#"),
                        f"Expected Quick Links publish CTA with verified fragment, got {quick_guides!r}",
                    )

                    if code == "en":
                        self.assertEqual(len(soup.select("[data-sc-en-only]")), 0)
                        linux_link = soup.select_one(f'#sidebar a[href="{base_url}/projects/linux/"]')
                        self.assertIsNotNone(linux_link)
                        self.assertEqual(linux_link.get_text(" ", strip=True), "Node Linux")
                    else:
                        en_links = soup.select("a[data-sc-en-only='1']")
                        self.assertGreaterEqual(len(en_links), 6)
                        for el_a in en_links:
                            self.assertEqual(el_a.get("hreflang"), "en")
                            badge = el_a.select_one(".lang-tag")
                            self.assertIsNotNone(badge)
                            self.assertEqual(badge.get_text(strip=True), "EN")
                        self.assertIsNone(soup.select_one(f'a[href^="{base_url}{expected_prefix}/guides/"] .lang-tag'))
                        self.assertIsNone(soup.select_one(f'a[href="{base_url}{expected_prefix}/projects/linux/"] .lang-tag'))

                    # Authoritative Edit This Page link
                    edit_href = soup.select_one('a[title="Edit This Page"]').get("href")
                    expected_edit_suffix = "/README.md" if code == "en" else f"/i18n/{code}/README.md"
                    self.assertTrue(edit_href.endswith(expected_edit_suffix))

    def test_sanitize_myst_search_indexes_drops_broken_fragments_and_preserves_valid(self) -> None:
        with tempfile.TemporaryDirectory(prefix="test_sanitize_search_") as td:
            out_dir = Path(td)
            (out_dir / "index.html").write_text(
                '<html><body><h2 id="featureTitle">Verify</h2></body></html>', encoding="utf-8"
            )
            (out_dir / "guides").mkdir()
            (out_dir / "guides" / "index.html").write_text(
                '<html><body><h2 id="publish-your-first-page">Publish</h2></body></html>',
                encoding="utf-8",
            )
            (out_dir / "myst.search.json").write_text(
                json.dumps(
                    {
                        "records": [
                            {"url": "/#verify-your-python-environment", "title": "Stale"},
                            {"url": "/guides/#publish-your-first-page", "title": "Publish"},
                            {"url": "/guides/#missing-heading", "title": "Missing"},
                            {"url": "/nonexistent/", "title": "Ghost"},
                        ]
                    }
                ),
                encoding="utf-8",
            )

            pl_dir = out_dir / "pl"
            (pl_dir / "guides").mkdir(parents=True)
            (pl_dir / "index.html").write_text(
                '<html><body><h2 id="featureTitle">Zweryfikuj</h2></body></html>', encoding="utf-8"
            )
            (pl_dir / "guides" / "index.html").write_text(
                '<html><body><h2 id="publish-your-first-page">Opublikuj</h2></body></html>',
                encoding="utf-8",
            )
            (pl_dir / "myst.search.json").write_text(
                json.dumps(
                    {
                        "records": [
                            {"url": "/#przegl-daj-wzorce-ui", "title": "Stale PL"},
                            {"url": "/#verify-your-python-environment", "title": "Stale EN"},
                            {"url": "/guides/#publish-your-first-page", "title": "Opublikuj"},
                        ]
                    }
                ),
                encoding="utf-8",
            )

            changed = rop.sanitize_myst_search_indexes(
                output_html_dir=out_dir,
                locales_cfg=self.locales_cfg,
                base_url="",
            )
            self.assertEqual(changed, 2)

            en_kept = json.loads((out_dir / "myst.search.json").read_text(encoding="utf-8"))["records"]
            self.assertEqual([r["url"] for r in en_kept], ["/guides/#publish-your-first-page"])

            pl_kept = json.loads((pl_dir / "myst.search.json").read_text(encoding="utf-8"))["records"]
            self.assertEqual([r["url"] for r in pl_kept], ["/guides/#publish-your-first-page"])

    def test_build_search_index_with_compiled_html_includes_experiment_and_sections(self) -> None:
        with tempfile.TemporaryDirectory(prefix="test_search_compiled_") as td:
            out_dir = Path(td)
            for rel, body in (
                ("experiment/index.html", '<article><h2 id="reproduce-locally">Reproduce locally</h2></article>'),
                ("webawesome-docs/index.html", '<article><h2 id="ssr-basics">SSR basics</h2></article>'),
                ("identity-geometry/index.html", '<article><h2 id="geometry-proof">Geometry proof</h2></article>'),
                ("guides/index.html", '<article><h2 id="publish-your-first-page">Publish your first page</h2></article>'),
                ("projects/linux/index.html", '<article><h2 id="start-here">Start here</h2></article>'),
            ):
                p = out_dir / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(f"<html><body>{body}</body></html>", encoding="utf-8")

            manifest = bl.build_route_manifest(
                ROOT, self.locales_cfg, self.base_myst, output_html_dir=out_dir
            )
            rop.render_overview_pages(
                root=ROOT,
                output_html_dir=out_dir,
                route_manifest=manifest,
                locales_cfg=self.locales_cfg,
                base_myst=self.base_myst,
            )
            search_js = (out_dir / "static" / "overview" / "search-en.js").read_text(encoding="utf-8")
            idx = json.loads(search_js[len("window.__SC_SEARCH_INDEX__ = "):-2])
            exp_nb = next((n for n in idx["notebooks"] if n["slug"] == "experiment"), None)
            self.assertIsNotNone(exp_nb)
            self.assertEqual(exp_nb["href"], "/experiment/")
            self.assertIn("python", exp_nb["aliases"])
            section_hrefs = {s["href"] for s in idx["sections"]}
            self.assertIn("/experiment/#reproduce-locally", section_hrefs)
            self.assertIn("/guides/#publish-your-first-page", section_hrefs)
            self.assertIn("/projects/linux/#start-here", section_hrefs)

    def test_ssr_showcase_host_and_three_level_ui_library_shell(self) -> None:
        with tempfile.TemporaryDirectory(prefix="test_ssr_showcase_") as td:
            out_dir = Path(td)
            manifest = bl.build_route_manifest(
                ROOT, self.locales_cfg, self.base_myst, output_html_dir=None
            )
            rop.render_overview_pages(
                root=ROOT,
                output_html_dir=out_dir,
                route_manifest=manifest,
                locales_cfg=self.locales_cfg,
                base_myst=self.base_myst,
            )
            en_html = (out_dir / "index.html").read_text(encoding="utf-8")
            pl_html = (out_dir / "pl" / "index.html").read_text(encoding="utf-8")
            self.assertIn('<link rel="expect" href="#main" blocking="render" />', en_html)
            self.assertIn('class="sc-show-root" data-sc-ssr="1"', en_html)
            self.assertEqual(en_html.count('class="sc-show-card"'), 4)
            self.assertEqual(en_html.count('class="project-directory"'), 1)
            self.assertIn('id="design-foundations-host"', en_html)
            self.assertIn('<div class="sc-show-layers">', en_html)
            self.assertIn('class="sc-show-lang lang-tag"', pl_html)
            self.assertIn('<div class="sc-nav-sub" data-subgroup-id=', en_html)
            self.assertIn('class="entry sc-nav-sub-entry sc-nav-sub-toggle"', en_html)
            self.assertNotIn('<details class="sc-nav-sub"', en_html)

            shell_js = (out_dir / "static" / "overview" / "shell-en.js").read_text(encoding="utf-8")
            shell_data = json.loads(shell_js[len("window.__SC_SHELL_DATA__ = "):-2])
            ui_group = next(
                (it for sec in shell_data["sidebar"] for it in sec.get("items", []) if it.get("id") == "ui-library"),
                None,
            )
            self.assertIsNotNone(ui_group)
            subgroups = [ch for ch in ui_group.get("children", []) if ch.get("type") == "group"]
            self.assertGreaterEqual(len(subgroups), 4)
            design_group = next(
                (it for sec in shell_data["sidebar"] for it in sec.get("items", []) if it.get("id") == "design-system"),
                None,
            )
            self.assertIsNotNone(design_group)
            self.assertEqual(design_group["children"][0]["title"], "Design System overview")


if __name__ == "__main__":
    unittest.main()
