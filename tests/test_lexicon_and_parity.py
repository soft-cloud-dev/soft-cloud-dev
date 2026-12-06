#!/usr/bin/env python3
"""Regression tests for Phases 1-3 lexicon, segmentation, narration, and parity remediations."""

from __future__ import annotations

import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS_DIR = ROOT / "tools"
PYTHON_DIR = ROOT / "assets" / "python"
for p in (str(TOOLS_DIR), str(PYTHON_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

import generate_audio as ga  # noqa: E402
import i18n_utils  # noqa: E402
import translation_engine as te  # noqa: E402
import verify_locales as vl  # noqa: E402
from softcloud_security import validate_url  # noqa: E402
from softcloud_ui import UI, _find_fontawesome_root  # noqa: E402


class LexiconAndParityTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_dir = Path(tempfile.mkdtemp(prefix="test_lex_parity_"))
        self.addCleanup(lambda: shutil.rmtree(self.tmp_dir, ignore_errors=True))

    def test_identity_guard_flags_untranslated_reviewed_document(self) -> None:
        for loc in ("pl", "de", "es", "fr"):
            docs = vl.discover_source_documents(ROOT)
            self.assertEqual(vl.verify_no_untranslated_reviewed_documents(ROOT, loc, docs), [])

        # Stage minimal repo where a reviewed non-English doc has identical prose to English
        (self.tmp_dir / "i18n" / "pl").mkdir(parents=True)
        shutil.copy2(ROOT / "i18n" / "locales.yml", self.tmp_dir / "i18n" / "locales.yml")
        shutil.copy2(ROOT / "i18n" / "glossary.yml", self.tmp_dir / "i18n" / "glossary.yml")
        (self.tmp_dir / "sample.md").write_text("# Hello\n\nUntranslated English paragraph.\n", encoding="utf-8")
        (self.tmp_dir / "i18n" / "pl" / "sample.md").write_text(
            "# Hello\n\nUntranslated English paragraph.\n", encoding="utf-8"
        )
        prov = {
            "schema_version": "1.0",
            "locale": "pl",
            "documents": {
                "sample.md": {"revision_state": "reviewed"},
            },
        }
        (self.tmp_dir / "i18n" / "pl" / "provenance.json").write_text(
            json.dumps(prov), encoding="utf-8"
        )
        errs = vl.verify_no_untranslated_reviewed_documents(self.tmp_dir, "pl", ["sample.md"])
        self.assertEqual(len(errs), 1)
        self.assertIn("identical to English", errs[0])

    def test_clean_inline_markdown_preserves_adjacent_roles_and_dunders(self) -> None:
        line = "Prefer: MyST `{note}`, `{tip}`, `{admonition}` with `__html__` and `sc-tokens__swatches`."
        cleaned = ga.clean_inline_markdown(line)
        self.assertEqual(
            cleaned,
            "Prefer: MyST {note}, {tip}, {admonition} with __html__ and sc-tokens__swatches.",
        )
        self.assertEqual(ga.clean_inline_markdown("Use {icon}`rocket` and {fa}`solid server`."), "Use rocket and solid server.")

    def test_clean_inline_markdown_strips_raw_html_and_aria_hidden(self) -> None:
        raw_html = (
            '<div class="sc-tokens__swatches" role="group">'
            '<div class="sc-tokens__patch" aria-hidden="true">Aa</div>'
            '<div class="sc-tokens__label">Red</div>'
            "</div>"
        )
        cleaned = ga.clean_inline_markdown(raw_html)
        self.assertNotIn("<div", cleaned)
        self.assertNotIn("Aa", cleaned)
        self.assertEqual(cleaned, "Red")

    def test_extract_markdown_blocks_unwraps_div_handles_tilde_nonprose_and_chunks_lists(self) -> None:
        readme_doc = ga.extract_document(ROOT / "README.md", ROOT)
        headings = [e.text for e in readme_doc.elements if e.kind == "heading"]
        code_blocks = [e for e in readme_doc.elements if e.kind == "code_block"]
        self.assertEqual(len(headings), 8)
        self.assertEqual(len(code_blocks), 1)

        sample = (
            "# Demo\n\n"
            "~~~css\n.a { color: red; }\n~~~\n\n"
            ":::{iframe} https://www.youtube-nocookie.com/embed/abc\n:width: 100%\n:::\n\n"
            ":::{math}\nE = mc^2\n:::\n\n"
            ":::{div}\n:::{note}\nNested note.\n:::\nTrailing text.\n:::\n"
        )
        blocks = ga.extract_markdown_blocks(sample)
        kinds = [b["kind"] for b in blocks]
        self.assertIn("code_block", kinds)
        text_all = " ".join(b["text"] for b in blocks if b["kind"] != "code_block")
        self.assertNotIn("youtube-nocookie", text_all)
        self.assertNotIn("E = mc^2", text_all)
        self.assertNotIn("~~~", text_all)
        self.assertIn("Nested note.", text_all)
        self.assertIn("Trailing text.", text_all)

        # Oversized list in guides.md is sub-chunked cleanly <= 1800 chars
        guides_doc = ga.extract_document(ROOT / "guides.md", ROOT)
        self.assertTrue(
            all(len(e.text) <= ga.DEFAULT_MAX_CHUNK_CHARS for e in guides_doc.elements if e.kind != "code_block")
        )

    def test_markdown_parser_parity_and_parenthesized_links(self) -> None:
        doc = (
            ":::::::{div}\n# First\n\nSee [Button](wiki:Button_(computing)).\n\n"
            ":::{math}\nx^2\n:::\n\n"
            ":::{code-block} python\n# not a heading\ny = 2\n:::\n\n"
            "## Second\n\nBody.\n:::::::\n"
        )
        _, secs = i18n_utils.split_markdown_sections(doc)
        self.assertEqual([s["heading"] for s in secs], ["__preamble__", "First", "Second"])

        links = i18n_utils.extract_markdown_links(doc)
        self.assertEqual(links, ["wiki:Button_(computing)"])

        masked, orig = te.protect_markdown(doc)
        self.assertNotIn("x^2", masked)
        self.assertNotIn("y = 2", masked)
        self.assertNotIn("wiki:Button_(computing)", masked)
        self.assertIn("# First", masked)
        self.assertIn("## Second", masked)
        self.assertEqual(te.restore_markdown(masked, orig), doc)

        self.assertEqual(
            ga.clean_inline_markdown("See [Button](wiki:Button_(computing)) for details."),
            "See Button for details.",
        )

    def test_glossary_locales_toc_and_ui_sync(self) -> None:
        myst = i18n_utils.load_yaml_file(ROOT / "myst.yml")
        locales_cfg = i18n_utils.load_locales_config(ROOT)
        glossary = i18n_utils.load_glossary(ROOT)

        self.assertNotIn("narrated_pages", locales_cfg)

        def collect_titles(entries):
            titles = []
            for e in entries:
                if isinstance(e, dict):
                    if "title" in e:
                        titles.append(e["title"])
                    if isinstance(e.get("children"), list):
                        titles.extend(collect_titles(e["children"]))
            return titles

        myst_titles = set(collect_titles(myst["project"]["toc"]))
        for code, info in locales_cfg["locales"].items():
            toc_titles = info["site"]["toc_titles"]
            self.assertEqual(set(toc_titles.keys()), myst_titles, f"TOC title mismatch for {code}")
            voice = info["voice"]
            self.assertEqual(voice.get("mp3_bitrate"), "128k")
            self.assertTrue(voice.get("language_code"))
            self.assertTrue(voice.get("speech_style"))
            self.assertNotIn("language_instruction", voice)

        invariants = set(glossary["invariant_terms"])
        for expected in ("Web Awesome", "MyST", "Cloudflare", "Font Awesome", "Declarative Shadow DOM", "Lit", "Remix", "Node.js"):
            self.assertIn(expected, invariants)
        for pruned in ("Python (JB2)", "jb2-python", "requirements.in", "requirements.lock"):
            self.assertNotIn(pruned, invariants)
        self.assertNotIn("hermetic_execution", glossary["domain_terms"])
        self.assertNotIn("profile_conformance", glossary["domain_terms"])
        self.assertEqual(glossary["domain_terms"]["computational_notebooks"]["de"], "Rechen-Notebooks")
        self.assertEqual(glossary["domain_terms"]["computational_notebooks"]["fr"], "Notebooks de calcul")

        self.assertEqual(vl.verify_ui_lexicon_sync(ROOT), [])

    def test_python_url_and_ui_schema_parity(self) -> None:
        for bad_url in (
            "https://exa mple.com/path",
            "https://example.com:abc/path",
            "https://example.com:99999/path",
        ):
            ok, _ = validate_url(bad_url)
            self.assertFalse(ok, f"Expected Python validate_url to reject {bad_url!r}")

        btn_meta = json.loads(UI.button("Save", variant="default")._repr_html_().split('style="display:none">')[1].split("<")[0].replace("&quot;", '"'))
        self.assertNotIn("variant", btn_meta)

        card_meta = json.loads(UI.card_text("Body", appearance="default")._repr_html_().split('style="display:none">')[1].split("<")[0].replace("&quot;", '"'))
        self.assertNotIn("appearance", card_meta)

        callout_meta = json.loads(UI.callout_text("Body", appearance="default", icon="info")._repr_html_().split('style="display:none">')[1].split("<")[0].replace("&quot;", '"'))
        self.assertNotIn("appearance", callout_meta)
        self.assertEqual(callout_meta["icon"], "circle-info")

        if _find_fontawesome_root() is not None:
            with self.assertRaises(ValueError):
                UI.icon("nonexistent-icon-xyz")
            with self.assertRaises(ValueError):
                UI.callout_text("Body", icon="nonexistent-icon-xyz")


if __name__ == "__main__":
    unittest.main()
