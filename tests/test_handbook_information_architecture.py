"""Structural regression checks for the Executable Handbook first implementation."""
from __future__ import annotations

import re
import unittest
from pathlib import Path
from urllib.parse import urlsplit

import tinycss2
import yaml


ROOT = Path(__file__).resolve().parents[1]
HANDBOOK_PAGES = (
    "README.md",
    "ui-library.md",
    "guides.md",
    "notebooks.md",
    "projects.md",
    "projects/freeipa.md",
    "contributing.md",
)


def toc_files(entries):
    for entry in entries:
        if "file" in entry:
            yield entry["file"]
        yield from toc_files(entry.get("children", []))


class HandbookInformationArchitectureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.config = yaml.safe_load((ROOT / "myst.yml").read_text(encoding="utf-8"))
        cls.locales = yaml.safe_load((ROOT / "i18n/locales.yml").read_text(encoding="utf-8"))
        cls.files = list(toc_files(cls.config["project"]["toc"]))

    def test_references_are_unique_and_exist(self):
        self.assertEqual(len(self.files), len(set(self.files)), "Duplicate TOC file")
        for path in self.files:
            with self.subTest(path=path):
                self.assertTrue((ROOT / path).is_file(), f"Missing TOC source: {path}")

    def test_existing_catalog_and_notebooks_are_preserved(self):
        component_pages = [p for p in self.files if p.startswith("components/")]
        self.assertGreaterEqual(len(component_pages), 85)
        for required in (
            "components/index.md",
            "components/authoring-guide.md",
            "notebooks/experiment.ipynb",
            "notebooks/webawesome-docs.ipynb",
            *HANDBOOK_PAGES,
        ):
            with self.subTest(path=required):
                self.assertIn(required, self.files)

    def test_sections_and_nav_match_the_handbook(self):
        groups = [e["title"] for e in self.config["project"]["toc"] if e.get("children")]
        self.assertEqual(groups, ["Systems & Laboratories", "Platform Engineering"])
        self.assertEqual(
            [(i["title"], i["url"]) for i in self.config["site"]["nav"]],
            [
                ("Guides", "/guides"),
                ("Notebooks", "/notebooks"),
                ("UI Library", "/ui-library"),
                ("Projects", "/projects"),
                ("Identity", "/identity"),
                ("Design System", "/design-system"),
            ],
        )

    def test_nav_uses_source_relative_urls_before_myst_base_url(self):
        import sys
        sys.path.insert(0, str(ROOT / "tools"))
        from build_locales import build_localized_myst_config
        for code, info in self.locales["locales"].items():
            with self.subTest(locale=code):
                cfg = build_localized_myst_config(
                    self.config, code, info, staged_files=set(self.files)
                )
                self.assertEqual(
                    [item["url"] for item in cfg["site"]["nav"]],
                    ["/guides", "/notebooks", "/ui-library", "/projects", "/identity", "/design-system"],
                )

    def test_notebook_theme_is_not_nested_under_a_badge_selector(self):
        css = (ROOT / self.config["site"]["options"]["style"]).read_text(encoding="utf-8")
        rules = tinycss2.parse_stylesheet(css, skip_comments=True, skip_whitespace=True)
        self.assertFalse([rule for rule in rules if rule.type == "error"])
        selectors = {
            selector.strip()
            for rule in rules if rule.type == "qualified-rule"
            for selector in tinycss2.serialize(rule.prelude).split(",")
        }
        self.assertIn(".sc-breadcrumbs__expand", selectors)
        self.assertIn("main article .myst-code-body", selectors)
        self.assertIn('main article [data-name="outputs-container"]', selectors)
        faces = [rule for rule in rules if rule.type == "at-rule" and rule.lower_at_keyword == "font-face"]
        self.assertGreaterEqual(len(faces), 2)

    def test_stylesheet_and_document_links_exist(self):
        style = self.config["site"]["options"]["style"]
        css = (ROOT / style).read_text(encoding="utf-8")
        for name in ("sc-handbook__hero", "sc-handbook__verification",
                     "sc-handbook__routes", "sc-handbook__projects"):
            self.assertIn(name, css)

        overview_css = (ROOT / "assets" / "static" / "overview" / "overview.css").read_text(encoding="utf-8")
        ov_rules = tinycss2.parse_stylesheet(overview_css, skip_comments=True, skip_whitespace=True)
        self.assertFalse([rule for rule in ov_rules if rule.type == "error"])
        ov_selectors = {
            selector.strip()
            for rule in ov_rules if rule.type == "qualified-rule"
            for selector in tinycss2.serialize(rule.prelude).split(",")
        }
        for name in (
            "#sidebar", ".toolbar", ".feature", ".quick", ".overview-showcase",
            ".stats", ".gallery", "#detail", ".contours", "#compare",
        ):
            self.assertIn(name, overview_css)
        for required_sel in (".stats", ".gallery", "#detail", ".contours", "#compare", "#compare:hover", "#compare:focus-visible"):
            self.assertIn(required_sel, ov_selectors)
        compare_hover_rule = next(
            rule for rule in ov_rules
            if rule.type == "qualified-rule"
            and "#compare:hover" in tinycss2.serialize(rule.prelude)
            and "#compare:focus-visible" in tinycss2.serialize(rule.prelude)
        )
        self.assertIn("#ffa3af", tinycss2.serialize(compare_hover_rule.content).lower())
        self.assertNotIn("data:", overview_css)

        for page in HANDBOOK_PAGES:
            text = (ROOT / page).read_text(encoding="utf-8")
            for target in re.findall(r"\]\(([^\s)]+)(?:\s+[^)]*)?\)", text):
                parts = urlsplit(target)
                if parts.scheme or parts.netloc or target.startswith("#"):
                    continue
                expected = (ROOT / page).parent / parts.path
                with self.subTest(page=page, target=target):
                    self.assertTrue(expected.is_file(), f"Broken local link in {page}: {target}")

    def test_required_localized_pages_still_in_toc(self):
        required = set(self.locales["required_pages"])
        self.assertTrue(required <= set(self.files))
        required_nav = {"Guides", "Notebooks", "UI Library", "Projects"}
        self.assertEqual(set(self.locales["locales"]), {"en", "pl", "de", "es", "fr"})
        for code, info in self.locales["locales"].items():
            with self.subTest(locale=code):
                self.assertEqual(required_nav, set(info["site"]["nav_titles"]))
                for mandatory in self.locales["required_pages"]:
                    expected = ROOT / mandatory if code == "en" else ROOT / "i18n" / code / mandatory
                    self.assertTrue(expected.is_file(), f"Missing core localized source {expected}")

    def test_staged_locale_workspaces_have_no_broken_relative_links(self):
        import sys
        import tempfile

        sys.path.insert(0, str(ROOT / "tools"))
        from build_locales import stage_locale_workspace
        from i18n_utils import _parse_myst_document_slice, _strip_frontmatter_with_offset

        default_locale = str(self.locales.get("default_locale", "en"))
        canonical_domain = str(self.locales.get("canonical_domain", "https://my.softcloud.dev"))
        inline_code_re = re.compile(r"(`+)(?!`)(.+?)(?<!`)\1(?!`)")
        link_re = re.compile(r"\]\(((?:\([^)\s]*\)|[^)\s])+)(?:\s+(?:\([^)]*\)|[^)])*)?\)")

        with tempfile.TemporaryDirectory(prefix="test_staged_links_") as td:
            staging_root = Path(td)
            for code, info in self.locales["locales"].items():
                if not info.get("enabled", True):
                    continue
                ws = stage_locale_workspace(
                    root=ROOT,
                    locale_code=code,
                    locale_info=info,
                    base_myst=self.config,
                    default_locale=default_locale,
                    staging_root=staging_root,
                    canonical_domain=canonical_domain,
                )
                for md_path in sorted(ws.rglob("*.md")):
                    if "_build" in md_path.parts or md_path.relative_to(ws).parts[:1] == ("assets",):
                        continue
                    rel_doc = md_path.relative_to(ws).as_posix()
                    _, body, _ = _strip_frontmatter_with_offset(md_path.read_text(encoding="utf-8"))
                    prose = "\n".join(_parse_myst_document_slice(body)["prose_slices"])
                    prose_no_code = inline_code_re.sub(" ", prose)
                    for target in link_re.findall(prose_no_code):
                        parts = urlsplit(target)
                        if parts.scheme or parts.netloc or not parts.path or target.startswith(("#", "/", "?")):
                            continue
                        resolved = (md_path.parent / parts.path).resolve()
                        with self.subTest(locale=code, doc=rel_doc, target=target):
                            self.assertTrue(
                                resolved.is_file(),
                                f"Broken relative link in staged {code} workspace ({rel_doc}): {target}",
                            )


if __name__ == "__main__":
    unittest.main()
