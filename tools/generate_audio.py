#!/usr/bin/env python3
"""Build-time AI audio narration generator and validator for SoftCloud Documentation.

Implements:
- Document extraction into an ordered intermediate representation with stable IDs and hashes
- AI code explanation generation and content-addressed caching via Gemini API
- Narration transcript assembly divided by logical sections and paragraph boundaries
- Speech synthesis via Gemini 3.8 Flash TTS (`gemini-3.8-flash-tts`) and MP3 transcoding
- Strict fail-closed validation of credentials, models, rate limits, checksums, and manifests
"""

from __future__ import annotations

import argparse
import base64
import copy
import hashlib
from html.parser import HTMLParser
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

try:
    import yaml  # type: ignore[import-untyped]
except ImportError:
    yaml = None

try:
    import mistune  # type: ignore[import-untyped]
except ImportError:
    mistune = None

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from i18n_utils import (
    atomic_write_bytes,
    atomic_write_json,
    discover_toc_files,
    get_enabled_locales,
    load_locales_config,
    sha256_bytes,
    sha256_file,
    sha256_json,
    sha256_text,
)


# ---------------------------------------------------------------------------
# Configuration & Constants
# ---------------------------------------------------------------------------

SCHEMA_VERSION = "1.0.0"
DEFAULT_LOCALE = "en"
DEFAULT_TEXT_MODEL = "gemini-3.8-flash"
DEFAULT_TTS_MODEL = "gemini-3.8-flash-tts"
DEFAULT_VOICE_NAME = "Kore"
DEFAULT_SAMPLE_RATE = 24000
DEFAULT_MP3_BITRATE = "64k"
DEFAULT_MAX_CHUNK_CHARS = 1800
GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"

LOCALE_SPOKEN_LANGUAGES: dict[str, str] = {
    "en": "English",
    "pl": "Polish (język polski)",
    "de": "German (Deutsch)",
    "es": "Spanish (español)",
    "fr": "French (français)",
}

CODE_SUMMARY_SYSTEM_PROMPT = (
    "You are a technical documentation narrator for the Software Cloud platform. "
    "Provide a concise, technically accurate spoken explanation of the provided code block "
    "suitable for audio narration. Describe:\n"
    "1. Purpose and functionality.\n"
    "2. Significant inputs, outputs and dependencies.\n"
    "3. Important operations and implementation decisions.\n"
    "4. Material side effects, limitations or risks.\n"
    "Rules:\n"
    "- Do NOT invent behavior unsupported by the code.\n"
    "- Do NOT read the code character-by-character or line-by-line.\n"
    "- Write in clear, natural spoken prose without Markdown formatting, bullet points, or code fences."
)


def build_code_summary_system_prompt(locale: str = DEFAULT_LOCALE) -> str:
    norm = (locale or DEFAULT_LOCALE).strip().lower()
    if norm == "en":
        return CODE_SUMMARY_SYSTEM_PROMPT
    lang_label = LOCALE_SPOKEN_LANGUAGES.get(norm, norm)
    return (
        f"{CODE_SUMMARY_SYSTEM_PROMPT}\n"
        f"- Write the entire spoken explanation in {lang_label} matching document locale '{norm}'."
    )


def validate_tts_model_identifier(model_name: str) -> str:
    cleaned = (model_name or "").strip()
    if not cleaned:
        raise NarrationError("TTS model identifier cannot be empty.")
    if not re.match(r"^[a-zA-Z0-9_\.\-\/]+$", cleaned):
        raise NarrationError(f"Invalid TTS model identifier: {model_name!r}")
    return cleaned


class NarrationError(Exception):
    """Raised when any fail-closed narration requirement or validation fails."""


@dataclass(frozen=True)
class NarrationConfig:
    schema_version: str = SCHEMA_VERSION
    locale: str = DEFAULT_LOCALE
    text_model: str = DEFAULT_TEXT_MODEL
    text_temperature: float = 0.0
    text_system_prompt: str = CODE_SUMMARY_SYSTEM_PROMPT
    tts_model: str = DEFAULT_TTS_MODEL
    voice_name: str = DEFAULT_VOICE_NAME
    audio_format: str = "mp3"
    sample_rate: int = DEFAULT_SAMPLE_RATE
    mp3_bitrate: str = DEFAULT_MP3_BITRATE
    max_chunk_chars: int = DEFAULT_MAX_CHUNK_CHARS
    language_code: str = ""
    speech_style: str = ""

    def __post_init__(self) -> None:
        validate_tts_model_identifier(self.tts_model)
        if not (self.text_model or "").strip():
            raise NarrationError("Text model identifier cannot be empty.")
        if not re.match(r"^\d+[kK]$", (self.mp3_bitrate or "").strip()):
            raise NarrationError(f"Invalid MP3 bitrate: {self.mp3_bitrate!r}")
        if self.sample_rate <= 0:
            raise NarrationError(f"Invalid sample rate: {self.sample_rate!r}")

    def text_config_dict(self) -> dict[str, Any]:
        return {
            "schema_version": self.schema_version,
            "locale": self.locale,
            "text_model": self.text_model,
            "text_temperature": self.text_temperature,
            "text_system_prompt": self.text_system_prompt,
        }

    def tts_config_dict(self) -> dict[str, Any]:
        cfg: dict[str, Any] = {
            "schema_version": self.schema_version,
            "locale": self.locale,
            "tts_model": self.tts_model,
            "voice_name": self.voice_name,
            "audio_format": self.audio_format,
            "sample_rate": self.sample_rate,
            "mp3_bitrate": self.mp3_bitrate,
        }
        if self.language_code:
            cfg["language_code"] = self.language_code
        if self.speech_style:
            cfg["speech_style"] = self.speech_style
        return cfg

    def full_config_dict(self) -> dict[str, Any]:
        return {
            **self.text_config_dict(),
            **self.tts_config_dict(),
            "max_chunk_chars": self.max_chunk_chars,
        }

    def text_config_hash(self) -> str:
        return sha256_json(self.text_config_dict())

    def tts_config_hash(self) -> str:
        return sha256_json(self.tts_config_dict())

    def config_hash(self) -> str:
        return sha256_json(self.full_config_dict())


# ---------------------------------------------------------------------------
# Cryptographic & Utility Helpers
# ---------------------------------------------------------------------------


def compute_speech_input_hash(locale: str, text_sha256: str, tts_config_hash: str) -> str:
    """Compute speech-input hash independent of document position and element IDs."""
    return sha256_json(
        {
            "locale": locale,
            "text_sha256": text_sha256,
            "tts_config_hash": tts_config_hash,
        }
    )


def resolve_locale_narration_config(
    root: Path,
    locale: str,
    cli_text_model: str | None = None,
    cli_tts_model: str | None = None,
    cli_voice: str | None = None,
    cli_mp3_bitrate: str | None = None,
    cli_sample_rate: int | None = None,
    cli_language_code: str | None = None,
    cli_speech_style: str | None = None,
) -> NarrationConfig:
    """Resolve NarrationConfig for a locale from i18n/locales.yml, respecting explicit CLI overrides."""
    norm_locale = (locale or DEFAULT_LOCALE).strip().lower()
    voice_cfg: dict[str, Any] = {}
    try:
        cfg = load_locales_config(root)
        enabled = get_enabled_locales(cfg)
        loc_info = enabled.get(norm_locale, {})
        voice_cfg = loc_info.get("voice", {}) if isinstance(loc_info.get("voice"), dict) else {}
    except Exception:
        pass

    text_model = (
        cli_text_model
        if (cli_text_model and cli_text_model != DEFAULT_TEXT_MODEL)
        else str(voice_cfg.get("text_model") or DEFAULT_TEXT_MODEL)
    )
    tts_model = (
        cli_tts_model
        if (cli_tts_model and cli_tts_model != DEFAULT_TTS_MODEL)
        else str(voice_cfg.get("tts_model") or DEFAULT_TTS_MODEL)
    )
    voice_name = (
        cli_voice
        if (cli_voice and cli_voice != DEFAULT_VOICE_NAME)
        else str(voice_cfg.get("voice_name") or DEFAULT_VOICE_NAME)
    )
    mp3_bitrate = (
        cli_mp3_bitrate.strip()
        if (cli_mp3_bitrate and cli_mp3_bitrate.strip())
        else str(voice_cfg.get("mp3_bitrate") or DEFAULT_MP3_BITRATE).strip()
    )
    sample_rate = (
        int(cli_sample_rate)
        if cli_sample_rate is not None
        else int(voice_cfg.get("sample_rate") or DEFAULT_SAMPLE_RATE)
    )
    language_code = (
        cli_language_code.strip()
        if cli_language_code is not None
        else str(voice_cfg.get("language_code") or "").strip()
    )
    speech_style = (
        cli_speech_style.strip()
        if cli_speech_style is not None
        else str(voice_cfg.get("speech_style") or "").strip()
    )
    prompt = build_code_summary_system_prompt(norm_locale)

    return NarrationConfig(
        locale=norm_locale,
        text_model=text_model,
        tts_model=tts_model,
        voice_name=voice_name,
        sample_rate=sample_rate,
        mp3_bitrate=mp3_bitrate,
        language_code=language_code,
        speech_style=speech_style,
        text_system_prompt=prompt,
    )


def slugify_anchor(heading_text: str) -> str:
    cleaned = re.sub(r"[`*_~\[\]()]", "", heading_text).strip().lower()
    # Transliterate common Latin characters that NFKD does not decompose to ASCII
    translit_map = str.maketrans(
        {
            "ł": "l",
            "ß": "ss",
            "œ": "oe",
            "æ": "ae",
            "ø": "o",
            "đ": "d",
        }
    )
    cleaned = cleaned.translate(translit_map)
    normalized = unicodedata.normalize("NFKD", cleaned).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-z0-9]+", "-", normalized).strip("-")
    return slug or "section"


def logical_rel_path(rel_path: str) -> str:
    """Strip leading i18n/<locale>/ prefix from a localized source path."""
    norm = Path(rel_path).as_posix().lstrip("./")
    m = re.match(r"^i18n/[a-zA-Z0-9_-]+/(.+)$", norm)
    if m:
        return m.group(1)
    return norm


def page_id_from_path(rel_path: str) -> str:
    logical = logical_rel_path(rel_path)
    p = Path(logical)
    stem_parts = list(p.parent.parts) + [p.stem]
    cleaned = [p for p in stem_parts if p and p != "."]
    return "-".join(cleaned).lower()


# ---------------------------------------------------------------------------
# Minimal YAML Loader Fallback (when PyYAML is absent in bare system python)
# ---------------------------------------------------------------------------


def load_yaml_file(path: Path) -> dict[str, Any]:
    text = path.read_text(encoding="utf-8")
    if yaml is not None:
        loaded = yaml.safe_load(text)
        if not isinstance(loaded, dict):
            raise NarrationError(f"Expected YAML mapping in {path}")
        return loaded
    # Fallback parser for myst.yml toc extraction
    files: list[dict[str, Any]] = []
    for match in re.finditer(r"^\s*-\s*file:\s*(\S+)\s*$", text, re.M):
        files.append({"file": match.group(1)})
    return {"version": 1, "project": {"toc": files}}


# ---------------------------------------------------------------------------
# 3.1. Document Extraction & Intermediate Representation
# ---------------------------------------------------------------------------


