#!/usr/bin/env python3
"""
tools/render_overview_pages.py
------------------------------
Deterministic renderer for the SoftCloud Executable Handbook Overview homepage
(`/` and `/<locale>/`) and its build-derived search catalog (`catalog-<locale>.js`).

Preserves MyST `--strict` compilation of README.md (for `/index.json`, link checks,
provenance, and route-manifest.json) while emitting the standalone Overview shell
with zero inline `data:` URIs, BASE_URL-aware links, synced theme state, and the
Reference Platform showcase below Quick Links.
"""

from __future__ import annotations

import argparse
import html as html_lib
import json
import os
import re
import shutil
import sys
from pathlib import Path
from typing import Any

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from i18n_utils import (
    atomic_write_text,
    canonical_url_for_page,
    discover_toc_files,
    get_enabled_locales,
    load_locales_config,
    load_yaml_file,
    page_slug_from_rel_path,
    route_url_for_page,
)

PRIORITY_SLUGS = (
    "experiment",
    "guides",
    "notebooks",
    "ui-library",
    "projects",
    "design-system",
    "identity",
    "architecture",
)

LIBRARY_CATEGORY_ORDER = (
    "actions",
    "forms",
    "layout",
    "navigation",
    "feedback",
    "media",
    "data-viz",
    "helpers",
)

GROUP_GUIDES = ("guides", "authoring-guide", "contributing")
GROUP_NOTEBOOKS = ("experiment", "webawesome-docs", "identity-geometry")
GROUP_PROJECTS = (
    "linux",
    "projects/freebsd-lab",
    "projects/registries",
    "projects/tokendb",
    "projects/browser-gateway",
    "freeipa",
)

GROUP_OVERVIEW_KEY_BY_SLUG = {
    "guides": "guide_publish",
    "authoring-guide": "guide_authoring",
    "contributing": "guide_contributing",
    "experiment": "notebooks_experiment",
    "identity-geometry": "notebooks_identity_geometry",
    "linux": "project_linux",
    "freeipa": "project_freeipa",
}

GROUP_SOURCE_FILE_BY_SLUG = {
    "guides": "guides.md",
    "authoring-guide": "components/authoring-guide.md",
    "contributing": "contributing.md",
    "experiment": "notebooks/experiment.ipynb",
    "webawesome-docs": "notebooks/webawesome-docs.ipynb",
    "identity-geometry": "notebooks/identity-geometry.ipynb",
    "linux": "projects/linux.md",
    "projects/freebsd-lab": "projects/freebsd-lab.md",
    "projects/registries": "projects/registries.md",
    "projects/tokendb": "projects/tokendb.md",
    "projects/browser-gateway": "projects/browser-gateway.md",
    "freeipa": "projects/freeipa.md",
}

SNIPPET_SECTION_RE = re.compile(
    r"^##\s+Markdown code snippet\b(.*?)(?=^##\s|\Z)",
    re.MULTILINE | re.DOTALL,
)
HTML_FENCE_RE = re.compile(r"```html\s*\r?\n(.*?)\r?\n```", re.DOTALL)

FRONTMATTER_RE = re.compile(r"\A---\r?\n(.*?)\r?\n---(?:\r?\n|\Z)", re.DOTALL)
H1_RE = re.compile(r"^#\s+(.+?)\s*$", re.MULTILINE)


def _normalize_base_url(raw_base: str = "") -> str:
    clean = (raw_base or "").strip()
    if not clean or clean == "/":
        return ""
    return "/" + clean.strip("/")


def _extract_doc_meta(doc_path: Path, fallback_title: str) -> tuple[str, str]:
    """Extract (title, description) from Markdown frontmatter/H1 or Jupyter notebook."""
    if not doc_path.is_file():
        return fallback_title, ""
    try:
        raw = doc_path.read_text(encoding="utf-8")
    except Exception:
        return fallback_title, ""

    if doc_path.suffix.lower() == ".ipynb":
        try:
            nb = json.loads(raw)
        except Exception:
            return fallback_title, ""
        title = fallback_title
        desc = ""
        for cell in nb.get("cells", []):
            if cell.get("cell_type") != "markdown":
                continue
            src = "".join(cell.get("source", []))
            for line in src.splitlines():
                stripped = line.strip()
                if not stripped:
                    continue
                if stripped.startswith("# ") and title == fallback_title:
                    title = stripped[2:].strip()
                elif not stripped.startswith("#") and not stripped.startswith("```") and not stripped.startswith(":::") and not desc:
                    desc = re.sub(r"[*_`]", "", stripped)
                    desc = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", desc).strip()
                    break
            if title != fallback_title and desc:
                break
        return title, desc

    title = fallback_title
    desc = ""
    fm_match = FRONTMATTER_RE.match(raw)
    body = raw
    if fm_match:
        fm_text = fm_match.group(1)
        body = raw[fm_match.end() :]
        try:
            fm_data = load_yaml_file_from_text(fm_text)
        except Exception:
            fm_data = {}
        if isinstance(fm_data, dict):
            if fm_data.get("title"):
                title = str(fm_data["title"]).strip()
            if fm_data.get("description"):
                desc = str(fm_data["description"]).strip()

    if title == fallback_title:
        h1_match = H1_RE.search(body)
        if h1_match:
            title = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", h1_match.group(1)).strip()

    return title, desc


def load_yaml_file_from_text(text: str) -> Any:
    import yaml

    return yaml.safe_load(text)


def _format_duration_clock(seconds: float) -> str:
    total = max(0, int(round(seconds)))
    return f"{total // 60}:{total % 60:02d}"


