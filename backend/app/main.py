"""FastAPI application factory."""

from __future__ import annotations

import hmac
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api import assets, documents
from app.config import Settings, settings_from_env
from app.services.document_store import DocumentStore
from app.storage.db import Database

VERSION = "0.1.0"
TOKEN_HEADER = "x-nossopdf-token"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or settings_from_env()
    settings.ensure_dirs()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.store.clear_workspace()
        yield
        app.state.db.close()
        app.state.store.clear_workspace()

    app = FastAPI(title="NossoPDF API", version=VERSION, lifespan=lifespan)
    app.state.settings = settings
    app.state.store = DocumentStore(settings.workspace_dir)
    app.state.db = Database(settings.db_path)

    if settings.token:
        expected = settings.token

        @app.middleware("http")
        async def require_token(request: Request, call_next):
            if request.url.path.startswith("/api/") and request.url.path != "/api/health":
                given = request.headers.get(TOKEN_HEADER, "")
                if not hmac.compare_digest(given, expected):
                    return JSONResponse({"detail": "Não autorizado"}, status_code=401)
            return await call_next(request)
    else:
        # Development: the Vite dev server runs on another port.
        app.add_middleware(
            CORSMiddleware,
            allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
            allow_methods=["*"],
            allow_headers=["*"],
        )

    api = APIRouter(prefix="/api")

    @api.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "version": VERSION}

    api.include_router(documents.router)
    api.include_router(assets.router)
    app.include_router(api)

    if settings.static_dir and settings.static_dir.is_dir():
        app.mount("/", StaticFiles(directory=settings.static_dir, html=True), name="frontend")

    return app
