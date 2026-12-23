#!/usr/bin/env python3
"""Verify the compiled Executable Handbook Overview shell and subpages.

Runs after MyST builds and after the multilingual site is assembled.
No browser, live server, or network access is required.
"""
from __future__ import annotations

import argparse
import json
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

from bs4 import BeautifulSoup


OVERVIEW_EXPECTED_COPY = {
    "en": {
        "headline": "Executable Handbook",
        "quick_heading": "Quick links",
        "links": (
            "Open notebook",
            "Publish your first page",
            "Browse UI patterns",
            "Explore the architecture",
            "SoftCloud Node Linux",
            "FreeIPA",
        ),
    },
    "pl": {
        "headline": "Podręcznik wykonywalny",
        "quick_heading": "Szybkie linki",
    },
    "de": {
        "headline": "Ausführbares Handbuch",
        "quick_heading": "Schnellzugriff",
    },
    "es": {
        "headline": "Manual ejecutable",
        "quick_heading": "Enlaces rápidos",
    },
    "fr": {
        "headline": "Manuel exécutable",
        "quick_heading": "Liens rapides",
    },
}


class ArticleNavigation(HTMLParser):
    """Scan real anchors and the generated module, ignoring examples in page data."""

    def __init__(self) -> None:
        super().__init__()
        self.links: set[str] = set()
        self.modules: list[str] = []
        self.in_navigation = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "a":
            href = dict(attrs).get("href")
            if href:
                self.links.add(href)
        if tag == "script" and dict(attrs).get("data-softcloud-lang-switcher") == "1":
            self.in_navigation = True
            self.modules.append("")

    def handle_data(self, data: str) -> None:
        if self.in_navigation:
            self.modules[-1] += data

    def handle_endtag(self, tag: str) -> None:
        if tag == "script":
            self.in_navigation = False


def validate_article_navigation(root: Path, domain: str, base: str = "") -> list[str]:
    errors = []
    if not (root / "widgets/document-outline.mjs").is_file():
        errors.append("Missing document outline widget")
    domain = domain.rstrip("/")
    host = urlsplit(domain).netloc
    base = base.rstrip("/")
    for page in sorted(root.rglob("*.html")):
        if page.is_relative_to(root / "static") or page.name.startswith("404"):
            continue
        text = page.read_text(encoding="utf-8")
        if 'data-sc-overview-shell="1"' in text or "<article" not in text:
            continue
        rel = page.relative_to(root).as_posix()
        nav = ArticleNavigation()
        nav.feed(text)
        if (
            len(nav.modules) != 1
            or f'"{base}/widgets/document-outline.mjs"' not in nav.modules[0]
            or nav.modules[0].count("initDocumentOutline();") != 1
        ):
            errors.append(f"{rel}: expected one document outline initializer")

        # Include canonical English fallbacks, which MyST renders as absolute URLs.
        source = f"{domain}{base}/{rel}"
        for href in sorted(nav.links):
            url = urlsplit(urljoin(source, href))
            if url.scheme not in ("http", "https") or url.netloc != host:
                continue
            path = unquote(url.path).removeprefix(base + "/").strip("/")
            target = root / path
            if "\x00" in path or ".." in Path(path).parts or not (
                target.is_file() or (target / "index.html").is_file() or (root / f"{path}.html").is_file()
            ):
                errors.append(f"{rel}: broken handbook link {href}")
    return errors


