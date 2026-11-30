"""Signatures and stamps saved by the user."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import get_db
from app.models.schemas import Signature, SignatureIn, Stamp, StampIn
from app.storage.db import Database

router = APIRouter(tags=["assets"])

Db = Annotated[Database, Depends(get_db)]

MAX_SIGNATURE_CHARS = 5 * 1024 * 1024


@router.get("/signatures", response_model=list[Signature])
def list_signatures(db: Db) -> list[Signature]:
    return db.list_signatures()


@router.post("/signatures", response_model=Signature, status_code=201)
def add_signature(body: SignatureIn, db: Db) -> Signature:
    if not body.data_url.startswith("data:image/"):
        raise HTTPException(400, "A assinatura deve ser uma imagem")
    if len(body.data_url) > MAX_SIGNATURE_CHARS:
        raise HTTPException(413, "Imagem da assinatura muito grande")
    return db.add_signature(body)


@router.delete("/signatures/{sig_id}", status_code=204)
def delete_signature(sig_id: int, db: Db) -> None:
    if not db.delete_signature(sig_id):
        raise HTTPException(404, "Assinatura não encontrada")


@router.get("/stamps", response_model=list[Stamp])
def list_stamps(db: Db) -> list[Stamp]:
    return db.list_stamps()


@router.post("/stamps", response_model=Stamp, status_code=201)
def add_stamp(body: StampIn, db: Db) -> Stamp:
    text = body.text.strip()
    if not text or len(text) > 40:
        raise HTTPException(400, "O texto do carimbo deve ter de 1 a 40 caracteres")
    return db.add_stamp(StampIn(text=text, color=body.color))


@router.delete("/stamps/{stamp_id}", status_code=204)
def delete_stamp(stamp_id: int, db: Db) -> None:
    if not db.delete_stamp(stamp_id):
        raise HTTPException(404, "Carimbo não encontrado")
