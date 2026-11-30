from __future__ import annotations

import pymupdf
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def make_pdf(pages: int = 3, *, rotation: int = 0, size=(595, 842), label: str = "Pagina") -> bytes:
    doc = pymupdf.open()
    for i in range(pages):
        page = doc.new_page(width=size[0], height=size[1])
        page.insert_text((72, 100), f"{label} {i + 1}", fontsize=20, fontname="helv")
        if rotation:
            page.set_rotation(rotation)
    data = doc.tobytes()
    doc.close()
    return data


@pytest.fixture
def client(tmp_path):
    app = create_app(Settings(data_dir=tmp_path / "data"))
    with TestClient(app) as c:
        yield c


@pytest.fixture
def upload(client):
    def _upload(data: bytes, name: str = "teste.pdf") -> dict:
        res = client.post("/api/documents", files={"file": (name, data, "application/pdf")})
        assert res.status_code == 200, res.text
        return res.json()

    return _upload


def read_pdf(data: bytes) -> pymupdf.Document:
    return pymupdf.open(stream=data, filetype="pdf")
