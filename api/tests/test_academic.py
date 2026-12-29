from datetime import date
import hashlib

from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import academic
import database as db
from academic_library import DOCUMENTS, LEVELS
from auth.dependencies import get_current_user
import academic_library
from main import API_PREFIX, app


def test_account_plan_and_private_history(monkeypatch):
    store = AsyncMongoMockClient().practice
    monkeypatch.setattr(db, "_db", store)
    monkeypatch.setattr(academic, "local_day", lambda _: date(2026, 1, 10))
    client = TestClient(app)
    url = f"{API_PREFIX}/academic"
    assert client.get(url).status_code == 401
    user = {"id": "one", "email": "one@example.org"}
    app.dependency_overrides[get_current_user] = lambda: user
    try:
        assert client.get(url).json()["history"] == []
        body = {
            "date": "2026-01-10",
            "bands": {"listening": 8, "reading": 7.5, "writing": 6, "speaking": 7},
            "minutes": {"writing": 20, "reading": 10},
            "notes": "Repeat the evidence paragraph.",
        }
        assert client.put(url + "/today", json={**body, "date": "2026-01-09"}).status_code == 409
        saved = client.put(url + "/today", json=body).json()
        assert saved["tomorrow"]["focus"] == "writing"
        assert saved["tomorrow"]["minutes"]["writing"] == 50
        assert sum(saved["tomorrow"]["minutes"].values()) == 105
        assert client.put(url + "/today", json=body).status_code == 200
        assert len(client.get(url).json()["history"]) == 1
        monkeypatch.setattr(academic, "local_day", lambda _: date(2026, 1, 11))
        tomorrow = client.get(url).json()
        assert tomorrow["today"] == saved["tomorrow"]
        assert tomorrow["current"] is None
        user = {"id": "two", "email": "two@example.org"}
        assert client.get(url).json()["history"] == []
    finally:
        app.dependency_overrides.clear()


def test_publication_private_progress_and_reset_scope(monkeypatch):
    monkeypatch.setattr(db, "_db", AsyncMongoMockClient().practice)
    monkeypatch.setattr(academic_library, "PUBLICATION_DIGEST", hashlib.sha256(b"test-release").hexdigest())
    client = TestClient(app)
    url = f"{API_PREFIX}/academic/library"
    user = {"id": "learner", "email": "learner@example.org"}
    app.dependency_overrides[get_current_user] = lambda: user
    sample = {"text": "sample", "meaning": "نمونه", "category": "Nouns", "page": 4, "kind": "word"}
    pack = {"items": {level: [sample] for level in LEVELS}}
    try:
        assert client.put(url + "/publish", json=pack).status_code == 403
        user = {"id": "owner", "email": "owner@example.org"}
        client.headers["X-Academic-Release"] = "test-release"
        assert client.put(url + "/publish", json=pack).status_code == 409
        for name in DOCUMENTS:
            assert client.put(url + "/publish/pdf/" + name, files={"file": ("study.pdf", b"%PDF-1.7", "application/pdf")}).status_code == 200
        assert client.put(url + "/publish", json=pack).status_code == 200
        assert client.put(url + "/publish", json=pack).status_code == 409
        del client.headers["X-Academic-Release"]
        assert client.put(url + "/items/B2/0", json={"known": True}).status_code == 200
        assert client.get(url + "/items/B2?due=true").json()["items"] == []
        assert client.post(f"{API_PREFIX}/sources/text", json={"text": "An example to keep in the owner's account."}).status_code == 201
        user = {"id": "learner", "email": "learner@example.org"}
        assert client.get(url + "/items/B2?due=true").json()["items"][0]["meaning"] == "نمونه"
        assert client.get(url + "/pdf/B2-workbook").content == b"%PDF-1.7"
        assert client.post(url + "/reset", json={"email":"owner@example.org", "confirmation":"DELETE STUDY DATA"}).status_code == 422
        assert client.post(url + "/reset", json={"email":user["email"], "confirmation":"DELETE STUDY DATA"}).status_code == 200
        assert client.get(url).json()["available"]
        user = {"id": "owner", "email": "owner@example.org"}
        assert client.get(url + "/items/B2").json()["items"][0]["known"]
        assert client.get(f"{API_PREFIX}/sources").json()["total"] == 1
    finally:
        app.dependency_overrides.clear()
