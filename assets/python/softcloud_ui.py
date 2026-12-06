"""assets/python/softcloud_ui.py
Python API for Jupyter Notebooks producing Web Awesome SSR placeholder HTML conforming to schema 2.0.0.
"""

from __future__ import annotations

import html
import json
import os
import re
from pathlib import Path
from typing import Any, Optional

from softcloud_security import validate_url, sanitize_rel

SHARED_DIR = Path(__file__).resolve().parent.parent / "shared"
SCHEMA_PATH = SHARED_DIR / "component-schema.json"

try:
    SCHEMA = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
except Exception:
    SCHEMA = {"allowedComponents": ["wa-card", "wa-callout", "wa-button", "wa-icon"], "normalization": {}}

NORMALIZATION: dict[str, dict[str, str]] = SCHEMA.get("normalization", {})
DEFINITIONS: dict[str, dict[str, Any]] = SCHEMA.get("definitions", {})
_ICON_NAME_RE = re.compile(r"^[a-zA-Z0-9_-]+$")
_ICON_ALIAS_CACHE: dict[str, str] | None = None


def _find_fontawesome_root() -> Path | None:
    """Locate local Font Awesome Free package directory matching scripts/lib/icon-validator.mjs."""
    candidates: list[Path] = []
    env_root = os.environ.get("REPO_ROOT")
    if env_root:
        candidates.append(Path(env_root))
    for start in (Path(__file__).resolve().parent, Path.cwd().resolve()):
        cur = start
        while True:
            candidates.append(cur)
            if cur.parent == cur:
                break
            cur = cur.parent
    for base in candidates:
        svgs = base / "node_modules" / "@fortawesome" / "fontawesome-free" / "svgs"
        if svgs.is_dir():
            return base / "node_modules" / "@fortawesome" / "fontawesome-free"
        staged = base / "_build" / "html" / "vendor" / "fontawesome" / "svgs"
        if staged.is_dir():
            return base / "_build" / "html" / "vendor" / "fontawesome"
    return None


def _get_icon_alias_map() -> dict[str, str]:
    global _ICON_ALIAS_CACHE
    if _ICON_ALIAS_CACHE is not None:
        return _ICON_ALIAS_CACHE
    aliases: dict[str, str] = {}
    fa_root = _find_fontawesome_root()
    if fa_root is not None:
        meta_path = fa_root / "metadata" / "icon-families.json"
        if meta_path.is_file():
            try:
                data = json.loads(meta_path.read_text(encoding="utf-8"))
                for canonical, info in data.items():
                    for alias in info.get("aliases", {}).get("names", []):
                        aliases[str(alias)] = str(canonical)
            except Exception:
                pass
    _ICON_ALIAS_CACHE = aliases
    return aliases


def _validate_enum(component: str, field: str, value: str) -> None:
    prop_def = DEFINITIONS.get(component, {}).get("properties", {}).get(field, {})
    allowed = prop_def.get("enum")
    if isinstance(allowed, list) and value not in allowed:
        raise ValueError(f"Invalid value '{value}' for '{field}' in '{component}'. Allowed: {', '.join(allowed)}")


def _validate_icon_asset(name: str, family: str = "classic", variant: Optional[str] = "solid") -> str:
    clean = name.strip()
    if not clean:
        raise ValueError("Icon name must be a non-empty string")
    clean = NORMALIZATION.get("iconNames", {}).get(clean, clean)
    if not _ICON_NAME_RE.match(clean):
        raise ValueError(f"Invalid icon name '{clean}': must match {_ICON_NAME_RE.pattern}")
    folder = "brands" if (family == "brands" or variant == "brands") else ("regular" if variant == "regular" else "solid")
    fa_root = _find_fontawesome_root()
    if fa_root is not None:
        svgs_dir = fa_root / "svgs" / folder
        if svgs_dir.is_dir():
            lookup = clean.lower()
            canonical = _get_icon_alias_map().get(lookup, lookup)
            candidates = [lookup] if lookup == canonical else [lookup, canonical]
            if not any((svgs_dir / f"{cand}.svg").is_file() for cand in candidates):
                raise ValueError(f"Icon '{lookup}' not found in local Font Awesome {folder} library")
    return clean


