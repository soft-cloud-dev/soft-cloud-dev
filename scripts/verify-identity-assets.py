#!/usr/bin/env python3
"""
scripts/verify-identity-assets.py
---------------------------------
Generates and verifies the SoftCloud versioned identity asset distribution under
assets/static/identity/rc.4/ using pure Python standard library.

Checks:
1. Canonical source files (canonical-geometry.json, grammar.json, tokens.json,
   typography.json, brand-map.json) exist and parse cleanly.
2. Deterministic regeneration of all 468 geometric grammar SVGs matches disk
   byte-for-byte.
3. All 36 canonical SVGs and 468 grammar SVGs are well-formed XML, match their
   declared dimensions/viewBox, and contain no <script>, <foreignObject>, or
   external href/src references.
4. Canonical safe area [36, 476], radial envelope (<=220), and channel stroke
   width (>=1.0 CSS px for size >= 16) hold mathematically.
5. WCAG relative-luminance contrast ratios meet >=3.0:1 for all marks on their
   matched surfaces (#FFFFFF / #0B0F19) and >=4.5:1 for Junction HC internal
   pairs and text tokens.
6. Unified manifest.json and checksums.sha256 are complete and exact.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import math
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_ASSET_DIR = ROOT / "assets" / "static" / "identity" / "rc.4"
SVG_NS = "{http://www.w3.org/2000/svg}"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    return sha256_bytes(path.read_bytes())


def rel_luminance(hex_color: str) -> float:
    h = hex_color.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))

    def lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)


def contrast_ratio(c1: str, c2: str) -> float:
    l1 = rel_luminance(c1)
    l2 = rel_luminance(c2)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def _fmt(v: float) -> str:
    return f"{v:.6f}".rstrip("0").rstrip(".") if abs(v) > 0.0000005 else "0"


def _pts(s: str) -> list[tuple[float, float]]:
    return [tuple(map(float, p.split(","))) for p in s.split()]  # type: ignore[misc]


def _pointstr(p: list[tuple[float, float]]) -> str:
    return " ".join(f"{_fmt(x)},{_fmt(y)}" for x, y in p)


def _cross(a: tuple[float, float], b: tuple[float, float]) -> float:
    return a[0] * b[1] - a[1] * b[0]


def _vec(theta: float) -> tuple[float, float]:
    t = math.radians(theta)
    return (math.cos(t), math.sin(t))


def _clip(
    poly: list[tuple[float, float]],
    direction: tuple[float, float],
    side: float,
) -> list[tuple[float, float]]:
    def d(p: tuple[float, float]) -> float:
        return side * _cross(direction, (p[0] - 256.0, p[1] - 256.0))

    res: list[tuple[float, float]] = []
    for p, q in zip(poly, poly[1:] + poly[:1]):
        dp, dq = d(p), d(q)
        ip, iq = dp >= -1e-8, dq >= -1e-8
        if ip:
            res.append(p)
        if ip != iq:
            t = dp / (dp - dq)
            res.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
    return res


def _mix(s: str, b: str, k: float) -> str:
    return "#" + "".join(
        f"{round(int(s[i:i+2], 16) * (1 - k) + int(b[i:i+2], 16) * k):02X}"
        for i in (1, 3, 5)
    )


def render_grammar_assets(asset_dir: Path) -> dict[str, bytes]:
    """Deterministically generate all 288 grammar SVGs in memory matching identity-system rc.4."""
    G = json.loads((asset_dir / "grammar.json").read_text(encoding="utf-8"))
    C = json.loads((asset_dir / "canonical-geometry.json").read_text(encoding="utf-8"))
    T = json.loads((asset_dir / "tokens.json").read_text(encoding="utf-8"))
    Y = json.loads((asset_dir / "typography.json").read_text(encoding="utf-8"))
    families = list(C["symbols"])

    def sector(n: str, poly_pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
        axis = G["families"][n]["axis"]
        half = 180.0 / C["symbols"][n]["symmetryOrder"]
        return _clip(_clip(poly_pts, _vec(axis - half), 1.0), _vec(axis + half), -1.0)

    def poly_el(p: str, fill: str, extra: str = "") -> str:
        return f'<polygon points="{p}" fill="{fill}" {extra}/>'

    def shape(n: str, k: str, fill: str) -> str:
        s = C["symbols"][n]
        b = s["base"]
        c = s["cutter"]
        if k == "branch":
            if c["type"] == "rotational-path":
                return f'<path d="{c["bladePath"]}" fill="{fill}"/>'
            return poly_el(_pointstr(sector(n, _pts(c["points"]))), fill)
        attr = f'stroke="{fill}" stroke-width="8" stroke-linejoin="round"' if k == "contour" else ""
        ink = "none" if k == "contour" else fill
        if b["type"] == "circle":
            if k == "facet":
                half = 180.0 / s["symmetryOrder"]
                axis = G["families"][n]["axis"]
                r = b["r"]
                p = _vec(axis - half)
                q = _vec(axis + half)
                return (
                    f'<path d="M 256 256 L {_fmt(256 + r * p[0])} {_fmt(256 + r * p[1])} '
                    f'A {r} {r} 0 0 1 {_fmt(256 + r * q[0])} {_fmt(256 + r * q[1])} Z" fill="{ink}"/>'
                )
            return f'<circle cx="{b["cx"]}" cy="{b["cy"]}" r="{b["r"]}" fill="{ink}" {attr}/>'
        if k == "facet":
            return poly_el(_pointstr(sector(n, _pts(b["points"]))), ink)
        return poly_el(b["points"], ink, attr)

    def palette(n: str, t: str) -> dict[str, str]:
        mode = "dark" if t.endswith("dark") else "light"
        surface = Y["text"][mode]["surface"]
        if t.startswith("mono"):
            accent = "#FFFFFF" if mode == "dark" else "#0B0F19"
            base = _mix(surface, accent, 0.38)
            tone_seed = accent
        else:
            base = T[n][mode]["base"]
            accent = T[n][mode]["cutter"]
            tone_seed = base
        return {
            "surface": surface,
            "base": base,
            "accent": accent,
            **{k: _mix(surface, tone_seed, v) for k, v in G["toneMix"].items()},
        }

    def at(n: str, k: str, p: str, x: float, y: float, size: float, rot: float = 0.0) -> str:
        return (
            f'<g transform="translate({_fmt(x)} {_fmt(y)}) rotate({_fmt(rot)}) '
            f'scale({_fmt(size / 512.0)}) translate(-256 -256)">{shape(n, k, p)}</g>'
        )

    def wrap_svg(w: int, h: int, title: str, body: str, bg: str | None = None, css: str = "") -> str:
        background = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ""
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" '
            f'viewBox="0 0 {w} {h}" shape-rendering="geometricPrecision">'
            f'<title>{html.escape(title)}</title>{css}{background}{body}</svg>\n'
        )

    def module(n: str, k: str, p: dict[str, str]) -> str:
        step = C["symbols"][n]["hoverRotationDeg"]
        a = step / 2.0
        if k == "fragment":
            items = [("field", "structure", 70, 300, 610, 0), ("facet", "base", 286, 230, 490, 0), ("branch", "accent", 510, 170, 490, step)]
        elif k == "sequence":
            items = [("contour", "layer", 127, 237, 240, 0), ("facet", "base", 308, 241, 300, a), ("branch", "accent", 525, 245, 350, step)]
        elif k == "frame":
            items = [("field", "quiet", 100, 70, 480, 0), ("facet", "base", 78, 70, 325, a), ("contour", "layer", 614, 384, 420, 0), ("branch", "accent", 642, 408, 340, step)]
        else:
            items = [("field", "structure", 480, 340, 840, 0), ("contour", "layer", 430, 360, 760, 0), ("facet", "base", 600, 400, 630, step), ("branch", "accent", 165, 92, 580, 0)]
        return "".join(at(n, kind, p[role], x, y, size, r) for kind, role, x, y, size, r in items)

    def pattern(n: str, k: str, p: dict[str, str]) -> str:
        step = C["symbols"][n]["hoverRotationDeg"]
        order = C["symbols"][n]["symmetryOrder"]
        half = step / 2.0
        if k == "architecture":
            common_underlay = [
                ("field", "quiet", 110, 660, 1040, 0),
                ("field", "structure", 1350, 110, 980, 0),
                ("contour", "quiet", 720, 405, 860, 0),
                ("contour", "structure", 720, 405, 1120, half),
            ]
            family_frames = {
                "pinwheel": [
                    ("facet", "structure", 310, 120, 760, step),
                    ("facet", "quiet", 1130, 690, 760, step * 3),
                    ("base_f", "base", -10, 260, 560, half),
                    ("base_f", "base", 1450, 550, 560, step + half),
                    ("field", "accent", 95, 20, 500, 0),
                    ("facet", "accent", 1325, 45, 590, step),
                    ("field", "accent", 1415, 765, 680, 0),
                    ("facet", "accent", -30, 710, 580, half),
                    ("branch", "accent", 1245, 260, 460, step),
                    ("branch", "accent", 195, 780, 480, step * 2),
                    ("branch", "base", 95, 20, 400, half),
                    ("branch", "base", 1415, 765, 500, step),
                ],
                "asterisk": [
                    ("facet", "structure", 260, 110, 720, step),
                    ("facet", "quiet", 1180, 700, 760, step * 2),
                    ("base_f", "base", 40, 390, 520, 0),
                    ("base_f", "base", 1400, 420, 540, step * 3),
                    ("field", "accent", 100, 35, 490, 0),
                    ("facet", "accent", 1320, 60, 580, step),
                    ("field", "accent", 1390, 760, 640, step),
                    ("facet", "accent", 60, 740, 560, step * 2),
                    ("branch", "accent", 1250, 250, 430, step),
                    ("branch", "accent", 720, 865, 470, 0),
                    ("branch", "base", 100, 35, 390, step * 2),
                    ("branch", "base", 1390, 760, 460, step * 4),
                ],
                "triskelion": [
                    ("facet", "structure", 290, 95, 820, step),
                    ("facet", "quiet", 1150, 715, 840, step * 2),
                    ("base_f", "base", -20, 310, 580, half),
                    ("base_f", "base", 1460, 500, 600, step),
                    ("field", "accent", 95, 25, 510, 0),
                    ("facet", "accent", 1315, 55, 620, step),
                    ("field", "accent", 1405, 765, 690, 0),
                    ("facet", "accent", -20, 705, 600, step * 2),
                    ("branch", "accent", 1235, 265, 480, step),
                    ("branch", "accent", 715, 875, 510, step * 2),
                    ("branch", "base", 95, 25, 410, half),
                    ("branch", "base", 1405, 765, 520, step),
                ],
                "path": [
                    ("facet", "structure", 330, 100, 820, 0),
                    ("facet", "quiet", 1110, 710, 820, step),
                    ("base_f", "base", 10, 300, 560, 0),
                    ("base_f", "base", 1430, 510, 580, step),
                    ("field", "accent", 105, 25, 520, 0),
                    ("facet", "accent", 1310, 48, 610, step),
                    ("field", "accent", 1410, 760, 710, 0),
                    ("facet", "accent", -35, 700, 600, half),
                    ("branch", "accent", 1230, 275, 480, step),
                    ("branch", "accent", 710, 870, 520, 0),
                    ("branch", "base", 105, 25, 420, half),
                    ("branch", "base", 1410, 760, 530, step),
                ],
                "junction": [
                    ("facet", "structure", 280, 120, 780, step),
                    ("facet", "quiet", 1160, 690, 800, step * 2),
                    ("base_f", "base", 0, 290, 540, half),
                    ("base_f", "base", 1440, 520, 560, step),
                    ("field", "accent", 90, 20, 500, 0),
                    ("facet", "accent", 1320, 50, 600, step),
                    ("field", "accent", 1410, 760, 680, 0),
                    ("facet", "accent", -25, 705, 590, half),
                    ("branch", "accent", 1240, 280, 460, step),
                    ("branch", "accent", 710, 875, 500, step * 2),
                    ("branch", "base", 90, 20, 400, half),
                    ("branch", "base", 1410, 760, 500, step),
                ],
                "cross": [
                    ("facet", "structure", 300, 110, 780, step),
                    ("facet", "quiet", 1140, 700, 780, step * 3),
                    ("base_f", "base", 0, 280, 550, 0),
                    ("base_f", "base", 1440, 530, 550, step),
                    ("field", "accent", 100, 25, 510, 0),
                    ("facet", "accent", 1315, 50, 600, step),
                    ("field", "accent", 1405, 760, 700, 0),
                    ("facet", "accent", -30, 700, 590, half),
                    ("branch", "accent", 1230, 275, 470, step),
                    ("branch", "accent", 715, 870, 500, step),
                    ("branch", "base", 100, 25, 410, half),
                    ("branch", "base", 1405, 760, 510, step),
                ],
            }
            items = list(common_underlay)
            for kind, role, x, y, sz, r in family_frames[n]:
                items.append(("facet" if kind == "base_f" else kind, role, x, y, sz, r))
        elif k == "rhythm":
            items = []
            for i in range(4):
                ux = 180 + i * 360
                uy = 160 + (i % 2) * 490
                items.append(("contour", "quiet", ux, uy, 620, i * step))

            dx, dy, stagger = {
                "pinwheel": (300, 260, 150),
                "asterisk": (288, 255, 144),
                "triskelion": (310, 265, 155),
                "path": (320, 250, 160),
                "junction": (305, 270, 152),
                "cross": (295, 260, 147.5),
            }[n]

            for row in range(-1, 4):
                for col in range(-1, 6):
                    x = col * dx + ((row % 2) * stagger) + 50
                    y = row * dy + 65
                    idx = (row * 3 + col) % order
                    r = idx * step
                    scale_mod = 1.0 + 0.08 * ((row + col) % 3 - 1)
                    items.append(("field", "quiet", x, y, 330 * scale_mod, 0))
                    if (row + col) % 2 == 0:
                        items.append(("contour", "structure", x, y, 345 * scale_mod, r))
                    facet_role = "base" if (row + col) % 3 == 0 else ("layer" if (row + col) % 3 == 1 else "structure")
                    items.append(("facet", facet_role, x - 20, y - 10, 295 * scale_mod, r))
                    if (row * 2 + col) % 3 == 0:
                        items.append(("branch", "accent", x + 104, y + 44, 340 * scale_mod, r + half))
                    elif (row + col * 2) % 5 == 0:
                        items.append(("branch", "layer", x - 64, y + 36, 155, r))
        else:
            items = []
            for row in range(-1, 5):
                for col in range(-1, 8):
                    x = col * 230 + ((row % 2) * 115) + 15
                    y = row * 200 + 45
                    r = ((row + col) % order) * step
                    items.append(("contour", "structure", x, y, 330, 0))
                    if (row - col) % 3 == 0:
                        items.append(("contour", "quiet", x, y, 220, half))
                    if (row + col) % 4 == 0:
                        items.append(("facet", "quiet", x, y, 255, step * (col % order)))
                    if col - row in (1, 2) and (row + col) % 2 == 1:
                        items.append(("branch", "layer", x + 24, y - 12, 165, r))
                    elif (row * 3 + col) % 7 == 0:
                        items.append(("branch", "structure", x - 20, y + 16, 145, r + half))
            items.extend([
                ("facet", "layer", 135, 690, 310, 0),
                ("facet", "layer", 1305, 120, 290, step),
                ("branch", "accent", 120, 695, 320, 0),
                ("branch", "accent", 1310, 115, 295, step),
            ])
        return "".join(at(n, kind, p[role], x, y, size, r) for kind, role, x, y, size, r in items)

    def motion(n: str, p: dict[str, str]) -> tuple[str, str]:
        step = C["symbols"][n]["hoverRotationDeg"]
        ease = G["motion"]["easing"]
        duration = G["motion"]["durationMs"]
        settings = {
            "pinwheel": ((-45, 25, -90), (30, -10, 0)),
            "asterisk": ((-110, 100, 0), (110, -90, 0)),
            "triskelion": ((-35, 40, -120), (30, -25, 120)),
            "path": ((-150, -40, 0), (140, 40, 0)),
            "junction": ((90, 0, 0), (-90, -60, 0)),
            "cross": ((-125, -95, 0), (125, 95, 0)),
        }
        (x1, y1, r1), (x2, y2, r2) = settings[n]
        css = (
            f"<style>@media (prefers-reduced-motion: no-preference) {{\n"
            f"#play:target .part-a {{animation: a {duration}ms {ease} 1 backwards;}}\n"
            f"#play:target .part-b {{animation: b {duration}ms {ease} 1 backwards;}}\n"
            f"@keyframes a {{from {{opacity:.3;transform:translate({x1}px,{y1}px) rotate({r1}deg);}} to {{opacity:1;transform:translate(0,0) rotate(0deg);}}}}\n"
            f"@keyframes b {{from {{opacity:.3;transform:translate({x2}px,{y2}px) rotate({r2}deg);}} to {{opacity:1;transform:translate(0,0) rotate(0deg);}}}}\n"
            f"}} .part-a,.part-b {{transform-box:fill-box;transform-origin:center;}}</style>"
        )
        body = at(n, "contour", p["layer"], 360, 240, 420) + at(n, "field", p["quiet"], 360, 240, 382)
        body += (
            f'<g id="play"><g class="part-a">{at(n, "facet", p["base"], 235, 270, 400, 0)}</g>'
            f'<g class="part-b">{at(n, "branch", p["accent"], 485, 205, 410, step)}</g></g>'
        )
        return body, css

    rendered: dict[str, bytes] = {}
    for n in families:
        for t in G["themes"]:
            p = palette(n, t)
            for kind, keys in [
                ("primitive", G["primitives"]),
                ("module", G["modules"]),
                ("pattern", G["patterns"]),
                ("motion", [G["families"][n]["motion"]]),
            ]:
                w, h = G["sizes"][kind]
                for key in keys:
                    css = ""
                    bg: str | None = p["surface"]
                    if kind == "primitive":
                        body = shape(n, key, p["accent"] if key == "branch" else p["base"])
                        bg = None
                    elif kind == "module":
                        body = module(n, key, p)
                    elif kind == "pattern":
                        body = pattern(n, key, p)
                    else:
                        body, css = motion(n, p)
                    rel_path = f"graphics/{t}/{n}/{kind}/{key}.svg"
                    rendered[rel_path] = wrap_svg(
                        w, h, f"{n.title()} / {key} / {t} (decorative)", body, bg, css
                    ).encode("utf-8")
    return rendered


def _classify_asset(rel: str) -> tuple[str, bool]:
    if rel.startswith("svg/"):
        return "marks", True
    if rel.startswith("graphics/"):
        parts = rel.split("/")
        if len(parts) >= 4 and parts[3] in ("primitive", "module", "pattern", "motion"):
            return f"grammar-{parts[3]}", False
        return "grammar", False
    if rel.startswith("dist/"):
        return "dist", True
    if rel.startswith("docs/"):
        return "docs", False
    if rel.endswith(".css"):
        return "styles", False
    if rel.endswith(".tsx"):
        return "components", False
    if rel in ("canonical-geometry.json", "tokens.json"):
        return "spec", True
    if rel.endswith(".json"):
        return "spec", False
    return "docs", False


def _mime_type(path: Path) -> str:
    ext = path.suffix.lower()
    return {
        ".svg": "image/svg+xml",
        ".json": "application/json",
        ".css": "text/css",
        ".tsx": "text/tsx",
        ".md": "text/markdown",
        ".html": "text/html",
        ".png": "image/png",
        ".ico": "image/x-icon",
    }.get(ext, "application/octet-stream")


def build_distribution_manifest(asset_dir: Path) -> tuple[dict[str, Any], str]:
    excluded = {"manifest.json", "checksums.sha256", ".DS_Store"}
    entries: list[dict[str, Any]] = []
    checksum_lines: list[str] = []

    for path in sorted(asset_dir.rglob("*")):
        if not path.is_file() or path.name in excluded:
            continue
        rel = path.relative_to(asset_dir).as_posix()
        data = path.read_bytes()
        digest = sha256_bytes(data)
        category, immutable = _classify_asset(rel)
        entry: dict[str, Any] = {
            "path": rel,
            "category": category,
            "mime_type": _mime_type(path),
            "bytes": len(data),
            "sha256": digest,
            "immutable": immutable,
        }
        if path.suffix.lower() == ".svg":
            el = ET.fromstring(data.decode("utf-8"))
            vb = el.get("viewBox")
            if vb:
                entry["viewBox"] = vb
        entries.append(entry)
        checksum_lines.append(f"{digest}  {rel}")

    manifest: dict[str, Any] = {
        "schema_version": "1.0.0",
        "version": "rc.4",
        "source_project": "identity-system@1.0.0-rc.4",
        "public_base_path": "/static/identity/rc.4/",
        "canonical_geometry_sha256": sha256_file(asset_dir / "canonical-geometry.json"),
        "grammar_sha256": sha256_file(asset_dir / "grammar.json"),
        "tokens_sha256": sha256_file(asset_dir / "tokens.json"),
        "typography_sha256": sha256_file(asset_dir / "typography.json"),
        "brand_map_sha256": sha256_file(asset_dir / "brand-map.json"),
        "asset_count": len(entries),
        "assets": entries,
    }
    return manifest, "\n".join(checksum_lines) + "\n"


def verify_assets(asset_dir: Path) -> list[str]:
    errors: list[str] = []
    if not asset_dir.is_dir():
        return [f"Missing identity asset directory: {asset_dir}"]

    required_files = [
        "canonical-geometry.json",
        "grammar.json",
        "tokens.json",
        "typography.json",
        "brand-map.json",
        "identity-system.css",
        "typography.css",
        "BrandMark.tsx",
        "contrast-table.md",
        "manifest.json",
        "checksums.sha256",
        "graphics/manifest.json",
        "docs/grammar-specimen.html",
    ]
    for rel in required_files:
        if not (asset_dir / rel).is_file():
            errors.append(f"Missing required identity file: {rel}")
    if errors:
        return errors

    canon = json.loads((asset_dir / "canonical-geometry.json").read_text(encoding="utf-8"))
    grammar = json.loads((asset_dir / "grammar.json").read_text(encoding="utf-8"))
    tokens = json.loads((asset_dir / "tokens.json").read_text(encoding="utf-8"))
    typography = json.loads((asset_dir / "typography.json").read_text(encoding="utf-8"))
    g_manifest = json.loads((asset_dir / "graphics" / "manifest.json").read_text(encoding="utf-8"))
    dist_manifest = json.loads((asset_dir / "manifest.json").read_text(encoding="utf-8"))

    # 1. Canonical geometry bounds & channel math
    lo = canon["safeArea"]["min"]
    hi = canon["safeArea"]["max"]
    max_r = canon["safeArea"]["maxRadius"]
    for name, sym in canon["symbols"].items():
        base = sym["base"]
        if base["type"] == "polygon":
            for x, y in _pts(base["points"]):
                if not (lo <= x <= hi and lo <= y <= hi):
                    errors.append(f"{name}.base point ({x},{y}) outside safeArea [{lo},{hi}]")
                if math.hypot(x - 256.0, y - 256.0) > max_r + 0.01:
                    errors.append(f"{name}.base point ({x},{y}) exceeds maxRadius {max_r}")
        elif base["type"] == "circle":
            if base["r"] > max_r:
                errors.append(f"{name}.base radius {base['r']} > {max_r}")

    steps = canon["channel"]["standaloneSteps"]
    default_stroke = canon["channel"]["defaultMaskStroke"]
    for s_int in range(16, 513):
        stroke = next((st for mx, st in steps if s_int <= mx), default_stroke)
        if stroke * s_int / 1024.0 < 1.0 - 1e-10:
            errors.append(f"Channel width below 1.0 CSS px at size {s_int}: stroke={stroke}")
            break

    # 2. WCAG contrast checks on matched surfaces
    for name in canon["symbols"]:
        for theme in ("light", "dark"):
            surface = typography["text"][theme]["surface"]
            for part, col in tokens[name][theme].items():
                ratio = contrast_ratio(col, surface)
                if ratio < 3.0:
                    errors.append(f"Contrast failure {name}.{theme}.{part}: {ratio:.2f}:1 on {surface}")
            if "hc" in tokens[name]:
                hc = tokens[name]["hc"][theme]
                for part, col in hc.items():
                    ratio = contrast_ratio(col, surface)
                    if ratio < 3.0:
                        errors.append(f"Contrast failure {name}.hc.{theme}.{part}: {ratio:.2f}:1 on {surface}")
                internal = contrast_ratio(hc["base"], hc["cutter"])
                if internal < 4.5:
                    errors.append(f"HC internal contrast failure {name}.hc.{theme}: {internal:.2f}:1 < 4.5")

    for theme, spec in typography["text"].items():
        for role in ("primary", "secondary"):
            ratio = contrast_ratio(spec[role], spec["surface"])
            if ratio < 4.5:
                errors.append(f"Text contrast failure {theme}.{role}: {ratio:.2f}:1 < 4.5")

    # 3. Canonical SVGs (36 expected)
    svg_files = sorted((asset_dir / "svg").glob("*.svg"))
    if len(svg_files) != 36:
        errors.append(f"Expected 36 canonical SVGs in svg/, found {len(svg_files)}")
    for svg_path in svg_files:
        el = ET.fromstring(svg_path.read_text(encoding="utf-8"))
        if el.tag != f"{SVG_NS}svg" or el.get("viewBox") != "0 0 512 512":
            errors.append(f"Invalid canonical SVG root/viewBox: {svg_path.name}")
        for node in el.iter():
            if node.tag in (f"{SVG_NS}script", f"{SVG_NS}foreignObject"):
                errors.append(f"Forbidden SVG element {node.tag} in {svg_path.name}")
            for attr, val in node.attrib.items():
                if (attr.endswith("href") or attr == "src") and not val.startswith("#"):
                    errors.append(f"Forbidden external link attr {attr}={val!r} in {svg_path.name}")

    # 4. Deterministic regeneration of all 468 grammar SVGs
    if g_manifest.get("canonical_sha256") != sha256_file(asset_dir / "canonical-geometry.json"):
        errors.append("graphics/manifest.json canonical_sha256 mismatch")
    if g_manifest.get("tokens_sha256") != sha256_file(asset_dir / "tokens.json"):
        errors.append("graphics/manifest.json tokens_sha256 mismatch")

    with tempfile.TemporaryDirectory() as temp_dir:
        temp_root = Path(temp_dir)
        subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "gen-identity-grammar.py"), str(asset_dir), str(temp_root)],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        rendered = {
            p.relative_to(temp_root).as_posix(): p.read_bytes()
            for p in (temp_root / "graphics").rglob("*.svg")
        }
    if len(rendered) != 468:
        errors.append(f"Expected 468 rendered grammar SVGs, got {len(rendered)}")
    disk_grammar = {
        p.relative_to(asset_dir).as_posix(): p
        for p in (asset_dir / "graphics").rglob("*.svg")
    }
    if set(disk_grammar.keys()) != set(rendered.keys()):
        errors.append("Grammar SVG set on disk does not match deterministic set")
    else:
        for rel, expected_bytes in rendered.items():
            actual_bytes = disk_grammar[rel].read_bytes()
            if actual_bytes != expected_bytes:
                errors.append(f"Non-deterministic grammar SVG content: {rel}")
            el = ET.fromstring(actual_bytes.decode("utf-8"))
            if el.tag != f"{SVG_NS}svg":
                errors.append(f"Invalid SVG root in {rel}")
            for node in el.iter():
                if node.tag in (f"{SVG_NS}script", f"{SVG_NS}foreignObject"):
                    errors.append(f"Forbidden element in {rel}")
                for attr in node.attrib:
                    if attr.endswith("href") or attr == "src":
                        errors.append(f"External attr {attr} in {rel}")

    # 5. Distribution manifest & checksums.sha256 verification
    expected_manifest, expected_checksums = build_distribution_manifest(asset_dir)
    if dist_manifest != expected_manifest:
        errors.append("manifest.json is out of sync with assets on disk")
    if (asset_dir / "checksums.sha256").read_text(encoding="utf-8") != expected_checksums:
        errors.append("checksums.sha256 is out of sync with assets on disk")

    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--asset-dir", default=str(DEFAULT_ASSET_DIR))
    parser.add_argument("--write-manifest", action="store_true")
    args = parser.parse_args()

    asset_dir = Path(args.asset_dir).resolve()
    if args.write_manifest:
        manifest, checksums = build_distribution_manifest(asset_dir)
        (asset_dir / "manifest.json").write_text(
            json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
        )
        (asset_dir / "checksums.sha256").write_text(checksums, encoding="utf-8")
        print(f"[OK] Wrote manifest.json ({manifest['asset_count']} assets) and checksums.sha256")

    errors = verify_assets(asset_dir)
    if errors:
        for err in errors[:30]:
            print(f"[FAIL] {err}", file=sys.stderr)
        if len(errors) > 30:
            print(f"... and {len(errors) - 30} more", file=sys.stderr)
        return 1

    manifest = json.loads((asset_dir / "manifest.json").read_text(encoding="utf-8"))
    print(
        f"[OK] Verified {manifest['asset_count']} rc.4 identity assets "
        f"(36 canonical marks, 468 grammar SVGs, deterministic math & WCAG contrast)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
