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
import subprocess
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from bs4 import BeautifulSoup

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
from route_map import (
    LEGACY_SEARCH_ALIASES_BY_ID,
    resolve_projects_category_fragments,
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

CURATED_GALLERY_CATEGORIES = ("actions", "forms", "layout", "navigation")
PILL_GALLERY_CATEGORIES = ("feedback", "media", "data-viz", "helpers")

GROUP_GUIDES = ("guides", "authoring-guide", "contributing")
GROUP_NOTEBOOKS = ("experiment", "webawesome-docs", "identity-geometry")
GROUP_PROJECTS = (
    "projects/linux",
    "projects/freebsd-lab",
    "projects/registries",
    "projects/tokendb",
    "projects/browser-gateway",
    "projects/freeipa",
)

GROUP_OVERVIEW_KEY_BY_SLUG = {
    "guides": "guide_publish",
    "authoring-guide": "guide_authoring",
    "contributing": "guide_contributing",
    "experiment": "notebooks_experiment",
    "identity-geometry": "notebooks_identity_geometry",
    "projects/linux": "project_linux",
    "linux": "project_linux",
    "projects/freeipa": "project_freeipa",
    "freeipa": "project_freeipa",
}

GROUP_SOURCE_FILE_BY_SLUG = {
    "guides": "guides.md",
    "authoring-guide": "components/authoring-guide.md",
    "contributing": "contributing.md",
    "experiment": "notebooks/experiment.ipynb",
    "webawesome-docs": "notebooks/webawesome-docs.ipynb",
    "identity-geometry": "notebooks/identity-geometry.ipynb",
    "architecture": "architecture.md",
    "ui-library": "ui-library.md",
    "components": "components/index.md",
    "practical-patterns": "components/practical-patterns.md",
    "design-tokens": "components/design-tokens.md",
    "projects": "projects.md",
    "projects/linux": "projects/linux.md",
    "linux": "projects/linux.md",
    "projects/freebsd-lab": "projects/freebsd-lab.md",
    "projects/registries": "projects/registries.md",
    "projects/tokendb": "projects/tokendb.md",
    "projects/browser-gateway": "projects/browser-gateway.md",
    "projects/freeipa": "projects/freeipa.md",
    "freeipa": "projects/freeipa.md",
    "identity": "identity.md",
    "identity/marks": "identity/marks.md",
    "identity/geometry": "identity/geometry.md",
    "identity/primitives": "identity/primitives.md",
    "identity/patterns": "identity/patterns.md",
    "identity/typography": "identity/typography.md",
    "identity/palettes": "identity/palettes.md",
    "identity/motion": "identity/motion.md",
    "identity/specimen": "identity/specimen.md",
    "identity/applications": "identity/applications.md",
    "design-system": "design-system.md",
    "design-system/tokens": "design-system/tokens.md",
    "design-system/components": "design-system/component-architecture.md",
    "design-system/layouts": "design-system/layouts.md",
    "design-system/accessibility": "design-system/accessibility.md",
    "design-system/integration": "design-system/integration.md",
}

SHOWCASE_CARDS_AND_LAYERS: dict[str, dict[str, Any]] = {
    "en": {
        "cards": [
            (
                "triskelion",
                "Systems & Laboratories",
                "projects/freebsd-lab",
                "Reproducible Linux node images and isolated FreeBSD virtual-machine laboratories.",
                [("Node Linux", "projects/linux"), ("FreeBSD Lab", "projects/freebsd-lab")],
            ),
            (
                "path",
                "Internet Registries",
                "projects/registries",
                "Daily domain delegation snapshots and global IP and routing registry datasets.",
                [("NSDB & RIRDB", "projects/registries")],
            ),
            (
                "asterisk",
                "Lexical Intelligence",
                "projects/tokendb",
                "Domain word-segmentation lexicons, fast C decoders, and evaluation benchmarks.",
                [("TokenDB & Market", "projects/tokendb")],
            ),
            (
                "cross",
                "Security, Access & Routing",
                "projects/browser-gateway",
                "Sandboxed browser gateway with signed audit logs, FreeIPA identity, and routing.",
                [("Browser Gateway", "projects/browser-gateway"), ("FreeIPA", "projects/freeipa")],
            ),
        ],
        "layers": [
            ("asterisk", "Visual Identity rc.4", "identity"),
            ("cross", "Identity Lab", "identity/specimen"),
            ("junction", "Unified Design System", "design-system"),
            ("path", "Geometry Proof", "identity-geometry"),
        ],
    },
    "pl": {
        "cards": [
            (
                "triskelion",
                "Systemy i laboratoria",
                "projects/freebsd-lab",
                "Powtarzalne obrazy węzłów Linux oraz izolowane laboratoria maszyn wirtualnych FreeBSD.",
                [("Node Linux", "projects/linux"), ("FreeBSD Lab", "projects/freebsd-lab")],
            ),
            (
                "path",
                "Rejestry internetowe",
                "projects/registries",
                "Codzienne migawki delegacji domen oraz globalne zbiory adresacji IP i routingu.",
                [("NSDB i RIRDB", "projects/registries")],
            ),
            (
                "asterisk",
                "Inteligencja leksykalna",
                "projects/tokendb",
                "Słowniki segmentacji nazw domen, szybkie dekodery w C i testy porównawcze.",
                [("TokenDB i rynek", "projects/tokendb")],
            ),
            (
                "cross",
                "Bezpieczeństwo i dostęp",
                "projects/browser-gateway",
                "Izolowana brama przeglądarkowa z podpisanym dziennikiem audytu i tożsamością FreeIPA.",
                [("Browser Gateway", "projects/browser-gateway"), ("FreeIPA", "projects/freeipa")],
            ),
        ],
        "layers": [
            ("asterisk", "Identyfikacja wizualna rc.4", "identity"),
            ("cross", "Laboratorium geometrii", "identity/specimen"),
            ("junction", "System projektowy", "design-system"),
            ("path", "Dowód konstrukcji", "identity-geometry"),
        ],
    },
    "de": {
        "cards": [
            (
                "triskelion",
                "Systeme & Labore",
                "projects/freebsd-lab",
                "Reproduzierbare Linux-Knoten-Images und isolierte FreeBSD-Laborumgebungen.",
                [("Node Linux", "projects/linux"), ("FreeBSD Lab", "projects/freebsd-lab")],
            ),
            (
                "path",
                "Internet-Register",
                "projects/registries",
                "Tägliche Domain-Delegationen sowie globale IP- und Routing-Registerdaten.",
                [("NSDB & RIRDB", "projects/registries")],
            ),
            (
                "asterisk",
                "Lexikalische Intelligenz",
                "projects/tokendb",
                "Wortsegmentierungs-Lexika für Domains, schnelle C-Decoder und Benchmarks.",
                [("TokenDB & Markt", "projects/tokendb")],
            ),
            (
                "cross",
                "Sicherheit & Zugang",
                "projects/browser-gateway",
                "Isoliertes Browser-Gateway mit signierten Prüfprotokollen und FreeIPA-Identität.",
                [("Browser Gateway", "projects/browser-gateway"), ("FreeIPA", "projects/freeipa")],
            ),
        ],
        "layers": [
            ("asterisk", "Visuelle Identität rc.4", "identity"),
            ("cross", "Geometrisches Labor", "identity/specimen"),
            ("junction", "Designsystem", "design-system"),
            ("path", "Konstruktionsbeweis", "identity-geometry"),
        ],
    },
    "es": {
        "cards": [
            (
                "triskelion",
                "Sistemas y laboratorios",
                "projects/freebsd-lab",
                "Imágenes reproducibles de nodos Linux y laboratorios aislados de máquinas virtuales FreeBSD.",
                [("Node Linux", "projects/linux"), ("FreeBSD Lab", "projects/freebsd-lab")],
            ),
            (
                "path",
                "Registros de Internet",
                "projects/registries",
                "Instantáneas diarias de delegaciones de dominios y registros globales de IP y enrutamiento.",
                [("NSDB y RIRDB", "projects/registries")],
            ),
            (
                "asterisk",
                "Inteligencia léxica",
                "projects/tokendb",
                "Léxicos de segmentación de dominios, decodificadores rápidos en C y pruebas de evaluación.",
                [("TokenDB y mercado", "projects/tokendb")],
            ),
            (
                "cross",
                "Seguridad y acceso",
                "projects/browser-gateway",
                "Pasarela de navegador aislada con registros firmados, identidad FreeIPA y enrutamiento.",
                [("Browser Gateway", "projects/browser-gateway"), ("FreeIPA", "projects/freeipa")],
            ),
        ],
        "layers": [
            ("asterisk", "Identidad visual rc.4", "identity"),
            ("cross", "Laboratorio geométrico", "identity/specimen"),
            ("junction", "Sistema de diseño", "design-system"),
            ("path", "Prueba geométrica", "identity-geometry"),
        ],
    },
    "fr": {
        "cards": [
            (
                "triskelion",
                "Systèmes et laboratoires",
                "projects/freebsd-lab",
                "Images reproductibles de nœuds Linux et laboratoires isolés de machines virtuelles FreeBSD.",
                [("Node Linux", "projects/linux"), ("FreeBSD Lab", "projects/freebsd-lab")],
            ),
            (
                "path",
                "Registres Internet",
                "projects/registries",
                "Captures quotidiennes de délégations de domaines et jeux de données IP et routage.",
                [("NSDB et RIRDB", "projects/registries")],
            ),
            (
                "asterisk",
                "Intelligence lexicale",
                "projects/tokendb",
                "Lexiques de segmentation de domaines, décodeurs C rapides et bancs d’évaluation.",
                [("TokenDB et marché", "projects/tokendb")],
            ),
            (
                "cross",
                "Sécurité et accès",
                "projects/browser-gateway",
                "Passerelle navigateur isolée avec journaux signés, identité FreeIPA et routage.",
                [("Browser Gateway", "projects/browser-gateway"), ("FreeIPA", "projects/freeipa")],
            ),
        ],
        "layers": [
            ("asterisk", "Identité visuelle rc.4", "identity"),
            ("cross", "Laboratoire géométrique", "identity/specimen"),
            ("junction", "Système de design", "design-system"),
            ("path", "Preuve géométrique", "identity-geometry"),
        ],
    },
}


def _build_pillar_diagram_svg(index: int) -> str:
    if index == 0:
        layers = []
        for i in range(3):
            layers.append(
                f'<g transform="translate(0 {50 - i * 24})">'
                '<path class="fill" d="M14 39L78 11 142 39V50L78 79 14 50Z"/>'
                '<path d="M14 39L78 68 142 39M78 68V79M25 35L78 13 130 35M32 40L78 60 124 40"/>'
                '<circle cx="26" cy="50" r="1.8" fill="currentColor" stroke="none"/>'
                '<circle cx="33" cy="53" r="1.8" fill="currentColor" stroke="none"/>'
                "</g>"
            )
        content = "".join(layers)
    elif index == 1:
        ellipses = "".join(f'<ellipse cx="76" cy="68" rx="{rx}" ry="54"/>' for rx in (15, 31, 45, 54))
        ellipses += "".join(f'<ellipse cx="76" cy="68" rx="54" ry="{ry}"/>' for ry in (18, 35, 48))
        dots = "".join(
            f'<circle cx="{cx}" cy="{cy}" r="3" fill="currentColor" stroke="none"/>'
            for cx, cy in ((25, 86), (61, 43), (102, 66), (137, 30))
        )
        content = ellipses + '<path d="M76 14V122M22 68H130M25 86L61 43 102 66 137 30"/>' + dots
    elif index == 2:
        cols = "".join(
            f'<rect x="{5 + k * 52}" y="66" width="42" height="23" rx="4"/>'
            f'<rect x="{15 + k * 52}" y="104" width="22" height="12" rx="4"/>'
            f'<path d="M{15 + k * 52} 77h22"/>'
            for k in range(3)
        )
        content = (
            '<rect x="32" y="16" width="92" height="25" rx="4"/>'
            '<path d="M78 41V53M26 66V53H130V66M78 53V66M26 89V104M78 89V104M130 89V104"/>'
            + cols
            + '<text x="78" y="33" fill="currentColor" stroke="none" font-family="monospace" font-size="12" text-anchor="middle">softcloud.dev</text>'
        )
    else:
        shields = "".join(
            f'<g transform="translate(78 68) scale({k})">'
            '<path d="M0 -55L45 -37V-3Q45 33 0 56Q-45 33 -45 -3V-37Z"/>'
            "</g>"
            for k in (1, 0.82, 0.65)
        )
        dots = "".join(
            f'<circle cx="{cx}" cy="{cy}" r="3" fill="currentColor" stroke="none"/>'
            for cx, cy in ((16, 68), (140, 68), (14, 36), (142, 100))
        )
        content = (
            '<path d="M16 68H45M111 68H140M14 36H28L49 54M107 82L128 100H142"/>'
            + dots
            + shields
            + '<path d="M64 68L75 79 94 55"/>'
        )

    return (
        '<div class="diagram" aria-hidden="true">'
        '<svg viewBox="0 0 156 136" fill="none" stroke="currentColor" '
        'stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">'
        f"{content}</svg></div>"
    )

PINNED_PYTHON_VERSION = "3.12.14"
PINNED_KERNEL_NAME = "jb2-python"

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


def _resolve_verified_guides_publish_fragment(
    *,
    root: Path,
    locale_code: str,
    default_locale: str,
    locale_info: dict[str, Any],
    output_html_dir: Path | None = None,
) -> str:
    """Resolve the verified localized #fragment for the first H2 ('Publish your first page') on /guides/."""
    prefix = str(locale_info.get("prefix", "")).strip("/")
    if output_html_dir is not None:
        base_sub = output_html_dir if locale_code == default_locale else (output_html_dir / prefix)
        for cand in (base_sub / "guides" / "index.html", base_sub / "guides.html"):
            if cand.is_file():
                try:
                    soup = BeautifulSoup(cand.read_text(encoding="utf-8", errors="ignore"), "html.parser")
                    article = soup.find("article") or soup
                    h2_ids = [
                        str(h.get("id") or "").strip()
                        for h in article.find_all("h2")
                        if h.get("id")
                    ]
                    if "publish-your-first-page" in h2_ids:
                        return "publish-your-first-page"
                    if h2_ids:
                        return h2_ids[0]
                except Exception:
                    pass

    # Fallback: derive MyST html_id from the first H2 heading in localized or English guides.md
    source_dir = str(locale_info.get("source_dir", f"i18n/{locale_code}")).strip("/")
    md_path = (root / "guides.md") if locale_code == default_locale else (root / source_dir / "guides.md")
    if not md_path.is_file():
        md_path = root / "guides.md"
    if md_path.is_file():
        raw = md_path.read_text(encoding="utf-8", errors="ignore")
        fm = FRONTMATTER_RE.match(raw)
        body = raw[fm.end():] if fm else raw
        h2_match = re.search(r"^##\s+(.+?)\s*$", body, re.MULTILINE)
        if h2_match:
            clean = re.sub(r"[*_`]", "", h2_match.group(1))
            clean = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", clean).strip()
            slugified = re.sub(r"[^a-z0-9]+", "-", clean.lower()).strip("-")
            if slugified:
                return slugified
    return "publish-your-first-page"


def _git_short_revision(root: Path) -> str:
    try:
        res = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=str(root),
            capture_output=True,
            text=True,
            check=False,
        )
        sha = res.stdout.strip()
        return sha if (res.returncode == 0 and sha) else "unknown"
    except Exception:
        return "unknown"


