#!/usr/bin/env python3
"""
tools/route_map.py
------------------
Canonical single-source route map for the SoftCloud Executable Handbook (UX-04).

Keyed by stable document ID, each entry defines:
- `id`: stable document identifier (e.g. "root", "projects", "projects/registries", "experiment")
- `file`: repository-relative source path in `myst.yml`
- `parent`: parent document ID (or None for root)
- `titles`: per-locale canonical visible titles
- `urls`: per-locale canonical routes (generated through `route_url_for_page`)
- `route_aliases`: legacy or alternate slug aliases resolving to this document
- `search_aliases`: legacy/alternate search terms retained for discoverability
- `filename`: optional download filename (e.g. "experiment.ipynb" for `experiment`)

Also provides `validate_route_map(...)` rejecting:
1. Duplicate document IDs or duplicate canonical URLs within a locale
2. Cycles in `parent` chains
3. Broken/non-existent `parent` IDs
4. Stale `#fragment` targets when `output_html_dir` is provided
5. Double locale prefixes (`/pl/pl/...`, `/de/pl/...`) or double `BASE_URL` prefixes
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit

from bs4 import BeautifulSoup

from i18n_utils import (
    discover_toc_files,
    get_enabled_locales,
    page_slug_from_rel_path,
    route_url_for_page,
)

# Canonical parent overrides keyed by stable doc ID.
# Keeps `experiment` under `notebooks`, `projects` under `root`, and `projects/*` under `projects`.
CANONICAL_PARENT_BY_ID: dict[str, str | None] = {
    "root": None,
    "projects": "root",
    "projects/linux": "projects",
    "projects/freebsd-lab": "projects",
    "projects/registries": "projects",
    "projects/tokendb": "projects",
    "projects/browser-gateway": "projects",
    "projects/freeipa": "projects",
    "notebooks": "root",
    "experiment": "notebooks",
    "webawesome-docs": "notebooks",
    "identity-geometry": "notebooks",
    "guides": "root",
    "ui-library": "root",
    "architecture": "root",
    "contributing": "root",
    "identity": "root",
    "design-system": "root",
    "components": "ui-library",
}

CANONICAL_FILENAME_BY_ID: dict[str, str] = {
    "experiment": "experiment.ipynb",
    "webawesome-docs": "webawesome-docs.ipynb",
    "identity-geometry": "identity-geometry.ipynb",
}

LEGACY_ROUTE_ALIASES_BY_ID: dict[str, list[str]] = {
    "projects/linux": ["linux"],
    "projects/freeipa": ["freeipa"],
    "experiment": ["notebooks/experiment"],
    "webawesome-docs": ["notebooks/webawesome-docs"],
    "identity-geometry": ["notebooks/identity-geometry"],
    "components": ["index-1", "components/index"],
    "design-system/components": ["component-architecture"],
}

LEGACY_SEARCH_ALIASES_BY_ID: dict[str, list[str]] = {
    "experiment": [
        "Computational Verification",
        "Python verification",
        "Weryfikacja obliczeniowa",
        "Weryfikacja Python",
        "Berechnungsverifikation",
        "Python-Verifikation",
        "Verificación computacional",
        "Verificación Python",
        "Vérification informatique",
        "Vérification Python",
        "python",
        "py",
        "cpython",
        "3.12.14",
        "runtime",
        "verification",
        "verify your python environment",
    ],
    "projects": [
        "Systems & Laboratories",
        "Systemy i laboratoria",
        "Systeme und Labore",
        "Sistemas y laboratorios",
        "Systèmes et laboratoires",
        "dossiers",
        "laboratories",
    ],
    "projects/registries": [
        "Internet Registries",
        "NSDB",
        "RIRDB",
        "ICANN",
        "CZDS",
        "RIR",
    ],
    "projects/linux": ["linux", "node linux", "bhyve"],
    "projects/freeipa": ["freeipa", "identity", "directory"],
    "webawesome-docs": ["webawesome", "ui", "ssr", "components"],
    "identity-geometry": ["geometry", "rc.4", "marks", "svg"],
    "notebooks": ["notebooks", "jupyter", "computational"],
    "guides": ["publish", "authoring"],
    "architecture": ["spec", "specification"],
    "components": ["catalog", "web awesome", "ui components"],
    "ui-library": ["ui", "patterns"],
}

# Canonical H2 category headings inside projects.md (0-indexed order matching Reference Platform cards).
PROJECTS_CATEGORY_ORDER = (
    "systems-and-laboratories",
    "internet-registries",
    "lexical-intelligence",
    "security-access-and-routing",
)

FRONTMATTER_RE = re.compile(r"^---\s*\n(.*?)\n---\s*(?:\n|$)", re.DOTALL)


def extract_explicit_frontmatter_slug(doc_path: Path) -> str | None:
    if not doc_path.is_file() or doc_path.suffix not in (".md", ".myst"):
        return None
    try:
        raw = doc_path.read_text(encoding="utf-8")
    except Exception:
        return None
    fm_match = FRONTMATTER_RE.match(raw)
    if not fm_match:
        return None
    slug_match = re.search(r"^slug:\s*(.+?)\s*$", fm_match.group(1), re.MULTILINE)
    if not slug_match:
        return None
    val = slug_match.group(1).strip().strip('"').strip("'").strip("/")
    return val or None


class RouteMapValidationError(ValueError):
    """Raised when the canonical route map fails structural or integrity validation."""

    def __init__(self, errors: list[str]) -> None:
        self.errors = list(errors)
        super().__init__("Route map validation failed:\n- " + "\n- ".join(self.errors))


def _strip_inline_md(text: str) -> str:
    cleaned = re.sub(r"`([^`]+)`", r"\1", text)
    cleaned = re.sub(
        r"\[([^\]]+)\]\((?:\([^)\s]*\)|[^)\s])+(?:\s+(?:\"[^\"]*\"|'[^']*'))?\)",
        r"\1",
        cleaned,
    )
    cleaned = re.sub(r"\*\*([^*]+)\*\*", r"\1", cleaned)
    cleaned = re.sub(r"\*([^*]+)\*", r"\1", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _extract_doc_title(doc_path: Path, fallback: str) -> str:
    if not doc_path.is_file():
        return fallback
    try:
        raw = doc_path.read_text(encoding="utf-8")
    except Exception:
        return fallback

    if doc_path.suffix == ".ipynb":
        try:
            nb = json.loads(raw)
        except Exception:
            return fallback
        for cell in nb.get("cells", []):
            if cell.get("cell_type") != "markdown":
                continue
            for line in "".join(cell.get("source", [])).splitlines():
                m = re.match(r"^#\s+(.+?)\s*$", line.strip())
                if m:
                    return _strip_inline_md(m.group(1))
        return fallback

    fm_match = FRONTMATTER_RE.match(raw)
    body = raw[fm_match.end() :] if fm_match else raw
    for line in body.splitlines():
        m = re.match(r"^#\s+(.+?)\s*$", line.strip())
        if m:
            return _strip_inline_md(m.group(1))
    if fm_match:
        t_match = re.search(r"^title:\s*(.+?)\s*$", fm_match.group(1), re.MULTILINE)
        if t_match:
            val = t_match.group(1).strip().strip('"').strip("'")
            if val:
                return _strip_inline_md(val)
    return fallback


def _slugify_heading_id(heading_text: str) -> str:
    """Deterministic fallback matching MyST HTML heading ID generation."""
    clean = _strip_inline_md(heading_text).lower()
    # Match ASCII-safe slugification used by MyST/markdown-it for section anchors
    slug = re.sub(r"[^a-z0-9\s-]", "", clean)
    slug = re.sub(r"[\s-]+", "-", slug).strip("-")
    return slug


def resolve_projects_category_fragments(
    *,
    root: Path,
    locale_code: str,
    default_locale: str,
    locale_info: dict[str, Any],
    output_html_dir: Path | None = None,
) -> list[str]:
    """Return the 4 verified H2 fragment IDs on /<locale>/projects/ in card order."""
    prefix = str(locale_info.get("prefix", "")).strip("/")
    if output_html_dir is not None:
        base_sub = output_html_dir if locale_code == default_locale else (output_html_dir / prefix)
        for cand in (base_sub / "projects" / "index.html", base_sub / "projects.html"):
            if cand.is_file():
                try:
                    soup = BeautifulSoup(cand.read_text(encoding="utf-8", errors="ignore"), "html.parser")
                    article = soup.find("article") or soup
                    ids = [
                        str(h.get("id") or "").strip()
                        for h in article.find_all("h2")
                        if h.get("id")
                    ]
                    if len(ids) >= 4:
                        return ids[:4]
                except Exception:
                    pass

    # Fallback: read localized or English projects.md H2 headings
    source_dir = str(locale_info.get("source_dir", f"i18n/{locale_code}")).strip("/")
    md_path = (root / "projects.md") if locale_code == default_locale else (root / source_dir / "projects.md")
    if not md_path.is_file():
        md_path = root / "projects.md"
    if md_path.is_file():
        raw = md_path.read_text(encoding="utf-8", errors="ignore")
        fm = FRONTMATTER_RE.match(raw)
        body = raw[fm.end() :] if fm else raw
        h2s = [m.group(1).strip() for m in re.finditer(r"^##\s+(.+?)\s*$", body, re.MULTILINE)]
        if len(h2s) >= 4:
            ids_from_md = [_slugify_heading_id(h) for h in h2s[:4]]
            if all(ids_from_md):
                return ids_from_md
    return list(PROJECTS_CATEGORY_ORDER)


def _collect_toc_metadata(
    entries: list[dict[str, Any]],
    out: dict[str, dict[str, Any]] | None = None,
    ancestors: tuple[str, ...] = (),
) -> dict[str, dict[str, Any]]:
    if out is None:
        out = {}
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        rel_file = entry.get("file")
        if isinstance(rel_file, str) and rel_file.strip():
            clean_rel = rel_file.strip()
            out[clean_rel] = {
                "toc_title": str(entry.get("title") or "").strip(),
                "ancestors": ancestors,
            }
        children = entry.get("children")
        if isinstance(children, list) and children:
            folder_title = str(entry.get("title") or "").strip()
            next_anc = ancestors + ((folder_title,) if folder_title else ())
            _collect_toc_metadata(children, out, next_anc)
    return out


CANONICAL_ID_ALIASES: dict[str, str] = {
    "notebooks/experiment": "experiment",
    "notebooks/webawesome-docs": "webawesome-docs",
    "notebooks/identity-geometry": "identity-geometry",
    "components/index": "components",
    "index-1": "components",
    "design-system/component-architecture": "design-system/components",
    "component-architecture": "design-system/components",
}


def doc_id_for_file(rel_file: str, root: Path, output_html_dir: Path | None = None) -> str:
    """Compute the stable document ID for a source file in myst.yml."""
    raw_slug = page_slug_from_rel_path(rel_file)
    if not raw_slug:
        return "root"
    explicit_slug = extract_explicit_frontmatter_slug(root / rel_file)
    if explicit_slug:
        return CANONICAL_ID_ALIASES.get(explicit_slug, explicit_slug)
    if raw_slug in CANONICAL_ID_ALIASES:
        return CANONICAL_ID_ALIASES[raw_slug]
    flat_name = Path(raw_slug).name
    flat_slug = "index-1" if flat_name.lower() in ("index", "readme") else flat_name
    if (
        output_html_dir is not None
        and raw_slug != flat_slug
        and not (output_html_dir / raw_slug / "index.html").is_file()
        and (
            (output_html_dir / flat_slug / "index.html").is_file()
            or (output_html_dir / f"{flat_slug}.html").is_file()
        )
    ):
        return CANONICAL_ID_ALIASES.get(flat_slug, flat_slug)
    return raw_slug


def _infer_parent_id(doc_id: str, rel_file: str) -> str | None:
    if doc_id in CANONICAL_PARENT_BY_ID:
        return CANONICAL_PARENT_BY_ID[doc_id]
    if doc_id.startswith("projects/"):
        return "projects"
    if doc_id.startswith("identity/"):
        return "identity"
    if doc_id.startswith("design-system/"):
        return "design-system"
    if rel_file.startswith("components/"):
        return "components"
    if rel_file.startswith("notebooks/"):
        return "notebooks"
    return "root"


def build_canonical_route_map(
    *,
    root: Path,
    locales_cfg: dict[str, Any],
    base_myst: dict[str, Any],
    outer_base_url: str = "",
    output_html_dir: Path | None = None,
    file_slug_map: dict[str, str] | None = None,
) -> dict[str, dict[str, Any]]:
    """Build the canonical route map keyed by stable document ID."""
    default_locale = str(locales_cfg.get("default_locale", "en"))
    enabled_locales = get_enabled_locales(locales_cfg)
    toc_entries = base_myst.get("project", {}).get("toc", [])
    toc_files = discover_toc_files(toc_entries)
    toc_meta = _collect_toc_metadata(toc_entries)

    route_map: dict[str, dict[str, Any]] = {}
    for rel_file in toc_files:
        doc_id = doc_id_for_file(rel_file, root, output_html_dir=output_html_dir)
        if not doc_id:
            doc_id = "root"
        slug = (
            file_slug_map.get(rel_file)
            if (file_slug_map and rel_file in file_slug_map)
            else ("" if doc_id == "root" else doc_id)
        )
        parent_id = _infer_parent_id(doc_id, rel_file)

        # Canonical per-locale titles: prefer TOC title override when localized, else document H1/frontmatter.
        en_toc_title = toc_meta.get(rel_file, {}).get("toc_title", "")
        titles: dict[str, str] = {}
        urls: dict[str, str] = {}

        for code, info in enabled_locales.items():
            prefix = str(info.get("prefix", ""))
            urls[code] = route_url_for_page(prefix, slug, base_url=outer_base_url)

            toc_titles_map = dict(enabled_locales[default_locale].get("site", {}).get("toc_titles") or {})
            toc_titles_map.update(info.get("site", {}).get("toc_titles") or {})

            source_dir = str(info.get("source_dir", f"i18n/{code}")).strip("/")
            en_doc = root / rel_file
            loc_doc = en_doc if code == default_locale else (root / source_dir / rel_file)
            fallback = doc_id.split("/")[-1].replace("-", " ").title() if doc_id != "root" else "SoftCloud Hub"
            doc_title = _extract_doc_title(loc_doc if loc_doc.is_file() else en_doc, fallback)

            if doc_id in ("experiment", "projects", "projects/registries"):
                # Canonical UX-04 titles must agree across H1, nav, breadcrumb, and search.
                if en_toc_title and code != default_locale and toc_titles_map.get(en_toc_title):
                    titles[code] = str(toc_titles_map[en_toc_title]).strip()
                elif doc_id == "projects/registries" and en_toc_title:
                    titles[code] = str(toc_titles_map.get(en_toc_title) or en_toc_title).strip()
                else:
                    titles[code] = doc_title
            elif en_toc_title:
                titles[code] = str(toc_titles_map.get(en_toc_title) or en_toc_title).strip()
            else:
                titles[code] = doc_title

        raw_slug = page_slug_from_rel_path(rel_file)
        route_aliases: list[str] = []
        if raw_slug and raw_slug != slug:
            route_aliases.append(raw_slug)
        flat_name = Path(raw_slug).name if raw_slug else ""
        flat_slug = "index-1" if flat_name.lower() in ("index", "readme") else flat_name
        if flat_slug and flat_slug != slug and flat_slug not in route_aliases:
            route_aliases.append(flat_slug)
        for extra in LEGACY_ROUTE_ALIASES_BY_ID.get(doc_id, []):
            if extra != slug and extra not in route_aliases:
                route_aliases.append(extra)

        search_aliases = list(dict.fromkeys(LEGACY_SEARCH_ALIASES_BY_ID.get(doc_id, [])))

        record: dict[str, Any] = {
            "id": doc_id,
            "file": rel_file,
            "parent": parent_id,
            "titles": titles,
            "urls": urls,
            "route_aliases": route_aliases,
            "search_aliases": search_aliases,
        }
        if doc_id in CANONICAL_FILENAME_BY_ID:
            record["filename"] = CANONICAL_FILENAME_BY_ID[doc_id]
        if doc_id in route_map:
            # Preserve collision so validate_route_map reports it cleanly instead of silently overwriting.
            collision_key = f"{doc_id}__duplicate__{rel_file}"
            route_map[collision_key] = record
        else:
            route_map[doc_id] = record

    return route_map


def _detect_double_prefix(url_path: str, locale_codes: set[str], base_url: str) -> str | None:
    clean_base = base_url.rstrip("/")
    path = urlsplit(url_path).path
    if clean_base:
        double_base = f"{clean_base}{clean_base}"
        if path == double_base or path.startswith(f"{double_base}/"):
            return f"double base prefix ({clean_base}) in {url_path!r}"
        if path == clean_base or path.startswith(f"{clean_base}/"):
            path = path[len(clean_base) :]
    segs = [s for s in path.strip("/").split("/") if s]
    if len(segs) >= 2 and segs[0] in locale_codes and segs[1] in locale_codes:
        return f"double locale prefix (/{segs[0]}/{segs[1]}/) in {url_path!r}"
    return None


def _resolve_html_for_route(
    output_html_dir: Path,
    url_path: str,
    base_url: str,
    locale_dir: Path | None = None,
) -> Path | None:
    clean_base = base_url.rstrip("/")
    path = unquote(urlsplit(url_path).path)
    if clean_base and (path == clean_base or path.startswith(f"{clean_base}/")):
        path = path[len(clean_base) :]
    clean = path.strip("/")
    bases = [locale_dir, output_html_dir] if (locale_dir and locale_dir != output_html_dir) else [output_html_dir]
    for b in bases:
        if not clean:
            cand = b / "index.html"
            if cand.is_file():
                return cand
        else:
            for cand in (b / clean / "index.html", b / f"{clean}.html"):
                if cand.is_file():
                    return cand
    return None


def validate_route_map(
    route_map: dict[str, dict[str, Any]],
    *,
    locale_codes: tuple[str, ...] | set[str] = ("en", "pl", "de", "es", "fr"),
    base_url: str = "",
    output_html_dir: Path | None = None,
    raise_on_error: bool = True,
) -> list[str]:
    """Validate route map invariants.

    Rejects:
    1. Duplicate document IDs or duplicate canonical URLs per locale
    2. Parent cycles
    3. Broken / missing parent IDs
    4. Stale `#fragment` targets in compiled HTML (when `output_html_dir` is provided)
    5. Double locale or double `BASE_URL` prefixes
    """
    errors: list[str] = []
    seen_ids: set[str] = set()
    id_to_entry: dict[str, dict[str, Any]] = {}
    locale_set = {c for c in locale_codes if c != "en"}
    seen_urls: dict[str, dict[str, str]] = {c: {} for c in locale_codes}

    # 1. Duplicate IDs & duplicate canonical URLs + double prefixes
    for map_key, entry in route_map.items():
        if not isinstance(entry, dict):
            errors.append(f"Invalid route map entry for key {map_key!r}")
            continue
        doc_id = str(entry.get("id") or "").strip()
        if not doc_id:
            errors.append(f"Route map entry {map_key!r} is missing required 'id'")
            continue
        if doc_id in seen_ids:
            errors.append(f"Duplicate route map ID: {doc_id!r} (entry {map_key!r})")
        else:
            seen_ids.add(doc_id)
            id_to_entry[doc_id] = entry

        urls = entry.get("urls") or {}
        if isinstance(urls, dict):
            for loc, raw_url in urls.items():
                if not isinstance(raw_url, str) or not raw_url:
                    continue
                dp_err = _detect_double_prefix(raw_url, locale_set, base_url)
                if dp_err:
                    errors.append(f"[{doc_id}:{loc}] {dp_err}")
                norm_url = urlsplit(raw_url).path.rstrip("/") or "/"
                loc_map = seen_urls.setdefault(loc, {})
                if norm_url in loc_map and loc_map[norm_url] != doc_id:
                    errors.append(
                        f"Duplicate canonical URL {norm_url!r} for locale '{loc}': "
                        f"{loc_map[norm_url]!r} and {doc_id!r}"
                    )
                else:
                    loc_map[norm_url] = doc_id

    # 2 & 3. Broken parents and cycles
    for doc_id, entry in id_to_entry.items():
        parent_id = entry.get("parent")
        if parent_id is None:
            continue
        if not isinstance(parent_id, str) or parent_id not in id_to_entry:
            errors.append(f"Broken parent reference for {doc_id!r}: {parent_id!r} not in route map")
            continue
        visited: list[str] = [doc_id]
        cursor: str | None = parent_id
        while cursor is not None:
            if cursor in visited:
                cycle = " -> ".join(visited[visited.index(cursor) :] + [cursor])
                errors.append(f"Parent cycle detected: {cycle}")
                break
            visited.append(cursor)
            next_entry = id_to_entry.get(cursor)
            if next_entry is None:
                errors.append(f"Broken ancestor reference from {doc_id!r}: {cursor!r}")
                break
            next_parent = next_entry.get("parent")
            if next_parent is None:
                break
            if not isinstance(next_parent, str):
                errors.append(f"Invalid parent type for {cursor!r}: {next_parent!r}")
                break
            cursor = next_parent

    # 4. Stale #fragment validation against compiled HTML
    if output_html_dir is not None and output_html_dir.is_dir():
        ids_cache: dict[Path, set[str]] = {}

        def html_ids(path: Path) -> set[str]:
            cached = ids_cache.get(path)
            if cached is not None:
                return cached
            soup = BeautifulSoup(path.read_text(encoding="utf-8", errors="ignore"), "html.parser")
            found = {str(el.get("id")) for el in soup.find_all(id=True) if el.get("id")}
            ids_cache[path] = found
            return found

        for doc_id, entry in id_to_entry.items():
            urls = entry.get("urls") or {}
            if not isinstance(urls, dict):
                continue
            for loc, raw_url in urls.items():
                if not isinstance(raw_url, str):
                    continue
                parsed = urlsplit(raw_url)
                if not parsed.fragment:
                    continue
                loc_dir = output_html_dir if loc == "en" else (output_html_dir / loc)
                target_html = _resolve_html_for_route(output_html_dir, parsed.path, base_url, locale_dir=loc_dir)
                if target_html is None:
                    errors.append(f"Missing HTML target for fragment URL {raw_url!r} ({doc_id}:{loc})")
                elif parsed.fragment not in html_ids(target_html):
                    errors.append(
                        f"Stale fragment #{parsed.fragment} on {raw_url!r} "
                        f"({doc_id}:{loc}) — ID absent in {target_html}"
                    )

    if errors and raise_on_error:
        raise RouteMapValidationError(errors)
    return errors