def _resolve_readme_audio(
    root: Path,
    locale_code: str,
    default_locale: str,
    base_url: str,
) -> dict[str, Any]:
    """Resolve readme narration audio metadata with English fallback."""
    candidates: list[tuple[Path, str]] = []
    if locale_code != default_locale:
        candidates.append(
            (root / "audio" / locale_code / "readme", f"{base_url}/audio/{locale_code}/readme")
        )
    candidates.append((root / "audio" / "readme", f"{base_url}/audio/readme"))

    for audio_dir, url_prefix in candidates:
        manifest_path = audio_dir / "manifest.json"
        if not manifest_path.is_file():
            continue
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception:
            continue
        chunks = manifest.get("chunks") or []
        if not chunks:
            continue
        first_file = str(chunks[0].get("audio_file") or "")
        if not first_file or not (audio_dir / first_file).is_file():
            continue
        duration = float(manifest.get("total_duration_seconds") or chunks[0].get("duration_seconds") or 0.0)
        return {
            "src": f"{url_prefix}/{first_file}",
            "durationSeconds": round(duration, 3),
            "durationLabel": _format_duration_clock(duration),
            "locale": str(manifest.get("locale") or "en"),
        }

    return {
        "src": "",
        "durationSeconds": 0.0,
        "durationLabel": "0:00",
        "locale": locale_code,
    }


def _is_english_fallback(
    route_manifest: dict[str, Any],
    slug: str,
    locale_code: str,
    default_locale: str,
    output_html_dir: Path | None = None,
) -> bool:
    """Return True when a non-default locale link resolves to an untranslated default-locale route."""
    if locale_code == default_locale or not slug:
        return False
    pages = route_manifest.get("pages", {})
    aliases = route_manifest.get("aliases", {})
    locales_meta = route_manifest.get("locales", {})

    key = slug if slug else "index"
    rec = pages.get(key) or (pages.get(aliases[key]) if key in aliases else None)
    if isinstance(rec, dict):
        t_cur = rec.get("translations", {}).get(locale_code)
        if isinstance(t_cur, dict) and t_cur.get("available") and t_cur.get("route"):
            return False
        return True

    if output_html_dir is not None:
        prefix = str(locales_meta.get(locale_code, {}).get("prefix", "")).strip("/")
        if prefix and (output_html_dir / prefix / slug / "index.html").is_file():
            return False
    return True


def _resolve_route_href(
    route_manifest: dict[str, Any],
    slug: str,
    locale_code: str,
    default_locale: str,
    base_url: str,
    output_html_dir: Path | None = None,
) -> str:
    """Resolve a BASE_URL-prefixed, locale-aware href for a handbook slug."""
    pages = route_manifest.get("pages", {})
    aliases = route_manifest.get("aliases", {})
    locales_meta = route_manifest.get("locales", {})

    key = slug if slug else "index"
    rec = pages.get(key) or (pages.get(aliases[key]) if key in aliases else None)
    if isinstance(rec, dict):
        translations = rec.get("translations", {})
        t_cur = translations.get(locale_code)
        if isinstance(t_cur, dict) and t_cur.get("available") and t_cur.get("route"):
            route = str(t_cur["route"])
            return route if route.endswith("/") else f"{route}/"
        t_def = translations.get(default_locale)
        if isinstance(t_def, dict) and t_def.get("available") and t_def.get("route"):
            route = str(t_def["route"])
            return route if route.endswith("/") else f"{route}/"

    if not slug:
        prefix = str(locales_meta.get(locale_code, {}).get("prefix", ""))
        return route_url_for_page(prefix, "", base_url=base_url)

    # Fallback check against compiled HTML output directory
    if output_html_dir is not None:
        prefix = str(locales_meta.get(locale_code, {}).get("prefix", "")).strip("/")
        if prefix and (output_html_dir / prefix / slug / "index.html").is_file():
            return f"{base_url}/{prefix}/{slug}/"
        if (output_html_dir / slug / "index.html").is_file():
            return f"{base_url}/{slug}/"

    return f"{base_url}/{slug}/"


def _effective_slug_for_file(
    rel_file: str,
    route_manifest: dict[str, Any],
    root: Path,
) -> str:
    raw_slug = page_slug_from_rel_path(rel_file)
    if not raw_slug:
        return ""
    flat_name = Path(raw_slug).name
    flat_slug = "index-1" if flat_name.lower() in ("index", "readme") else flat_name
    aliases = route_manifest.get("aliases", {})
    pages = route_manifest.get("pages", {})
    if raw_slug in aliases:
        return aliases[raw_slug]
    if raw_slug in pages:
        return raw_slug
    if flat_slug in aliases:
        return aliases[flat_slug]
    if flat_slug in pages:
        return flat_slug
    return flat_slug


def build_search_catalog(
    root: Path,
    base_myst: dict[str, Any],
    route_manifest: dict[str, Any],
    locale_code: str,
    default_locale: str,
    base_url: str,
    output_html_dir: Path | None = None,
) -> list[list[str]]:
    """Build prioritized `[slug, title, description, href]` search rows for a locale."""
    toc_files = discover_toc_files(base_myst.get("project", {}).get("toc", []))
    seen_slugs: set[str] = set()
    rows_by_slug: dict[str, list[str]] = {}

    for rel_file in toc_files:
        slug = _effective_slug_for_file(rel_file, route_manifest, root)
        if not slug or slug in seen_slugs:
            continue
        seen_slugs.add(slug)

        en_path = root / rel_file
        loc_path = (root / "i18n" / locale_code / rel_file) if locale_code != default_locale else en_path
        en_title, en_desc = _extract_doc_meta(en_path, slug.replace("-", " ").title())
        if locale_code != default_locale and loc_path.is_file():
            title, desc = _extract_doc_meta(loc_path, en_title)
            if not desc:
                desc = en_desc
        else:
            title, desc = en_title, en_desc

        href = _resolve_route_href(
            route_manifest,
            slug,
            locale_code,
            default_locale,
            base_url,
            output_html_dir=output_html_dir,
        )
        rows_by_slug[slug] = [slug, title, desc, href]

    ordered: list[list[str]] = []
    for p_slug in PRIORITY_SLUGS:
        if p_slug in rows_by_slug:
            ordered.append(rows_by_slug.pop(p_slug))
            continue
        match_key = next(
            (k for k in rows_by_slug if Path(k).name == p_slug),
            None,
        )
        if match_key is not None:
            row = rows_by_slug.pop(match_key)
            ordered.append([p_slug, row[1], row[2], row[3]])
    for slug in sorted(rows_by_slug.keys(), key=lambda s: rows_by_slug[s][1].lower()):
        ordered.append(rows_by_slug[slug])
    return ordered


