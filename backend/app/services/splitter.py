"""Splits a working document into several PDF files."""

from __future__ import annotations

import io
import re
import zipfile
from pathlib import Path

from app.models.schemas import PageSpec
from app.services.document_store import DocumentStore
from app.services.pdf_builder import BuildError, build_document, save_document

_SAFE = re.compile(r'[<>:"/\\|?*\x00-\x1f]')


def _safe_name(name: str) -> str:
    cleaned = _SAFE.sub("_", name).strip(" .")
    return cleaned or "documento"


def _parts(pages: list[PageSpec], ranges: list[tuple[int, int]]) -> list[tuple[str, list[PageSpec]]]:
    if not ranges:
        raise BuildError("Informe ao menos um intervalo")
    parts = []
    for start, end in ranges:
        if start > end or start < 0 or end >= len(pages):
            raise BuildError(f"Intervalo inválido: {start + 1}-{end + 1}")
        label = f"{start + 1}" if start == end else f"{start + 1}-{end + 1}"
        parts.append((label, pages[start : end + 1]))
    return parts


def split_to_folder(
    store: DocumentStore,
    pages: list[PageSpec],
    ranges: list[tuple[int, int]],
    output_dir: str,
    base_name: str,
) -> list[str]:
    folder = Path(output_dir)
    folder.mkdir(parents=True, exist_ok=True)
    base = _safe_name(base_name)
    written = []
    for label, subset in _parts(pages, ranges):
        target = folder / f"{base}_p{label}.pdf"
        doc = build_document(store, subset)
        try:
            save_document(doc, target)
        finally:
            doc.close()
        written.append(str(target))
    return written


def split_to_zip(
    store: DocumentStore, pages: list[PageSpec], ranges: list[tuple[int, int]], base_name: str
) -> bytes:
    base = _safe_name(base_name)
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for label, subset in _parts(pages, ranges):
            doc = build_document(store, subset)
            try:
                archive.writestr(f"{base}_p{label}.pdf", save_document(doc) or b"")
            finally:
                doc.close()
    return buffer.getvalue()
