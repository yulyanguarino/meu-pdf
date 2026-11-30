from __future__ import annotations

import io
import zipfile

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from tests.conftest import make_pdf, read_pdf


def page_spec(doc_id: str, index: int, rotation: int = 0, objects=None) -> dict:
    return {"kind": "doc", "doc_id": doc_id, "index": index, "rotation": rotation, "objects": objects or []}


def test_health(client):
    assert client.get("/api/health").json()["status"] == "ok"


def test_upload_returns_page_info(upload):
    info = upload(make_pdf(2, size=(300, 400)))
    assert info["page_count"] == 2
    assert info["pages"][0] == {"width": 300, "height": 400, "rotation": 0}


def test_upload_rejects_non_pdf(client):
    res = client.post("/api/documents", files={"file": ("x.pdf", b"not a pdf", "application/pdf")})
    assert res.status_code == 400


def test_open_path_and_recents(client, tmp_path):
    path = tmp_path / "contrato.pdf"
    path.write_bytes(make_pdf(1))
    res = client.post("/api/documents/open-path", json={"path": str(path)})
    assert res.status_code == 200
    assert res.json()["name"] == "contrato.pdf"
    recents = client.get("/api/recents").json()
    assert recents[0]["path"] == str(path)


def test_open_missing_path(client, tmp_path):
    res = client.post("/api/documents/open-path", json={"path": str(tmp_path / "nada.pdf")})
    assert res.status_code == 400


def test_export_reorders_deletes_rotates_and_merges(client, upload):
    a = upload(make_pdf(3, label="A"))
    b = upload(make_pdf(2, label="B", rotation=90))
    pages = [
        page_spec(a["id"], 2),
        page_spec(b["id"], 0, rotation=90),
        page_spec(a["id"], 0, rotation=270),
        {"kind": "blank", "width": 200, "height": 300},
    ]
    res = client.post("/api/export", json={"pages": pages})
    assert res.status_code == 200
    doc = read_pdf(res.content)
    assert doc.page_count == 4
    assert "A 3" in doc[0].get_text()
    assert "B 1" in doc[1].get_text()
    assert doc[1].rotation == 180  # 90 from source + 90 from user
    assert doc[2].rotation == 270
    assert doc[3].get_text().strip() == ""
    assert (doc[3].rect.width, doc[3].rect.height) == (200, 300)


def test_export_to_path(client, upload, tmp_path):
    a = upload(make_pdf(2))
    target = tmp_path / "out" / "final.pdf"
    res = client.post("/api/export", json={"pages": [page_spec(a["id"], 1)], "output_path": str(target)})
    assert res.status_code == 204
    assert read_pdf(target.read_bytes()).page_count == 1


def test_export_requires_pages(client):
    assert client.post("/api/export", json={"pages": []}).status_code == 400


def test_export_unknown_document(client):
    res = client.post("/api/export", json={"pages": [page_spec("missing", 0)]})
    assert res.status_code == 400


def test_export_applies_annotations(client, upload):
    a = upload(make_pdf(1))
    objects = [
        {"type": "text", "rect": [50, 200, 400, 260], "text": "Olá, ação!", "font_size": 18},
        {"type": "ink", "paths": [[[10, 10], [50, 50], [90, 20]]], "color": [1, 0, 0]},
        {"type": "rect", "rect": [100, 300, 200, 400]},
        {"type": "ellipse", "rect": [220, 300, 320, 400], "fill": [0, 0, 1]},
        {"type": "line", "start": [10, 500], "end": [200, 500]},
        {"type": "arrow", "start": [10, 550], "end": [200, 550]},
        {"type": "highlight", "rects": [[70, 80, 200, 105]]},
        {"type": "note", "point": [500, 50], "text": "Revisar", "author": "Ana"},
        {"type": "stamp", "rect": [350, 600, 550, 660], "text": "Aprovado"},
    ]
    res = client.post("/api/export", json={"pages": [page_spec(a["id"], 0, objects=objects)]})
    assert res.status_code == 200, res.text
    page = read_pdf(res.content)[0]
    text = page.get_text()
    assert "Olá, ação!" in text
    assert "APROVADO" in text
    kinds = sorted(annot.type[1] for annot in page.annots())
    assert kinds == sorted(["Ink", "Square", "Circle", "Line", "Line", "Highlight", "Text"])


