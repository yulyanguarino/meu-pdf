"""Extracts editable text runs from a page (unrotated coordinates)."""

from __future__ import annotations

import pymupdf

from app.models.schemas import TextSpan

_FLAG_ITALIC = 1 << 1
_FLAG_SERIF = 1 << 2
_FLAG_MONO = 1 << 3
_FLAG_BOLD = 1 << 4


def _family(font: str, flags: int) -> str:
    name = font.lower()
    if flags & _FLAG_MONO or "courier" in name or "mono" in name:
        return "mono"
    if flags & _FLAG_SERIF or "times" in name or "serif" in name and "sans" not in name:
        return "serif"
    return "sans"


def _rgb(srgb: int) -> tuple[float, float, float]:
    return (((srgb >> 16) & 255) / 255, ((srgb >> 8) & 255) / 255, (srgb & 255) / 255)


def extract_spans(doc: pymupdf.Document, page_index: int) -> list[TextSpan]:
    page = doc[page_index]
    page.set_rotation(0)  # in-memory only: coordinates must match the unrotated view
    data = page.get_text("dict", flags=pymupdf.TEXTFLAGS_TEXT)
    spans: list[TextSpan] = []
    for block in data["blocks"]:
        for line in block.get("lines", []):
            if line["dir"] != (1.0, 0.0):
                continue  # rotated text is not editable for now
            for span in line["spans"]:
                text = span["text"]
                if not text.strip():
                    continue
                flags = span["flags"]
                font = span["font"]
                lower = font.lower()
                spans.append(
                    TextSpan(
                        text=text,
                        bbox=tuple(span["bbox"]),
                        origin=tuple(span["origin"]),
                        font=font,
                        font_family=_family(font, flags),
                        font_size=round(span["size"], 2),
                        bold=bool(flags & _FLAG_BOLD) or "bold" in lower,
                        italic=bool(flags & _FLAG_ITALIC) or "italic" in lower or "oblique" in lower,
                        color=_rgb(span["color"]),
                    )
                )
    return spans