def _escape_json_for_script(data: Any) -> str:
    return (
        json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        .replace("</", "<\\/")
    )


def _build_contours_svg() -> str:
    paths: list[str] = []
    for i in range(55):
        y = 100 + i * 4.2
        d = (
            f"M0 {y + 76:g} "
            f"C190 {y + 90 - i * 3:g} 198 {y - 138 + i * 6:g} 369 {y + 14:g} "
            f"S660 {y + 266 - i * 8:g} 820 {y - 60 + i * 2:g} "
            f"T1080 {y + 66:g}"
        )
        paths.append(f'<path d="{d}"/>')
    return (
        '<div class="contours" aria-hidden="true">'
        '<svg viewBox="0 0 1000 480" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width=".92">'
        + "".join(paths)
        + "</svg></div>"
    )


def _collect_toc_file_titles(toc: list[dict[str, Any]], out: dict[str, str] | None = None) -> dict[str, str]:
    if out is None:
        out = {}
    for item in toc:
        if not isinstance(item, dict):
            continue
        f = item.get("file")
        t = item.get("title")
        if isinstance(f, str) and f.strip() and isinstance(t, str) and t.strip():
            out[f.strip()] = t.strip()
        children = item.get("children")
        if isinstance(children, list):
            _collect_toc_file_titles(children, out)
    return out


def _extract_component_examples(root: Path, components: list[dict[str, Any]]) -> dict[str, str]:
    examples: dict[str, str] = {}
    for comp in components:
        category = str(comp.get("category") or "").strip()
        slug = str(comp.get("slug") or "").strip()
        if not category or not slug:
            continue
        doc_path = root / "components" / category / f"{slug}.md"
        if not doc_path.is_file():
            continue
        try:
            raw = doc_path.read_text(encoding="utf-8")
        except Exception:
            continue
        sec_match = SNIPPET_SECTION_RE.search(raw)
        if not sec_match:
            continue
        code_match = HTML_FENCE_RE.search(sec_match.group(1))
        if not code_match:
            continue
        snippet = code_match.group(1).strip()
        if snippet:
            examples[slug] = snippet
    return examples


def _resolve_group_item_title(
    *,
    slug: str,
    root: Path,
    locale_code: str,
    default_locale: str,
    ov: dict[str, Any],
    toc_titles: dict[str, Any],
    file_to_toc_title: dict[str, str],
) -> str:
    # 1. Known locales.<code>.overview label
    ov_key = GROUP_OVERVIEW_KEY_BY_SLUG.get(slug)
    if ov_key and ov.get(ov_key):
        return str(ov[ov_key])

    # 2. Localized myst.yml TOC title via locales.<code>.site.toc_titles
    rel_file = GROUP_SOURCE_FILE_BY_SLUG.get(slug, f"{slug}.md")
    base_toc_title = file_to_toc_title.get(rel_file)
    if base_toc_title:
        if locale_code != default_locale and toc_titles.get(base_toc_title):
            return str(toc_titles[base_toc_title])
        if toc_titles.get(base_toc_title):
            return str(toc_titles[base_toc_title])
        return base_toc_title

    # 3. _extract_doc_meta(localized_or_en_doc, fallback_title)
    fallback = Path(slug).name.replace("-", " ").title()
    en_doc = root / rel_file
    en_title, _ = _extract_doc_meta(en_doc, fallback)
    if locale_code != default_locale:
        loc_doc = root / "i18n" / locale_code / rel_file
        if loc_doc.is_file():
            loc_title, _ = _extract_doc_meta(loc_doc, en_title)
            return loc_title
    return en_title


def build_library_payload(
    *,
    root: Path,
    base_myst: dict[str, Any],
    route_manifest: dict[str, Any],
    locale_code: str,
    locale_info: dict[str, Any],
    locales_cfg: dict[str, Any],
    base_url: str,
    output_html_dir: Path | None = None,
) -> dict[str, Any]:
    """Build deterministic Web Awesome library & handbook group inventory for a locale."""
    default_locale = str(locales_cfg.get("default_locale", "en"))
    enabled_locales = get_enabled_locales(locales_cfg)
    ov = dict(enabled_locales[default_locale].get("overview") or {})
    ov.update(locale_info.get("overview") or {})
    toc_titles = dict(enabled_locales[default_locale].get("site", {}).get("toc_titles") or {})
    toc_titles.update(locale_info.get("site", {}).get("toc_titles") or {})
    file_to_toc_title = _collect_toc_file_titles(base_myst.get("project", {}).get("toc", []))

    catalog_path = root / "components" / "catalog.json"
    catalog_data = json.loads(catalog_path.read_text(encoding="utf-8"))
    pinned_version = str(catalog_data.get("pinned_version") or "3.16.0")
    raw_components = catalog_data.get("components") or []

    counts: dict[str, int] = {cat: 0 for cat in LIBRARY_CATEGORY_ORDER}
    components: list[dict[str, Any]] = []
    for comp in raw_components:
        cat = str(comp.get("category") or "").strip()
        slug = str(comp.get("slug") or "").strip()
        tag = str(comp.get("tag") or "").strip()
        if not cat or not slug or not tag:
            continue
        counts[cat] = counts.get(cat, 0) + 1
        href = _resolve_route_href(
            route_manifest,
            slug,
            locale_code,
            default_locale,
            base_url,
            output_html_dir=output_html_dir,
        )
        en_only = _is_english_fallback(
            route_manifest,
            slug,
            locale_code,
            default_locale,
            output_html_dir=output_html_dir,
        )
        components.append(
            {
                "category": cat,
                "slug": slug,
                "tag": tag,
                "href": href,
                "enOnly": en_only,
            }
        )

    categories = [{"id": cat, "count": counts.get(cat, 0)} for cat in LIBRARY_CATEGORY_ORDER]
    examples = _extract_component_examples(root, raw_components)

    def build_group(slugs: tuple[str, ...]) -> list[dict[str, Any]]:
        rows: list[dict[str, Any]] = []
        for s in slugs:
            rows.append(
                {
                    "title": _resolve_group_item_title(
                        slug=s,
                        root=root,
                        locale_code=locale_code,
                        default_locale=default_locale,
                        ov=ov,
                        toc_titles=toc_titles,
                        file_to_toc_title=file_to_toc_title,
                    ),
                    "href": _resolve_route_href(
                        route_manifest,
                        s,
                        locale_code,
                        default_locale,
                        base_url,
                        output_html_dir=output_html_dir,
                    ),
                    "enOnly": _is_english_fallback(
                        route_manifest,
                        s,
                        locale_code,
                        default_locale,
                        output_html_dir=output_html_dir,
                    ),
                }
            )
        return rows

    return {
        "version": pinned_version,
        "categories": categories,
        "components": components,
        "examples": examples,
        "groups": {
            "guides": build_group(GROUP_GUIDES),
            "notebooks": build_group(GROUP_NOTEBOOKS),
            "projects": build_group(GROUP_PROJECTS),
        },
    }