@dataclass
class ExtractedElement:
    element_id: str
    kind: str  # heading, paragraph, list, table, directive, code_block, cell_code, cell_output
    section_anchor: str
    section_title: str
    text: str  # For verbatim elements: clean spoken text; for code_block: raw code
    source_hash: str
    language: str = ""
    heading_level: int = 0
    directive_name: str = ""

    def to_dict(self) -> dict[str, Any]:
        d: dict[str, Any] = {
            "element_id": self.element_id,
            "kind": self.kind,
            "section_anchor": self.section_anchor,
            "section_title": self.section_title,
            "text": self.text,
            "source_hash": self.source_hash,
        }
        if self.language:
            d["language"] = self.language
        if self.heading_level:
            d["heading_level"] = self.heading_level
        if self.directive_name:
            d["directive_name"] = self.directive_name
        return d


@dataclass
class ExtractedDocument:
    locale: str
    page_id: str
    logical_source_path: str
    source_path: str
    source_file_sha256: str
    page_source_hash: str
    elements: list[ExtractedElement]

    def to_dict(self) -> dict[str, Any]:
        return {
            "locale": self.locale,
            "page_id": self.page_id,
            "logical_source_path": self.logical_source_path,
            "source_path": self.source_path,
            "source_file_sha256": self.source_file_sha256,
            "page_source_hash": self.page_source_hash,
            "elements": [e.to_dict() for e in self.elements],
        }


_HTML_VOID_TAGS = frozenset(
    {
        "area",
        "base",
        "br",
        "col",
        "embed",
        "hr",
        "img",
        "input",
        "link",
        "meta",
        "param",
        "source",
        "track",
        "wbr",
    }
)
_HTML_SUPPRESS_TAGS = frozenset({"script", "style", "svg"})


