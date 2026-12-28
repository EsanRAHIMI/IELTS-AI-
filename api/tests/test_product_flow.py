"""Exercise real routers without live accounts, external storage or model calls."""
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

import database as db
from main import app, API_PREFIX
from sources import routes
from ai import service


def test_study_journey(monkeypatch):
    monkeypatch.setattr(db, "_db", AsyncMongoMockClient().practice)
    monkeypatch.setattr(routes, "schedule_job", lambda job_id: None)
    monkeypatch.setattr(service, "get_provider", lambda *args: None)
    client = TestClient(app, base_url="http://testserver" + API_PREFIX + "/")
    creds = {"email": "learner@example.org", "password": "Study-Example-91"}
    assert client.get("study/daily-plan").status_code == 401
    registration = client.post("auth/register", json=creds)
    assert registration.status_code == 201
    assert "passwordHash" not in registration.json()["user"]
    login = client.post("auth/login", json=creds)
    assert login.status_code == 200
    client.headers["Authorization"] = "Bearer " + login.json()["accessToken"]
    assert client.put("auth/me/settings", json={"targetBand": 7.5, "dailyTarget": 17}).status_code == 200
    plan = client.get("study/daily-plan").json()
    assert (plan["dailyTarget"], plan["targetBand"]) == (17, 7.5)
    source = client.post("sources/text", json={"text": "The city added two bus lanes to improve travel times."})
    assert source.status_code == 201
    for path in ("auth/me", "sources", "jobs", "jobs/" + source.json()["jobId"],
                 "dashboard", "progress", "orientation", "vocabulary", "phrases",
                 "patterns", "study/cards", "study/queue", "study/quiz", "study/quiz/session"):
        assert client.get(path).status_code == 200, path
    assert client.post("auth/logout").status_code == 200
    assert client.get("auth/me").status_code == 401


def test_health_tracks_database(monkeypatch):
    client = TestClient(app)
    for connected, status in [(False, 503), (True, 200)]:
        async def ping():
            return connected
        monkeypatch.setattr(db, "ping", ping)
        response = client.get(API_PREFIX + "/health")
        assert response.status_code == status
        assert response.json()["db"] is connected