def _stage_experiment_notebook(
    *,
    root: Path,
    overview_static_dst: Path,
    locale_code: str,
    default_locale: str,
    locale_info: dict[str, Any],
    base_url: str,
) -> str:
    source_dir = str(locale_info.get("source_dir", f"i18n/{locale_code}")).strip("/")
    loc_nb = root / source_dir / "notebooks" / "experiment.ipynb"
    en_nb = root / "notebooks" / "experiment.ipynb"
    src_nb = en_nb if locale_code == default_locale else (loc_nb if loc_nb.is_file() else en_nb)
    dst_nb = overview_static_dst / "notebooks" / f"experiment-{locale_code}.ipynb"
    if src_nb.is_file():
        dst_nb.parent.mkdir(parents=True, exist_ok=True)
        nb_text = src_nb.read_text(encoding="utf-8")
        if "SOFTCLOUD_PUBLISHED_REV" in nb_text:
            pub_rev = _git_short_revision(root)
            try:
                full_res = subprocess.run(
                    ["git", "rev-parse", "HEAD"],
                    cwd=str(root),
                    capture_output=True,
                    text=True,
                    check=False,
                )
                if full_res.returncode == 0 and full_res.stdout.strip():
                    pub_rev = full_res.stdout.strip()
            except Exception:
                pass
            if pub_rev and pub_rev != "unknown":
                nb_text = nb_text.replace("SOFTCLOUD_PUBLISHED_REV", pub_rev)
        atomic_write_text(dst_nb, nb_text)
    return f"{base_url}/static/overview/notebooks/experiment-{locale_code}.ipynb"


