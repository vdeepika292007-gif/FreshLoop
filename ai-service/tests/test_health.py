import pytest
from app import create_app

@pytest.fixture
def client():
    app = create_app({"TESTING": True, "INTERNAL_SERVICE_SECRET": "test_secret"})
    with app.test_client() as client:
        yield client

def test_health_endpoint(client):
    response = client.get("/health")
    assert response.status_code == 200
    data = response.get_json()
    assert data["status"] == "healthy"
    assert data["service"] == "freshloop-ai-service"

def test_readiness_endpoint(client):
    response = client.get("/health/ready")
    assert response.status_code == 200
    assert response.get_json()["ready"] is True

def test_unauthorized_internal_endpoint(client):
    response = client.get("/api/v1/insights/ping")
    assert response.status_code == 401

def test_authorized_internal_endpoint(client):
    response = client.get(
        "/api/v1/insights/ping",
        headers={"X-Internal-Service-Key": "test_secret"}
    )
    assert response.status_code == 200
    assert response.get_json()["status"] == "ok"
