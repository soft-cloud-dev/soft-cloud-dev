#!/usr/bin/env python3
"""
Unit tests for Stage 4: Review and publication rules.

Covers:
- Progressive publication: untranslated or unready pages omitted from locale routes and marked unavailable in route-manifest.
- Audio controls: rendered only when narration is current (voice-player widget stripped at build time for un-narrated pages).
- API-free deployment verification using --narrated-only.
"""

from __future__ import annotations

import json
import runpy
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS_DIR = ROOT / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

import build_locales as bl
import generate_audio as ga


class TestProgressivePublication(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_dir = Path(tempfile.mkdtemp(prefix="test_prog_pub_"))
        self.addCleanup(lambda: shutil.rmtree(self.tmp_dir, ignore_errors=True))

    def test_strip_voice_player_widget(self) -> None:
        md_with_player = (
            "# Introduction\n\n"
            "```{anywidget} ./widgets/voice-player.mjs\n"
            "{\n"
            '  "page": "introduction"\n'
            "}\n"
            "```\n\n"
            "Some content here.\n"
        )
        stripped = bl.strip_voice_player_widget(md_with_player)
        self.assertNotIn("voice-player.mjs", stripped)
        self.assertIn("# Introduction", stripped)
        self.assertIn("Some content here.", stripped)

    def test_prune_toc_for_untranslated_pages(self) -> None:
        base_myst = {
            "version": 1,
            "project": {
                "toc": [
                    {"file": "README.md"},
                    {"file": "introduction.md"},
                    {"file": "architecture.md"},
                ]
            },
        }
        locale_info = {"site": {"title": "Polish Docs"}}
        # Only README.md and introduction.md are staged
        staged_files = {"README.md", "introduction.md"}
        pruned_cfg = bl.build_localized_myst_config(
            base_myst=base_myst,
            locale_code="pl",
            locale_info=locale_info,
            staged_files=staged_files,
        )
        pruned_files = [e["file"] for e in pruned_cfg["project"]["toc"]]
        self.assertEqual(pruned_files, ["README.md", "introduction.md"])
        self.assertNotIn("architecture.md", pruned_files)

    def test_route_manifest_availability(self) -> None:
        # On main, introduction.md is current in all locales
        locales_cfg = bl.load_locales_config(ROOT)
        base_myst = bl.load_yaml_file(ROOT / "myst.yml")
        manifest = bl.build_route_manifest(ROOT, locales_cfg, base_myst)

        intro_rec = manifest["pages"].get("introduction")
        self.assertIsNotNone(intro_rec)
        self.assertTrue(intro_rec["translations"]["en"]["available"])
        self.assertTrue(intro_rec["translations"]["pl"]["available"])
        self.assertEqual(intro_rec["translations"]["pl"]["route"], "/pl/introduction")

    def test_narrated_only_discovery(self) -> None:
        # introduction.md is always discoverable among narrated pages on disk
        en_pages = ga.discover_enabled_pages(ROOT, locale="en", narrated_only=True)
        en_names = [p.name for p in en_pages]
        self.assertIn("introduction.md", en_names)

        pl_pages = ga.discover_enabled_pages(ROOT, locale="pl", narrated_only=True)
        pl_names = [p.name for p in pl_pages]
        self.assertIn("introduction.md", pl_names)

    def test_authoritative_github_urls_and_injection(self) -> None:
        locales_cfg = bl.load_locales_config(ROOT)
        enabled = bl.get_enabled_locales(locales_cfg)
        base_myst = bl.load_yaml_file(ROOT / "myst.yml")

        en_edit, en_src = bl.authoritative_github_urls(
            base_myst, "en", "en", enabled["en"], "ui-library.md"
        )
        self.assertEqual(
            en_edit, "https://github.com/soft-cloud-dev/soft-cloud-dev/edit/main/ui-library.md"
        )
        self.assertEqual(
            en_src, "https://github.com/soft-cloud-dev/soft-cloud-dev/blob/main/ui-library.md"
        )

        pl_edit, pl_src = bl.authoritative_github_urls(
            base_myst, "pl", "en", enabled["pl"], "ui-library.md"
        )
        self.assertEqual(
            pl_edit,
            "https://github.com/soft-cloud-dev/soft-cloud-dev/edit/main/i18n/pl/ui-library.md",
        )
        self.assertEqual(
            pl_src,
            "https://github.com/soft-cloud-dev/soft-cloud-dev/blob/main/i18n/pl/ui-library.md",
        )

        md_with_fm = "---\ntitle: UI Library\n---\n\n# UI Library\n"
        injected_md = bl.inject_authoritative_repo_urls(
            md_with_fm, "ui-library.md", pl_edit, pl_src
        )
        self.assertIn(f"edit_url: {pl_edit}", injected_md)
        self.assertIn(f"source_url: {pl_src}", injected_md)

        md_without_fm = "# Architecture\n\nBody.\n"
        injected_no_fm = bl.inject_authoritative_repo_urls(
            md_without_fm, "architecture.md", en_edit, en_src
        )
        self.assertTrue(injected_no_fm.startswith("---\n"))
        self.assertIn(f"edit_url: {en_edit}", injected_no_fm)

    def test_rewrite_staged_source_urls_in_text(self) -> None:
        locales_cfg = bl.load_locales_config(ROOT)
        leaked = (
            '<a href="https://github.com/soft-cloud-dev/soft-cloud-dev/edit/main/'
            '_build/locales/en/workspace/ui-library.md">Edit</a>'
            '<a href="https://github.com/soft-cloud-dev/soft-cloud-dev/edit/main/'
            '_build/locales/pl/workspace/guides.md">Edit PL</a>'
        )
        cleaned = bl.rewrite_staged_source_urls_in_text(leaked, locales_cfg)
        self.assertNotIn("/_build/locales/", cleaned)
        self.assertIn(
            "https://github.com/soft-cloud-dev/soft-cloud-dev/edit/main/ui-library.md",
            cleaned,
        )
        self.assertIn(
            "https://github.com/soft-cloud-dev/soft-cloud-dev/edit/main/i18n/pl/guides.md",
            cleaned,
        )

    def test_notebook_links_to_untranslated_published_slugs(self) -> None:
        routes = {"design-system/component-architecture.md": "https://my.softcloud.dev/design-system/components"}
        target = "/design-system/components"
        literal = f"[Example]({target})"
        unchanged = (
            f"[Local](/projects/) [Remote](//example.org{target}) [Image](/static/x.svg)\n"
            f"`{literal}`\n```md\n{literal}\n```\n"
        )
        notebook = {"cells": [
            {"cell_type": "markdown", "source": [
                f'[Components]({target}/?mode=all#buttons "Reference")\n', unchanged,
            ]},
            {"cell_type": "code", "source": [literal], "outputs": [{"text": literal}]},
        ]}
        path = "notebooks/example.ipynb"
        result = bl._rewrite_unstaged_links_in_document(json.dumps(notebook), path, routes)
        cells = json.loads(result)["cells"]
        self.assertEqual("".join(cells[0]["source"]),
                         '[Components](https://my.softcloud.dev/design-system/components?mode=all#buttons "Reference")\n'
                         + unchanged)
        self.assertEqual(cells[1], notebook["cells"][1])
        self.assertEqual(bl._rewrite_unstaged_links_in_document(result, path, routes), result)

    def test_refresh_existing_article_initializer(self) -> None:
        page = self.tmp_dir / "article.html"
        page.write_text('<html><body><main></main></body></html>', encoding="utf-8")
        bl.inject_language_switcher_into_html(self.tmp_dir, {}, "/docs")
        original = page.read_text(encoding="utf-8")
        self.assertEqual(original.count("initDocumentOutline();"), 1)
        self.assertIn('"/docs/widgets/document-outline.mjs"', original)
        stale = "".join(line for line in original.splitlines(keepends=True) if "initDocumentOutline" not in line)
        page.write_text(stale, encoding="utf-8")
        self.assertEqual(bl.inject_language_switcher_into_html(self.tmp_dir, {}, "/docs"), 1)
        self.assertEqual(page.read_text(encoding="utf-8"), original)
        self.assertEqual(bl.inject_language_switcher_into_html(self.tmp_dir, {}, "/docs"), 0)

    def test_validate_article_navigation_and_english_fallback(self) -> None:
        validate = runpy.run_path(str(ROOT / "scripts/validate-handbook-build.py"))["validate_article_navigation"]
        site = self.tmp_dir
        (site / "widgets").mkdir()
        (site / "widgets/document-outline.mjs").touch()
        (site / "tokens").mkdir()
        (site / "tokens/index.html").touch()
        article = site / "pl/notebook/index.html"
        article.parent.mkdir(parents=True)
        article.write_text(
            '<html><body><article><a href="https://example.org/tokens?q=1#title">EN</a>'
            '<a href="../../tokens/">Relative</a><a href="#section">Section</a>'
            '<a href="//other.example.org/missing">External</a>'
            '<script>const sample = \'<a href="/missing">\';</script>'
            '</article></body></html>', encoding="utf-8",
        )
        self.assertEqual(validate(site, "https://example.org", "/docs"), [
            "pl/notebook/index.html: expected one document outline initializer",
        ])
        bl.inject_language_switcher_into_html(site, {}, "/docs")
        self.assertEqual(validate(site, "https://example.org", "/docs"), [])
        html = article.read_text(encoding="utf-8")
        article.write_text(html.replace("https://example.org/tokens", "/docs/pl/tokens"), encoding="utf-8")
        self.assertEqual(validate(site, "https://example.org", "/docs"), [
            "pl/notebook/index.html: broken handbook link /docs/pl/tokens?q=1#title",
        ])
        article.write_text(html.replace("example.org/tokens", "example.org/missing"), encoding="utf-8")
        self.assertEqual(validate(site, "https://example.org", "/docs"), [
            "pl/notebook/index.html: broken handbook link https://example.org/missing?q=1#title",
        ])

    def test_materialize_explicit_slug_routes(self) -> None:
        base_myst = bl.load_yaml_file(ROOT / "myst.yml")
        locales_cfg = bl.load_locales_config(ROOT)
        self.assertEqual(
            bl.extract_explicit_frontmatter_slug(ROOT / "components" / "index.md"),
            "components",
        )

        out_dir = self.tmp_dir / "html"
        index1_dir = out_dir / "index-1"
        index1_dir.mkdir(parents=True, exist_ok=True)
        (index1_dir / "index.html").write_text(
            '<html><body><a href="/index-1">Catalog</a><script>{"slug":"index-1","url":"/index-1"}</script></body></html>',
            encoding="utf-8",
        )
        (out_dir / "index-1.json").write_text('{"slug":"index-1"}', encoding="utf-8")

        materialized = bl.materialize_explicit_slug_routes(ROOT, base_myst, out_dir)
        self.assertIn("components", materialized)
        self.assertTrue((out_dir / "components" / "index.html").is_file())
        self.assertTrue((out_dir / "components.json").is_file())
        self.assertIn('"slug":"components"', (out_dir / "components" / "index.html").read_text(encoding="utf-8"))
        self.assertIn('"slug":"components"', (out_dir / "components.json").read_text(encoding="utf-8"))

        manifest = bl.build_route_manifest(ROOT, locales_cfg, base_myst, output_html_dir=out_dir)
        self.assertIn("components", manifest["pages"])
        self.assertEqual(
            manifest["pages"]["components"]["translations"]["en"]["route"],
            "/components",
        )

    def test_all_main_pages_include_voice_player_widget(self) -> None:
        import json
        import re

        widget_re = re.compile(
            r"```\{anywidget\}\s+([^\n]+)\n(\{.*?\})\n```",
            re.DOTALL,
        )
        main_pages = [
            ("README.md", "./widgets/voice-player.mjs", "readme", True),
            ("introduction.md", "./widgets/voice-player.mjs", "introduction", True),
            ("guides.md", "./widgets/voice-player.mjs", "guides", True),
            ("notebooks.md", "./widgets/voice-player.mjs", "notebooks", True),
            ("ui-library.md", "./widgets/voice-player.mjs", "ui-library", True),
            ("projects.md", "./widgets/voice-player.mjs", "projects", True),
            ("architecture.md", "./widgets/voice-player.mjs", "architecture", True),
            ("contributing.md", "./widgets/voice-player.mjs", "contributing", True),
            ("projects/linux.md", "../widgets/voice-player.mjs", "projects-linux", True),
            ("projects/freeipa.md", "../widgets/voice-player.mjs", "projects-freeipa", True),
            ("components/index.md", "../widgets/voice-player.mjs", "components-index", False),
        ]
        for rel, expected_widget, expected_page, is_translated in main_pages:
            content = (ROOT / rel).read_text(encoding="utf-8")
            match = widget_re.search(content)
            self.assertIsNotNone(match, f"Missing anywidget voice-player in {rel}")
            self.assertEqual(match.group(1).strip(), expected_widget, rel)
            payload = json.loads(match.group(2))
            self.assertEqual(payload, {"page": expected_page}, rel)

            if is_translated:
                for loc in ("de", "es", "fr", "pl"):
                    loc_path = ROOT / "i18n" / loc / rel
                    loc_content = loc_path.read_text(encoding="utf-8")
                    loc_match = widget_re.search(loc_content)
                    self.assertIsNotNone(loc_match, f"Missing anywidget voice-player in i18n/{loc}/{rel}")
                    self.assertEqual(loc_match.group(1).strip(), expected_widget, f"i18n/{loc}/{rel}")
                    loc_payload = json.loads(loc_match.group(2))
                    self.assertEqual(loc_payload, {"page": expected_page, "locale": loc}, f"i18n/{loc}/{rel}")


if __name__ == "__main__":
    unittest.main()