def _build_ui_library_children(
    *,
    root: Path,
    base_myst: dict[str, Any],
    route_manifest: dict[str, Any],
    locale_code: str,
    default_locale: str,
    ov: dict[str, Any],
    toc_titles: dict[str, Any],
    file_to_toc_title: dict[str, str],
    base_url: str,
    output_html_dir: Path | None,
    s: Any,
    child_obj: Any,
) -> list[dict[str, Any]]:
    """Build UI Library children preserving primary links plus 3rd-level component category groups."""
    children: list[dict[str, Any]] = [
        child_obj("ui-library", s("ui_overview", "UI Library overview")),
        child_obj("components", s("ui_catalog", "Component catalog")),
        child_obj("practical-patterns", s("ui_patterns", "Practical UI patterns")),
        child_obj("design-tokens", s("ui_tokens", "Design tokens")),
    ]
    already_included = {
        "components/index.md",
        "components/practical-patterns.md",
        "components/design-tokens.md",
    }

    def find_wa_group(entries: list[dict[str, Any]]) -> dict[str, Any] | None:
        for entry in entries:
            if not isinstance(entry, dict):
                continue
            if str(entry.get("title") or "").strip() == "Web Awesome Components":
                return entry
            sub = entry.get("children")
            if isinstance(sub, list):
                found = find_wa_group(sub)
                if found is not None:
                    return found
        return None

    def resolve_file_leaf(rel_file: str, explicit_title: str | None = None) -> dict[str, Any]:
        eff_slug = _effective_slug_for_file(rel_file, route_manifest, root)
        raw_title = explicit_title or file_to_toc_title.get(rel_file)
        if raw_title:
            title = str(toc_titles.get(raw_title) or raw_title)
        else:
            fallback = Path(eff_slug).name.replace("-", " ").title()
            en_title, _ = _extract_doc_meta(root / rel_file, fallback)
            if locale_code != default_locale:
                loc_doc = root / "i18n" / locale_code / rel_file
                title, _ = _extract_doc_meta(loc_doc, en_title) if loc_doc.is_file() else (en_title, "")
            else:
                title = en_title
        aliases = [f"/{page_slug_from_rel_path(rel_file)}"]
        if aliases[0] == f"/{eff_slug}":
            aliases = []
        return {
            "slug": eff_slug,
            "title": title,
            "href": _resolve_route_href(
                route_manifest, eff_slug, locale_code, default_locale, base_url, output_html_dir=output_html_dir
            ),
            "enOnly": _is_english_fallback(
                route_manifest, eff_slug, locale_code, default_locale, output_html_dir=output_html_dir
            ),
            **({"aliases": aliases} if aliases else {}),
        }

    wa_group = find_wa_group(base_myst.get("project", {}).get("toc", []))
    if not wa_group:
        return children

    for entry in wa_group.get("children", []):
        if not isinstance(entry, dict):
            continue
        rel_file = entry.get("file")
        if isinstance(rel_file, str) and rel_file.strip():
            clean_rel = rel_file.strip()
            if clean_rel in already_included:
                continue
            children.append(resolve_file_leaf(clean_rel, entry.get("title")))
        elif isinstance(entry.get("children"), list):
            raw_cat_title = str(entry.get("title") or "").strip()
            if not raw_cat_title:
                continue
            cat_title = str(toc_titles.get(raw_cat_title) or raw_cat_title)
            cat_id = "wa-" + re.sub(r"[^a-z0-9]+", "-", raw_cat_title.lower()).strip("-")
            sub_items: list[dict[str, Any]] = []
            match_prefixes: list[str] = []
            for sub_entry in entry.get("children", []):
                if not isinstance(sub_entry, dict):
                    continue
                sub_rel = sub_entry.get("file")
                if not isinstance(sub_rel, str) or not sub_rel.strip():
                    continue
                leaf = resolve_file_leaf(sub_rel.strip(), sub_entry.get("title"))
                sub_items.append(leaf)
                match_prefixes.append(f"/{leaf['slug']}")
                for al in leaf.get("aliases", []):
                    match_prefixes.append(al)
            if sub_items:
                children.append(
                    {
                        "type": "group",
                        "id": cat_id,
                        "title": cat_title,
                        "matchPrefixes": match_prefixes,
                        "children": sub_items,
                    }
                )
    return children