def render_overview_html(
    *,
    locale_code: str,
    locale_info: dict[str, Any],
    locales_cfg: dict[str, Any],
    base_myst: dict[str, Any],
    route_manifest: dict[str, Any],
    audio_meta: dict[str, Any],
    base_url: str,
    output_html_dir: Path | None = None,
    library_payload: dict[str, Any] | None = None,
) -> str:
    """Render the complete HTML document for one localized Overview homepage."""
    default_locale = str(locales_cfg.get("default_locale", "en"))
    domain = str(locales_cfg.get("canonical_domain", "https://my.softcloud.dev")).rstrip("/")
    enabled_locales = get_enabled_locales(locales_cfg)
    html_lang = str(locale_info.get("html_lang", locale_code))
    prefix = str(locale_info.get("prefix", ""))
    ov = dict(enabled_locales[default_locale].get("overview") or {})
    ov.update(locale_info.get("overview") or {})

    def t(key: str, default: str = "") -> str:
        return html_lib.escape(str(ov.get(key, default)), quote=True)

    def raw_t(key: str, default: str = "") -> str:
        return str(ov.get(key, default))

    def link(slug: str) -> str:
        return html_lib.escape(
            _resolve_route_href(
                route_manifest, slug, locale_code, default_locale, base_url, output_html_dir=output_html_dir
            ),
            quote=True,
        )

    en_doc_title = t("english_only_doc", "English documentation")
    en_badge_html = f'<span class="lang-tag" title="{en_doc_title}">EN</span>'

    def is_en_only(slug: str) -> bool:
        return _is_english_fallback(
            route_manifest, slug, locale_code, default_locale, output_html_dir=output_html_dir
        )

    def en_attrs(flag: bool) -> str:
        return ' hreflang="en" data-sc-en-only="1"' if flag else ""

    def child_link(slug: str, key: str, default: str) -> str:
        en_only = is_en_only(slug)
        badge = f" {en_badge_html}" if en_only else ""
        return f'<a href="{link(slug)}"{en_attrs(en_only)}>{t(key, default)}{badge}</a>'

    def entry_link(slug: str, icon: str, key: str, default: str, trailing_icon: str = "") -> str:
        en_only = is_en_only(slug)
        label_html = (
            f'<span class="entry-text">{t(key, default)} {en_badge_html}</span>'
            if en_only
            else t(key, default)
        )
        trail = f'<i class="icon {trailing_icon}" aria-hidden="true"></i>' if trailing_icon else ""
        return (
            f'<a class="entry" href="{link(slug)}"{en_attrs(en_only)}>'
            f'<i class="icon {icon}" aria-hidden="true"></i>{label_html}{trail}</a>'
        )

    def quick_link(slug: str, icon: str, key: str, default: str) -> str:
        en_only = is_en_only(slug)
        label_html = (
            f'<span class="quick-text">{t(key, default)} {en_badge_html}</span>'
            if en_only
            else t(key, default)
        )
        return (
            f'<a href="{link(slug)}"{en_attrs(en_only)}>'
            f'<i class="icon {icon}" aria-hidden="true"></i>{label_html}'
            f'<i class="icon arrow" aria-hidden="true"></i></a>'
        )

    freeipa_en = locale_code != default_locale
    freeipa_label = (
        f'<span class="entry-text">{t("project_freeipa", "FreeIPA")} {en_badge_html}</span>'
        if freeipa_en
        else t("project_freeipa", "FreeIPA")
    )

    self_canonical = canonical_url_for_page(domain, prefix, "")
    alternate_links = []
    for alt_code, alt_info in enabled_locales.items():
        alt_hreflang = str(alt_info.get("hreflang", alt_code))
        alt_url = canonical_url_for_page(domain, str(alt_info.get("prefix", "")), "")
        alternate_links.append(
            f'  <link rel="alternate" hreflang="{html_lib.escape(alt_hreflang, quote=True)}" '
            f'href="{html_lib.escape(alt_url, quote=True)}" />'
        )
    alternate_links.append(
        f'  <link rel="alternate" hreflang="x-default" '
        f'href="{html_lib.escape(canonical_url_for_page(domain, "", ""), quote=True)}" />'
    )

    lang_dropdown_items = []
    for alt_code, alt_info in enabled_locales.items():
        alt_prefix = str(alt_info.get("prefix", ""))
        alt_href = route_url_for_page(alt_prefix, "", base_url=base_url)
        alt_name = html_lib.escape(str(alt_info.get("native_name", alt_code)))
        alt_lang = html_lib.escape(str(alt_info.get("html_lang", alt_code)), quote=True)
        alt_hreflang = html_lib.escape(str(alt_info.get("hreflang", alt_code)), quote=True)
        if alt_code == locale_code:
            lang_dropdown_items.append(
                f'          <a lang="{alt_lang}" hreflang="{alt_hreflang}" href="{html_lib.escape(alt_href, quote=True)}" aria-current="page">'
                f'{alt_name} <i class="icon check" aria-hidden="true"></i></a>'
            )
        else:
            lang_dropdown_items.append(
                f'          <a lang="{alt_lang}" hreflang="{alt_hreflang}" href="{html_lib.escape(alt_href, quote=True)}">'
                f'{alt_name}</a>'
            )

    github_base = str(
        base_myst.get("project", {}).get("github", "https://github.com/soft-cloud-dev/soft-cloud-dev")
    ).rstrip("/")
    edit_rel = "README.md" if locale_code == default_locale else f"{str(locale_info.get('source_dir', f'i18n/{locale_code}')).strip('/')}/README.md"
    edit_url = f"{github_base}/edit/main/{edit_rel}"

    runtime_strings = {
        "searchSuggested": raw_t("search_suggested", "Suggested pages"),
        "searchNoMatches": raw_t("search_no_matches", "No matches. Try “Python” or “Linux”."),
        "searchMatchOne": raw_t("search_match_one", "{count} matching page"),
        "searchMatchMany": raw_t("search_match_many", "{count} matching pages"),
        "themeSwitchDark": raw_t("theme_switch_dark", "Switch to dark mode"),
        "themeSwitchLight": raw_t("theme_switch_light", "Switch to light mode"),
        "audioListen": raw_t("audio_listen", "Listen"),
        "audioPause": raw_t("audio_pause", "Pause"),
        "audioResume": raw_t("audio_resume", "Resume"),
        "audioReplay": raw_t("audio_replay", "Replay"),
        "audioRetry": raw_t("audio_retry", "Retry"),
        "audioListenAria": raw_t("audio_listen_aria", "Listen to overview"),
        "audioStateAria": raw_t("audio_state_aria", "{state} overview"),
        "audioError": raw_t("audio_error", "The overview could not play. Try again."),
        "copied": raw_t("copied", "Copied"),
        "copyFallback": raw_t("copy_fallback", "Copy failed"),
        "englishOnlyDoc": raw_t("english_only_doc", "English documentation"),
        "compareVersion": raw_t("compare_version", "Compare version"),
        "compareLocalNote": raw_t("compare_local_note", "Local comparison only"),
        "compareMatch": raw_t("compare_match", "Match"),
        "compareMismatch": raw_t("compare_mismatch", "Mismatch"),
        "statsGuides": raw_t("stats_guides", "Guides"),
        "statsNotebooks": raw_t("stats_notebooks", "Notebooks"),
        "statsProjects": raw_t("stats_projects", "Projects"),
        "statsUiComponents": raw_t("stats_ui_components", "UI components"),
        "designFoundations": raw_t("design_foundations", "Design foundations"),
        "galleryHeading": raw_t("gallery_heading", "Web Awesome"),
        "galleryAllComponents": raw_t("gallery_all_components", "All components"),
        "detailFilter": raw_t("detail_filter", "Filter"),
        "detailNoMatches": raw_t("detail_no_matches", "No matching components"),
        "detailReset": raw_t("detail_reset", "Reset"),
        "detailViewAll": raw_t("detail_view_all", "View all"),
        "copyHtml": raw_t("copy_html", "Copy HTML"),
    }

    lib = library_payload or {}
    lib_groups = lib.get("groups") or {}
    guides_count = len(lib_groups.get("guides") or GROUP_GUIDES)
    notebooks_count = len(lib_groups.get("notebooks") or GROUP_NOTEBOOKS)
    projects_count = len(lib_groups.get("projects") or GROUP_PROJECTS)
    lib_components = lib.get("components") or []
    components_count = len(lib_components) or 90
    lib_version = str(lib.get("version") or "3.16.0")
    lib_categories = lib.get("categories") or [{"id": c, "count": 0} for c in LIBRARY_CATEGORY_ORDER]

    def stats_tile(group_idx: int, slug: str, icon: str, count: int, key: str, default: str) -> str:
        en_only = is_en_only(slug)
        badge = f" {en_badge_html}" if en_only else ""
        return (
            f'<a href="{link(slug)}" data-group="{group_idx}"{en_attrs(en_only)}>'
            f'<i class="icon {icon}" aria-hidden="true"></i>'
            f'<span><strong>{count}</strong>{t(key, default)}{badge}</span>'
            f'</a>'
        )

    stats_html = (
        f'<nav class="stats" aria-label="{t("stats_aria", "Handbook summary")}">'
        + stats_tile(0, "guides", "notes", guides_count, "stats_guides", "Guides")
        + stats_tile(1, "notebooks", "stack", notebooks_count, "stats_notebooks", "Notebooks")
        + stats_tile(2, "projects", "hierarchy", projects_count, "stats_projects", "Projects")
        + stats_tile(3, "components", "grid", components_count, "stats_ui_components", "UI components")
        + "</nav>"
    )

    chart_bars = "".join(f'<i style="height:{h}%"></i>' for h in (22, 45, 31, 62, 54, 94, 77, 100))
    miniatures = {
        "actions": '<b class="demo-action"><i class="icon check" aria-hidden="true"></i> OK</b><i class="icon copy" aria-hidden="true"></i>',
        "forms": '<span class="demo-switch"></span><span class="demo-switch off"></span>',
        "layout": '<span class="demo-window"><i></i><i></i><i></i></span>',
        "navigation": '<span class="demo-tabs"><b>MyST</b><span>HTML</span><span>CSS</span></span>',
        "feedback": '<span class="demo-progress"></span>64%',
        "media": '<span class="demo-avatar">SC</span><span class="demo-avatar alt">WA</span>',
        "data-viz": f'<span class="demo-chart">{chart_bars}</span>',
        "helpers": '<span class="demo-bytes">2,048 B <b>2 KiB</b></span>',
    }
    cat_buttons = []
    for cat_entry in lib_categories:
        cat_id = str(cat_entry.get("id") or "")
        cat_count = int(cat_entry.get("count") or 0)
        cat_key = f"gallery_cat_{cat_id.replace('-', '_')}"
        cat_default = cat_id.replace("-", " ").title()
        mini = miniatures.get(cat_id, "")
        cat_buttons.append(
            f'<button type="button" data-cat="{html_lib.escape(cat_id, quote=True)}">'
            f'<div class="miniature" aria-hidden="true">{mini}</div>'
            f'<span>{t(cat_key, cat_default)}</span>'
            f'<small>{cat_count}</small>'
            f'</button>'
        )
    gallery_html = (
        f'<section class="gallery" id="library" aria-labelledby="libraryHeading">'
        f'<h2 id="libraryHeading">{t("gallery_heading", "Web Awesome")} '
        f'<small>{html_lib.escape(lib_version)}</small>'
        f'<button type="button" class="catalog-all">{t("gallery_all_components", "All components")}</button>'
        f'</h2>'
        f'<div class="categories">{"".join(cat_buttons)}</div>'
        f'</section>'
    )
    contours_html = _build_contours_svg()

    audio_src = html_lib.escape(str(audio_meta.get("src", "")), quote=True)
    audio_dur = str(audio_meta.get("durationSeconds", 0))
    audio_label = html_lib.escape(str(audio_meta.get("durationLabel", "0:00")))
    audio_elem_html = (
        f'          <audio id="audio" preload="none" src="{audio_src}"></audio>'
        if audio_src
        else '          <audio id="audio" preload="none"></audio>'
    )

    base_esc = html_lib.escape(base_url, quote=True)
    manifest_json = _escape_json_for_script(route_manifest)
    strings_json = _escape_json_for_script(runtime_strings)
    audio_json = _escape_json_for_script(audio_meta)
    page_desc = html_lib.escape(raw_t("summary", "Engineering guides and notebooks you can reproduce from source."), quote=True)
    api_base_override = os.environ.get("SOFTCLOUD_API_BASE_URL", "").strip()
    auth_mode_override = os.environ.get("SOFTCLOUD_AUTH_MODE", "").strip()
    account_meta_lines = []
    if api_base_override:
        account_meta_lines.append(
            f'  <meta name="sc-api-base" content="{html_lib.escape(api_base_override, quote=True)}" />'
        )
    if auth_mode_override:
        account_meta_lines.append(
            f'  <meta name="sc-auth-mode" content="{html_lib.escape(auth_mode_override, quote=True)}" />'
        )
    account_meta_html = ("\n" + "\n".join(account_meta_lines)) if account_meta_lines else ""

    return f"""<!doctype html>
<html lang="{html_lib.escape(html_lang, quote=True)}" data-theme="light" data-sc-overview-shell="1">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <meta name="sc-locale" content="{html_lib.escape(locale_code, quote=True)}" />{account_meta_html}
  <meta name="description" content="{page_desc}" />
  <title>{t("page_title", "Executable Handbook — SoftCloud")}</title>
  <link rel="icon" href="{base_esc}/images/favicon.ico" />
  <script src="{base_esc}/static/softcloud-theme-init.js"></script>
  <link rel="stylesheet" href="{base_esc}/static/overview/overview.css" />
  <link rel="stylesheet" href="{base_esc}/static/account.css" />
  <link rel="canonical" href="{html_lib.escape(self_canonical, quote=True)}" />
{chr(10).join(alternate_links)}
</head>
<body>
  <a class="skip" href="#main">{t("skip_to_content", "Skip to content")}</a>
  <div id="dock">
    <aside id="sidebar" aria-label="{t("nav_label", "Handbook navigation")}">
      <div class="branding">
        <a class="logo" href="#main" aria-label="{t("home_aria", "Software Cloud home")}">
          <img class="light-only" src="{base_esc}/images/logo.svg" alt="SoftCloud" width="176" height="43" />
          <img class="dark-only" src="{base_esc}/images/logo-dark.svg" alt="SoftCloud" width="176" height="43" />
        </a>
        <button id="closeNav" class="compact tool" type="button" aria-label="{t("close_nav", "Close navigation")}"><i class="icon close" aria-hidden="true"></i></button>
      </div>
      <nav aria-labelledby="bookHeading">
        <h2 id="bookHeading">{t("group_handbook", "Handbook")}</h2>
        <a class="selected entry" href="#main" aria-current="page"><i class="icon book" aria-hidden="true"></i>{t("nav_overview", "Overview")}</a>
        {entry_link("calendar", "calendar", "nav_calendar", "Calendar")}
        <details>
          <summary class="entry"><i class="icon notes" aria-hidden="true"></i>{t("group_guides", "Guides")}<i class="icon down" aria-hidden="true"></i></summary>
          <div class="children">
            {child_link("guides", "guide_publish", "Publish your first page")}
            {child_link("authoring-guide", "guide_authoring", "Authoring guide")}
            {child_link("contributing", "guide_contributing", "Contributor guide")}
          </div>
        </details>
        <details>
          <summary class="entry"><i class="icon stack" aria-hidden="true"></i>{t("group_notebooks", "Notebooks")}<i class="icon down" aria-hidden="true"></i></summary>
          <div class="children">
            {child_link("notebooks", "notebooks_all", "All notebooks")}
            {child_link("experiment", "notebooks_experiment", "Python verification")}
            {child_link("identity-geometry", "notebooks_identity_geometry", "Identity geometry")}
          </div>
        </details>
        <details>
          <summary class="entry"><i class="icon grid" aria-hidden="true"></i>{t("group_ui_library", "UI Library")}<i class="icon down" aria-hidden="true"></i></summary>
          <div class="children">
            {child_link("ui-library", "ui_overview", "UI Library overview")}
            {child_link("components", "ui_catalog", "Component catalog")}
            {child_link("practical-patterns", "ui_patterns", "Practical UI patterns")}
            {child_link("design-tokens", "ui_tokens", "Design tokens")}
          </div>
        </details>
      </nav>
      <nav class="projects" aria-labelledby="projectHeading">
        <h2 id="projectHeading">{t("group_projects", "Projects")}</h2>
        {entry_link("linux", "stack", "project_linux", "SoftCloud Node Linux", "arrow small")}
        <a class="entry" href="https://freeipa.softcloud.dev/" target="_blank" rel="noopener"{en_attrs(freeipa_en)}><i class="icon fingerprint" aria-hidden="true"></i>{freeipa_label}<i class="icon out small" aria-hidden="true"></i></a>
      </nav>
      <nav aria-labelledby="designHeading" class="design">
        <h2 id="designHeading">{t("group_design", "Design")}</h2>
        {entry_link("identity", "fingerprint", "design_identity", "Identity")}
        {entry_link("design-system", "stack", "design_system", "Design System")}
      </nav>
    </aside>
  </div>
  <dialog id="drawer" closedby="any" aria-label="{t("drawer_label", "Navigation")}"></dialog>
  <div id="page">
    <header class="toolbar">
      <button id="openNav" class="compact" type="button" aria-label="{t("open_nav", "Open navigation")}" aria-controls="drawer" aria-expanded="false" aria-haspopup="dialog"><i class="icon menu" aria-hidden="true"></i></button>
      <div class="compact mobile-logo"></div>
      <button id="openSearch" type="button" aria-label="{t("search_label", "Search the handbook")}" aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k"><i class="icon search" aria-hidden="true"></i><span>{t("search_label", "Search the handbook")}</span><kbd>Ctrl</kbd><kbd>K</kbd></button>
      <div class="popup" id="softcloud-lang-switcher-root" data-sc-lang-switcher="1" data-sc-base-url="{base_esc}">
        <button id="langButton" type="button" aria-label="{t("lang_button_aria", "Documentation language")}" aria-controls="languages" aria-expanded="false"><i class="icon globe" aria-hidden="true"></i>{t("lang_code", locale_code.upper())}</button>
        <div class="dropdown" id="languages" hidden>
{chr(10).join(lang_dropdown_items)}
        </div>
      </div>
      <button id="theme" type="button" aria-label="{t("theme_switch_dark", "Switch to dark mode")}"><i class="icon moon light-only" aria-hidden="true"></i><i class="icon sun dark-only" aria-hidden="true"></i></button>
      <div class="popup sc-acc-host" id="softcloud-account-menu-root" data-sc-account-menu="1" data-sc-base-url="{base_esc}"></div>
    </header>
    <main id="main">
      <div class="intro">
        <p class="label"><i class="icon mark" aria-hidden="true"></i>{t("brand_label", "SoftCloud")}</p>
        <h1>{t("title", "Executable Handbook")}</h1>
        <p class="summary">{t("summary", "Engineering guides and notebooks you can reproduce from source.")}</p>
        <div class="listenBox">
          <button id="listen" type="button" aria-label="{t("audio_listen_aria", "Listen to overview")}"><i class="icon audio" aria-hidden="true"></i><span><span id="audioText">{t("audio_listen", "Listen")}</span> · <span id="time">{audio_label}</span></span></button>
          <input type="range" min="0" max="{html_lib.escape(audio_dur, quote=True)}" step="0.1" value="0" id="seek" aria-label="{t("audio_seek_aria", "Seek through the overview")}" hidden />
{audio_elem_html}
          <span class="sr" id="notice" role="status"></span>
        </div>
      </div>
      <section class="feature" aria-labelledby="featureTitle">
        {contours_html}
        <div class="story">
          <p class="eyebrow">{t("feature_eyebrow", "Featured notebook")}</p>
          <h2 id="featureTitle">{t("feature_title", "Verify your Python environment")}</h2>
          <p>{t("feature_description", "Check the interpreter version against the handbook’s pinned runtime.")}</p>
          <a class="primary" href="{link("experiment")}">{t("feature_cta", "Open notebook")} <i class="icon arrow" aria-hidden="true"></i></a>
        </div>
        <article class="notebook" aria-label="{t("notebook_aria", "Verification notebook preview")}">
          <div class="cover">
            <a href="{link("experiment")}"><i class="icon file" aria-hidden="true"></i>experiment.ipynb</a>
            <span class="copy-wrap">
              <button id="copy" type="button" command="--copy" commandfor="snippet" aria-label="{t("copy_aria", "Copy Python code")}" title="{t("copy_aria", "Copy Python code")}"><i class="icon copy" aria-hidden="true"></i></button>
              <span id="feedback" role="status" aria-live="polite"></span>
            </span>
          </div>
          <pre><code id="snippet"><span class="line"><b>import</b> sys
</span><span class="line"><em>print</em>(sys.version.split()[<u>0</u>])
</span><span class="line"><b>assert</b> sys.version_info[:<u>3</u>] == <span class="tuple">(<u>3</u>, <u>12</u>, <u>14</u>)</span></span></code></pre>
          <div class="result">{t("recorded_output", "Recorded output")}<samp>3.12.14</samp><button id="compare" type="button">{t("compare_version", "Compare version")}</button></div>
        </article>
      </section>
      {stats_html}
      <nav class="quick" aria-labelledby="quickHeading">
        <h2 id="quickHeading">{t("quick_heading", "Quick links")}</h2>
        {quick_link("guides", "doc", "quick_publish", "Publish your first page")}
        {quick_link("practical-patterns", "stack", "quick_patterns", "Browse UI patterns")}
        {quick_link("architecture", "hierarchy", "quick_architecture", "Explore the architecture")}
      </nav>
      <section class="overview-showcase" aria-label="SoftCloud Reference Platform">
        <div id="identity-showcase-host" data-mode="homepage">
          <a class="project-directory" href="{link("projects")}">{t("all_projects", "All projects")} <i class="icon arrow" aria-hidden="true"></i></a>
        </div>
      </section>
      {gallery_html}
      <footer class="overview-meta">
        <span>{t("source_note", "Source-backed documentation.")}</span>
        <a class="source-link" href="{html_lib.escape(github_base, quote=True)}" target="_blank" rel="noopener"><i class="icon hierarchy" aria-hidden="true"></i>{t("source_link", "Source")}</a>
        <a href="{html_lib.escape(edit_url, quote=True)}" title="Edit This Page" target="_blank" rel="noopener">{t("edit_page", "Edit This Page")}</a>
      </footer>
    </main>
  </div>
  <dialog id="finder" closedby="any" aria-labelledby="searchLabel">
    <form method="dialog" class="searchForm">
      <label id="searchLabel" class="sr" for="query">{t("search_input_label", "Search handbook titles and descriptions")}</label>
      <i class="icon search" aria-hidden="true"></i>
      <input id="query" type="search" placeholder="{t("search_label", "Search the handbook")}" autocomplete="off" autofocus />
      <button aria-label="{t("search_close", "Close search")}" type="button" class="tool" id="closeSearch"><i class="icon close" aria-hidden="true"></i></button>
    </form>
    <p id="matches" role="status"></p>
    <div id="results"></div>
  </dialog>
  <dialog id="detail" closedby="any" aria-labelledby="detailTitle">
    <form method="dialog">
      <h2 id="detailTitle"></h2>
      <button type="submit" class="tool" aria-label="{t("detail_close", "Close")}"><i class="icon close" aria-hidden="true"></i></button>
    </form>
    <div id="detailBody"></div>
  </dialog>
  <script id="softcloud-i18n-manifest" type="application/json">{manifest_json}</script>
  <script>
    window.__SC_ROOT_BASE_URL__ = {json.dumps(base_url)};
    window.__SC_OVERVIEW_STRINGS__ = {strings_json};
    window.__SC_OVERVIEW_AUDIO__ = {audio_json};
  </script>
  <script src="{base_esc}/static/overview/catalog-{html_lib.escape(locale_code, quote=True)}.js"></script>
  <script src="{base_esc}/static/overview/library-{html_lib.escape(locale_code, quote=True)}.js"></script>
  <script src="{base_esc}/static/softcloud-theme.js"></script>
  <script type="module" src="{base_esc}/static/overview/overview.mjs"></script>
</body>
</html>
"""


