"""Keeps track of the source PDFs opened in this session.

Every opened file is copied into the workspace folder so the user can save
over the original without breaking the documents still being edited.
"""

from __future__ import annotations

import shutil
import threading
import uuid
from dataclasses import dataclass
from pathlib import Path

import pymupdf

from app.models.schemas import DocumentInfo, PageInfo


class DocumentError(Exception):
    """Raised when a document cannot be opened or found."""


@dataclass
class StoredDocument:
    id: str
    name: str
    path: Path  # copy inside the workspace
    original_path: str | None


class DocumentStore:
    def __init__(self, workspace: Path) -> None:
        self._workspace = workspace
        self._docs: dict[str, StoredDocument] = {}
        self._lock = threading.Lock()

    def clear_workspace(self) -> None:
        if self._workspace.exists():
            shutil.rmtree(self._workspace, ignore_errors=True)
        self._workspace.mkdir(parents=True, exist_ok=True)

    def add_bytes(self, data: bytes, name: str, original_path: str | None = None) -> DocumentInfo:
        info = self._inspect(data)
        doc_id = uuid.uuid4().hex
        path = self._workspace / f"{doc_id}.pdf"
        path.write_bytes(data)
        with self._lock:
            self._docs[doc_id] = StoredDocument(doc_id, name, path, original_path)
        return DocumentInfo(
            id=doc_id,
            name=name,
            page_count=len(info),
            pages=info,
            path=original_path,
        )

    def add_path(self, path: str) -> DocumentInfo:
        src = Path(path)
        if not src.is_file():
            raise DocumentError(f"Arquivo não encontrado: {path}")
        return self.add_bytes(src.read_bytes(), src.name, str(src))

    def get(self, doc_id: str) -> StoredDocument:
        with self._lock:
            doc = self._docs.get(doc_id)
        if doc is None:
            raise DocumentError("Documento não encontrado")
        return doc

    def open(self, doc_id: str) -> pymupdf.Document:
        return pymupdf.open(self.get(doc_id).path)

    def remove(self, doc_id: str) -> None:
        with self._lock:
            doc = self._docs.pop(doc_id, None)
        if doc:
            doc.path.unlink(missing_ok=True)

    @staticmethod
    def _inspect(data: bytes) -> list[PageInfo]:
        try:
            doc = pymupdf.open(stream=data, filetype="pdf")
        except Exception as exc:  # pymupdf raises several exception types
            raise DocumentError("O arquivo não é um PDF válido") from exc
        try:
            if doc.needs_pass:
                raise DocumentError("PDF protegido por senha não é suportado ainda")
            pages = []
            for page in doc:
                box = page.cropbox
                pages.append(PageInfo(width=box.width, height=box.height, rotation=page.rotation))
            return pages
        finally:
            doc.close()
