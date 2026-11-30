from __future__ import annotations

DATA_URL = "data:image/png;base64,iVBORw0KGgo="


def test_signature_crud(client):
    assert client.get("/api/signatures").json() == []
    created = client.post("/api/signatures", json={"name": "Minha", "data_url": DATA_URL})
    assert created.status_code == 201
    sig = created.json()
    assert sig["name"] == "Minha"
    assert client.get("/api/signatures").json()[0]["id"] == sig["id"]
    assert client.delete(f"/api/signatures/{sig['id']}").status_code == 204
    assert client.delete(f"/api/signatures/{sig['id']}").status_code == 404


def test_signature_must_be_image(client):
    res = client.post("/api/signatures", json={"data_url": "javascript:alert(1)"})
    assert res.status_code == 400


def test_stamps_have_defaults_and_crud(client):
    stamps = client.get("/api/stamps").json()
    assert "APROVADO" in [s["text"] for s in stamps]
    created = client.post("/api/stamps", json={"text": "  Conferido ", "color": [0, 0, 1]}).json()
    assert created["text"] == "Conferido"
    assert client.delete(f"/api/stamps/{created['id']}").status_code == 204
    assert client.post("/api/stamps", json={"text": "  "}).status_code == 400