class TrustedHTML:
    """Explicit container for trusted HTML content.
    Prevents accidental injection of author-controlled strings into raw HTML.
    """
    def __init__(self, content: str):
        if not isinstance(content, str):
            raise TypeError("TrustedHTML content must be a string")
        self._content = content

    def __html__(self) -> str:
        return self._content

    def __str__(self) -> str:
        return self._content

    def __repr__(self) -> str:
        return f"TrustedHTML({self._content!r})"


class HTMLOutput:
    """Wraps HTML output to render natively in Jupyter Notebooks via _repr_html_."""
    def __init__(self, raw_html: str):
        self._raw_html = raw_html

    def _repr_html_(self) -> str:
        return self._raw_html

    def __str__(self) -> str:
        return self._raw_html

    def __repr__(self) -> str:
        return self._raw_html


class UI:
    """Python notebook helper API matching the MyST Web Awesome placeholder contract."""

    @staticmethod
    def _create_placeholder(
        tag: str,
        comp_class: str,
        meta: dict[str, Any],
        body_html: str = "",
        extra_class: Optional[str] = None,
    ) -> HTMLOutput:
        classes = ["sc-wa-host", comp_class]
        if extra_class:
            classes.append(html.escape(extra_class, quote=True))

        meta_json = json.dumps(meta, ensure_ascii=False)
        # Escape metadata text inside span
        escaped_meta_json = html.escape(meta_json, quote=True)

        meta_span = f'<span class="sc-wa-meta" style="display:none">{escaped_meta_json}</span>'

        if tag == "span":
            output = f'<span class="{" ".join(classes)}">{meta_span}</span>'
        else:
            output = f'<div class="{" ".join(classes)}">{meta_span}{body_html}</div>'

        return HTMLOutput(output)

    @classmethod
    def icon(
        cls,
        name: str,
        family: Optional[str] = None,
        variant: Optional[str] = None,
        style: Optional[str] = None,
        label: Optional[str] = None,
        library: str = "default",
        class_name: Optional[str] = None,
    ) -> HTMLOutput:
        if not isinstance(name, str) or not name.strip():
            raise ValueError("Icon name must be a non-empty string")

        canonical_family = family or "classic"
        canonical_variant = variant or "solid"

        if style == "brands" or family == "brands":
            canonical_family = "brands"
            canonical_variant = None
        elif style == "regular" or variant == "regular":
            canonical_family = family or "classic"
            canonical_variant = "regular"
        elif style == "solid":
            canonical_family = family or "classic"
            canonical_variant = "solid"

        _validate_enum("wa-icon", "family", canonical_family)
        if canonical_variant:
            _validate_enum("wa-icon", "variant", canonical_variant)
        clean_name = _validate_icon_asset(name, family=canonical_family, variant=canonical_variant)

        meta: dict[str, Any] = {
            "schema_version": "2.0.0",
            "component": "wa-icon",
            "name": clean_name,
            "family": canonical_family,
        }
        if canonical_variant:
            meta["variant"] = canonical_variant
        if label:
            meta["label"] = label
        if class_name:
            meta["class"] = class_name

        return cls._create_placeholder("span", "sc-wa-icon", meta, extra_class=class_name)

    @classmethod
    def button(
        cls,
        label: str,
        href: Optional[str] = None,
        variant: str = "neutral",
        appearance: Optional[str] = None,
        size: Optional[str] = None,
        target: Optional[str] = None,
        rel: Optional[str] = None,
        disabled: bool = False,
        with_caret: bool = False,
        caret: bool = False,
        loading: bool = False,
        outline: bool = False,
        pill: bool = False,
        circle: bool = False,
        class_name: Optional[str] = None,
    ) -> HTMLOutput:
        if not isinstance(label, str):
            raise TypeError("Button label must be a string")

        canonical_variant: Optional[str]
        if variant is None or variant == "default":
            canonical_variant = None
        else:
            canonical_variant = NORMALIZATION.get("buttonVariants", {}).get(variant, variant)
            _validate_enum("wa-button", "variant", canonical_variant)

        canonical_appearance = NORMALIZATION.get("buttonAppearances", {}).get(appearance or "", appearance) if appearance else None
        if outline:
            canonical_appearance = "outlined"
        if canonical_appearance:
            _validate_enum("wa-button", "appearance", canonical_appearance)

        final_classes = []
        if class_name:
            final_classes.append(class_name)
        if circle:
            final_classes.append("sc-button-circle")
        combined_class = " ".join(final_classes) if final_classes else None

        meta: dict[str, Any] = {
            "schema_version": "2.0.0",
            "component": "wa-button",
        }
        if canonical_variant is not None:
            meta["variant"] = canonical_variant
        if canonical_appearance:
            meta["appearance"] = canonical_appearance
        if size:
            size_map = NORMALIZATION.get("buttonSizes", {"small": "s", "medium": "m", "large": "l"})
            norm_size = size_map.get(size.strip().lower(), size.strip().lower())
            _validate_enum("wa-button", "size", norm_size)
            meta["size"] = norm_size
        if target:
            _validate_enum("wa-button", "target", target)
            meta["target"] = target
            rel = sanitize_rel(rel, target)
        if rel:
            meta["rel"] = rel
        if disabled:
            meta["disabled"] = True
        if with_caret or caret:
            meta["with-caret"] = True
        if loading:
            meta["loading"] = True
        if pill:
            meta["pill"] = True
        if combined_class:
            meta["class"] = combined_class

        if href is not None:
            is_valid, reason = validate_url(href, context="link")
            if not is_valid:
                raise ValueError(f"Button href violates URL policy: {reason}")
            meta["href"] = href

        escaped_label = html.escape(label, quote=True)
        return cls._create_placeholder(
            "div",
            "sc-wa-button",
            meta,
            body_html=escaped_label,
            extra_class=combined_class,
        )

    @classmethod
    def card_text(
        cls,
        text: str,
        header: Optional[str] = None,
        footer: Optional[str] = None,
        image: Optional[str] = None,
        image_alt: Optional[str] = None,
        appearance: str = "outlined",
        class_name: Optional[str] = None,
    ) -> HTMLOutput:
        if not isinstance(text, str):
            raise TypeError("Card text must be a string")
        escaped_body = f"<p>{html.escape(text, quote=True)}</p>"
        return cls._build_card(escaped_body, header, footer, image, image_alt, appearance, class_name)

    @classmethod
    def card_trusted_html(
        cls,
        html_obj: TrustedHTML,
        header: Optional[str] = None,
        footer: Optional[str] = None,
        image: Optional[str] = None,
        image_alt: Optional[str] = None,
        appearance: str = "outlined",
        class_name: Optional[str] = None,
    ) -> HTMLOutput:
        if not isinstance(html_obj, TrustedHTML):
            raise TypeError("Must pass TrustedHTML to card_trusted_html; use card_text for plain text")
        return cls._build_card(str(html_obj), header, footer, image, image_alt, appearance, class_name)

    @classmethod
    def _build_card(
        cls,
        body_html: str,
        header: Optional[str] = None,
        footer: Optional[str] = None,
        image: Optional[str] = None,
        image_alt: Optional[str] = None,
        appearance: str = "outlined",
        class_name: Optional[str] = None,
    ) -> HTMLOutput:
        canonical_appearance: Optional[str] = appearance
        final_classes = []
        if class_name:
            final_classes.append(class_name)

        card_appearances = NORMALIZATION.get("cardAppearances", {"elevated": "filled-outlined", "flat": "plain"})
        if canonical_appearance is None or canonical_appearance == "default":
            canonical_appearance = None
        elif canonical_appearance == "elevated":
            canonical_appearance = card_appearances.get("elevated", "filled-outlined")
            final_classes.append("sc-elevation")
        elif canonical_appearance in card_appearances:
            canonical_appearance = card_appearances[canonical_appearance]

        if canonical_appearance is not None:
            _validate_enum("wa-card", "appearance", canonical_appearance)

        combined_class = " ".join(final_classes) if final_classes else None

        meta: dict[str, Any] = {
            "schema_version": "2.0.0",
            "component": "wa-card",
        }
        if canonical_appearance is not None:
            meta["appearance"] = canonical_appearance
        if header:
            meta["header"] = header
        if footer:
            meta["footer"] = footer
        if image:
            is_valid, reason = validate_url(image, context="media")
            if not is_valid:
                raise ValueError(f"Card image violates URL policy: {reason}")
            meta["image"] = image
        if image_alt:
            meta["image_alt"] = image_alt
        if combined_class:
            meta["class"] = combined_class

        return cls._create_placeholder(
            "div",
            "sc-wa-card",
            meta,
            body_html=body_html,
            extra_class=combined_class,
        )

    @classmethod
    def callout_text(
        cls,
        text: str,
        title: Optional[str] = None,
        variant: str = "brand",
        appearance: str = "filled-outlined",
        icon: Optional[str] = None,
        class_name: Optional[str] = None,
    ) -> HTMLOutput:
        if not isinstance(text, str):
            raise TypeError("Callout text must be a string")
        escaped_body = f"<p>{html.escape(text, quote=True)}</p>"
        return cls._build_callout(escaped_body, title, variant, appearance, icon, class_name)

    @classmethod
    def callout_trusted_html(
        cls,
        html_obj: TrustedHTML,
        title: Optional[str] = None,
        variant: str = "brand",
        appearance: str = "filled-outlined",
        icon: Optional[str] = None,
        class_name: Optional[str] = None,
    ) -> HTMLOutput:
        if not isinstance(html_obj, TrustedHTML):
            raise TypeError("Must pass TrustedHTML to callout_trusted_html; use callout_text for plain text")
        return cls._build_callout(str(html_obj), title, variant, appearance, icon, class_name)

    @classmethod
    def _build_callout(
        cls,
        body_html: str,
        title: Optional[str] = None,
        variant: str = "brand",
        appearance: str = "filled-outlined",
        icon: Optional[str] = None,
        class_name: Optional[str] = None,
    ) -> HTMLOutput:
        _validate_enum("wa-callout", "variant", variant)
        callout_appearances = NORMALIZATION.get(
            "calloutAppearances",
            {"soft": "filled-outlined", "solid": "filled", "outline": "outlined"},
        )
        canonical_appearance: Optional[str]
        if appearance is None or appearance == "default":
            canonical_appearance = None
        else:
            canonical_appearance = callout_appearances.get(appearance, appearance)
            _validate_enum("wa-callout", "appearance", canonical_appearance)

        meta: dict[str, Any] = {
            "schema_version": "2.0.0",
            "component": "wa-callout",
            "variant": variant,
        }
        if canonical_appearance is not None:
            meta["appearance"] = canonical_appearance
        if title:
            meta["title"] = title
        if icon:
            meta["icon"] = _validate_icon_asset(icon, family="classic", variant="solid")
        if class_name:
            meta["class"] = class_name

        return cls._create_placeholder(
            "div",
            "sc-wa-callout",
            meta,
            body_html=body_html,
            extra_class=class_name,
        )

    @classmethod
    def icon_grid(
        cls,
        items: list[tuple[str, str]],
        family: str = "classic",
        variant: Optional[str] = "solid",
        class_name: Optional[str] = None,
    ) -> HTMLOutput:
        """Renders a responsive showcase grid of icons with visible names and descriptions."""
        if not isinstance(items, (list, tuple)):
            raise TypeError("Icon grid items must be a list or tuple of (name, description) pairs")

        cards_html: list[str] = []
        for item in items:
            if not isinstance(item, (list, tuple)) or len(item) < 2:
                raise ValueError("Each icon item must be a (name, description) tuple")
            name, desc = item[0], item[1]
            icon_obj = cls.icon(name, family=family, variant=variant, label=desc)
            icon_placeholder = icon_obj._repr_html_()
            escaped_name = html.escape(str(name), quote=True)
            escaped_desc = html.escape(str(desc), quote=True)
            card = (
                f'<div class="sc-icon-card">\n'
                f'  <div class="sc-icon-preview">{icon_placeholder}</div>\n'
                f'  <div class="sc-icon-info">\n'
                f'    <code class="sc-icon-name">{escaped_name}</code>\n'
                f'    <span class="sc-icon-desc">{escaped_desc}</span>\n'
                f'  </div>\n'
                f'</div>'
            )
            cards_html.append(card)

        grid_class = f"sc-icon-grid {class_name}".strip() if class_name else "sc-icon-grid"
        full_html = f'<div class="{grid_class}">\n' + "\n".join(cards_html) + "\n</div>"
        return HTMLOutput(full_html)