def render_overview_pages(
    *,
    root: Path,
    output_html_dir: Path,
    route_manifest: dict[str, Any],
    locales_cfg: dict[str, Any] | None = None,
    base_myst: dict[str, Any] | None = None,
    outer_base_url: str = "",
) -> list[Path]:
    """Copy Overview static assets, emit per-locale search catalogs, and render all Overview homepages."""
    if locales_cfg is None:
        locales_cfg = load_locales_config(root)
    if base_myst is None:
        base_myst = load_yaml_file(root / "myst.yml")

    base_url = _normalize_base_url(outer_base_url)
    default_locale = str(locales_cfg.get("default_locale", "en"))
    enabled_locales = get_enabled_locales(locales_cfg)

    overview_static_src = root / "assets" / "static" / "overview"
    overview_static_dst = output_html_dir / "static" / "overview"
    if overview_static_src.is_dir():
        overview_static_dst.mkdir(parents=True, exist_ok=True)
        shutil.copytree(overview_static_src, overview_static_dst, dirs_exist_ok=True)
    else:
        overview_static_dst.mkdir(parents=True, exist_ok=True)

    # Ensure shared theme scripts exist even if stage-webawesome-assets hasn't run yet.
    static_dst = output_html_dir / "static"
    static_dst.mkdir(parents=True, exist_ok=True)
    for helper in ("softcloud-theme-init.js", "softcloud-theme.js", "account.css", "calendar.css", "softcloud-account-config.json"):
        src = root / "assets" / "static" / helper
        if src.is_file():
            shutil.copy2(src, static_dst / helper)

    written: list[Path] = []
    for code, info in enabled_locales.items():
        prefix = str(info.get("prefix", "")).strip("/")
        catalog = build_search_catalog(
            root=root,
            base_myst=base_myst,
            route_manifest=route_manifest,
            locale_code=code,
            default_locale=default_locale,
            base_url=base_url,
            output_html_dir=output_html_dir,
        )
        catalog_path = overview_static_dst / f"catalog-{code}.js"
        catalog_js = f"window.__SC_OVERVIEW_CATALOG__ = {json.dumps(catalog, ensure_ascii=False, separators=(',', ':'))};\n"
        atomic_write_text(catalog_path, catalog_js)

        library_payload = build_library_payload(
            root=root,
            base_myst=base_myst,
            route_manifest=route_manifest,
            locale_code=code,
            locale_info=info,
            locales_cfg=locales_cfg,
            base_url=base_url,
            output_html_dir=output_html_dir,
        )
        library_path = overview_static_dst / f"library-{code}.js"
        library_js = f"window.__SC_OVERVIEW_LIBRARY__ = {_escape_json_for_script(library_payload)};\n"
        atomic_write_text(library_path, library_js)

        audio_meta = _resolve_readme_audio(root, code, default_locale, base_url)
        # Ensure resolved narration audio is always present in the assembled artifact
        # even if README.md changed since the last TTS run.
        audio_src = str(audio_meta.get("src") or "")
        if audio_src:
            rel_audio = audio_src[len(base_url):] if (base_url and audio_src.startswith(base_url)) else audio_src
            rel_audio = rel_audio.lstrip("/")
            audio_file_src = root / rel_audio
            audio_file_dst = output_html_dir / rel_audio
            if audio_file_src.is_file() and not audio_file_dst.is_file():
                audio_file_dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(audio_file_src, audio_file_dst)
                manifest_src = audio_file_src.parent / "manifest.json"
                if manifest_src.is_file() and not (audio_file_dst.parent / "manifest.json").is_file():
                    shutil.copy2(manifest_src, audio_file_dst.parent / "manifest.json")
        html_doc = render_overview_html(
            locale_code=code,
            locale_info=info,
            locales_cfg=locales_cfg,
            base_myst=base_myst,
            route_manifest=route_manifest,
            audio_meta=audio_meta,
            base_url=base_url,
            output_html_dir=output_html_dir,
            library_payload=library_payload,
        )
        target = (output_html_dir / "index.html") if code == default_locale else (output_html_dir / prefix / "index.html")
        atomic_write_text(target, html_doc)
        written.append(target)

    return written


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", default=".", help="Repository root directory")
    parser.add_argument("--output-dir", default="_build/html", help="Combined HTML output directory")
    parser.add_argument("--base-url", default="", help="Outer BASE_URL prefix (e.g. '' or '/preview')")
    args = parser.parse_args(argv)

    root = Path(args.root).resolve()
    output_html_dir = Path(args.output_dir).resolve()
    manifest_path = output_html_dir / "i18n" / "route-manifest.json"
    if not manifest_path.is_file():
        print(f"[FAIL] Missing route manifest: {manifest_path}", file=sys.stderr)
        return 1
    route_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    written = render_overview_pages(
        root=root,
        output_html_dir=output_html_dir,
        route_manifest=route_manifest,
        outer_base_url=args.base_url,
    )
    print(f"[OK] Rendered {len(written)} Overview homepage(s) and search catalogs in {output_html_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
