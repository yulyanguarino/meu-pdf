from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response

from app.api.deps import get_db, get_store
from app.models.schemas import (
    DocumentInfo,
    ExportRequest,
    OpenPathRequest,
    RecentFile,
    SplitRequest,
    TextSpan,
)
from app.services.document_store import DocumentError, DocumentStore
from app.services.pdf_builder import BuildError, build_document, save_document
from app.services.splitter import split_to_folder, split_to_zip
from app.services.text_extract import extract_spans
from app.storage.db import Database

router = APIRouter(tags=["documents"])

Store = Annotated[DocumentStore, Depends(get_store)]
Db = Annotated[Database, Depends(get_db)]

MAX_UPLOAD = 500 * 1024 * 1024


@router.post("/documents", response_model=DocumentInfo)
async def upload_document(store: Store, file: Annotated[UploadFile, File()]) -> DocumentInfo:
    data = await file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "Arquivo muito grande (máx. 500 MB)")
    try:
        return store.add_bytes(data, file.filename or "documento.pdf")
    except DocumentError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/documents/open-path", response_model=DocumentInfo)
def open_path(body: OpenPathRequest, store: Store, db: Db) -> DocumentInfo:
    try:
        info = store.add_path(body.path)
    except DocumentError as exc:
        raise HTTPException(400, str(exc)) from exc
    except OSError as exc:
        raise HTTPException(400, f"Não foi possível ler o arquivo: {exc.strerror}") from exc
    db.touch_recent(body.path, info.name)
    return info


@router.get("/documents/{doc_id}/file")
def document_file(doc_id: str, store: Store) -> FileResponse:
    try:
        doc = store.get(doc_id)
    except DocumentError as exc:
        raise HTTPException(404, str(exc)) from exc
    return FileResponse(doc.path, media_type="application/pdf")


@router.delete("/documents/{doc_id}", status_code=204)
def close_document(doc_id: str, store: Store) -> None:
    store.remove(doc_id)


@router.get("/documents/{doc_id}/pages/{index}/text", response_model=list[TextSpan])
def page_text(doc_id: str, index: int, store: Store) -> list[TextSpan]:
    try:
        doc = store.open(doc_id)
    except DocumentError as exc:
        raise HTTPException(404, str(exc)) from exc
    try:
        if not 0 <= index < doc.page_count:
            raise HTTPException(404, "Página não encontrada")
        return extract_spans(doc, index)
    finally:
        doc.close()


@router.post("/export")
def export(body: ExportRequest, store: Store, db: Db) -> Response:
    try:
        doc = build_document(store, body.pages)
    except BuildError as exc:
        raise HTTPException(400, str(exc)) from exc
    try:
        if body.output_path:
            try:
                save_document(doc, body.output_path)
            except OSError as exc:
                raise HTTPException(400, f"Não foi possível salvar: {exc.strerror or exc}") from exc
            name = body.output_path.replace("\\", "/").rsplit("/", 1)[-1]
            db.touch_recent(body.output_path, name)
            return Response(status_code=204)
        data = save_document(doc) or b""
        return Response(data, media_type="application/pdf")
    finally:
        doc.close()


@router.post("/split")
def split(body: SplitRequest, store: Store) -> Response:
    try:
        if body.output_dir:
            files = split_to_folder(store, body.pages, body.ranges, body.output_dir, body.base_name)
            return JSONResponse({"files": files})
        data = split_to_zip(store, body.pages, body.ranges, body.base_name)
        return Response(data, media_type="application/zip")
    except BuildError as exc:
        raise HTTPException(400, str(exc)) from exc
    except OSError as exc:
        raise HTTPException(400, f"Não foi possível salvar: {exc.strerror or exc}") from exc


@router.get("/recents", response_model=list[RecentFile])
def recents(db: Db) -> list[RecentFile]:
    return db.list_recents()


@router.delete("/recents", status_code=204)
def remove_recent(path: str, db: Db) -> None:
    db.remove_recent(path)