def build_shell_data(
    *,
    root: Path,
    base_myst: dict[str, Any],
    route_manifest: dict[str, Any],
    locale_code: str,
    locale_info: dict[str, Any],
    locales_cfg: dict[str, Any],
    base_url: str,
    notebook_asset_href: str,
    source_revision: str,
    output_html_dir: Path | None = None,
) -> dict[str, Any]:
    """Build window.__SC_SHELL_DATA__ payload shared by Overview and handbook-shell.mjs."""
    default_locale = str(locales_cfg.get("default_locale", "en"))
    enabled_locales = get_enabled_locales(locales_cfg)
    en_ov = dict(enabled_locales[default_locale].get("overview") or {})
    ov = dict(en_ov)
    ov.update(locale_info.get("overview") or {})
    toc_titles = dict(enabled_locales[default_locale].get("site", {}).get("toc_titles") or {})
    toc_titles.update(locale_info.get("site", {}).get("toc_titles") or {})
    file_to_toc_title = _collect_toc_file_titles(base_myst.get("project", {}).get("toc", []))

    def s(key: str, default: str) -> str:
        val = ov.get(key)
        return str(val) if val not in (None, "") else str(en_ov.get(key) or default)

    def item_href(slug: str) -> str:
        return _resolve_route_href(
            route_manifest, slug, locale_code, default_locale, base_url, output_html_dir=output_html_dir
        )

    def item_en_only(slug: str) -> bool:
        return _is_english_fallback(
            route_manifest, slug, locale_code, default_locale, output_html_dir=output_html_dir
        )

    def item_title(slug: str) -> str:
        return _resolve_group_item_title(
            slug=slug,
            root=root,
            locale_code=locale_code,
            default_locale=default_locale,
            ov=ov,
            toc_titles=toc_titles,
            file_to_toc_title=file_to_toc_title,
        )

    def child_obj(slug: str, title: str | None = None, aliases: list[str] | None = None) -> dict[str, Any]:
        obj: dict[str, Any] = {
            "slug": slug,
            "title": title if title is not None else item_title(slug),
            "href": item_href(slug),
            "enOnly": item_en_only(slug),
        }
        if aliases:
            obj["aliases"] = aliases
        return obj

    github_base = str(
        base_myst.get("project", {}).get("github", "https://github.com/soft-cloud-dev/soft-cloud-dev")
    ).rstrip("/")

    strings = {
        "groupHandbook": s("group_handbook", "Handbook"),
        "groupWorkspace": s("group_workspace", "Workspace"),
        "groupProjects": s("group_projects", "Projects"),
        "groupDesign": s("group_design", "Design"),
        "searchLabel": s("search_label", "Search the handbook"),
        "searchShortLabel": s("search_short_label", "Search"),
        "searchClose": s("search_close", "Close search"),
        "searchClear": s("search_clear", "Clear query"),
        "searchInputLabel": s("search_input_label", "Search handbook titles and descriptions"),
        "searchSuggested": s("search_suggested", "Suggested pages"),
        "searchNoMatches": s("search_no_matches", "No results. Try “Python” or “Linux”."),
        "searchMatchOne": s("search_match_one", "{count} result"),
        "searchMatchFew": s("search_match_few", "{count} results"),
        "searchMatchMany": s("search_match_many", "{count} results"),
        "searchGroupPages": s("search_group_pages", "Pages"),
        "searchGroupSections": s("search_group_sections", "Sections"),
        "searchGroupNotebooks": s("search_group_notebooks", "Notebooks"),
        "searchGroupComponents": s("search_group_components", "Components"),
        "englishOnlyDoc": s("english_only_doc", "English documentation"),
        "compareVersion": s("compare_version", "Compare version"),
        "compareLocalNote": s("compare_local_note", "Local comparison only"),
        "compareMatchTitle": s("compare_match_title", "Python version match"),
        "compareMatchBody": s("compare_match_body", "Your version is {actual}. This matches the pinned {required} runtime."),
        "compareMismatchTitle": s("compare_mismatch_title", "Python version mismatch"),
        "compareMismatchBody": s("compare_mismatch_body", "Your version is {actual}. This notebook requires {required}."),
        "compareEmptyHint": s("compare_empty_hint", "Enter your Python version (for example 3.12.14 or 3.12.13)."),
        "compareInvalidTitle": s("compare_invalid_title", "Unrecognized Python version format"),
        "compareInvalidBody": s("compare_invalid_body", "Could not parse “{actual}” as a Python version. Expected a value like {required}."),
        "compareIncompleteTitle": s("compare_incomplete_title", "Incomplete Python version"),
        "compareIncompleteBody": s("compare_incomplete_body", "Python {actual} identifies the release series. Enter the complete version, including the patch number, to verify compatibility with Python {required}."),
        "compareCopyCommand": s("compare_copy_command", "Copy command"),
        "compareSetupCta": s("compare_setup_cta", "View environment setup →"),
        "notebookDownload": s("notebook_download", "Download notebook"),
        "notebookReproduceCta": s("notebook_reproduce_cta", "Reproduce locally"),
        "notebookRuntimeLabel": s("notebook_runtime_label", "Pinned runtime"),
        "notebookRevisionLabel": s("notebook_revision_label", "Source revision"),
        "notebookReproduceHeading": s("notebook_reproduce_heading", "Reproduce locally"),
        "outlineHeading": s("outline_heading", "Contents"),
        "outlineOpen": s("outline_open", "Open Contents"),
        "downloadsLabel": s("downloads_label", "Downloads"),
        "skipToFrontmatter": s("skip_to_frontmatter", "Skip to article frontmatter"),
        "skipToArticle": s("skip_to_article", "Skip to article content"),
        "skipOptionsLabel": s("skip_options_label", "Skip to content options"),
        "notebookNextHeading": s("notebook_next_heading", "Next steps in computational notebooks"),
        "codeWrap": s("code_wrap", "Wrap lines"),
        "codeCopy": s("code_copy", "Copy"),
        "copyFullRevision": s("copy_full_revision", "Copy full SHA"),
        "copied": s("copied", "Copied"),
        "copyFallback": s("copy_fallback", "Copy failed"),
        "copyFallbackLabel": s("copy_fallback_label", "Copy failed — press Ctrl+C or Cmd+C to copy selected code"),
        "copyFallbackClose": s("copy_fallback_close", "Dismiss"),
        "detailClose": s("detail_close", "Close"),
        "referencePlatformHeading": s("reference_platform_heading", "Reference Platform"),
        "recordedOutput": s("recorded_output", "Recorded output"),
        "themeSwitchDark": s("theme_switch_dark", "Switch to dark mode"),
        "themeSwitchLight": s("theme_switch_light", "Switch to light mode"),
        "navLabel": s("nav_label", "Handbook navigation"),
    }

    sidebar = [
        {
            "id": "handbook",
            "heading": s("group_handbook", "Handbook"),
            "items": [
                {
                    "type": "link",
                    "slug": "",
                    "title": s("nav_overview", "Overview"),
                    "icon": "book",
                    "href": item_href(""),
                    "enOnly": False,
                },
                {
                    "type": "group",
                    "id": "guides",
                    "title": s("group_guides", "Guides"),
                    "icon": "notes",
                    "matchPrefixes": ["/guides", "/authoring-guide", "/contributing"],
                    "children": [
                        child_obj("guides", s("guide_publish", "Publish your first page")),
                        child_obj("authoring-guide", s("guide_authoring", "Authoring guide")),
                        child_obj("contributing", s("guide_contributing", "Contributor guide")),
                    ],
                },
                {
                    "type": "group",
                    "id": "notebooks",
                    "title": s("group_notebooks", "Notebooks"),
                    "icon": "stack",
                    "matchPrefixes": ["/notebooks", "/experiment", "/webawesome-docs", "/identity-geometry"],
                    "children": [
                        child_obj("notebooks", s("notebooks_all", "All notebooks")),
                        child_obj("experiment", s("notebooks_experiment", "Python verification")),
                        child_obj("webawesome-docs"),
                        child_obj("identity-geometry", s("notebooks_identity_geometry", "Identity geometry")),
                    ],
                },
                {
                    "type": "link",
                    "slug": "architecture",
                    "title": item_title("architecture"),
                    "icon": "hierarchy",
                    "href": item_href("architecture"),
                    "enOnly": item_en_only("architecture"),
                },
            ],
        },
        {
            "id": "workspace",
            "heading": s("group_workspace", "Workspace"),
            "className": "workspace",
            "items": [
                {
                    "type": "link",
                    "slug": "calendar",
                    "title": s("nav_calendar", "Calendar"),
                    "icon": "calendar",
                    "href": item_href("calendar"),
                    "enOnly": item_en_only("calendar"),
                },
            ],
        },
        {
            "id": "projects",
            "heading": s("group_projects", "Projects"),
            "className": "projects",
            "items": [
                {
                    "type": "link",
                    "slug": "projects",
                    "title": s("all_projects", "All projects"),
                    "icon": "hierarchy",
                    "href": item_href("projects"),
                    "enOnly": item_en_only("projects"),
                },
                {
                    "type": "group",
                    "id": "project-dossiers",
                    "title": s("project_dossiers", "Project dossiers"),
                    "icon": "stack",
                    "matchPrefixes": ["/projects/", "/linux", "/freeipa"],
                    "children": [
                        child_obj("projects/linux", s("project_linux", "Node Linux"), aliases=["/linux"]),
                        child_obj("projects/freebsd-lab"),
                        child_obj("projects/registries"),
                        child_obj("projects/tokendb"),
                        child_obj("projects/browser-gateway"),
                        child_obj("projects/freeipa", s("project_freeipa", "FreeIPA"), aliases=["/freeipa"]),
                    ],
                },
            ],
        },
        {
            "id": "design",
            "heading": s("group_design", "Design"),
            "className": "design",
            "items": [
                {
                    "type": "group",
                    "id": "identity",
                    "title": s("design_identity", "Identity"),
                    "icon": "fingerprint",
                    "matchPrefixes": ["/identity"],
                    "children": [
                        child_obj("identity"),
                        child_obj("identity/marks"),
                        child_obj("identity/geometry"),
                        child_obj("identity/primitives"),
                        child_obj("identity/patterns"),
                        child_obj("identity/typography"),
                        child_obj("identity/palettes"),
                        child_obj("identity/motion"),
                        child_obj("identity/specimen"),
                        child_obj("identity/applications"),
                    ],
                },
                {
                    "type": "group",
                    "id": "design-system",
                    "title": s("design_system", "Design System"),
                    "icon": "stack",
                    "matchPrefixes": ["/design-system"],
                    "children": [
                        child_obj("design-system", s("design_system_overview", "Design System overview")),
                        child_obj("design-system/tokens"),
                        child_obj("design-system/components"),
                        child_obj("design-system/layouts"),
                        child_obj("design-system/accessibility"),
                        child_obj("design-system/integration"),
                    ],
                },
                {
                    "type": "group",
                    "id": "ui-library",
                    "title": s("group_ui_library", "UI Library"),
                    "icon": "grid",
                    "matchPrefixes": ["/ui-library", "/components", "/practical-patterns", "/design-tokens", "/button", "/card"],
                    "children": _build_ui_library_children(
                        root=root,
                        base_myst=base_myst,
                        route_manifest=route_manifest,
                        locale_code=locale_code,
                        default_locale=default_locale,
                        ov=ov,
                        toc_titles=toc_titles,
                        file_to_toc_title=file_to_toc_title,
                        base_url=base_url,
                        output_html_dir=output_html_dir,
                        s=s,
                        child_obj=child_obj,
                    ),
                },
            ],
        },
    ]

    return {
        "schemaVersion": "1.0",
        "locale": locale_code,
        "baseUrl": base_url,
        "githubUrl": github_base,
        "pinnedPython": PINNED_PYTHON_VERSION,
        "pinnedKernel": PINNED_KERNEL_NAME,
        "sourceRevision": source_revision,
        "notebookAssetHref": notebook_asset_href,
        "strings": strings,
        "sidebar": sidebar,
    }


def _resolve_html_file_for_href(output_html_dir: Path, href: str, base_url: str) -> Path | None:
    path = urlsplit(href).path
    if base_url and path.startswith(base_url):
        path = path[len(base_url):]
    clean = path.strip("/")
    if not clean:
        cand = output_html_dir / "index.html"
        return cand if cand.is_file() else None
    for cand in (output_html_dir / clean / "index.html", output_html_dir / f"{clean}.html"):
        if cand.is_file():
            return cand
    return None


def _extract_html_ids_and_headings(html_path: Path) -> tuple[set[str], list[tuple[int, str, str]]]:
    """Extract all DOM element IDs and clean (level, id, text) tuples for article h2/h3 headings."""
    raw = html_path.read_text(encoding="utf-8", errors="ignore")
    soup = BeautifulSoup(raw, "html.parser")
    all_ids = {str(el.get("id")) for el in soup.find_all(id=True) if el.get("id")}
    headings: list[tuple[int, str, str]] = []
    article = soup.find("article") or soup
    for tag in article.find_all(["h2", "h3"]):
        hid = str(tag.get("id") or "").strip()
        if not hid:
            continue
        parts: list[str] = []
        for node in tag.descendants:
            if getattr(node, "name", None) is None:
                parent = getattr(node, "parent", None)
                if parent and (
                    "headerlink" in (parent.get("class") or [])
                    or parent.get("aria-hidden") == "true"
                ):
                    continue
                parts.append(str(node))
        text = re.sub(r"\s+", " ", "".join(parts)).replace("\u00b6", "").strip()
        if text:
            headings.append((2 if tag.name == "h2" else 3, hid, text))
    return all_ids, headings


