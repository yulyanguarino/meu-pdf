"""Builds the final PDF from the working document sent by the frontend."""

from __future__ import annotations

import base64
import html
from collections.abc import Callable
from pathlib import Path

import pymupdf

from app.models.schemas import (
    EditObject,
    HighlightObject,
    ImageObject,
    InkObject,
    LineObject,
    NoteObject,
    PageSpec,
    ShapeObject,
    StampObject,
    TextEditObject,
    TextObject,
)
from app.services.document_store import DocumentError, DocumentStore

DEFAULT_PAGE_SIZE = (595.0, 842.0)  # A4 in points

_CSS_FAMILY = {"sans": "sans-serif", "serif": "serif", "mono": "monospace"}
_BASE14 = {
    # (family, bold, italic) -> base-14 font name understood by PyMuPDF
    ("sans", False, False): "helv",
    ("sans", True, False): "hebo",
    ("sans", False, True): "heit",
    ("sans", True, True): "hebi",
    ("serif", False, False): "tiro",
    ("serif", True, False): "tibo",
    ("serif", False, True): "tiit",
    ("serif", True, True): "tibi",
    ("mono", False, False): "cour",
    ("mono", True, False): "cobo",
    ("mono", False, True): "coit",
    ("mono", True, True): "cobi",
}


class BuildError(Exception):
    pass


def build_document(store: DocumentStore, pages: list[PageSpec]) -> pymupdf.Document:
    """Assembles a new document following `pages` and applies all edits."""
    if not pages:
        raise BuildError("O documento precisa ter pelo menos uma página")

    out = pymupdf.open()
    sources: dict[str, pymupdf.Document] = {}
    try:
        for spec in pages:
            if spec.kind == "blank":
                width, height = spec.width or DEFAULT_PAGE_SIZE[0], spec.height or DEFAULT_PAGE_SIZE[1]
                out.new_page(width=width, height=height)
                base_rotation = 0
            else:
                if spec.doc_id is None or spec.index is None:
                    raise BuildError("Página sem documento de origem")
                src = sources.get(spec.doc_id)
                if src is None:
                    try:
                        src = store.open(spec.doc_id)
                    except DocumentError as exc:
                        raise BuildError(str(exc)) from exc
                    sources[spec.doc_id] = src
                if not 0 <= spec.index < src.page_count:
                    raise BuildError(f"Página {spec.index + 1} não existe no documento de origem")
                out.insert_pdf(src, from_page=spec.index, to_page=spec.index)
                base_rotation = src[spec.index].rotation

            page = out[-1]
            # Edits are expressed in unrotated coordinates: work with rotation 0
            # and restore the final rotation afterwards.
            page.set_rotation(0)
            apply_objects(page, spec.objects)
            page.set_rotation((base_rotation + spec.rotation) % 360)
    except Exception:
        out.close()
        raise
    finally:
        for src in sources.values():
            src.close()
    return out


def save_document(doc: pymupdf.Document, path: str | Path | None = None) -> bytes | None:
    """Saves to `path` (returns None) or returns the PDF bytes."""
    options = {"garbage": 3, "deflate": True}
    if path is None:
        return doc.tobytes(**options)
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(target.suffix + ".tmp")
    doc.save(tmp, **options)
    tmp.replace(target)
    return None


def apply_objects(page: pymupdf.Page, objects: list[EditObject]) -> None:
    # Text replacements first: redactions would otherwise also wipe new content.
    edits = [o for o in objects if isinstance(o, TextEditObject)]
    if edits:
        _apply_text_edits(page, edits)
    for obj in objects:
        if isinstance(obj, TextEditObject):
            continue
        handler = _HANDLERS.get(type(obj))
        if handler:
            handler(page, obj)


# --- handlers -----------------------------------------------------------------


def _decode_data_url(data_url: str) -> bytes:
    _, _, payload = data_url.partition(",")
    try:
        return base64.b64decode(payload or data_url)
    except ValueError as exc:
        raise BuildError("Imagem inválida") from exc


def _ccw(clockwise: int) -> int:
    """Edit objects use clockwise rotation (like CSS); PyMuPDF expects counterclockwise."""
    return (360 - clockwise) % 360


def _hex(color: tuple[float, float, float]) -> str:
    return "#" + "".join(f"{max(0, min(255, round(c * 255))):02x}" for c in color)


def _html_text(
    text: str,
    *,
    family: str,
    size: float,
    color: tuple[float, float, float],
    bold: bool = False,
    italic: bool = False,
    align: str = "left",
) -> tuple[str, str]:
    body = html.escape(text).replace("\n", "<br>")
    css = (
        "* { margin: 0; padding: 0; }"
        f"div {{ font-family: {_CSS_FAMILY.get(family, 'sans-serif')}; font-size: {size}px;"
        f" color: {_hex(color)}; text-align: {align}; line-height: 1.2;"
        f" font-weight: {'bold' if bold else 'normal'};"
        f" font-style: {'italic' if italic else 'normal'}; }}"
    )
    return f"<div>{body}</div>", css


def _text(page: pymupdf.Page, obj: TextObject) -> None:
    if not obj.text.strip():
        return
    content, css = _html_text(
        obj.text,
        family=obj.font_family,
        size=obj.font_size,
        color=obj.color,
        bold=obj.bold,
        italic=obj.italic,
        align=obj.align,
    )
    page.insert_htmlbox(pymupdf.Rect(obj.rect), content, css=css, rotate=_ccw(obj.rotate))


