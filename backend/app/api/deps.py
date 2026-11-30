"""Shared dependencies for the API routers."""

from __future__ import annotations

from fastapi import Request

from app.services.document_store import DocumentStore
from app.storage.db import Database


def get_store(request: Request) -> DocumentStore:
    return request.app.state.store


def get_db(request: Request) -> Database:
    return request.app.state.db