def build_search_index(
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
    """Build grouped search index (pages, sections, notebooks, components) for window.__SC_SEARCH_INDEX__."""
    default_locale = str(locales_cfg.get("default_locale", "en"))
    enabled_locales = get_enabled_locales(locales_cfg)
    ov = dict(enabled_locales[default_locale].get("overview") or {})
    ov.update(locale_info.get("overview") or {})

    catalog_path = root / "components" / "catalog.json"
    catalog_data = json.loads(catalog_path.read_text(encoding="utf-8"))
    raw_components = catalog_data.get("components") or []

    comp_slugs: set[str] = set()
    components: list[dict[str, Any]] = []
    for comp in raw_components:
        cat = str(comp.get("category") or "").strip()
        slug = str(comp.get("slug") or "").strip()
        tag = str(comp.get("tag") or "").strip()
        if not cat or not slug or not tag:
            continue
        comp_slugs.add(slug)
        doc_path = root / "components" / cat / f"{slug}.md"
        fallback_title = f"{slug.replace('-', ' ').title()} <{tag}>"
        title, desc = _extract_doc_meta(doc_path, fallback_title)
        href = _resolve_route_href(
            route_manifest, slug, locale_code, default_locale, base_url, output_html_dir=output_html_dir
        )
        en_only = _is_english_fallback(
            route_manifest, slug, locale_code, default_locale, output_html_dir=output_html_dir
        )
        components.append(
            {
                "tag": tag,
                "slug": slug,
                "category": cat,
                "title": title,
                "description": desc,
                "href": href,
                "enOnly": en_only,
            }
        )

    notebook_slugs = {"experiment", "webawesome-docs", "identity-geometry", "notebooks"}
    notebook_aliases_map: dict[str, list[str]] = {
        k: list(LEGACY_SEARCH_ALIASES_BY_ID.get(k, []))
        for k in notebook_slugs
    }
    if ov.get("feature_title"):
        notebook_aliases_map["experiment"].append(str(ov["feature_title"]))
    if ov.get("notebooks_experiment"):
        notebook_aliases_map["experiment"].append(str(ov["notebooks_experiment"]))

    page_aliases_map: dict[str, list[str]] = {
        k: list(v)
        for k, v in LEGACY_SEARCH_ALIASES_BY_ID.items()
        if k not in notebook_slugs
    }
    if ov.get("guide_publish"):
        page_aliases_map.setdefault("guides", []).append(str(ov["guide_publish"]))

    toc_files = discover_toc_files(base_myst.get("project", {}).get("toc", []))
    route_map_entries = route_manifest.get("route_map") if isinstance(route_manifest.get("route_map"), dict) else {}
    seen_slugs: set[str] = set()
    pages_by_slug: dict[str, dict[str, Any]] = {}
    notebooks_by_slug: dict[str, dict[str, Any]] = {}

    for rel_file in toc_files:
        slug = _effective_slug_for_file(rel_file, route_manifest, root)
        if not slug or slug == "index-1" or slug in seen_slugs:
            continue
        seen_slugs.add(slug)
        if slug in comp_slugs:
            continue

        en_path = root / rel_file
        loc_path = (root / "i18n" / locale_code / rel_file) if locale_code != default_locale else en_path
        en_title, en_desc = _extract_doc_meta(en_path, slug.replace("-", " ").title())
        if locale_code != default_locale and loc_path.is_file():
            title, desc = _extract_doc_meta(loc_path, en_title)
            if not desc:
                desc = en_desc
        else:
            title, desc = en_title, en_desc

        rm_rec = route_map_entries.get(slug) if isinstance(route_map_entries, dict) else None
        if isinstance(rm_rec, dict) and slug in ("experiment", "projects", "projects/registries"):
            rm_title = (rm_rec.get("titles") or {}).get(locale_code)
            if rm_title:
                title = str(rm_title)

        href = _resolve_route_href(
            route_manifest, slug, locale_code, default_locale, base_url, output_html_dir=output_html_dir
        )
        en_only = _is_english_fallback(
            route_manifest, slug, locale_code, default_locale, output_html_dir=output_html_dir
        )

        if slug in notebook_slugs:
            aliases = list(dict.fromkeys(notebook_aliases_map.get(slug, [])))
            notebooks_by_slug[slug] = {
                "slug": slug,
                "title": title,
                "description": desc,
                "href": href,
                "enOnly": en_only,
                "aliases": aliases,
            }
        else:
            aliases = list(dict.fromkeys(page_aliases_map.get(slug, [])))
            entry: dict[str, Any] = {
                "slug": slug,
                "title": title,
                "description": desc,
                "href": href,
                "enOnly": en_only,
            }
            if aliases:
                entry["aliases"] = aliases
            pages_by_slug[slug] = entry

    pages: list[dict[str, Any]] = []
    for p_slug in PRIORITY_SLUGS:
        if p_slug in pages_by_slug:
            pages.append(pages_by_slug.pop(p_slug))
    for slug in sorted(pages_by_slug.keys(), key=lambda s: pages_by_slug[s]["title"].lower()):
        pages.append(pages_by_slug[slug])

    notebooks: list[dict[str, Any]] = []
    for nb_slug in ("experiment", "notebooks", "webawesome-docs", "identity-geometry"):
        if nb_slug in notebooks_by_slug:
            notebooks.append(notebooks_by_slug.pop(nb_slug))
    for slug in sorted(notebooks_by_slug.keys()):
        notebooks.append(notebooks_by_slug[slug])

    # Extract sections directly from compiled HTML so 100% of #fragment URLs resolve to real DOM IDs
    sections: list[dict[str, Any]] = []
    seen_section_hrefs: set[str] = set()
    overview_href = _resolve_route_href(
        route_manifest, "", locale_code, default_locale, base_url, output_html_dir=output_html_dir
    )
    overview_title = str(ov.get("title") or "Executable Handbook")
    if output_html_dir is not None:
        ov_html = _resolve_html_file_for_href(output_html_dir, overview_href, base_url)
        if ov_html is not None:
            ov_ids, _ = _extract_html_ids_and_headings(ov_html)
            static_overview_sections = [
                ("featureTitle", str(ov.get("feature_title") or "Verify your Python environment")),
                ("reference-platform", str(ov.get("reference_platform_heading") or "Reference Platform")),
                ("quickHeading", str(ov.get("quick_heading") or "Quick links")),
                ("design-foundations-host", str(ov.get("design_foundations") or "Design foundations")),
                ("libraryHeading", str(ov.get("gallery_heading") or "Web Awesome")),
            ]
            for sec_id, sec_title in static_overview_sections:
                if sec_id not in ov_ids:
                    continue
                sec_href = f"{overview_href}#{sec_id}"
                if sec_href in seen_section_hrefs:
                    continue
                seen_section_hrefs.add(sec_href)
                sections.append(
                    {
                        "title": sec_title,
                        "pageTitle": overview_title,
                        "parentSlug": "",
                        "href": sec_href,
                        "level": 2,
                        "enOnly": False,
                    }
                )

        for parent in (*notebooks, *pages, *components):
            route_href = str(parent["href"])
            if not route_href.endswith("/"):
                route_href += "/"
            html_file = _resolve_html_file_for_href(output_html_dir, route_href, base_url)
            if html_file is None:
                continue
            dom_ids, headings = _extract_html_ids_and_headings(html_file)
            for level, hid, htext in headings:
                if hid not in dom_ids:
                    continue
                sec_href = f"{route_href}#{hid}"
                if sec_href in seen_section_hrefs:
                    continue
                seen_section_hrefs.add(sec_href)
                sections.append(
                    {
                        "title": htext,
                        "pageTitle": parent["title"],
                        "parentSlug": parent["slug"],
                        "href": sec_href,
                        "level": level,
                        "enOnly": bool(parent.get("enOnly")),
                    }
                )

    return {
        "schemaVersion": "1.0",
        "locale": locale_code,
        "baseUrl": base_url,
        "pages": pages,
        "sections": sections,
        "notebooks": notebooks,
        "components": components,
    }


def sanitize_myst_search_indexes(
    *,
    output_html_dir: Path,
    locales_cfg: dict[str, Any],
    base_url: str = "",
) -> int:
    """Sanitize <dir>/myst.search.json relative to each locale dir, dropping stale /#... and unresolvable fragments."""
    default_locale = str(locales_cfg.get("default_locale", "en"))
    enabled_locales = get_enabled_locales(locales_cfg)
    ids_cache: dict[Path, set[str]] = {}
    sanitized_count = 0

    def get_ids(html_path: Path) -> set[str]:
        cached = ids_cache.get(html_path)
        if cached is not None:
            return cached
        raw = html_path.read_text(encoding="utf-8", errors="ignore")
        soup = BeautifulSoup(raw, "html.parser")
        ids = {str(el.get("id")) for el in soup.find_all(id=True) if el.get("id")}
        ids_cache[html_path] = ids
        return ids

    for code, info in enabled_locales.items():
        prefix = str(info.get("prefix", "")).strip("/")
        locale_dir = output_html_dir if code == default_locale else (output_html_dir / prefix)
        search_path = locale_dir / "myst.search.json"
        if not search_path.is_file():
            continue
        try:
            payload = json.loads(search_path.read_text(encoding="utf-8"))
        except Exception:
            continue
        records = payload.get("records") if isinstance(payload, dict) else None
        if not isinstance(records, list):
            continue

        kept: list[dict[str, Any]] = []
        for rec in records:
            if not isinstance(rec, dict):
                continue
            raw_url = str(rec.get("url") or "")
            parsed = urlsplit(raw_url)
            path = parsed.path
            frag = parsed.fragment
            if base_url and path.startswith(base_url):
                path = path[len(base_url):]
            if prefix and (path == f"/{prefix}" or path.startswith(f"/{prefix}/")):
                path = path[len(prefix) + 1 :]
            clean = path.strip("/")

            target_html: Path | None = None
            if not clean:
                cand = locale_dir / "index.html"
                if cand.is_file():
                    target_html = cand
            else:
                for base_dir in (locale_dir, output_html_dir):
                    for cand in (base_dir / clean / "index.html", base_dir / f"{clean}.html"):
                        if cand.is_file():
                            target_html = cand
                            break
                    if target_html is not None:
                        break

            if target_html is None:
                continue
            if frag and frag not in get_ids(target_html):
                continue
            kept.append(rec)

        if len(kept) != len(records):
            payload["records"] = kept
            atomic_write_text(search_path, json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
            sanitized_count += 1

    return sanitized_count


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
    shell_data: dict[str, Any] | None = None,
    root: Path | None = None,
) -> str:
    """Render the complete HTML document for one localized Overview homepage."""
    repo_root = root or TOOLS_DIR.parent
    default_locale = str(locales_cfg.get("default_locale", "en"))
    domain = str(locales_cfg.get("canonical_domain", "https://my.softcloud.dev")).rstrip("/")
    enabled_locales = get_enabled_locales(locales_cfg)
    html_lang = str(locale_info.get("html_lang", locale_code))
    prefix = str(locale_info.get("prefix", ""))
    ov = dict(enabled_locales[default_locale].get("overview") or {})
    ov.update(locale_info.get("overview") or {})

    if shell_data is None:
        nb_href = f"{base_url}/static/overview/notebooks/experiment-{locale_code}.ipynb"
        shell_data = build_shell_data(
            root=repo_root,
            base_myst=base_myst,
            route_manifest=route_manifest,
            locale_code=locale_code,
            locale_info=locale_info,
            locales_cfg=locales_cfg,
            base_url=base_url,
            notebook_asset_href=nb_href,
            source_revision=_git_short_revision(repo_root),
            output_html_dir=output_html_dir,
        )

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

    def quick_link(slug: str, icon: str, key: str, default: str, fragment: str = "") -> str:
        en_only = is_en_only(slug)
        label_html = (
            f'<span class="quick-text">{t(key, default)} {en_badge_html}</span>'
            if en_only
            else t(key, default)
        )
        href = link(slug)
        if fragment:
            href = f"{href}#{html_lib.escape(fragment, quote=True)}"
        return (
            f'<a href="{href}"{en_attrs(en_only)}>'
            f'<i class="icon {icon}" aria-hidden="true"></i>{label_html}'
            f'<i class="icon arrow" aria-hidden="true"></i></a>'
        )

    def render_sidebar_navs() -> str:
        heading_ids = {
            "handbook": "bookHeading",
            "workspace": "workspaceHeading",
            "projects": "projectHeading",
            "design": "designHeading",
        }
        nav_parts: list[str] = []
        for section in shell_data.get("sidebar", []):
            sec_id = str(section.get("id") or "")
            h_id = heading_ids.get(sec_id, f"{sec_id}Heading")
            cls = str(section.get("className") or "").strip()
            cls_attr = f' class="{html_lib.escape(cls, quote=True)}"' if cls else ""
            sec_heading = html_lib.escape(str(section.get("heading") or ""))
            items_html: list[str] = []
            for item in section.get("items", []):
                itype = item.get("type")
                icon = html_lib.escape(str(item.get("icon") or "doc"), quote=True)
                title_txt = html_lib.escape(str(item.get("title") or ""))
                if itype == "link":
                    slug = str(item.get("slug") or "")
                    if slug == "":
                        items_html.append(
                            f'        <a class="selected entry" href="#main" aria-current="page">'
                            f'<i class="icon {icon}" aria-hidden="true"></i>{title_txt}</a>'
                        )
                    else:
                        en_only = bool(item.get("enOnly"))
                        href_val = html_lib.escape(str(item.get("href") or "#"), quote=True)
                        label_html = (
                            f'<span class="entry-text">{title_txt} {en_badge_html}</span>'
                            if en_only
                            else title_txt
                        )
                        items_html.append(
                            f'        <a class="entry" href="{href_val}"{en_attrs(en_only)}>'
                            f'<i class="icon {icon}" aria-hidden="true"></i>{label_html}</a>'
                        )
                elif itype == "group":
                    group_id = html_lib.escape(str(item.get("id") or ""), quote=True)
                    group_attr = f' data-group-id="{group_id}"' if group_id else ""
                    children_html: list[str] = []
                    for ch in item.get("children", []):
                        if ch.get("type") == "group":
                            sub_id = html_lib.escape(str(ch.get("id") or ""), quote=True)
                            sub_attr = f' data-subgroup-id="{sub_id}"' if sub_id else ""
                            sub_title = html_lib.escape(str(ch.get("title") or ""))
                            sub_links: list[str] = []
                            for sub_ch in ch.get("children", []):
                                sc_en = bool(sub_ch.get("enOnly"))
                                sc_href = html_lib.escape(str(sub_ch.get("href") or "#"), quote=True)
                                sc_title = html_lib.escape(str(sub_ch.get("title") or ""))
                                sc_badge = f" {en_badge_html}" if sc_en else ""
                                sub_links.append(
                                    f'              <a href="{sc_href}"{en_attrs(sc_en)}>{sc_title}{sc_badge}</a>'
                                )
                            children_html.append(
                                f'            <div class="sc-nav-sub"{sub_attr}>\n'
                                f'              <button type="button" class="entry sc-nav-sub-entry sc-nav-sub-toggle" aria-expanded="false">{sub_title}<i class="icon down" aria-hidden="true"></i></button>\n'
                                f'              <div class="children sc-nav-sub-children" hidden>\n'
                                + "\n".join(sub_links)
                                + "\n              </div>\n"
                                f'            </div>'
                            )
                        else:
                            ch_en = bool(ch.get("enOnly"))
                            ch_href = html_lib.escape(str(ch.get("href") or "#"), quote=True)
                            ch_title = html_lib.escape(str(ch.get("title") or ""))
                            ch_badge = f" {en_badge_html}" if ch_en else ""
                            children_html.append(
                                f'            <a href="{ch_href}"{en_attrs(ch_en)}>{ch_title}{ch_badge}</a>'
                            )
                    items_html.append(
                        f'        <details{group_attr}>\n'
                        f'          <summary class="entry"><i class="icon {icon}" aria-hidden="true"></i>{title_txt}<i class="icon down" aria-hidden="true"></i></summary>\n'
                        f'          <div class="children">\n'
                        + "\n".join(children_html)
                        + "\n          </div>\n"
                        f'        </details>'
                    )
            nav_parts.append(
                f'      <nav{cls_attr} aria-labelledby="{html_lib.escape(h_id, quote=True)}">\n'
                f'        <h2 id="{html_lib.escape(h_id, quote=True)}">{sec_heading}</h2>\n'
                + "\n".join(items_html)
                + "\n      </nav>"
            )
        return "\n".join(nav_parts)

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
        "searchNoMatches": raw_t("search_no_matches", "No results. Try “Python” or “Linux”."),
        "searchMatchOne": raw_t("search_match_one", "{count} result"),
        "searchMatchFew": raw_t("search_match_few", "{count} results"),
        "searchMatchMany": raw_t("search_match_many", "{count} results"),
        "searchClear": raw_t("search_clear", "Clear query"),
        "searchClose": raw_t("search_close", "Close search"),
        "searchGroupPages": raw_t("search_group_pages", "Pages"),
        "searchGroupSections": raw_t("search_group_sections", "Sections"),
        "searchGroupNotebooks": raw_t("search_group_notebooks", "Notebooks"),
        "searchGroupComponents": raw_t("search_group_components", "Components"),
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
        "copyFallbackLabel": raw_t("copy_fallback_label", "Copy failed — press Ctrl+C or Cmd+C to copy selected code"),
        "copyFallbackClose": raw_t("copy_fallback_close", "Dismiss"),
        "codeWrap": raw_t("code_wrap", "Wrap lines"),
        "codeCopy": raw_t("code_copy", "Copy"),
        "englishOnlyDoc": raw_t("english_only_doc", "English documentation"),
        "compareVersion": raw_t("compare_version", "Compare version"),
        "compareLocalNote": raw_t("compare_local_note", "Local comparison only"),
        "compareMatch": raw_t("compare_match", "Match"),
        "compareMismatch": raw_t("compare_mismatch", "Mismatch"),
        "compareMatchTitle": raw_t("compare_match_title", "Python version match"),
        "compareMatchBody": raw_t("compare_match_body", "Your version is {actual}. This matches the pinned {required} runtime."),
        "compareMismatchTitle": raw_t("compare_mismatch_title", "Python version mismatch"),
        "compareMismatchBody": raw_t("compare_mismatch_body", "Your version is {actual}. This notebook requires {required}."),
        "compareEmptyHint": raw_t("compare_empty_hint", "Enter your Python version (for example 3.12.14 or 3.12.13)."),
        "compareInvalidTitle": raw_t("compare_invalid_title", "Unrecognized Python version format"),
        "compareInvalidBody": raw_t("compare_invalid_body", "Could not parse “{actual}” as a Python version. Expected a value like {required}."),
        "compareIncompleteTitle": raw_t("compare_incomplete_title", "Incomplete Python version"),
        "compareIncompleteBody": raw_t("compare_incomplete_body", "Python {actual} identifies the release series. Enter the complete version, including the patch number, to verify compatibility with Python {required}."),
        "compareCopyCommand": raw_t("compare_copy_command", "Copy command"),
        "compareSetupCta": raw_t("compare_setup_cta", "View environment setup →"),
        "referencePlatformHeading": raw_t("reference_platform_heading", "Reference Platform"),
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
    cat_counts_by_id = {str(c.get("id") or ""): int(c.get("count") or 0) for c in lib_categories}

    def stats_tile(group_idx: int, slug: str, icon: str, count: int, key: str, default: str) -> str:
        en_only = is_en_only(slug)
        badge = f" {en_badge_html}" if en_only else ""
        return (
            f'<a href="{link(slug)}" data-group="{group_idx}"{en_attrs(en_only)}>'
            f'<i class="icon {icon}" aria-hidden="true"></i>'
            f'<span><strong>{count}</strong>{t(key, default)}{badge}</span>'
            f'<i class="icon arrow stats-arrow" aria-hidden="true"></i>'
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
    for cat_id in CURATED_GALLERY_CATEGORIES:
        cat_count = cat_counts_by_id.get(cat_id, 0)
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
    pill_buttons = []
    for cat_id in PILL_GALLERY_CATEGORIES:
        cat_count = cat_counts_by_id.get(cat_id, 0)
        cat_key = f"gallery_cat_{cat_id.replace('-', '_')}"
        cat_default = cat_id.replace("-", " ").title()
        pill_buttons.append(
            f'<button type="button" class="gallery-pill" data-cat="{html_lib.escape(cat_id, quote=True)}">'
            f'<span>{t(cat_key, cat_default)}</span> <small>{cat_count}</small>'
            f'</button>'
        )
    all_components_text = html_lib.escape(
        raw_t("gallery_all_components_count", "All {count} components →").replace("{count}", str(components_count))
    )
    gallery_html = (
        f'<section class="gallery" id="library" aria-labelledby="libraryHeading">'
        f'<h2 id="libraryHeading">{t("gallery_heading", "Web Awesome")} '
        f'<small>{html_lib.escape(lib_version)}</small>'
        f'<button type="button" class="catalog-all">{all_components_text}</button>'
        f'</h2>'
        f'<div class="categories">{"".join(cat_buttons)}</div>'
        f'<div class="gallery-pills">{"".join(pill_buttons)}</div>'
        f'</section>'
    )
    guides_publish_frag = _resolve_verified_guides_publish_fragment(
        root=repo_root,
        locale_code=locale_code,
        default_locale=default_locale,
        locale_info=locale_info,
        output_html_dir=output_html_dir,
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
    showcase_copy = SHOWCASE_CARDS_AND_LAYERS.get(locale_code, SHOWCASE_CARDS_AND_LAYERS["en"])
    sc_en_badge_html = f'<span class="sc-show-lang lang-tag" title="{en_doc_title}">EN</span>'
    projects_cat_frags = resolve_projects_category_fragments(
        root=repo_root,
        locale_code=locale_code,
        default_locale=default_locale,
        locale_info=locale_info,
        output_html_dir=output_html_dir,
    )

    def sc_build_link(label: str, slug: str, extra_cls: str = "", leading_html: str = "") -> str:
        base_slug, sep, frag = slug.partition("#")
        en_only = is_en_only(base_slug)
        href_val = link(base_slug)
        if sep and frag:
            href_val = f"{href_val}#{html_lib.escape(frag, quote=True)}"
        cls_attr = f' class="{html_lib.escape(extra_cls, quote=True)}"' if extra_cls else ""
        badge = f" {sc_en_badge_html}" if en_only else ""
        return (
            f'<a{cls_attr} href="{href_val}"{en_attrs(en_only)}>'
            f'{leading_html}{html_lib.escape(label)}{badge}</a>'
        )

    sc_marks_html = "".join(
        f'<img src="{base_esc}/static/identity/rc.4/svg/{m}.svg" data-sc-mark="{m}" '
        f'alt="{m} capability mark" width="28" height="28" />'
        for m in ("asterisk", "triskelion", "path", "junction", "cross")
    )
    sc_cards_html_parts: list[str] = []
    for idx, (mark, title_txt, card_slug, desc_txt, sublinks) in enumerate(showcase_copy["cards"]):
        # Multi-project category cards link to their genuine category heading on /projects/#<id>
        resolved_card_slug = (
            f"projects#{projects_cat_frags[idx]}"
            if idx in (0, 3) and idx < len(projects_cat_frags)
            else card_slug
        )
        sub_html = "".join(sc_build_link(sl, ss) for sl, ss in sublinks)
        card_link_html = sc_build_link(title_txt, resolved_card_slug, extra_cls="sc-show-card-link")
        sc_cards_html_parts.append(
            f'<div class="sc-show-card">'
            f'<div class="sc-show-card-head">'
            f'<img src="{base_esc}/static/identity/rc.4/svg/{mark}.svg" data-sc-mark="{mark}" alt="" width="24" height="24" />'
            f'{card_link_html}'
            f'</div>'
            f'<p>{html_lib.escape(desc_txt)}</p>'
            f'<div class="sc-show-sublinks">{sub_html}</div>'
            f'{_build_pillar_diagram_svg(idx)}'
            f'</div>'
        )
    sc_directory_link = (
        f'<a class="project-directory" href="{link("projects")}">'
        f'{t("all_projects", "All projects")} <i class="icon arrow" aria-hidden="true"></i></a>'
    )
    showcase_ssr_html = (
        '<div class="sc-show-root" data-sc-ssr="1" data-dark="false">'
        '<section class="sc-show-platform" aria-labelledby="sc-show-platform-heading">'
        f'<img class="sc-show-bg" src="{base_esc}/static/identity/rc.4/graphics/light/asterisk/pattern/architecture.svg" alt="" />'
        '<div class="sc-show-frame">'
        '<div class="sc-show-head">'
        f'<h2 id="sc-show-platform-heading" class="sc-show-title">{t("reference_platform_heading", "Reference Platform")}</h2>'
        f'<div class="sc-show-marks" aria-label="SoftCloud capability marks">{sc_marks_html}</div>'
        f'{sc_directory_link}'
        '</div>'
        f'<div class="sc-show-grid">{"".join(sc_cards_html_parts)}</div>'
        '</div>'
        '</section>'
        '</div>'
    )
    sc_layers_links = "".join(
        sc_build_link(
            lbl,
            lslug,
            extra_cls="sc-show-layer-link",
            leading_html=f'<img src="{base_esc}/static/identity/rc.4/svg/{mark}.svg" data-sc-mark="{mark}" alt="" width="16" height="16" />',
        )
        for mark, lbl, lslug in showcase_copy["layers"]
    )
    foundations_ssr_html = (
        '<div class="sc-show-root" data-sc-ssr="1" data-dark="false">'
        f'<div class="sc-show-layers"><strong>{t("design_foundations", "Design foundations")}</strong>{sc_layers_links}</div>'
        '</div>'
    )

    raw_experiment_code = "import sys\nprint(sys.version.split()[0])\nassert sys.version_info[:3] == (3, 12, 14)\n"
    exp_nb_path = repo_root / "notebooks" / "experiment.ipynb"
    if exp_nb_path.is_file():
        try:
            exp_nb_obj = json.loads(exp_nb_path.read_text(encoding="utf-8"))
            for nb_cell in exp_nb_obj.get("cells", []):
                if nb_cell.get("cell_type") == "code":
                    src_val = "".join(nb_cell.get("source", []))
                    if src_val:
                        raw_experiment_code = src_val if src_val.endswith("\n") else f"{src_val}\n"
                        break
        except Exception:
            pass
    raw_code_attr = html_lib.escape(raw_experiment_code, quote=True).replace("\n", "&#10;").replace("\t", "&#9;").replace("\r", "&#13;")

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
  <link rel="stylesheet" href="{base_esc}/static/shell-tokens.css" />
  <link rel="stylesheet" href="{base_esc}/static/overview/overview.css" />
  <link rel="stylesheet" href="{base_esc}/static/account.css" />
  <link rel="expect" href="#main" blocking="render" />
  <link rel="canonical" href="{html_lib.escape(self_canonical, quote=True)}" />
{chr(10).join(alternate_links)}
</head>
<body>
  <a class="skip" href="#main">{t("skip_to_content", "Skip to content")}</a>
  <div id="dock" data-sc-shell-rail="1">
    <aside id="sidebar" aria-label="{t("nav_label", "Handbook navigation")}">
      <div class="branding">
        <a class="logo" href="#main" aria-label="{t("home_aria", "Software Cloud home")}">
          <img class="light-only" src="{base_esc}/images/logo.svg" alt="SoftCloud" width="176" height="43" />
          <img class="dark-only" src="{base_esc}/images/logo-dark.svg" alt="SoftCloud" width="176" height="43" />
        </a>
        <button id="drawerSearch" class="compact tool sc-drawer-search-btn" type="button" aria-label="{t("search_label", "Search the handbook")}"><i class="icon search" aria-hidden="true"></i></button>
        <button id="closeNav" class="compact tool" type="button" aria-label="{t("close_nav", "Close navigation")}"><i class="icon close" aria-hidden="true"></i></button>
      </div>
      <div class="sc-nav-scroll" data-sc-shell-nav-list="1">
{render_sidebar_navs()}
      </div>
    </aside>
    <script>(function(){{try{{var r=sessionStorage.getItem("sc-sidebar-expanded-v1");if(!r)return;var m=JSON.parse(r);if(!m||typeof m!=="object")return;var s=document.getElementById("sidebar");if(!s)return;s.querySelectorAll("details[data-group-id]").forEach(function(d){{var k=d.getAttribute("data-group-id");if(k&&typeof m[k]==="boolean")d.open=m[k];}});}}catch(e){{}}}})();</script>
  </div>
  <dialog id="drawer" data-sc-shell-drawer="1" closedby="any" aria-label="{t("drawer_label", "Navigation")}"></dialog>
  <div id="page">
    <header class="toolbar" data-sc-shell-header="1">
      <button id="openNav" class="compact" type="button" aria-label="{t("open_nav", "Open navigation")}" aria-controls="drawer" aria-expanded="false" aria-haspopup="dialog"><i class="icon menu" aria-hidden="true"></i></button>
      <div class="compact mobile-logo"></div>
      <button id="openSearch" type="button" aria-label="{t("search_label", "Search the handbook")}" aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k"><i class="icon search" aria-hidden="true"></i><span class="sc-search-label-full">{t("search_label", "Search the handbook")}</span><span class="sc-search-label-short" aria-hidden="true">{t("search_short_label", "Search")}</span><kbd>Ctrl</kbd><kbd>K</kbd></button>
      <div class="popup" id="softcloud-lang-switcher-root" data-sc-lang-switcher="1" data-sc-base-url="{base_esc}">
        <button id="langButton" type="button" aria-label="{t("lang_button_aria", "Documentation language")}" aria-controls="languages" aria-expanded="false"><i class="icon globe" aria-hidden="true"></i><span class="sc-lang-current" aria-hidden="true">{t("lang_code", locale_code.upper())}</span></button>
        <div class="dropdown" id="languages" hidden>
{chr(10).join(lang_dropdown_items)}
        </div>
      </div>
      <button id="theme" type="button" aria-label="{t("theme_switch_dark", "Switch to dark mode")}"><i class="icon moon light-only" aria-hidden="true"></i><i class="icon sun dark-only" aria-hidden="true"></i></button>
      <div class="popup sc-acc-host" id="softcloud-account-menu-root" data-sc-account-menu="1" data-sc-base-url="{base_esc}" data-auth-state="unresolved"><div id="sc-account-trigger" class="sc-acc-trigger sc-acc-trigger--unresolved" role="status" aria-busy="true" aria-label="{t("account_checking", "Checking sign-in status")}" data-auth-state="unresolved"><span class="sc-acc-skeleton-dot" aria-hidden="true"></span><span class="sc-acc-skeleton-bar" aria-hidden="true"></span></div></div>
    </header>
    <main id="main" data-sc-shell-article="1">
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
            <div class="code-actions">
              <button id="wrapCode" type="button" class="sc-code-wrap-toggle" aria-pressed="false" hidden><i class="icon wrap" aria-hidden="true"></i><span>{t("code_wrap", "Wrap lines")}</span></button>
              <span class="copy-wrap">
                <button id="copy" type="button" command="--copy" commandfor="snippet" aria-label="{t("copy_aria", "Copy Python code")}" title="{t("copy_aria", "Copy Python code")}"><i class="icon copy" aria-hidden="true"></i></button>
                <span id="feedback" role="status" aria-live="polite"></span>
              </span>
            </div>
          </div>
          <div class="sc-code-copy-fallback-wrap" id="copyFallbackWrap" hidden>
            <div class="sc-code-copy-fallback-head">
              <span id="copyFallbackLabel">{t("copy_fallback_label", "Copy failed — press Ctrl+C or Cmd+C to copy selected code")}</span>
              <button type="button" class="sc-code-copy-fallback-close" id="copyFallbackClose">{t("copy_fallback_close", "Dismiss")}</button>
            </div>
            <textarea readonly class="sc-code-copy-fallback" id="copyFallbackText" aria-labelledby="copyFallbackLabel"></textarea>
          </div>
          <pre><code id="snippet" data-sc-raw-code="{raw_code_attr}"><span class="line"><b>import</b> sys
</span><span class="line"><em>print</em>(sys.version.split()[<u>0</u>])
</span><span class="line"><b>assert</b> sys.version_info[:<u>3</u>] == <span class="tuple">(<u>3</u>, <u>12</u>, <u>14</u>)</span></span></code></pre>
          <div class="result">{t("recorded_output", "Recorded output")}<samp>3.12.14</samp><button id="compare" type="button">{t("compare_version", "Compare version")}</button></div>
        </article>
      </section>
      {stats_html}
      <section class="overview-showcase" id="reference-platform" aria-label="{t("reference_platform_heading", "Reference Platform")}">
        <div id="identity-showcase-host" data-mode="homepage">
          {showcase_ssr_html}
        </div>
      </section>
      <nav class="quick" aria-labelledby="quickHeading">
        <h2 id="quickHeading">{t("quick_heading", "Quick links")}</h2>
        {quick_link("guides", "doc", "quick_publish", "Publish your first page", fragment=guides_publish_frag)}
        {quick_link("practical-patterns", "stack", "quick_patterns", "Browse UI patterns")}
        {quick_link("architecture", "hierarchy", "quick_architecture", "Explore the architecture")}
      </nav>
      <section class="design-foundations" id="design-foundations-host" aria-label="{t("design_foundations", "Design foundations")}">{foundations_ssr_html}</section>
      {gallery_html}
      <footer class="overview-meta">
        <span>{t("source_note", "Source-backed documentation.")}</span>
        <a class="source-link" href="{html_lib.escape(github_base, quote=True)}" target="_blank" rel="noopener"><i class="icon hierarchy" aria-hidden="true"></i>{t("source_link", "Source")}</a>
        <a href="{html_lib.escape(edit_url, quote=True)}" title="Edit This Page" target="_blank" rel="noopener">{t("edit_page", "Edit This Page")}</a>
      </footer>
    </main>
  </div>
  <dialog id="finder" class="sc-modal" closedby="any" aria-labelledby="searchLabel">
    <form method="dialog" class="searchForm">
      <label id="searchLabel" class="sr" for="query">{t("search_input_label", "Search handbook titles and descriptions")}</label>
      <i class="icon search" aria-hidden="true"></i>
      <input id="query" type="search" placeholder="{t("search_label", "Search the handbook")}" autocomplete="off" autofocus />
      <button aria-label="{t("search_clear", "Clear query")}" title="{t("search_clear", "Clear query")}" type="button" class="tool search-clear-btn" id="clearSearch" hidden><i class="icon eraser" aria-hidden="true"></i><span class="search-clear-label">{t("search_clear", "Clear query")}</span></button>
      <span class="search-divider" aria-hidden="true"></span>
      <button aria-label="{t("search_close", "Close search")}" type="button" class="tool" id="closeSearch"><i class="icon close" aria-hidden="true"></i></button>
    </form>
    <p id="matches" role="status"></p>
    <div id="results"></div>
  </dialog>
  <dialog id="detail" class="sc-modal" closedby="any" aria-labelledby="detailTitle">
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
  <script src="{base_esc}/static/overview/search-{html_lib.escape(locale_code, quote=True)}.js"></script>
  <script src="{base_esc}/static/overview/shell-{html_lib.escape(locale_code, quote=True)}.js"></script>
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
    for helper in ("shell-tokens.css", "softcloud-theme-init.js", "softcloud-theme.js", "account.css", "calendar.css", "softcloud-account-config.json"):
        src = root / "assets" / "static" / helper
        if src.is_file():
            shutil.copy2(src, static_dst / helper)

    source_revision = _git_short_revision(root)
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

        notebook_asset_href = _stage_experiment_notebook(
            root=root,
            overview_static_dst=overview_static_dst,
            locale_code=code,
            default_locale=default_locale,
            locale_info=info,
            base_url=base_url,
        )
        shell_data = build_shell_data(
            root=root,
            base_myst=base_myst,
            route_manifest=route_manifest,
            locale_code=code,
            locale_info=info,
            locales_cfg=locales_cfg,
            base_url=base_url,
            notebook_asset_href=notebook_asset_href,
            source_revision=source_revision,
            output_html_dir=output_html_dir,
        )
        shell_path = overview_static_dst / f"shell-{code}.js"
        shell_js = f"window.__SC_SHELL_DATA__ = {_escape_json_for_script(shell_data)};\n"
        atomic_write_text(shell_path, shell_js)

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
            shell_data=shell_data,
            root=root,
        )
        target = (output_html_dir / "index.html") if code == default_locale else (output_html_dir / prefix / "index.html")
        atomic_write_text(target, html_doc)
        written.append(target)

        search_index = build_search_index(
            root=root,
            base_myst=base_myst,
            route_manifest=route_manifest,
            locale_code=code,
            locale_info=info,
            locales_cfg=locales_cfg,
            base_url=base_url,
            output_html_dir=output_html_dir,
        )
        search_path = overview_static_dst / f"search-{code}.js"
        search_js = f"window.__SC_SEARCH_INDEX__ = {_escape_json_for_script(search_index)};\n"
        atomic_write_text(search_path, search_js)

    sanitize_myst_search_indexes(
        output_html_dir=output_html_dir,
        locales_cfg=locales_cfg,
        base_url=base_url,
    )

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