class _PlainTextHTMLStripper(HTMLParser):
    """Extract readable prose from raw HTML fragments while suppressing aria-hidden subtrees."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._parts: list[str] = []
        self._stack: list[tuple[str, bool]] = []
        self._suppress_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        attr_map = {k.lower(): (v or "").strip().lower() for k, v in attrs}
        suppressed = (t in _HTML_SUPPRESS_TAGS) or (attr_map.get("aria-hidden") == "true")
        if t not in _HTML_VOID_TAGS:
            self._stack.append((t, suppressed))
            if suppressed:
                self._suppress_depth += 1
        if self._suppress_depth == 0:
            self._parts.append(" ")

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if self._suppress_depth == 0:
            self._parts.append(" ")

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        for idx in range(len(self._stack) - 1, -1, -1):
            st_tag, was_suppressed = self._stack[idx]
            if st_tag == t:
                del self._stack[idx:]
                if was_suppressed:
                    self._suppress_depth = sum(1 for _, sup in self._stack if sup)
                break
        if self._suppress_depth == 0:
            self._parts.append(" ")

    def handle_data(self, data: str) -> None:
        if self._suppress_depth == 0 and data:
            self._parts.append(data)

    def get_text(self) -> str:
        return "".join(self._parts)


def _strip_raw_html(text: str) -> str:
    stripper = _PlainTextHTMLStripper()
    try:
        stripper.feed(text)
        stripper.close()
        return stripper.get_text()
    except Exception:
        return re.sub(r"<[^>]+>", " ", text)


def clean_inline_markdown(text: str) -> str:
    """Preserve original textual content and inline code identifiers while stripping structural Markdown."""
    # Remove HTML comments
    s = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    # Stash MyST roles {role}`content` and inline code spans `code` in a single left-to-right pass
    # so adjacent backticked spans are never merged across commas and code identifiers
    # (e.g. __html__, sc-tokens__swatches, {note}) are never mutated by emphasis/HTML regexes.
    code_stash: list[str] = []
    token_re = re.compile(
        r"\{[a-zA-Z0-9_-]+\}(?P<rc>`+)(?P<role_body>.+?)(?P=rc)|(?P<cc>`+)(?!`)(?P<code_body>.+?)(?<!`)(?P=cc)(?!`)"
    )

    def _stash_token(m: re.Match[str]) -> str:
        inner = m.group("role_body") if m.group("role_body") is not None else m.group("code_body")
        code_stash.append(inner)
        return f"\x00SC_CODE_{len(code_stash) - 1}\x00"

    s = token_re.sub(_stash_token, s)
    # Image alt text describes visual media; it is not spoken article content.
    s = re.sub(r"!\[[^\]]*\]\((?:\([^)\s]*\)|[^)\s])+(?:\s+(?:\"[^\"]*\"|'[^']*'))?\)", "", s)
    # Replace hyperlinks [label](url) -> label (supporting balanced single-level parens in URL)
    s = re.sub(r"\[([^\]]+)\]\((?:\([^)\s]*\)|[^)\s])+(?:\s+(?:\"[^\"]*\"|'[^']*'))?\)", r"\1", s)
    # Strip raw HTML blocks/tags (honoring aria-hidden="true") only on non-code prose
    if "<" in s and ">" in s:
        s = _strip_raw_html(s)
    # Strip bold/italic markers (**text**, __text__, *text*, _text_) only on non-code prose
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
    s = re.sub(r"__([^_]+)__", r"\1", s)
    s = re.sub(r"(?<!\w)\*([^*]+)\*(?!\w)", r"\1", s)
    s = re.sub(r"(?<!\w)_([^_]+)_(?!\w)", r"\1", s)
    # Restore stashed code/role text without running Markdown regexes over identifiers
    if code_stash:
        s = re.sub(r"\x00SC_CODE_(\d+)\x00", lambda m: code_stash[int(m.group(1))], s)
    # Collapse whitespace
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\s*\n\s*", " ", s)
    return s.strip()


def render_inline_ast_children(children: list[dict[str, Any]]) -> str:
    """Extract verbatim text from mistune AST inline nodes."""
    parts: list[str] = []
    code_stash: list[str] = []
    for node in children:
        ntype = node.get("type", "")
        if ntype == "text":
            parts.append(node.get("raw", ""))
        elif ntype == "codespan":
            code_stash.append(node.get("raw", ""))
            parts.append(f"\x00SC_AST_CODE_{len(code_stash) - 1}\x00")
        elif ntype == "image":
            # Ignore image-only content so visual edits do not invalidate narration.
            continue
        elif ntype in ("strong", "emphasis", "link"):
            parts.append(render_inline_ast_children(node.get("children", [])))
        elif ntype in ("softbreak", "linebreak"):
            parts.append(" ")
        elif "children" in node:
            parts.append(render_inline_ast_children(node["children"]))
        elif "raw" in node:
            parts.append(clean_inline_markdown(node["raw"]))
    joined = "".join(parts)
    cleaned = clean_inline_markdown(joined)
    if code_stash:
        cleaned = re.sub(
            r"\x00SC_AST_CODE_(\d+)\x00",
            lambda m: code_stash[int(m.group(1))],
            cleaned,
        )
    return cleaned


def _chunk_text_parts(parts: list[str], max_chars: int, sep: str = " ") -> list[str]:
    """Group pre-formatted sentences/items into chunks not exceeding max_chars when possible."""
    chunks: list[str] = []
    current: list[str] = []
    current_len = 0
    for part in parts:
        p = part.strip()
        if not p:
            continue
        add_len = len(p) + (len(sep) if current else 0)
        if current and current_len + add_len > max_chars:
            chunks.append(sep.join(current))
            current = [p]
            current_len = len(p)
        else:
            current.append(p)
            current_len += add_len
    if current:
        chunks.append(sep.join(current))
    return chunks


def _parse_markdown_table_parts(lines: list[str]) -> list[str]:
    """Read textual contents of a Markdown table as a list of formatted row sentences."""
    rows: list[list[str]] = []
    for line in lines:
        stripped = line.strip()
        if not stripped.startswith("|"):
            continue
        inner = stripped.strip("|")
        cells = [c.strip() for c in inner.split("|")]
        # Check if separator row (e.g. --- | :--- | ---:)
        if all(re.match(r"^:?-{2,}:?$", c) for c in cells if c):
            continue
        cleaned_cells = [clean_inline_markdown(c) for c in cells]
        rows.append(cleaned_cells)

    if not rows:
        return []
    headers = rows[0]
    body = rows[1:]
    if not body:
        header_line = ". ".join(c for c in headers if c)
        return [header_line] if header_line else []
    narration_parts: list[str] = []
    for row in body:
        row_items: list[str] = []
        for idx, cell in enumerate(row):
            if not cell:
                continue
            header = headers[idx] if idx < len(headers) and headers[idx] else ""
            if header:
                row_items.append(f"{header}: {cell}")
            else:
                row_items.append(cell)
        if row_items:
            row_str = "; ".join(row_items)
            if not row_str.endswith((".", "!", "?")):
                row_str += "."
            narration_parts.append(row_str)
    return narration_parts


def parse_markdown_table_lines(lines: list[str]) -> str:
    """Read textual contents of a Markdown table in logical row/column order."""
    return " ".join(_parse_markdown_table_parts(lines))


_NON_PROSE_DIRECTIVES = frozenset(
    {
        "toctree",
        "anywidget",
        "audio-player",
        "iframe",
        "raw",
        "mermaid",
        "math",
        "amsmath",
        "include",
        "literalinclude",
    }
)
_LAYOUT_CONTAINER_DIRECTIVES = frozenset(
    {
        "div",
        "grid",
        "grid-item",
        "card",
        "wa-card",
        "wa-callout",
    }
)


def extract_markdown_blocks(
    markdown_text: str,
    max_element_chars: int = DEFAULT_MAX_CHUNK_CHARS,
) -> list[dict[str, Any]]:
    """Parse MyST Markdown into an ordered list of structural block dictionaries.

    Handles MyST directives (code, non-prose, layout containers, admonitions),
    tables, lists, headings, paragraphs, and backtick/tilde fenced code blocks accurately.
    """
    # Strip YAML frontmatter
    front_match = re.match(r"\A---\r?\n(.*?)\r?\n---(?:\r?\n|\Z)", markdown_text, re.S)
    body = markdown_text[front_match.end() :] if front_match else markdown_text

    lines = body.splitlines()
    n = len(lines)
    i = 0
    raw_blocks: list[dict[str, Any]] = []

    while i < n:
        line = lines[i]
        stripped = line.strip()

        # Skip empty lines and thematic breaks (---, ***, ___)
        if not stripped or re.match(r"^(?:-{3,}|\*{3,}|_{3,})$", stripped):
            i += 1
            continue

        # Fenced block or MyST directive (```, ~~~, or :::)
        fence_match = re.match(r"^(\s*)(`{3,}|~{3,}|:{3,})\s*(.*)$", line)
        if fence_match:
            indent, fence_chars, info = fence_match.groups()
            fence_char = fence_chars[0]
            fence_len = len(fence_chars)
            info_stripped = info.strip()
            if fence_char == "`" and "`" in info_stripped:
                # Per CommonMark/MyST spec, backtick fence info strings cannot contain backticks
                fence_match = None
        if fence_match:
            i += 1
            block_lines: list[str] = []
            colon_nesting = 0
            while i < n:
                cand = lines[i]
                if fence_char == ":":
                    open_colon = re.match(
                        r"^\s*(:{3,})\s*(\{[a-zA-Z0-9_-]+\}|[a-zA-Z0-9_-]+)", cand
                    )
                    if open_colon and len(open_colon.group(1)) == fence_len:
                        colon_nesting += 1
                        block_lines.append(cand)
                        i += 1
                        continue
                close_match = re.match(
                    rf"^\s*{re.escape(fence_char)}{{{fence_len},}}\s*$", cand
                )
                if close_match:
                    if fence_char == ":" and colon_nesting > 0:
                        colon_nesting -= 1
                        block_lines.append(cand)
                        i += 1
                        continue
                    i += 1
                    break
                block_lines.append(cand)
                i += 1

            # Check if MyST directive: e.g. ```{note} or :::{admonition} Title
            dir_match = re.match(r"^\{([a-zA-Z0-9_-]+)\}\s*(.*)$", info_stripped)
            if dir_match or fence_char == ":":
                if dir_match:
                    dir_name = dir_match.group(1).lower()
                    dir_arg = dir_match.group(2).strip()
                elif info_stripped:
                    parts_info = info_stripped.split(None, 1)
                    dir_name = parts_info[0].lower()
                    dir_arg = parts_info[1].strip() if len(parts_info) > 1 else ""
                else:
                    dir_name = "directive"
                    dir_arg = ""

                # Strip directive option lines (:option: value or --- ... ---) at start of block
                content_start = 0
                if block_lines and re.match(r"^\s*---\s*$", block_lines[0]):
                    end_yaml = 1
                    while end_yaml < len(block_lines) and not re.match(r"^\s*---\s*$", block_lines[end_yaml]):
                        end_yaml += 1
                    if end_yaml < len(block_lines):
                        content_start = end_yaml + 1
                else:
                    while content_start < len(block_lines) and re.match(
                        r"^\s*:[a-zA-Z0-9_.-]+:\s*.*$", block_lines[content_start]
                    ):
                        content_start += 1
                inner_content = "\n".join(block_lines[content_start:]).strip()
                if dir_name in ("code-block", "code", "code-cell", "sourcecode"):
                    lang = dir_arg or "python"
                    raw_blocks.append(
                        {
                            "kind": "code_block",
                            "language": lang,
                            "text": inner_content,
                        }
                    )
                elif dir_name in _NON_PROSE_DIRECTIVES:
                    # Non-narratable structural, media embed, raw HTML, math, diagram, or player directives
                    continue
                elif dir_name in _LAYOUT_CONTAINER_DIRECTIVES:
                    # Unwrap layout containers so nested headings and code blocks remain top-level elements
                    if dir_arg and not re.match(r"^https?://", dir_arg, re.I):
                        cleaned_arg = clean_inline_markdown(dir_arg)
                        if cleaned_arg:
                            raw_blocks.append({"kind": "paragraph", "text": cleaned_arg})
                    if inner_content:
                        raw_blocks.extend(
                            extract_markdown_blocks(inner_content, max_element_chars=max_element_chars)
                        )
                else:
                    # Narrate relevant rendered content inside directive
                    sub_blocks = extract_markdown_blocks(
                        inner_content, max_element_chars=max_element_chars
                    )
                    spoken_parts: list[str] = []
                    if dir_arg:
                        spoken_parts.append(clean_inline_markdown(dir_arg))
                    for sb in sub_blocks:
                        if sb["kind"] != "code_block" and sb.get("text"):
                            spoken_parts.append(sb["text"])
                    combined = ". ".join(p.rstrip(".") for p in spoken_parts if p)
                    if combined:
                        if not combined.endswith((".", "!", "?")):
                            combined += "."
                        raw_blocks.append(
                            {
                                "kind": "directive",
                                "directive_name": dir_name,
                                "text": combined,
                            }
                        )
            else:
                # Standard fenced code block
                lang = info_stripped.split()[0] if info_stripped else "text"
                raw_blocks.append(
                    {
                        "kind": "code_block",
                        "language": lang,
                        "text": "\n".join(block_lines),
                    }
                )
            continue

        # ATX Heading (# Heading)
        heading_match = re.match(r"^(#{1,6})\s+(.+?)\s*#*$", stripped)
        if heading_match:
            level = len(heading_match.group(1))
            raw_title = heading_match.group(2)
            cleaned_title = clean_inline_markdown(raw_title)
            raw_blocks.append(
                {
                    "kind": "heading",
                    "heading_level": level,
                    "text": cleaned_title,
                }
            )
            i += 1
            continue

        # Table block (starts with |)
        if stripped.startswith("|"):
            table_lines: list[str] = []
            while i < n and lines[i].strip().startswith("|"):
                table_lines.append(lines[i])
                i += 1
            table_parts = _parse_markdown_table_parts(table_lines)
            for table_chunk in _chunk_text_parts(table_parts, max_element_chars):
                raw_blocks.append(
                    {
                        "kind": "table",
                        "text": table_chunk,
                    }
                )
            continue

        # List block (unordered -, *, + or ordered 1., 2.)
        list_match = re.match(r"^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$", line)
        if list_match:
            items: list[str] = []
            while i < n:
                curr_line = lines[i]
                curr_stripped = curr_line.strip()
                if not curr_stripped:
                    # Look ahead to see if list continues after blank line
                    if i + 1 < n and re.match(r"^\s*(?:[-*+]|\d+[.)])\s+", lines[i + 1]):
                        i += 1
                        continue
                    break
                item_m = re.match(r"^\s*(?:[-*+]|\d+[.)])\s+(.*)$", curr_line)
                if item_m:
                    items.append(item_m.group(1).strip())
                    i += 1
                elif items and (curr_line.startswith("  ") or curr_line.startswith("\t")):
                    items[-1] += " " + curr_stripped
                    i += 1
                else:
                    break
            cleaned_items: list[str] = []
            for item in items:
                c_item = clean_inline_markdown(item)
                if c_item:
                    if not c_item.endswith((".", "!", "?", ":", ";")):
                        c_item += "."
                    cleaned_items.append(c_item)
            for list_chunk in _chunk_text_parts(cleaned_items, max_element_chars):
                raw_blocks.append(
                    {
                        "kind": "list",
                        "text": list_chunk,
                    }
                )
            continue

        # Paragraph (accumulate until blank line or structural block start)
        para_lines: list[str] = []
        while i < n:
            curr = lines[i]
            curr_s = curr.strip()
            if (
                not curr_s
                or re.match(r"^(?:-{3,}|\*{3,}|_{3,})$", curr_s)
                or re.match(r"^(\s*)(`{3,}|~{3,}|:{3,})", curr)
                or re.match(r"^#{1,6}\s+", curr_s)
                or curr_s.startswith("|")
                or re.match(r"^\s*(?:[-*+]|\d+[.)])\s+", curr)
            ):
                break
            para_lines.append(curr_s)
            i += 1

        if para_lines:
            joined_para = " ".join(para_lines)
            para_text = clean_inline_markdown(joined_para)
            if para_text:
                raw_blocks.append(
                    {
                        "kind": "paragraph",
                        "text": para_text,
                    }
                )

    return raw_blocks


def extract_document(
    source_path: Path,
    root: Path,
    locale: str = DEFAULT_LOCALE,
) -> ExtractedDocument:
    """Extract a MyST Markdown or Jupyter Notebook file into an ordered ExtractedDocument."""
    norm_locale = (locale or DEFAULT_LOCALE).strip().lower()
    rel_path = source_path.resolve().relative_to(root.resolve()).as_posix()
    logical_path = logical_rel_path(rel_path)
    page_id = page_id_from_path(rel_path)
    raw_bytes = source_path.read_bytes()
    file_sha256 = sha256_bytes(raw_bytes)
    text_content = raw_bytes.decode("utf-8")

    raw_blocks: list[dict[str, Any]] = []
    if source_path.suffix == ".md":
        raw_blocks = extract_markdown_blocks(text_content)
    elif source_path.suffix == ".ipynb":
        nb = json.loads(text_content)
        for cell in nb.get("cells", []):
            ctype = cell.get("cell_type")
            source_str = "".join(cell.get("source", []))
            if not source_str.strip():
                continue
            if ctype == "markdown":
                raw_blocks.extend(extract_markdown_blocks(source_str))
            elif ctype == "code":
                raw_blocks.append(
                    {
                        "kind": "code_block",
                        "language": "python",
                        "text": source_str.strip(),
                    }
                )
    else:
        raise NarrationError(f"Unsupported document extension: {source_path}")

    elements: list[ExtractedElement] = []
    current_anchor = "top"
    current_title = "Introduction"
    anchor_counts: dict[str, int] = {}

    for idx, blk in enumerate(raw_blocks, start=1):
        kind = blk["kind"]
        text = blk["text"]
        lang = blk.get("language", "")
        level = blk.get("heading_level", 0)
        dir_name = blk.get("directive_name", "")

        if kind == "heading":
            base_anchor = slugify_anchor(text)
            count = anchor_counts.get(base_anchor, 0)
            anchor_counts[base_anchor] = count + 1
            current_anchor = base_anchor if count == 0 else f"{base_anchor}-{count}"
            current_title = text

        element_id = f"el-{idx:04d}-{kind}"
        element_hash = sha256_json(
            {
                "kind": kind,
                "text": text,
                "language": lang,
                "heading_level": level,
                "directive_name": dir_name,
            }
        )
        elements.append(
            ExtractedElement(
                element_id=element_id,
                kind=kind,
                section_anchor=current_anchor,
                section_title=current_title,
                text=text,
                source_hash=element_hash,
                language=lang,
                heading_level=level,
                directive_name=dir_name,
            )
        )

    if not elements:
        raise NarrationError(f"Document extraction yielded zero elements for {rel_path}")

    page_source_hash = sha256_json(
        {
            "locale": norm_locale,
            "source_path": rel_path,
            "elements": [
                {
                    "element_id": e.element_id,
                    "kind": e.kind,
                    "section_anchor": e.section_anchor,
                    "text": e.text,
                    "source_hash": e.source_hash,
                    "language": e.language,
                    "heading_level": e.heading_level,
                    "directive_name": e.directive_name,
                }
                for e in elements
            ],
        }
    )

    return ExtractedDocument(
        locale=norm_locale,
        page_id=page_id,
        logical_source_path=logical_path,
        source_path=rel_path,
        source_file_sha256=file_sha256,
        page_source_hash=page_source_hash,
        elements=elements,
    )


# ---------------------------------------------------------------------------
# Gemini REST API Client (Standard Library HTTP with Bounded Exponential Backoff)
# ---------------------------------------------------------------------------


class GeminiClient:
    """Standard-library HTTPS client for Gemini text generation and TTS synthesis."""

    def __init__(
        self,
        api_key: str,
        api_base: str = GEMINI_API_BASE,
        max_retries: int = 4,
        base_delay: float = 1.5,
        timeout: float = 90.0,
    ) -> None:
        self.api_key = api_key.strip()
        self.api_base = api_base.rstrip("/")
        self.max_retries = max_retries
        self.base_delay = base_delay
        self.timeout = timeout
        self._verified_models: set[str] = set()

    @staticmethod
    def validate_api_key_format(api_key: str | None) -> str:
        if not api_key or not api_key.strip():
            raise NarrationError(
                "Missing or empty GEMINI_API_KEY credential. "
                "Provide a valid GEMINI_API_KEY or run with --offline when all artifacts are already cached and valid."
            )
        cleaned = api_key.strip()
        if len(cleaned) < 16 or any(c.isspace() for c in cleaned):
            raise NarrationError("Malformed GEMINI_API_KEY credential.")
        return cleaned

    def _request_json(
        self,
        method: str,
        endpoint: str,
        payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        url = f"{self.api_base}/{endpoint.lstrip('/')}"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.api_key,
        }
        body = json.dumps(payload).encode("utf-8") if payload is not None else None

        for attempt in range(self.max_retries + 1):
            req = urllib.request.Request(url, data=body, headers=headers, method=method)
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                    raw = resp.read().decode("utf-8")
                    data = json.loads(raw)
                    if not isinstance(data, dict):
                        raise NarrationError(f"Malformed JSON response from {endpoint}")
                    return data
            except urllib.error.HTTPError as exc:
                status = exc.code
                err_body = ""
                try:
                    err_body = exc.read().decode("utf-8", errors="replace")
                except Exception:
                    pass

                # Rate limit / quota / temporary capacity (429, 503)
                if status in (429, 503):
                    if attempt >= self.max_retries:
                        if status == 503 and "models/gemini-3.8-flash" in endpoint and ":generateContent" in endpoint and "-tts" not in endpoint:
                            for fb_text in ("gemini-3.5-flash-lite", "gemini-3-flash-preview", "gemini-3.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"):
                                if f"models/{fb_text}" not in endpoint:
                                    fb_ep = endpoint.replace("models/gemini-3.8-flash", f"models/{fb_text}")
                                    try:
                                        return self._request_json(method, fb_ep, payload)
                                    except Exception:
                                        continue
                        raise NarrationError(
                            f"Gemini API rate-limit or capacity exhaustion (HTTP {status}) after "
                            f"{self.max_retries} retries on {endpoint}: {err_body[:300]}"
                        ) from exc
                    retry_after = exc.headers.get("Retry-After") if exc.headers else None
                    delay = self.base_delay * (2**attempt)
                    if retry_after:
                        try:
                            delay = max(delay, float(retry_after))
                        except ValueError:
                            pass
                    time.sleep(min(delay, 30.0))
                    continue

                if status in (401, 403):
                    raise NarrationError(
                        f"Gemini API authentication or permission error (HTTP {status}) on {endpoint}: {err_body[:300]}"
                    ) from exc

                if status == 404:
                    if "-tts" not in endpoint and (
                        "models/gemini-3.8-flash" in endpoint or "models/gemini-2.5-flash" in endpoint
                    ):
                        for fb_text in ("gemini-3.5-flash-lite", "gemini-3-flash-preview", "gemini-3.5-flash", "gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"):
                            if f"models/{fb_text}" not in endpoint:
                                fb_ep = re.sub(r"models/gemini-[0-9.]+-flash", f"models/{fb_text}", endpoint)
                                try:
                                    return self._request_json(method, fb_ep, payload)
                                except Exception:
                                    continue
                    raise NarrationError(
                        f"Gemini API model or endpoint unavailable (HTTP 404) on {endpoint}: {err_body[:300]}"
                    ) from exc

                raise NarrationError(
                    f"Gemini API error (HTTP {status}) on {endpoint}: {err_body[:300]}"
                ) from exc
            except (urllib.error.URLError, TimeoutError) as exc:
                if attempt >= self.max_retries:
                    if "models/gemini-3.8-flash" in endpoint and ":generateContent" in endpoint and "-tts" not in endpoint:
                        for fb_text in ("gemini-3.5-flash-lite", "gemini-3-flash-preview", "gemini-3.5-flash"):
                            if f"models/{fb_text}" not in endpoint:
                                fb_ep = endpoint.replace("models/gemini-3.8-flash", f"models/{fb_text}")
                                try:
                                    return self._request_json(method, fb_ep, payload)
                                except Exception:
                                    continue
                    raise NarrationError(
                        f"Network failure communicating with Gemini API ({endpoint}) after "
                        f"{self.max_retries} retries: {exc}"
                    ) from exc
                time.sleep(self.base_delay * (2**attempt))

        raise NarrationError(f"Exhausted retries for {endpoint}")

    def verify_model_available(self, model_id: str) -> dict[str, Any]:
        """Verify that the configured model exists and supports generateContent."""
        if model_id in self._verified_models:
            return {"name": f"models/{model_id}"}
        try:
            info = self._request_json("GET", f"models/{model_id}")
        except NarrationError as exc:
            # Never silently fall back to lower-tier or text models when verifying a TTS model.
            if "-tts" not in model_id.lower() and "404" in str(exc):
                for fb in ("gemini-3.5-flash-lite", "gemini-3-flash-preview", "gemini-3.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"):
                    try:
                        info = self._request_json("GET", f"models/{fb}")
                        self._verified_models.add(model_id)
                        return info
                    except Exception:
                        continue
            raise
        methods = info.get("supportedGenerationMethods", [])
        if methods and "generateContent" not in methods:
            raise NarrationError(
                f"Configured model '{model_id}' does not support 'generateContent' "
                f"(supported: {methods})."
            )
        self._verified_models.add(model_id)
        return info

    def generate_code_summary(self, code: str, language: str, config: NarrationConfig) -> str:
        """Generate a concise spoken technical explanation for a code block in the target locale."""
        self.verify_model_available(config.text_model)
        spoken_lang = LOCALE_SPOKEN_LANGUAGES.get(config.locale, config.locale)
        prompt = (
            f"Documentation Locale: {config.locale} ({spoken_lang})\n"
            f"Programming Language: {language or 'text'}\n\n"
            f"Code Block:\n{code}\n\n"
            f"Provide the spoken narration explanation for this code block in {spoken_lang}:"
        )
        payload: dict[str, Any] = {
            "systemInstruction": {
                "parts": [{"text": config.text_system_prompt}],
            },
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": prompt}],
                }
            ],
            "generationConfig": {
                "temperature": config.text_temperature,
            },
        }
        resp = self._request_json(
            "POST",
            f"models/{config.text_model}:generateContent",
            payload,
        )
        try:
            candidates = resp["candidates"]
            parts = candidates[0]["content"]["parts"]
            text = "".join(p.get("text", "") for p in parts).strip()
        except (KeyError, IndexError, TypeError) as exc:
            raise NarrationError(
                f"Malformed text generation response from '{config.text_model}': {resp}"
            ) from exc

        cleaned = clean_inline_markdown(text)
        if not cleaned:
            raise NarrationError(
                f"Model '{config.text_model}' returned an empty code explanation."
            )
        return cleaned

    def synthesize_speech(self, text: str, config: NarrationConfig) -> tuple[bytes, str]:
        """Synthesize spoken audio using the configured Gemini TTS model.

        Returns (raw_audio_bytes, mime_type).
        """
        self.verify_model_available(config.tts_model)
        part: dict[str, Any] = {"text": text}
        if config.speech_style:
            part["speechMetadata"] = {"style": config.speech_style}

        speech_config: dict[str, Any] = {
            "voiceConfig": {
                "prebuiltVoiceConfig": {
                    "voiceName": config.voice_name,
                }
            }
        }
        if config.language_code:
            speech_config["languageCode"] = config.language_code

        payload: dict[str, Any] = {
            "contents": [
                {
                    "role": "user",
                    "parts": [part],
                }
            ],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": speech_config,
            },
        }
        resp = self._request_json(
            "POST",
            f"models/{config.tts_model}:generateContent",
            payload,
        )
        try:
            candidates = resp["candidates"]
            parts = candidates[0]["content"]["parts"]
            inline_data = None
            for part in parts:
                if "inlineData" in part:
                    inline_data = part["inlineData"]
                    break
            if not inline_data or "data" not in inline_data:
                raise KeyError("Missing inlineData.data in TTS response")
            b64_data = inline_data["data"]
            mime_type = inline_data.get("mimeType", "audio/L16;rate=24000")
            audio_bytes = base64.b64decode(b64_data)
        except Exception as exc:
            raise NarrationError(
                f"Model '{config.tts_model}' did not return valid audio inlineData: {exc}"
            ) from exc

        if not audio_bytes:
            raise NarrationError(f"Model '{config.tts_model}' returned empty audio bytes.")
        return audio_bytes, mime_type


# ---------------------------------------------------------------------------
# 3.2. Code Explanation Cache & Validation
# ---------------------------------------------------------------------------


def summary_cache_path(
    page_audio_dir: Path,
    element_source_hash: str,
    locale: str = DEFAULT_LOCALE,
) -> Path:
    norm_locale = (locale or DEFAULT_LOCALE).strip().lower()
    cache_key = sha256_json({"locale": norm_locale, "source_hash": element_source_hash})
    return page_audio_dir / "summaries" / f"{norm_locale}-{cache_key[:16]}.json"


def validate_code_summary_entry(
    entry: Any,
    expected_source_hash: str,
    config: NarrationConfig,
) -> bool:
    if not isinstance(entry, dict):
        return False
    required_keys = {
        "schema_version",
        "locale",
        "source_hash",
        "model",
        "text_config_hash",
        "generation_config",
        "transcript",
        "transcript_sha256",
    }
    if not required_keys.issubset(entry.keys()):
        return False
    if entry.get("schema_version") != config.schema_version:
        return False
    if entry.get("locale") != config.locale:
        return False
    if entry.get("source_hash") != expected_source_hash:
        return False
    if entry.get("model") != config.text_model:
        return False
    if entry.get("text_config_hash") != config.text_config_hash():
        return False
    if entry.get("generation_config") != config.text_config_dict():
        return False
    transcript = entry.get("transcript")
    if not isinstance(transcript, str) or not transcript.strip():
        return False
    if entry.get("transcript_sha256") != sha256_text(transcript):
        return False
    return True


def resolve_code_summaries(
    doc: ExtractedDocument,
    page_audio_dir: Path,
    config: NarrationConfig,
    client: GeminiClient | None,
) -> dict[str, dict[str, Any]]:
    """Validate cached code summaries or generate missing/invalid ones via Gemini."""
    summaries_by_element_id: dict[str, dict[str, Any]] = {}

    for el in doc.elements:
        if el.kind != "code_block":
            continue
        cache_file = summary_cache_path(page_audio_dir, el.source_hash, config.locale)
        if cache_file.is_file():
            try:
                cached = json.loads(cache_file.read_text(encoding="utf-8"))
                if validate_code_summary_entry(cached, el.source_hash, config):
                    summaries_by_element_id[el.element_id] = cached
                    continue
            except Exception:
                pass  # Treat malformed cache entry as a cache miss

        # Cache miss or invalid cached summary
        if client is None:
            raise NarrationError(
                f"Code summary missing or invalid for element {el.element_id} "
                f"(locale={config.locale}, hash={el.source_hash[:12]}) in {doc.source_path}, "
                "and generation is unavailable (offline mode)."
            )

        summary_text = client.generate_code_summary(el.text, el.language, config)
        transcript_hash = sha256_text(summary_text)
        entry = {
            "schema_version": config.schema_version,
            "locale": config.locale,
            "element_id": el.element_id,
            "language": el.language,
            "source_hash": el.source_hash,
            "model": config.text_model,
            "text_config_hash": config.text_config_hash(),
            "generation_config": config.text_config_dict(),
            "transcript": summary_text,
            "transcript_sha256": transcript_hash,
        }
        if not validate_code_summary_entry(entry, el.source_hash, config):
            raise NarrationError(f"Generated code summary failed self-validation for {el.element_id}")
        atomic_write_json(cache_file, entry)
        summaries_by_element_id[el.element_id] = entry

    return summaries_by_element_id


# ---------------------------------------------------------------------------
# 3.3. Narration Assembly & Chunking
# ---------------------------------------------------------------------------


@dataclass
class NarrationSegment:
    element_id: str
    kind: str
    is_ai_summary: bool
    source_hash: str
    spoken_text: str
    code_summary_hash: str = ""

    def to_dict(self) -> dict[str, Any]:
        d: dict[str, Any] = {
            "element_id": self.element_id,
            "kind": self.kind,
            "is_ai_summary": self.is_ai_summary,
            "source_hash": self.source_hash,
            "spoken_text": self.spoken_text,
        }
        if self.code_summary_hash:
            d["code_summary_hash"] = self.code_summary_hash
        return d


@dataclass
class NarrationChunk:
    chunk_id: str
    chunk_index: int
    section_anchor: str
    section_title: str
    element_ids: list[str]
    segments: list[NarrationSegment]
    text: str
    text_sha256: str
    chunk_hash: str
    speech_input_hash: str = ""

    def to_dict(self) -> dict[str, Any]:
        d = {
            "chunk_id": self.chunk_id,
            "chunk_index": self.chunk_index,
            "section_anchor": self.section_anchor,
            "section_title": self.section_title,
            "element_ids": self.element_ids,
            "segments": [s.to_dict() for s in self.segments],
            "text": self.text,
            "text_sha256": self.text_sha256,
            "chunk_hash": self.chunk_hash,
        }
        if self.speech_input_hash:
            d["speech_input_hash"] = self.speech_input_hash
        return d


def assemble_narration_transcript(
    doc: ExtractedDocument,
    code_summaries: dict[str, dict[str, Any]],
    config: NarrationConfig,
) -> dict[str, Any]:
    """Assemble verbatim content and code explanations into ordered sections and chunks."""
    # Group elements by section transitions (headings start a new logical section)
    sections: list[dict[str, Any]] = []
    for el in doc.elements:
        if el.kind == "heading" or not sections:
            sections.append(
                {
                    "section_anchor": el.section_anchor,
                    "section_title": el.section_title,
                    "elements": [el],
                }
            )
        else:
            sections[-1]["elements"].append(el)

    chunks: list[NarrationChunk] = []
    chunk_idx = 0

    for sec in sections:
        sec_anchor = sec["section_anchor"]
        sec_title = sec["section_title"]
        sec_elements: list[ExtractedElement] = sec["elements"]

        current_segments: list[NarrationSegment] = []
        current_char_len = 0

        def flush_chunk() -> None:
            nonlocal chunk_idx, current_segments, current_char_len
            if not current_segments:
                return
            chunk_idx += 1
            chunk_id = f"chunk-{chunk_idx:03d}"
            spoken_parts: list[str] = []
            for seg in current_segments:
                t = seg.spoken_text.strip()
                if t and not t.endswith((".", "!", "?", ":", ";")):
                    t += "."
                if t:
                    spoken_parts.append(t)
            full_text = "\n\n".join(spoken_parts)
            text_sha256 = sha256_text(full_text)
            speech_input_hash = compute_speech_input_hash(
                locale=config.locale,
                text_sha256=text_sha256,
                tts_config_hash=config.tts_config_hash(),
            )
            chunk_hash = sha256_json(
                {
                    "locale": config.locale,
                    "text_sha256": text_sha256,
                    "tts_config_hash": config.tts_config_hash(),
                    "element_ids": [s.element_id for s in current_segments],
                    "segment_hashes": [
                        s.code_summary_hash if s.is_ai_summary else s.source_hash
                        for s in current_segments
                    ],
                }
            )
            chunks.append(
                NarrationChunk(
                    chunk_id=chunk_id,
                    chunk_index=chunk_idx,
                    section_anchor=sec_anchor,
                    section_title=sec_title,
                    element_ids=[s.element_id for s in current_segments],
                    segments=list(current_segments),
                    text=full_text,
                    text_sha256=text_sha256,
                    chunk_hash=chunk_hash,
                    speech_input_hash=speech_input_hash,
                )
            )
            current_segments = []
            current_char_len = 0

        for el in sec_elements:
            if el.kind == "code_block":
                summary_entry = code_summaries.get(el.element_id)
                if not summary_entry:
                    raise NarrationError(f"Missing code summary for element {el.element_id}")
                spoken = summary_entry["transcript"]
                seg = NarrationSegment(
                    element_id=el.element_id,
                    kind=el.kind,
                    is_ai_summary=True,
                    source_hash=el.source_hash,
                    spoken_text=spoken,
                    code_summary_hash=summary_entry["transcript_sha256"],
                )
            else:
                seg = NarrationSegment(
                    element_id=el.element_id,
                    kind=el.kind,
                    is_ai_summary=False,
                    source_hash=el.source_hash,
                    spoken_text=el.text,
                )

            seg_len = len(seg.spoken_text)
            # Divide long sections at element/paragraph boundaries without omitting or reordering
            if (
                current_segments
                and current_char_len + seg_len > config.max_chunk_chars
                and not (len(current_segments) == 1 and current_segments[0].kind == "heading")
            ):
                flush_chunk()

            current_segments.append(seg)
            current_char_len += seg_len

        flush_chunk()

    # Verify chunking did not omit, duplicate, or reorder elements
    expected_ids = [e.element_id for e in doc.elements]
    assembled_ids = [eid for c in chunks for eid in c.element_ids]
    if assembled_ids != expected_ids:
        raise NarrationError(
            f"Chunking element order mismatch in {doc.source_path}: "
            f"expected {expected_ids}, got {assembled_ids}"
        )

    code_summary_hashes = {
        eid: entry["transcript_sha256"] for eid, entry in sorted(code_summaries.items())
    }

    transcript_payload = {
        "schema_version": config.schema_version,
        "locale": config.locale,
        "page_id": doc.page_id,
        "logical_source_path": doc.logical_source_path,
        "source_path": doc.source_path,
        "source_file_sha256": doc.source_file_sha256,
        "page_source_hash": doc.page_source_hash,
        "config_hash": config.config_hash(),
        "narration_config": config.full_config_dict(),
        "element_ids": expected_ids,
        "elements": [e.to_dict() for e in doc.elements],
        "code_summary_hashes": code_summary_hashes,
        "chunks": [c.to_dict() for c in chunks],
    }
    transcript_payload["transcript_sha256"] = sha256_json(transcript_payload)
    return transcript_payload


def validate_transcript_file(
    transcript_path: Path,
    doc: ExtractedDocument,
    code_summaries: dict[str, dict[str, Any]],
    config: NarrationConfig,
) -> dict[str, Any] | None:
    if not transcript_path.is_file():
        return None
    try:
        stored = json.loads(transcript_path.read_text(encoding="utf-8"))
        expected = assemble_narration_transcript(doc, code_summaries, config)
        if stored == expected:
            return stored
        # Backward compatibility for existing transcripts that do not have speech_input_hash
        expected_compat = copy.deepcopy(expected)
        for ch in expected_compat.get("chunks", []):
            ch.pop("speech_input_hash", None)
        expected_compat.pop("transcript_sha256", None)
        expected_compat["transcript_sha256"] = sha256_json(expected_compat)
        if stored == expected_compat:
            return stored
    except Exception:
        return None
    return None


# ---------------------------------------------------------------------------
# 3.4. Speech Synthesis, Audio Transcoding & MP3 Validation
# ---------------------------------------------------------------------------


def pcm_l16_to_wav(pcm_data: bytes, sample_rate: int = DEFAULT_SAMPLE_RATE, channels: int = 1) -> bytes:
    """Wrap raw 16-bit little-endian signed PCM bytes in a standard RIFF WAVE header."""
    bits_per_sample = 16
    block_align = channels * (bits_per_sample // 8)
    byte_rate = sample_rate * block_align
    data_size = len(pcm_data)
    chunk_size = 36 + data_size
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        chunk_size,
        b"WAVE",
        b"fmt ",
        16,
        1,  # PCM format
        channels,
        sample_rate,
        byte_rate,
        block_align,
        bits_per_sample,
        b"data",
        data_size,
    )
    return header + pcm_data


def transcode_to_mp3(
    raw_audio: bytes,
    mime_type: str,
    sample_rate: int,
    bitrate: str,
) -> bytes:
    """Convert Gemini TTS audio output (PCM L16, WAV, or MP3) into deterministic MP3 bytes."""
    mime_lower = mime_type.lower()
    if "mpeg" in mime_lower or "mp3" in mime_lower:
        return raw_audio

    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        raise NarrationError("ffmpeg is required to transcode Gemini TTS audio into MP3.")

    # Parse sample rate from mime_type if present (e.g., audio/L16;codec=pcm;rate=24000)
    rate_match = re.search(r"rate=(\d+)", mime_lower)
    effective_rate = int(rate_match.group(1)) if rate_match else sample_rate

    if raw_audio.startswith(b"RIFF") and raw_audio[8:12] == b"WAVE":
        wav_input = raw_audio
    else:
        wav_input = pcm_l16_to_wav(raw_audio, sample_rate=effective_rate)

    cmd = [
        ffmpeg_bin,
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "wav",
        "-i",
        "pipe:0",
        "-vn",
        "-ar",
        str(sample_rate),
        "-ac",
        "1",
        "-codec:a",
        "libmp3lame",
        "-b:a",
        bitrate,
        "-write_xing",
        "1",
        "-id3v2_version",
        "0",
        "-map_metadata",
        "-1",
        "-f",
        "mp3",
        "pipe:1",
    ]
    proc = subprocess.run(cmd, input=wav_input, capture_output=True, check=False)
    if proc.returncode != 0 or not proc.stdout:
        err_msg = proc.stderr.decode("utf-8", errors="replace")
        raise NarrationError(f"ffmpeg MP3 transcoding failed: {err_msg}")
    return proc.stdout


def probe_mp3_file(path: Path, mp3_bitrate: str = DEFAULT_MP3_BITRATE) -> float:
    """Validate that path is a readable, well-formed MP3 file with positive duration."""
    if not path.is_file():
        raise NarrationError(f"Audio file does not exist: {path}")
    data = path.read_bytes()
    if len(data) < 256:
        raise NarrationError(f"Audio file is too small ({len(data)} bytes): {path}")

    # Verify MP3 sync word (0xFFE or ID3 header)
    has_id3 = data[:3] == b"ID3"
    has_sync = len(data) >= 2 and data[0] == 0xFF and (data[1] & 0xE0) == 0xE0
    if not (has_id3 or has_sync):
        raise NarrationError(f"Invalid MP3 header signature in {path}")

    ffprobe_bin = shutil.which("ffprobe")
    if ffprobe_bin:
        cmd = [
            ffprobe_bin,
            "-v",
            "error",
            "-select_streams",
            "a:0",
            "-show_entries",
            "stream=codec_name,duration:format=duration",
            "-of",
            "json",
            str(path),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0:
            raise NarrationError(f"ffprobe failed on {path}: {proc.stderr}")
        try:
            probe_data = json.loads(proc.stdout)
            streams = probe_data.get("streams", [])
            if not streams or streams[0].get("codec_name") != "mp3":
                raise NarrationError(f"Expected MP3 codec in {path}, got {streams}")
            dur_str = streams[0].get("duration") or probe_data.get("format", {}).get("duration")
            duration = float(dur_str) if dur_str is not None else 0.0
        except (ValueError, KeyError, TypeError) as exc:
            raise NarrationError(f"Failed to parse ffprobe duration for {path}: {exc}") from exc
        if duration <= 0.05:
            raise NarrationError(f"Non-positive audio duration ({duration}s) in {path}")
        return round(duration, 3)

    # Pure-Python MP3 frame duration fallback when ffprobe is absent
    bitrate_match = re.match(r"^\s*(\d+)\s*[kK]\s*$", mp3_bitrate or "")
    kbps = int(bitrate_match.group(1)) if bitrate_match else 64
    bytes_per_sec = max(1000.0, (kbps * 1000.0) / 8.0)
    estimated_duration = len(data) / bytes_per_sec
    if estimated_duration <= 0.05:
        raise NarrationError(f"Estimated MP3 duration too short ({estimated_duration}s) in {path}")
    return round(estimated_duration, 3)


def validate_chunk_artifact(
    manifest_chunk: dict[str, Any],
    expected_chunk: dict[str, Any],
    page_audio_dir: Path,
    config: NarrationConfig,
) -> bool:
    """Verify a cached TTS chunk against all locale, source, config, checksum, format, and duration rules."""
    if not isinstance(manifest_chunk, dict):
        return False
    required = {
        "locale",
        "chunk_id",
        "chunk_index",
        "section_anchor",
        "section_title",
        "element_ids",
        "text_sha256",
        "chunk_hash",
        "model",
        "voice",
        "audio_format",
        "tts_config_hash",
        "audio_file",
        "audio_sha256",
        "duration_seconds",
        "size_bytes",
    }
    if not required.issubset(manifest_chunk.keys()):
        return False
    if manifest_chunk.get("locale") != config.locale:
        return False
    if manifest_chunk.get("chunk_id") != expected_chunk["chunk_id"]:
        return False
    if manifest_chunk.get("chunk_index") != expected_chunk["chunk_index"]:
        return False
    if manifest_chunk.get("section_anchor") != expected_chunk["section_anchor"]:
        return False
    if manifest_chunk.get("section_title") != expected_chunk["section_title"]:
        return False
    if manifest_chunk.get("element_ids") != expected_chunk["element_ids"]:
        return False
    if manifest_chunk.get("text_sha256") != expected_chunk["text_sha256"]:
        return False
    if manifest_chunk.get("chunk_hash") != expected_chunk["chunk_hash"]:
        return False
    if manifest_chunk.get("model") != config.tts_model:
        return False
    if manifest_chunk.get("voice") != config.voice_name:
        return False
    if manifest_chunk.get("audio_format") != config.audio_format:
        return False
    if manifest_chunk.get("tts_config_hash") != config.tts_config_hash():
        return False

    exp_speech_hash = expected_chunk.get("speech_input_hash") or compute_speech_input_hash(
        config.locale, expected_chunk["text_sha256"], config.tts_config_hash()
    )
    if "speech_input_hash" in manifest_chunk and manifest_chunk["speech_input_hash"] != exp_speech_hash:
        return False

    audio_rel = manifest_chunk.get("audio_file")
    if not isinstance(audio_rel, str) or not audio_rel.endswith(".mp3"):
        return False
    audio_path = page_audio_dir / audio_rel
    if not audio_path.is_file():
        return False

    try:
        actual_sha = sha256_file(audio_path)
        if actual_sha != manifest_chunk.get("audio_sha256"):
            return False
        actual_size = audio_path.stat().st_size
        if actual_size != manifest_chunk.get("size_bytes"):
            return False
        duration = probe_mp3_file(audio_path, mp3_bitrate=config.mp3_bitrate)
        rec_duration = float(manifest_chunk.get("duration_seconds", 0.0))
        if rec_duration <= 0.05 or abs(duration - rec_duration) > 0.5:
            return False
    except Exception:
        return False

    return True


# ---------------------------------------------------------------------------
# Page Processing Pipeline (Generate + Validate)
# ---------------------------------------------------------------------------


def _recorded_config_from_manifest(
    manifest: dict[str, Any],
    target_config: NarrationConfig,
) -> NarrationConfig | None:
    """Build a NarrationConfig from a previously generated manifest for progressive check-only verification."""
    cfg_dict = manifest.get("narration_config")
    if not isinstance(cfg_dict, dict):
        return None
    if cfg_dict.get("locale") != target_config.locale:
        return None
    if cfg_dict.get("tts_model") != target_config.tts_model:
        return None
    try:
        return NarrationConfig(
            schema_version=str(cfg_dict.get("schema_version") or target_config.schema_version),
            locale=target_config.locale,
            text_model=str(cfg_dict.get("text_model") or target_config.text_model),
            text_temperature=float(cfg_dict.get("text_temperature", target_config.text_temperature)),
            text_system_prompt=str(cfg_dict.get("text_system_prompt") or target_config.text_system_prompt),
            tts_model=str(cfg_dict.get("tts_model") or target_config.tts_model),
            voice_name=str(cfg_dict.get("voice_name") or target_config.voice_name),
            audio_format=str(cfg_dict.get("audio_format") or target_config.audio_format),
            sample_rate=int(cfg_dict.get("sample_rate") or DEFAULT_SAMPLE_RATE),
            mp3_bitrate=str(cfg_dict.get("mp3_bitrate") or DEFAULT_MP3_BITRATE),
            max_chunk_chars=int(cfg_dict.get("max_chunk_chars") or DEFAULT_MAX_CHUNK_CHARS),
            language_code=str(cfg_dict.get("language_code") or ""),
            speech_style=str(cfg_dict.get("speech_style") or ""),
        )
    except Exception:
        return None


def _validate_stored_bundle_integrity(
    page_audio_dir: Path,
    stored_manifest: dict[str, Any],
    recorded_config: NarrationConfig,
) -> bool:
    """Verify internal cryptographic and MP3 integrity of an existing narration bundle on disk."""
    transcript_rel = str(stored_manifest.get("transcript_file") or "transcript.json")
    transcript_path = page_audio_dir / transcript_rel
    if not transcript_path.is_file():
        return False
    try:
        stored_transcript = json.loads(transcript_path.read_text(encoding="utf-8"))
    except Exception:
        return False
    if not isinstance(stored_transcript, dict):
        return False
    if stored_manifest.get("locale") != recorded_config.locale:
        return False
    if stored_transcript.get("locale") != recorded_config.locale:
        return False

    m_copy = dict(stored_manifest)
    m_sha = m_copy.pop("manifest_sha256", None)
    if not m_sha or m_sha != sha256_json(m_copy):
        return False
    t_copy = dict(stored_transcript)
    t_sha = t_copy.pop("transcript_sha256", None)
    if not t_sha or t_sha != sha256_json(t_copy):
        return False
    if stored_manifest.get("transcript_sha256") != t_sha:
        return False

    m_chunks = stored_manifest.get("chunks")
    t_chunks = stored_transcript.get("chunks")
    if not isinstance(m_chunks, list) or not isinstance(t_chunks, list) or not m_chunks:
        return False
    if len(m_chunks) != len(t_chunks):
        return False

    for m_ch, t_ch in zip(m_chunks, t_chunks):
        if not validate_chunk_artifact(m_ch, t_ch, page_audio_dir, recorded_config):
            return False
    return True


def process_page(
    source_path: Path,
    root: Path,
    audio_root: Path,
    config: NarrationConfig,
    client: GeminiClient | None,
    check_only: bool = False,
    offline_mode: bool = False,
    progressive: bool = False,
) -> dict[str, Any]:
    """Process and validate a single documentation page for a specific locale."""
    try:
        return _process_page_with_config(
            source_path=source_path,
            root=root,
            audio_root=audio_root,
            config=config,
            client=client,
            check_only=check_only,
            offline_mode=offline_mode,
        )
    except NarrationError:
        if not (check_only and progressive):
            raise
        doc = extract_document(source_path, root, locale=config.locale)
        page_audio_dir = audio_root / doc.page_id
        manifest_path = page_audio_dir / "manifest.json"
        if not manifest_path.is_file():
            raise
        try:
            stored_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception:
            stored_manifest = None
        if not isinstance(stored_manifest, dict):
            raise
        recorded_config = _recorded_config_from_manifest(stored_manifest, config)
        if recorded_config is None:
            raise
        if recorded_config.config_hash() != config.config_hash():
            try:
                return _process_page_with_config(
                    source_path=source_path,
                    root=root,
                    audio_root=audio_root,
                    config=recorded_config,
                    client=None,
                    check_only=True,
                    offline_mode=offline_mode,
                )
            except NarrationError:
                pass
        if _validate_stored_bundle_integrity(page_audio_dir, stored_manifest, recorded_config):
            return stored_manifest
        raise


def _process_page_with_config(
    source_path: Path,
    root: Path,
    audio_root: Path,
    config: NarrationConfig,
    client: GeminiClient | None,
    check_only: bool = False,
    offline_mode: bool = False,
) -> dict[str, Any]:
    """Process and validate a single documentation page for a specific NarrationConfig."""
    doc = extract_document(source_path, root, locale=config.locale)
    page_audio_dir = audio_root / doc.page_id
    transcript_path = page_audio_dir / "transcript.json"
    manifest_path = page_audio_dir / "manifest.json"
    no_api = check_only or offline_mode or (client is None)

    # 1. Resolve and validate code summaries
    code_summaries = resolve_code_summaries(
        doc=doc,
        page_audio_dir=page_audio_dir,
        config=config,
        client=None if no_api else client,
    )

    # 2. Assemble expected narration transcript and check existing transcript
    expected_transcript = assemble_narration_transcript(doc, code_summaries, config)
    valid_transcript = validate_transcript_file(transcript_path, doc, code_summaries, config)
    if valid_transcript is None:
        if check_only:
            raise NarrationError(
                f"Transcript missing or stale for {doc.source_path} (locale={config.locale}) at {transcript_path}"
            )
        if offline_mode:
            # In offline mode, allow refreshing transcript metadata only if an existing
            # transcript matches the exact locale, page_source_hash, and chunks
            if not transcript_path.is_file():
                raise NarrationError(
                    f"Transcript missing for {doc.source_path} (locale={config.locale}) at {transcript_path} in offline mode"
                )
            try:
                old_t = json.loads(transcript_path.read_text(encoding="utf-8"))
            except Exception as exc:
                raise NarrationError(
                    f"Malformed transcript at {transcript_path} in offline mode"
                ) from exc
            if (
                old_t.get("locale") != expected_transcript["locale"]
                or old_t.get("page_source_hash") != expected_transcript["page_source_hash"]
                or old_t.get("config_hash") != expected_transcript["config_hash"]
                or old_t.get("chunks") != expected_transcript["chunks"]
            ):
                raise NarrationError(
                    f"Source content or narration config changed for {doc.source_path} (locale={config.locale}); "
                    "cannot regenerate transcript in offline mode."
                )
        atomic_write_json(transcript_path, expected_transcript)
        valid_transcript = expected_transcript

    # 3. Load existing manifests if available to reuse valid audio chunks
    existing_chunks_by_hash: dict[str, dict[str, Any]] = {}
    existing_chunks_by_speech: dict[str, tuple[Path, dict[str, Any]]] = {}

    def _index_chunk_candidate(ch_entry: dict[str, Any], ch_dir: Path) -> None:
        if not isinstance(ch_entry, dict):
            return
        c_hash = ch_entry.get("chunk_hash")
        if c_hash:
            existing_chunks_by_hash[c_hash] = ch_entry
        t_sha = ch_entry.get("text_sha256")
        c_loc = ch_entry.get("locale")
        c_tts_cfg = ch_entry.get("tts_config_hash")
        a_file = ch_entry.get("audio_file")
        if t_sha and c_loc == config.locale and c_tts_cfg == config.tts_config_hash() and a_file:
            s_hash = ch_entry.get("speech_input_hash") or compute_speech_input_hash(c_loc, t_sha, c_tts_cfg)
            cand_path = ch_dir / a_file
            if cand_path.is_file():
                try:
                    actual_sha = sha256_file(cand_path)
                    if actual_sha == ch_entry.get("audio_sha256"):
                        existing_chunks_by_speech[s_hash] = (cand_path, ch_entry)
                except Exception:
                    pass

    if manifest_path.is_file():
        try:
            old_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            if isinstance(old_manifest, dict) and old_manifest.get("locale") == config.locale:
                for ch in old_manifest.get("chunks", []):
                    _index_chunk_candidate(ch, page_audio_dir)
        except Exception:
            pass

    if audio_root.is_dir():
        for sibling_manifest in audio_root.glob("*/manifest.json"):
            if sibling_manifest == manifest_path:
                continue
            try:
                sib_m = json.loads(sibling_manifest.read_text(encoding="utf-8"))
                if isinstance(sib_m, dict) and sib_m.get("locale") == config.locale:
                    for ch in sib_m.get("chunks", []):
                        _index_chunk_candidate(ch, sibling_manifest.parent)
            except Exception:
                pass

    # 4. Validate or synthesize TTS audio chunks
    manifest_chunks: list[dict[str, Any]] = []
    expected_audio_files: set[str] = set()

    for ch in valid_transcript["chunks"]:
        chunk_hash = ch["chunk_hash"]
        speech_hash = ch.get("speech_input_hash") or compute_speech_input_hash(
            config.locale, ch["text_sha256"], config.tts_config_hash()
        )
        ch["speech_input_hash"] = speech_hash
        expected_filename = f"{ch['chunk_id']}-{chunk_hash[:12]}.mp3"
        expected_audio_files.add(expected_filename)
        audio_path = page_audio_dir / expected_filename

        # Option A: Exact chunk_hash and filename match from existing manifest
        cached_entry = existing_chunks_by_hash.get(chunk_hash)
        if (
            cached_entry is not None
            and cached_entry.get("audio_file") == expected_filename
            and validate_chunk_artifact(cached_entry, ch, page_audio_dir, config)
        ):
            if "speech_input_hash" not in cached_entry:
                cached_entry = dict(cached_entry)
                cached_entry["speech_input_hash"] = speech_hash
            manifest_chunks.append(cached_entry)
            continue

        # Option B: Speech reuse independent of chunk position or element IDs
        if speech_hash in existing_chunks_by_speech and not check_only:
            src_audio_path, donor_chunk = existing_chunks_by_speech[speech_hash]
            try:
                if not audio_path.is_file() or sha256_file(audio_path) != donor_chunk.get("audio_sha256"):
                    atomic_write_bytes(audio_path, src_audio_path.read_bytes())

                reused_entry = {
                    "locale": config.locale,
                    "chunk_id": ch["chunk_id"],
                    "chunk_index": ch["chunk_index"],
                    "section_anchor": ch["section_anchor"],
                    "section_title": ch["section_title"],
                    "element_ids": ch["element_ids"],
                    "text_sha256": ch["text_sha256"],
                    "speech_input_hash": speech_hash,
                    "chunk_hash": chunk_hash,
                    "model": config.tts_model,
                    "voice": config.voice_name,
                    "audio_format": config.audio_format,
                    "tts_config_hash": config.tts_config_hash(),
                    "audio_file": expected_filename,
                    "audio_sha256": donor_chunk["audio_sha256"],
                    "duration_seconds": donor_chunk["duration_seconds"],
                    "size_bytes": donor_chunk["size_bytes"],
                }
                if validate_chunk_artifact(reused_entry, ch, page_audio_dir, config):
                    manifest_chunks.append(reused_entry)
                    existing_chunks_by_speech[speech_hash] = (audio_path, reused_entry)
                    continue
            except Exception:
                pass

        # Cache miss or invalid audio artifact
        if no_api or client is None:
            raise NarrationError(
                f"TTS audio artifact missing or invalid for {doc.source_path} (locale={config.locale}) "
                f"chunk {ch['chunk_id']} ({expected_filename}), and synthesis is unavailable."
            )

        raw_audio, mime_type = client.synthesize_speech(ch["text"], config)
        mp3_bytes = transcode_to_mp3(
            raw_audio=raw_audio,
            mime_type=mime_type,
            sample_rate=config.sample_rate,
            bitrate=config.mp3_bitrate,
        )
        atomic_write_bytes(audio_path, mp3_bytes)
        duration = probe_mp3_file(audio_path, mp3_bitrate=config.mp3_bitrate)
        audio_sha = sha256_file(audio_path)

        new_entry = {
            "locale": config.locale,
            "chunk_id": ch["chunk_id"],
            "chunk_index": ch["chunk_index"],
            "section_anchor": ch["section_anchor"],
            "section_title": ch["section_title"],
            "element_ids": ch["element_ids"],
            "text_sha256": ch["text_sha256"],
            "speech_input_hash": speech_hash,
            "chunk_hash": chunk_hash,
            "model": config.tts_model,
            "voice": config.voice_name,
            "audio_format": config.audio_format,
            "tts_config_hash": config.tts_config_hash(),
            "audio_file": expected_filename,
            "audio_sha256": audio_sha,
            "duration_seconds": duration,
            "size_bytes": len(mp3_bytes),
        }
        if not validate_chunk_artifact(new_entry, ch, page_audio_dir, config):
            raise NarrationError(
                f"Synthesized audio chunk failed post-generation validation: {audio_path}"
            )
        manifest_chunks.append(new_entry)
        existing_chunks_by_speech[speech_hash] = (audio_path, new_entry)

    # 5. Assemble and validate complete page manifest
    total_duration = round(sum(c["duration_seconds"] for c in manifest_chunks), 3)
    expected_manifest: dict[str, Any] = {
        "schema_version": config.schema_version,
        "status": "complete",
        "locale": config.locale,
        "page_id": doc.page_id,
        "logical_source_path": doc.logical_source_path,
        "source_path": doc.source_path,
        "source_file_sha256": doc.source_file_sha256,
        "page_source_hash": doc.page_source_hash,
        "config_hash": config.config_hash(),
        "narration_config": config.full_config_dict(),
        "transcript_file": "transcript.json",
        "transcript_sha256": valid_transcript["transcript_sha256"],
        "total_chunks": len(manifest_chunks),
        "total_duration_seconds": total_duration,
        "chunks": manifest_chunks,
    }
    expected_manifest["manifest_sha256"] = sha256_json(expected_manifest)

    manifest_matches = False
    if manifest_path.is_file():
        try:
            current_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            if current_manifest == expected_manifest:
                manifest_matches = True
            else:
                exp_compat = copy.deepcopy(expected_manifest)
                for ch in exp_compat.get("chunks", []):
                    ch.pop("speech_input_hash", None)
                exp_compat.pop("manifest_sha256", None)
                exp_compat["manifest_sha256"] = sha256_json(exp_compat)
                if current_manifest == exp_compat:
                    manifest_matches = True
        except Exception:
            manifest_matches = False

    if not manifest_matches:
        if check_only:
            raise NarrationError(
                f"Manifest missing, stale, or mismatched for {doc.source_path} (locale={config.locale}) at {manifest_path}"
            )
        atomic_write_json(manifest_path, expected_manifest)

    # Clean up stale .mp3 files in page_audio_dir when not in check_only mode
    if not check_only and page_audio_dir.is_dir():
        for mp3_file in page_audio_dir.glob("*.mp3"):
            if mp3_file.name not in expected_audio_files:
                mp3_file.unlink(missing_ok=True)

    return expected_manifest


def resolve_locale_page_path(root: Path, page_rel: str, locale: str = DEFAULT_LOCALE) -> Path:
    """Resolve a page path for the requested locale (e.g. 'introduction.md' + 'pl' -> 'i18n/pl/introduction.md')."""
    norm_locale = (locale or DEFAULT_LOCALE).strip().lower()
    direct = (root / page_rel).resolve()
    if norm_locale == DEFAULT_LOCALE:
        return direct
    if page_rel.startswith(f"i18n/{norm_locale}/"):
        return direct
    localized = (root / "i18n" / norm_locale / page_rel).resolve()
    return localized


def default_audio_root_for_locale(root: Path, audio_dir_arg: str, locale: str = DEFAULT_LOCALE) -> Path:
    """Resolve the audio root directory for a locale ('audio' for en, 'audio/<locale>' for non-en)."""
    norm_locale = (locale or DEFAULT_LOCALE).strip().lower()
    base = (root / audio_dir_arg).resolve()
    if norm_locale == DEFAULT_LOCALE:
        return base
    # If the user already passed e.g. --audio-dir audio/pl, do not double-append
    if base.name.lower() == norm_locale:
        return base
    return (base / norm_locale).resolve()


def discover_enabled_pages(
    root: Path,
    requested_pages: list[str] | None = None,
    include_notebooks: bool = False,
    locale: str = DEFAULT_LOCALE,
    plan_path: Path | None = None,
    plan_needed_only: bool = False,
    narrated_only: bool = False,
) -> list[Path]:
    """Discover enabled documentation pages from myst.yml, explicit CLI arguments, or a localization plan."""
    norm_locale = (locale or DEFAULT_LOCALE).strip().lower()
    if requested_pages:
        pages: list[Path] = []
        for p_str in requested_pages:
            p = resolve_locale_page_path(root, p_str, norm_locale)
            if not p.is_file():
                raise NarrationError(f"Requested page does not exist for locale '{norm_locale}': {p_str} ({p})")
            pages.append(p)
        return pages

    if narrated_only:
        audio_root = default_audio_root_for_locale(root, "audio", norm_locale)
        pages = []
        if audio_root.is_dir():
            myst_path = root / "myst.yml"
            toc_files = (
                discover_toc_files(load_yaml_file(myst_path).get("project", {}).get("toc", []))
                if myst_path.is_file()
                else []
            )
            for m_path in sorted(audio_root.glob("*/manifest.json")):
                p_id = m_path.parent.name
                for rel_doc in toc_files:
                    if page_id_from_path(rel_doc) == p_id:
                        fpath = resolve_locale_page_path(root, rel_doc, norm_locale)
                        if fpath.is_file():
                            pages.append(fpath)
        return pages

    if plan_path or plan_needed_only:
        plan: dict[str, Any]
        if plan_path and plan_path.is_file():
            plan = json.loads(plan_path.read_text(encoding="utf-8"))
        else:
            from plan_localization import build_plan

            plan = build_plan(root, norm_locale)

        loc_data = plan.get("locales", {}).get(norm_locale, {})
        doc_entries = loc_data.get("documents", [])
        if plan_needed_only:
            selected_rel_paths = [
                d["document"]
                for d in doc_entries
                if "narrate" in d.get("actions", [])
            ]
        else:
            narrated_set = set(plan.get("narrated_documents", []))
            selected_rel_paths = [
                d["document"]
                for d in doc_entries
                if d.get("document") in narrated_set
            ]

        pages = []
        for rel in selected_rel_paths:
            fpath = resolve_locale_page_path(root, rel, norm_locale)
            if fpath.is_file():
                pages.append(fpath)
        return pages

    myst_path = root / "myst.yml"
    if not myst_path.is_file():
        raise NarrationError(f"Missing myst.yml in {root}")
    config = load_yaml_file(myst_path)
    toc = config.get("project", {}).get("toc", [])

    narration_mode = "all_except"
    opt_out_set: set[str] = set()
    allowlist_set: set[str] = set()
    try:
        lcfg = load_locales_config(root)
        pol = lcfg.get("localization", {}).get("narration", {})
        narration_mode = str(pol.get("mode", "all_except"))
        opt_out_set = set(pol.get("opt_out") or [])
        allowlist_set = set(lcfg.get("narrated_pages") or [])
    except Exception:
        pass

    discovered: list[Path] = []
    for rel_doc in discover_toc_files(toc):
        if narration_mode == "allowlist" and rel_doc not in allowlist_set:
            continue
        if narration_mode == "all_except" and rel_doc in opt_out_set:
            continue
        fpath = resolve_locale_page_path(root, rel_doc, norm_locale)
        if fpath.is_file() and (
            fpath.suffix == ".md" or (include_notebooks and fpath.suffix == ".ipynb")
        ):
            discovered.append(fpath)
    return discovered


def load_api_key_from_env_or_dotenv(root: Path) -> str | None:
    env_val = os.environ.get("GEMINI_API_KEY")
    if env_val:
        return env_val
    dotenv_path = root / ".env"
    if dotenv_path.is_file():
        for raw_line in dotenv_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            if k.startswith("export "):
                k = k[len("export ") :].strip()
            if k == "GEMINI_API_KEY":
                return v.strip().strip("'").strip('"')
    return None


def _sync_and_verify_target_dir(
    src_dir: Path,
    dst_dir: Path,
    manifest: dict[str, Any],
) -> None:
    dst_dir.mkdir(parents=True, exist_ok=True)
    required_files = ["manifest.json", manifest["transcript_file"]] + [
        ch["audio_file"] for ch in manifest["chunks"]
    ]
    for fname in required_files:
        src_file = src_dir / fname
        dst_file = dst_dir / fname
        if not src_file.is_file():
            raise NarrationError(f"Missing source audio artifact before publish: {src_file}")
        if not dst_file.is_file() or sha256_file(dst_file) != sha256_file(src_file):
            atomic_write_bytes(dst_file, src_file.read_bytes())

    pub_manifest_path = dst_dir / "manifest.json"
    pub_transcript_path = dst_dir / manifest["transcript_file"]
    if not pub_manifest_path.is_file() or not pub_transcript_path.is_file():
        raise NarrationError(f"Published manifest or transcript missing in {dst_dir}")

    pub_manifest = json.loads(pub_manifest_path.read_text(encoding="utf-8"))
    if pub_manifest != manifest:
        exp_compat = copy.deepcopy(manifest)
        for ch in exp_compat.get("chunks", []):
            ch.pop("speech_input_hash", None)
        exp_compat.pop("manifest_sha256", None)
        exp_compat["manifest_sha256"] = sha256_json(exp_compat)
        if pub_manifest != exp_compat:
            raise NarrationError(f"Published manifest mismatch in {pub_manifest_path}")
    if pub_manifest.get("locale") != manifest.get("locale"):
        raise NarrationError(f"Published manifest locale mismatch in {pub_manifest_path}")
    if sha256_file(pub_transcript_path) != manifest["transcript_sha256"] and (
        json.loads(pub_transcript_path.read_text(encoding="utf-8")).get("transcript_sha256")
        != manifest["transcript_sha256"]
    ):
        raise NarrationError(f"Published transcript checksum mismatch in {pub_transcript_path}")

    for ch in manifest["chunks"]:
        pub_mp3 = dst_dir / ch["audio_file"]
        if not pub_mp3.is_file():
            raise NarrationError(f"Published audio chunk missing: {pub_mp3}")
        if sha256_file(pub_mp3) != ch["audio_sha256"]:
            raise NarrationError(f"Published audio chunk SHA-256 mismatch: {pub_mp3}")


def publish_and_verify_build_assets(
    build_html_dir: Path,
    audio_root: Path,
    manifests: list[dict[str, Any]],
    config: NarrationConfig,
) -> None:
    """Ensure all validated audio assets, manifests, and transcripts exist in the built HTML directory."""
    if not build_html_dir.is_dir():
        raise NarrationError(f"Built HTML directory does not exist: {build_html_dir}")

    for manifest in manifests:
        page_id = manifest["page_id"]
        locale = manifest.get("locale", config.locale)
        src_dir = audio_root / page_id

        if locale == DEFAULT_LOCALE or build_html_dir.name.lower() == locale:
            target_dirs = [build_html_dir / "audio" / page_id]
        else:
            # Combined root _build/html: publish to both _build/html/<locale>/audio/<page_id>
            # and _build/html/audio/<locale>/<page_id> so both route prefixes resolve identically
            target_dirs = [
                build_html_dir / locale / "audio" / page_id,
                build_html_dir / "audio" / locale / page_id,
            ]

        for dst_dir in target_dirs:
            _sync_and_verify_target_dir(src_dir, dst_dir, manifest)


def _discover_enabled_locale_codes(root: Path) -> list[str]:
    locales_yml = root / "i18n" / "locales.yml"
    if not locales_yml.is_file():
        return [DEFAULT_LOCALE]
    try:
        tools_dir = str((root / "tools").resolve())
        if tools_dir not in sys.path:
            sys.path.insert(0, tools_dir)
        from i18n_utils import get_enabled_locales, load_locales_config

        cfg = load_locales_config(root)
        return list(get_enabled_locales(cfg).keys())
    except Exception:
        return [DEFAULT_LOCALE]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Build-time AI audio narration generator and validator for SoftCloud."
    )
    parser.add_argument(
        "--page",
        action="append",
        dest="pages",
        help="Relative path to a documentation page to process (may be specified multiple times).",
    )
    parser.add_argument(
        "--locale",
        default=os.environ.get("SOFTCLOUD_LOCALE", DEFAULT_LOCALE),
        help=f"Documentation locale code to process (default: {DEFAULT_LOCALE}).",
    )
    parser.add_argument(
        "--all-locales",
        action="store_true",
        help="Process all enabled locales defined in i18n/locales.yml.",
    )
    parser.add_argument(
        "--include-notebooks",
        action="store_true",
        help="Include .ipynb notebooks from myst.yml TOC when --page is not specified.",
    )
    parser.add_argument(
        "--audio-dir",
        default="audio",
        help="Root directory for generated audio assets, transcripts, and manifests (default: audio).",
    )
    parser.add_argument(
        "--offline",
        action="store_true",
        help="Explicitly run in pre-approved offline mode; requires all artifacts to exist and pass validation.",
    )
    parser.add_argument(
        "--check-only",
        action="store_true",
        help="Verify completeness, checksums, formats, and source hashes without writing or calling APIs.",
    )
    parser.add_argument(
        "--progressive",
        action="store_true",
        help="In --check-only mode, allow complete valid manifests from an earlier narration config awaiting reconciliation.",
    )
    parser.add_argument(
        "--verify-build-dir",
        default="",
        help="Verify and sync published static audio assets inside the built HTML directory (e.g. _build/html).",
    )
    parser.add_argument(
        "--plan",
        default="",
        help="Path to localization plan JSON file (from plan_localization.py).",
    )
    parser.add_argument(
        "--plan-needed",
        action="store_true",
        help="Only process pages that require narration work according to the localization plan.",
    )
    parser.add_argument(
        "--narrated-only",
        action="store_true",
        help="Only process pages that already have existing narration manifests on disk.",
    )
    parser.add_argument(
        "--text-model",
        default=None,
        help="Gemini text model for code explanations (defaults to voice config in i18n/locales.yml).",
    )
    parser.add_argument(
        "--tts-model",
        default=None,
        help="Gemini TTS model for speech synthesis (defaults to voice config in i18n/locales.yml).",
    )
    parser.add_argument(
        "--voice",
        default=None,
        help="Prebuilt voice name for TTS synthesis (defaults to voice config in i18n/locales.yml).",
    )
    parser.add_argument(
        "--mp3-bitrate",
        default=None,
        help="Target MP3 bitrate for TTS transcoding (defaults to voice config in i18n/locales.yml).",
    )
    parser.add_argument(
        "--language-code",
        default=None,
        help="Optional BCP-47 speechConfig.languageCode override (defaults to voice config in i18n/locales.yml).",
    )
    parser.add_argument(
        "--speech-style",
        default=None,
        help="Optional speechMetadata.style delivery instruction (defaults to voice config in i18n/locales.yml).",
    )
    args = parser.parse_args(argv)

    root = Path.cwd().resolve()

    offline_env = os.environ.get("SOFTCLOUD_AUDIO_OFFLINE", "")
    if offline_env and offline_env not in ("0", "1"):
        print(
            f"[ERROR] Invalid SOFTCLOUD_AUDIO_OFFLINE value: {offline_env!r} (expected '0' or '1')",
            file=sys.stderr,
        )
        return 1
    is_offline = args.offline or (offline_env == "1")

    target_locales = (
        _discover_enabled_locale_codes(root)
        if args.all_locales
        else [args.locale.strip().lower()]
    )

    try:
        client: GeminiClient | None = None
        if not args.check_only and not is_offline:
            raw_key = load_api_key_from_env_or_dotenv(root)
            if raw_key:
                api_key = GeminiClient.validate_api_key_format(raw_key)
                client = GeminiClient(api_key=api_key)

        for loc in target_locales:
            audio_root = default_audio_root_for_locale(root, args.audio_dir, loc)
            config = resolve_locale_narration_config(
                root=root,
                locale=loc,
                cli_text_model=args.text_model or os.environ.get("SOFTCLOUD_TEXT_MODEL"),
                cli_tts_model=args.tts_model or os.environ.get("SOFTCLOUD_TTS_MODEL"),
                cli_voice=args.voice or os.environ.get("SOFTCLOUD_TTS_VOICE"),
                cli_mp3_bitrate=args.mp3_bitrate or os.environ.get("SOFTCLOUD_MP3_BITRATE"),
                cli_language_code=args.language_code,
                cli_speech_style=args.speech_style,
            )

            plan_path_obj = Path(args.plan).resolve() if args.plan else None
            pages = discover_enabled_pages(
                root=root,
                requested_pages=args.pages,
                include_notebooks=args.include_notebooks,
                locale=loc,
                plan_path=plan_path_obj,
                plan_needed_only=args.plan_needed,
                narrated_only=args.narrated_only,
            )
            if not pages:
                if args.plan_needed:
                    print(f"All narration up-to-date for locale '{loc}'. Nothing to generate.")
                    continue
                raise NarrationError(f"No enabled documentation pages found to process for locale '{loc}'.")

            manifests: list[dict[str, Any]] = []
            for page_path in pages:
                rel = page_path.relative_to(root).as_posix()
                manifest = process_page(
                    source_path=page_path,
                    root=root,
                    audio_root=audio_root,
                    config=config,
                    client=client,
                    check_only=args.check_only,
                    offline_mode=is_offline,
                    progressive=args.progressive,
                )
                manifests.append(manifest)
                pending_recon = manifest.get("config_hash") != config.config_hash()
                mode_label = (
                    "Verified (pending reconciliation)"
                    if (args.check_only and pending_recon)
                    else ("Verified" if (args.check_only or is_offline) else "Generated/Validated")
                )
                audio_rel_dir = audio_root.relative_to(root).as_posix()
                print(
                    f"{mode_label} narration [{loc}] for {rel} -> "
                    f"{audio_rel_dir}/{manifest['page_id']}/ "
                    f"({manifest['total_chunks']} chunks, {manifest['total_duration_seconds']:.2f}s)"
                )

            if args.verify_build_dir:
                build_dir = (root / args.verify_build_dir).resolve()
                publish_and_verify_build_assets(
                    build_html_dir=build_dir,
                    audio_root=audio_root,
                    manifests=manifests,
                    config=config,
                )
                print(
                    f"Verified published static audio assets [{loc}] in {build_dir.relative_to(root)} "
                    f"for {len(manifests)} page(s)"
                )

    except NarrationError as exc:
        if getattr(args, "plan_needed", False) and any(
            k in str(exc).lower() for k in ("429", "503", "quota", "rate-limit", "capacity", "demand")
        ):
            print(
                f"::warning title=Narration Quota Exhausted::Gemini API rate limit or quota exceeded during narration: {exc}",
                file=sys.stderr,
            )
            return 0
        print(f"[NARRATION FAILURE] {exc}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"[UNEXPECTED NARRATION ERROR] {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
