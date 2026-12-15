import os
import tempfile
import pytest
from fastapi.testclient import TestClient

# Use an isolated temporary database for automated pytest runs
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db.name}"
os.environ["ENVIRONMENT"] = "test"
os.environ["SECRET_KEY"] = "test-secret-key-at-least-32-characters-long"
os.environ["RATE_LIMIT_DEFAULT"] = "1000/minute"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health_and_public_homepage_endpoints(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"

    pub = client.get("/api/v1/public/overview")
    assert pub.status_code == 200
    pub_body = pub.json()
    assert pub_body["total_requests"] > 0
    assert pub_body["source"] == "simulated_demo"


def test_register_login_and_profile(client):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Test Engineer",
            "email": "test.engineer@example.com",
            "password": "StrongPassword#2026",
            "organization": "QA Labs",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    assert token

    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "test.engineer@example.com"
    assert me.json()["role"] == "member"

    # Member cannot access admin endpoint (RBAC check)
    forbidden = client.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {token}"})
    assert forbidden.status_code == 403


def test_admin_rbac_and_analytics_modules(client):
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@aetherpulse.ai", "password": "AdminDemo#2026"},
    )
    assert login.status_code == 200
    admin_token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Admin overview
    adm = client.get("/api/v1/admin/overview", headers=headers)
    assert adm.status_code == 200
    assert len(adm.json()["users"]) >= 2

    # Core analytics modules
    for path in [
        "/api/v1/analytics/overview",
        "/api/v1/monitoring/live",
        "/api/v1/analytics/tokens",
        "/api/v1/analytics/costs?granularity=daily",
        "/api/v1/analytics/performance",
        "/api/v1/traces",
        "/api/v1/prompts",
        "/api/v1/evaluations",
        "/api/v1/diagnostics/errors",
        "/api/v1/alerts",
        "/api/v1/alerts/rules",
    ]:
        resp = client.get(path, headers=headers)
        assert resp.status_code == 200, f"Endpoint {path} failed: {resp.text}"


def test_sdk_ingestion_api_key_and_anomaly_scan(client):
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "engineer@aetherpulse.ai", "password": "EngineerDemo#2026"},
    )
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Generate ingestion API key
    key_resp = client.post("/api/v1/keys", json={"name": "pytest-sdk"}, headers=headers)
    assert key_resp.status_code == 201
    raw_key = key_resp.json()["raw_key"]

    # Ingest live external trace using X-API-Key
    ingest = client.post(
        "/api/v1/ingest/trace",
        headers={"X-API-Key": raw_key},
        json={
            "model": "gpt-4o-mini",
            "prompt_text": "What is OpenTelemetry?",
            "response_text": "OpenTelemetry is an observability framework for traces, metrics, and logs.",
            "input_tokens": 18,
            "output_tokens": 22,
            "latency_ms": 410.5,
            "status": "success",
            "spans": [
                {"name": "retriever.lookup", "span_type": "retriever", "duration_ms": 65.0},
                {"name": "llm.chat", "span_type": "llm", "duration_ms": 340.0},
            ],
        },
    )
    assert ingest.status_code == 201
    assert ingest.json()["data_source"] == "sdk_ingest"

    # Simulated failure probe triggers alert + error cluster
    fail_probe = client.post(
        "/api/v1/llm/execute",
        headers=headers,
        json={
            "prompt": "Test failure handling",
            "model": "gpt-4o-mini",
            "mode": "simulate",
            "simulate_failure": True,
        },
    )
    assert fail_probe.status_code == 200
    assert fail_probe.json()["status"] == "error"

    # Run evaluation + human feedback
    ev = client.post(
        "/api/v1/evaluations/run",
        headers=headers,
        json={
            "prompt_text": "Explain JWT authentication",
            "response_text": "JWT authentication uses signed JSON tokens to verify stateless API requests.",
            "reference_context": "JWT uses signed tokens for stateless API auth.",
        },
    )
    assert ev.status_code == 201
    eval_id = ev.json()["id"]
    assert ev.json()["is_automated_estimate"] is True

    fb = client.post(
        f"/api/v1/evaluations/{eval_id}/feedback",
        headers=headers,
        json={
            "human_verified_factual": True,
            "human_rating": 5,
            "human_feedback_note": "Confirmed accurate.",
        },
    )
    assert fb.status_code == 200

    # Run ML anomaly scan
    scan = client.post("/api/v1/diagnostics/scan", headers=headers)
    assert scan.status_code == 200
    assert scan.json()["status"] == "completed"


def test_websocket_telemetry_connection(client):
    with client.websocket_connect("/ws/telemetry") as ws:
        msg = ws.receive_json()
        assert msg["type"] == "connected"
        ws.send_text('{"type":"ping"}')
        pong = ws.receive_json()
        assert pong["type"] == "pong"