def test_export_image_and_signature(client, upload):
    import base64

    import pymupdf

    pix = pymupdf.Pixmap(pymupdf.csRGB, pymupdf.IRect(0, 0, 4, 4), False)
    pix.clear_with(200)
    data_url = "data:image/png;base64," + base64.b64encode(pix.tobytes("png")).decode()
    a = upload(make_pdf(1))
    objects = [
        {"type": "image", "rect": [10, 10, 110, 110], "data_url": data_url},
        {"type": "signature", "rect": [10, 200, 110, 250], "data_url": data_url, "opacity": 0.5},
    ]
    res = client.post("/api/export", json={"pages": [page_spec(a["id"], 0, objects=objects)]})
    assert res.status_code == 200, res.text
    assert len(read_pdf(res.content)[0].get_images()) == 2


def test_annotations_on_rotated_page_use_unrotated_coordinates(client, upload):
    a = upload(make_pdf(1, rotation=90))
    objects = [{"type": "rect", "rect": [100, 100, 200, 150]}]
    res = client.post("/api/export", json={"pages": [page_spec(a["id"], 0, objects=objects)]})
    page = read_pdf(res.content)[0]
    assert page.rotation == 90
    page.set_rotation(0)
    rect = next(page.annots()).rect
    assert abs(rect.x0 - 99) < 2 and abs(rect.y0 - 99) < 2


def test_text_spans_and_text_edit(client, upload):
    a = upload(make_pdf(1))
    spans = client.get(f"/api/documents/{a['id']}/pages/0/text").json()
    assert spans[0]["text"] == "Pagina 1"
    assert spans[0]["font_family"] == "sans"
    span = spans[0]
    edit = {
        "type": "text_edit",
        "bbox": span["bbox"],
        "origin": span["origin"],
        "text": "Contrato 2026",
        "font_size": span["font_size"],
        "font_family": span["font_family"],
    }
    res = client.post("/api/export", json={"pages": [page_spec(a["id"], 0, objects=[edit])]})
    text = read_pdf(res.content)[0].get_text()
    assert "Contrato 2026" in text
    assert "Pagina 1" not in text


def test_split_zip_and_folder(client, upload, tmp_path):
    a = upload(make_pdf(5))
    pages = [page_spec(a["id"], i) for i in range(5)]
    res = client.post("/api/split", json={"pages": pages, "ranges": [[0, 1], [4, 4]], "base_name": "rel"})
    assert res.status_code == 200
    names = zipfile.ZipFile(io.BytesIO(res.content)).namelist()
    assert names == ["rel_p1-2.pdf", "rel_p5.pdf"]

    res = client.post(
        "/api/split",
        json={"pages": pages, "ranges": [[2, 4]], "output_dir": str(tmp_path / "parts"), "base_name": "a/b"},
    )
    files = res.json()["files"]
    assert len(files) == 1 and files[0].endswith("a_b_p3-5.pdf")
    assert read_pdf(open(files[0], "rb").read()).page_count == 3


def test_split_invalid_range(client, upload):
    a = upload(make_pdf(2))
    pages = [page_spec(a["id"], i) for i in range(2)]
    res = client.post("/api/split", json={"pages": pages, "ranges": [[0, 5]]})
    assert res.status_code == 400


def test_token_required_when_configured(tmp_path):
    app = create_app(Settings(data_dir=tmp_path / "d", token="segredo"))
    with TestClient(app) as c:
        assert c.get("/api/health").status_code == 200
        assert c.get("/api/stamps").status_code == 401
        assert c.get("/api/stamps", headers={"x-nossopdf-token": "segredo"}).status_code == 200