def validate(root: Path) -> list[str]:
    errors: list[str] = []
    page = root / "index.html"
    if not page.is_file():
        return ["Missing compiled root handbook route (/)"]

    manifest_path = root / "i18n/route-manifest.json"
    if manifest_path.is_file():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        errors.extend(validate_article_navigation(root, manifest["canonical_domain"], manifest.get("base_url", "")))
    else:
        errors.append("Missing handbook route manifest")

    overview_css = root / "static" / "overview" / "overview.css"
    if not overview_css.is_file():
        errors.append("Missing compiled Overview stylesheet: static/overview/overview.css")
    else:
        css_text = overview_css.read_text(encoding="utf-8")
        if "data:" in css_text:
            errors.append("static/overview/overview.css must not embed inline data: URIs")
        if "#sidebar" not in css_text:
            errors.append("static/overview/overview.css missing expected Overview shell selectors")

    for font_name in ("inter.woff2", "jetbrains-mono.woff2"):
        if not (root / "static" / "overview" / "fonts" / font_name).is_file():
            errors.append(f"Missing externalized Overview font: static/overview/fonts/{font_name}")

    components_index = root / "components" / "index.html"
    if not components_index.is_file():
        errors.append("Missing compiled component catalog route (/components/index.html)")
    else:
        components_soup = BeautifulSoup(components_index.read_text(encoding="utf-8"), "html.parser")
        comp_h1 = components_soup.select_one("main h1")
        if comp_h1 is None or "Component Catalog" not in comp_h1.get_text(" ", strip=True):
            errors.append("Compiled /components/index.html is missing the Component Catalog heading")

    github_edit_base = "https://github.com/soft-cloud-dev/soft-cloud-dev/edit/main"
    for code in ("en", "pl", "de", "es", "fr"):
        sub = root if code == "en" else root / code
        doc = sub / "index.html"
        if not doc.is_file():
            errors.append(f"[{code}] Missing localized homepage: {doc}")
            continue
        doc_text = doc.read_text(encoding="utf-8")
        localized = BeautifulSoup(doc_text, "html.parser")

        html = localized.find("html")
        if not html or html.get("lang") != code:
            errors.append(f"[{code}] Incorrect document language")
        if not html or html.get("data-sc-overview-shell") != "1":
            errors.append(f"[{code}] Homepage is missing data-sc-overview-shell=\"1\"")

        # Required Overview shell landmarks and controls
        for selector in (
            "#dock #sidebar",
            "header.toolbar",
            "#openSearch",
            "[data-sc-lang-switcher]",
            "#theme",
            "main#main .intro",
            ".listenBox #listen",
            ".feature .notebook #snippet",
            "nav.quick",
            "#identity-showcase-host",
            "dialog#drawer",
            "dialog#finder",
        ):
            if localized.select_one(selector) is None:
                errors.append(f"[{code}] Overview homepage missing {selector}")

        prefix = "" if code == "en" else f"/{code}"
        directory = localized.select("#identity-showcase-host a.project-directory")
        if len(directory) != 1 or directory[0].get("href") != f"{prefix}/projects/":
            errors.append(f"[{code}] Expected one link to {prefix}/projects/ in Reference Platform")
        if localized.select_one(".overview-projects") is not None:
            errors.append(f"[{code}] Duplicate Overview projects strip")

        # Zero inline data: URIs in images, audio, or stylesheet links
        for tag_name, attr in (("img", "src"), ("audio", "src"), ("link", "href")):
            for tag in localized.find_all(tag_name):
                val = str(tag.get(attr) or "")
                if val.startswith("data:"):
                    errors.append(f"[{code}] Disallowed data: URI on <{tag_name} {attr}>")

        # Catalog script must be present on disk
        catalog_path = root / "static" / "overview" / f"catalog-{code}.js"
        if not catalog_path.is_file():
            errors.append(f"[{code}] Missing search catalog: {catalog_path.relative_to(root)}")

        # Localized headline and quick links heading
        expected = OVERVIEW_EXPECTED_COPY[code]
        h1 = localized.select_one("main#main h1")
        if h1 is None or expected["headline"] not in h1.get_text(" ", strip=True):
            errors.append(f"[{code}] Overview headline mismatch (expected {expected['headline']!r})")
        qh = localized.select_one("nav.quick h2")
        if qh is None or expected["quick_heading"] not in qh.get_text(" ", strip=True):
            errors.append(f"[{code}] Quick links heading mismatch (expected {expected['quick_heading']!r})")

        if code == "en":
            links = [(a.get_text(" ", strip=True), a.get("href", "")) for a in localized.find_all("a")]
            for text in expected["links"]:
                if not any(text.lower() in label.lower() for label, _ in links):
                    errors.append(f"[en] Overview link missing: {text}")
            if localized.select("[data-sc-en-only]"):
                errors.append("[en] English Overview must not render EN fallback badges")
        else:
            en_badges = localized.select("a[data-sc-en-only='1'] .lang-tag")
            if len(en_badges) < 6 or any(b.get_text(strip=True) != "EN" for b in en_badges):
                errors.append(f"[{code}] Overview missing expected EN badges on untranslated destinations")
            for tr_href in (f"{prefix}/guides/", f"{prefix}/experiment/", f"{prefix}/linux/", f"{prefix}/projects/"):
                tr_link = localized.select_one(f'a[href="{tr_href}"]')
                if tr_link is not None and tr_link.get("data-sc-en-only") == "1":
                    errors.append(f"[{code}] Translated route {tr_href} wrongly marked as EN-only")

        # Verify all local links resolve to compiled routes
        for a in localized.find_all("a"):
            href = str(a.get("href") or "")
            label = a.get_text(" ", strip=True)
            parsed = urlsplit(href)
            if href.startswith(("javascript:", "data:")):
                errors.append(f"[{code}] Unsafe link in Overview: {label}")
            if not href or parsed.scheme or parsed.netloc or href.startswith("#"):
                continue
            local_path = parsed.path
            if not local_path.startswith("/"):
                continue
            route = root / local_path.lstrip("/")
            if route.is_file():
                continue
            if not ((route / "index.html").is_file() or (root / (local_path.lstrip("/") + ".html")).is_file()):
                errors.append(f"[{code}] Overview link target has no compiled route: {label} ({href})")

        # Authoritative Edit This Page metadata
        expected_readme_edit = (
            f"{github_edit_base}/README.md"
            if code == "en"
            else f"{github_edit_base}/i18n/{code}/README.md"
        )
        edit_link = localized.select_one('a[title="Edit This Page"]')
        if edit_link is None or edit_link.get("href") != expected_readme_edit or "/_build/locales/" in doc_text:
            errors.append(
                f"[{code}] Homepage Edit This Page metadata mismatch: expected {expected_readme_edit}"
            )

        # Verify book-theme subpages retain nav.myst-top-nav-bar and authoritative Edit This Page links
        for slug in ("guides", "notebooks", "ui-library", "projects"):
            slug_page = (sub / slug / "index.html") if (sub / slug / "index.html").is_file() else (sub / f"{slug}.html")
            if not slug_page.is_file():
                errors.append(f"[{code}] Missing localized page for {slug}")
                continue
            slug_soup = BeautifulSoup(slug_page.read_text(encoding="utf-8"), "html.parser")
            header = slug_soup.select_one("nav.myst-top-nav-bar")
            if header is None:
                errors.append(f"[{code}] Subpage /{slug}/ missing top navbar")
            else:
                nav_links = {a.get("href", "").rstrip("/") for a in header.find_all("a")}
                expected_nav = f"{prefix}/{slug}"
                if expected_nav not in nav_links:
                    errors.append(
                        f"[{code}] Missing localized navbar destination {expected_nav} on /{slug}/; "
                        f"actual links={sorted(nav_links)}"
                    )
            expected_slug_edit = (
                f"{github_edit_base}/{slug}.md"
                if code == "en"
                else f"{github_edit_base}/i18n/{code}/{slug}.md"
            )
            slug_edit_link = slug_soup.select_one('a[title="Edit This Page"]')
            if slug_edit_link is None or slug_edit_link.get("href") != expected_slug_edit:
                errors.append(
                    f"[{code}] {slug} Edit This Page link mismatch: expected {expected_slug_edit}, "
                    f"got {slug_edit_link.get('href') if slug_edit_link else None}"
                )
            if slug == "projects":
                proj_main = slug_soup.select_one("main")
                proj_hrefs = [str(a.get("href") or "") for a in (proj_main.find_all("a") if proj_main else [])]
                for needle in ("linux", "freebsd-lab", "registries", "tokendb", "browser-gateway", "freeipa"):
                    if not any(needle in h for h in proj_hrefs):
                        errors.append(f"[{code}] /projects/ catalog missing link for {needle}")
                proj_h2s = [h.get_text(" ", strip=True) for h in (proj_main.select("article h2") if proj_main else [])]
                if len(proj_h2s) < 4:
                    errors.append(f"[{code}] /projects/ catalog expected 4 Reference Platform category headings, got {len(proj_h2s)}")

        exp_page = (sub / "experiment" / "index.html") if (sub / "experiment" / "index.html").is_file() else (sub / "experiment.html")
        if not exp_page.is_file():
            errors.append(f"[{code}] Missing compiled verification notebook (/experiment/)")
        else:
            exp_soup = BeautifulSoup(exp_page.read_text(encoding="utf-8"), "html.parser")
            outputs = exp_soup.select('[data-name="outputs-container"]')
            if not outputs:
                errors.append(f"[{code}] /experiment/ is missing executed outputs-container")
            else:
                out_text = " ".join(o.get_text(" ", strip=True) for o in outputs)
                if "3.12.14" not in out_text:
                    errors.append(f"[{code}] /experiment/ recorded output missing 3.12.14: {out_text!r}")
                for forbidden in (".gemini", "worktrees", "Executable:", ".venv", "/Users/", "/home/"):
                    if forbidden in out_text:
                        errors.append(f"[{code}] /experiment/ recorded output leaks machine path ({forbidden!r})")

    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify-dir", default="_build/html")
    args = parser.parse_args()
    root = Path(args.verify_dir).resolve()
    errors = validate(root)
    if errors:
        for message in errors:
            print(f"[FAIL] {message}", file=sys.stderr)
        return 1
    print("[OK] Executable Handbook Overview shell, assets, catalogs, and subpages verified")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