def _image(page: pymupdf.Page, obj: ImageObject) -> None:
    data = _decode_data_url(obj.data_url)
    rect = pymupdf.Rect(obj.rect)
    if obj.opacity < 1:
        pix = pymupdf.Pixmap(data)
        if not pix.alpha:
            pix = pymupdf.Pixmap(pix, 1)
        alpha = bytearray(pix.samples_mv[pix.n - 1 :: pix.n])
        pix.set_alpha(bytes(round(a * obj.opacity) for a in alpha))
        page.insert_image(rect, pixmap=pix, keep_proportion=False, rotate=_ccw(obj.rotate))
    else:
        page.insert_image(rect, stream=data, keep_proportion=False, rotate=_ccw(obj.rotate))


def _stamp(page: pymupdf.Page, obj: StampObject) -> None:
    rect = pymupdf.Rect(obj.rect)
    border = max(1.5, min(rect.width, rect.height) * 0.05)
    page.draw_rect(rect, color=obj.color, width=border, radius=0.12)
    sideways = obj.rotate in (90, 270)
    # Width/height as seen by the reader (the box may be turned sideways).
    length, thickness = (rect.height, rect.width) if sideways else (rect.width, rect.height)
    font_size = max(6.0, min(thickness * 0.5, length / max(1, len(obj.text)) * 1.6))
    content, css = _html_text(
        obj.text.upper(), family="sans", size=font_size, color=obj.color, bold=True, align="center"
    )
    pad = (thickness - font_size * 1.2) / 2
    if obj.rotate == 0:
        inner = pymupdf.Rect(rect.x0, rect.y0 + pad, rect.x1, rect.y1)
    elif obj.rotate == 180:
        inner = pymupdf.Rect(rect.x0, rect.y0, rect.x1, rect.y1 - pad)
    elif obj.rotate == 90:
        inner = pymupdf.Rect(rect.x0, rect.y0, rect.x1 - pad, rect.y1)
    else:
        inner = pymupdf.Rect(rect.x0 + pad, rect.y0, rect.x1, rect.y1)
    page.insert_htmlbox(inner, content, css=css, rotate=_ccw(obj.rotate))


def _ink(page: pymupdf.Page, obj: InkObject) -> None:
    paths = [[(float(x), float(y)) for x, y in path] for path in obj.paths if len(path) >= 2]
    if not paths:
        return
    annot = page.add_ink_annot(paths)
    annot.set_colors(stroke=obj.color)
    annot.set_border(width=obj.width)
    annot.set_opacity(obj.opacity)
    annot.update()


def _shape(page: pymupdf.Page, obj: ShapeObject) -> None:
    rect = pymupdf.Rect(obj.rect).normalize()
    if rect.is_empty:
        return
    annot = page.add_rect_annot(rect) if obj.type == "rect" else page.add_circle_annot(rect)
    annot.set_colors(stroke=obj.stroke, fill=obj.fill)
    annot.set_border(width=obj.width)
    annot.set_opacity(obj.opacity)
    annot.update()


def _line(page: pymupdf.Page, obj: LineObject) -> None:
    annot = page.add_line_annot(pymupdf.Point(obj.start), pymupdf.Point(obj.end))
    annot.set_colors(stroke=obj.stroke, fill=obj.stroke)
    annot.set_border(width=obj.width)
    if obj.type == "arrow":
        annot.set_line_ends(pymupdf.PDF_ANNOT_LE_NONE, pymupdf.PDF_ANNOT_LE_CLOSED_ARROW)
    annot.set_opacity(obj.opacity)
    annot.update()


def _highlight(page: pymupdf.Page, obj: HighlightObject) -> None:
    rects = [pymupdf.Rect(r) for r in obj.rects if not pymupdf.Rect(r).is_empty]
    if not rects:
        return
    annot = page.add_highlight_annot(rects)
    annot.set_colors(stroke=obj.color)
    annot.set_opacity(obj.opacity)
    annot.update()


def _note(page: pymupdf.Page, obj: NoteObject) -> None:
    annot = page.add_text_annot(pymupdf.Point(obj.point), obj.text, icon="Comment")
    annot.set_info(title=obj.author or "NossoPDF", content=obj.text)
    annot.set_colors(stroke=obj.color)
    annot.update()


def _apply_text_edits(page: pymupdf.Page, edits: list[TextEditObject]) -> None:
    for edit in edits:
        page.add_redact_annot(pymupdf.Rect(edit.bbox))
    page.apply_redactions(
        images=pymupdf.PDF_REDACT_IMAGE_NONE,
        graphics=pymupdf.PDF_REDACT_LINE_ART_NONE,
    )
    for edit in edits:
        if not edit.text:
            continue
        fontname = _BASE14[(edit.font_family, edit.bold, edit.italic)]
        try:
            page.insert_text(
                pymupdf.Point(edit.origin),
                edit.text,
                fontsize=edit.font_size,
                fontname=fontname,
                color=edit.color,
            )
        except Exception:
            # Characters outside the base-14 encoding: fall back to the HTML engine.
            content, css = _html_text(
                edit.text,
                family=edit.font_family,
                size=edit.font_size,
                color=edit.color,
                bold=edit.bold,
                italic=edit.italic,
            )
            box = pymupdf.Rect(edit.bbox)
            box.x1 = page.rect.x1
            page.insert_htmlbox(box, content, css=css)


_HANDLERS: dict[type, Callable[[pymupdf.Page, object], None]] = {
    TextObject: _text,
    ImageObject: _image,
    StampObject: _stamp,
    InkObject: _ink,
    ShapeObject: _shape,
    LineObject: _line,
    HighlightObject: _highlight,
    NoteObject: _note,
}
