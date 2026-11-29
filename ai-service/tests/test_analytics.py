import pytest
from app import create_app

@pytest.fixture
def client():
    app = create_app({"TESTING": True, "INTERNAL_SERVICE_SECRET": "test_ai_secret"})
    with app.test_client() as client:
        yield client

def test_generate_insights_unauthorized(client):
    res = client.post("/api/v1/insights/generate", json={})
    assert res.status_code == 401

def test_generate_insights_sparse_data(client):
    payload = {
        "organizationId": "org-123",
        "startDate": "2026-11-01T00:00:00Z",
        "endDate": "2026-11-24T00:00:00Z",
        "wasteRecords": [
            {
                "ingredientId": "ing-1",
                "ingredientName": "Lettuce",
                "category": "Produce",
                "reason": "Spoilage",
                "quantity": 1.2,
                "unit": "kg",
                "recordedAt": "2026-11-20T10:00:00Z"
            }
        ],
        "movementRecords": [],
        "upcomingBatches": []
    }

    res = client.post(
        "/api/v1/insights/generate",
        headers={"X-Internal-Service-Key": "test_ai_secret"},
        json=payload
    )

    assert res.status_code == 200
    data = res.get_json()
    assert data["success"] is True
    assert len(data["insights"]) >= 1
    # Sparse data baseline check
    assert data["insights"][0]["category"] == "general"
    assert "Baseline" in data["insights"][0]["title"]
    assert data["insights"][0]["humanReviewRequired"] is True
    assert "Mandatory Notice" in data["foodSafetySafequard"]

def test_generate_insights_rich_data(client):
    payload = {
        "organizationId": "org-456",
        "startDate": "2026-11-01T00:00:00Z",
        "endDate": "2026-11-24T00:00:00Z",
        "wasteRecords": [
            {
                "ingredientId": "ing-1",
                "ingredientName": "Roma Tomatoes",
                "category": "Produce",
                "reason": "Spoilage",
                "quantity": 5.0,
                "unit": "kg",
                "recordedAt": "2026-11-10T10:00:00Z"
            },
            {
                "ingredientId": "ing-1",
                "ingredientName": "Roma Tomatoes",
                "category": "Produce",
                "reason": "Spoilage",
                "quantity": 4.5,
                "unit": "kg",
                "recordedAt": "2026-11-15T10:00:00Z"
            },
            {
                "ingredientId": "ing-2",
                "ingredientName": "Whole Milk",
                "category": "Dairy",
                "reason": "Overproduction",
                "quantity": 2.0,
                "unit": "liters",
                "recordedAt": "2026-11-18T10:00:00Z"
            },
            {
                "ingredientId": "ing-1",
                "ingredientName": "Roma Tomatoes",
                "category": "Produce",
                "reason": "Spoilage",
                "quantity": 3.0,
                "unit": "kg",
                "recordedAt": "2026-11-22T10:00:00Z"
            }
        ],
        "movementRecords": [],
        "upcomingBatches": [
            {
                "batchId": "batch-1",
                "ingredientName": "Roma Tomatoes",
                "currentQuantity": 15.0,
                "unit": "kg",
                "urgency": "due_today"
            }
        ]
    }

    res = client.post(
        "/api/v1/insights/generate",
        headers={"X-Internal-Service-Key": "test_ai_secret"},
        json=payload
    )

    assert res.status_code == 200
    data = res.get_json()
    assert data["success"] is True
    assert len(data["insights"]) >= 2

    # Check waste pattern detection
    pattern_insight = next((i for i in data["insights"] if i["category"] == "waste_pattern"), None)
    assert pattern_insight is not None
    assert "Spoilage" in pattern_insight["title"]

    # Check top loss item detection
    velocity_insight = next((i for i in data["insights"] if i["category"] == "stock_velocity"), None)
    assert velocity_insight is not None
    assert "Roma Tomatoes" in velocity_insight["title"]


def test_ask_assistant_highest_waste(client):
    payload = {
        "organizationId": "org-456",
        "currency": "USD",
        "question": "Which ingredient has the highest recorded waste cost?",
        "wasteRecords": [
            {
                "ingredientId": "ing-1",
                "ingredientName": "Atlantic Salmon",
                "reason": "Spoilage",
                "quantity": 2.0,
                "unit": "kg",
                "estimatedCost": 45.0,
                "recordedAt": "2026-11-28T10:00:00Z",
            },
            {
                "ingredientId": "ing-2",
                "ingredientName": "Roma Tomatoes",
                "reason": "Preparation Waste",
                "quantity": 3.0,
                "unit": "kg",
                "estimatedCost": 9.6,
                "recordedAt": "2026-11-28T12:00:00Z",
            },
        ],
        "movementRecords": [],
        "lowStockItems": [],
        "upcomingBatches": [],
    }
    res = client.post(
        "/api/v1/insights/ask",
        headers={"X-Internal-Service-Key": "test_ai_secret"},
        json=payload,
    )
    assert res.status_code == 200
    body = res.get_json()
    assert body["success"] is True
    assert "Atlantic Salmon" in body["data"]["answer"]
    assert body["data"]["humanReviewRequired"] is True


def test_forecast_insufficient_and_sufficient_data(client):
    payload = {
        "organizationId": "org-456",
        "horizonDays": 7,
        "ingredients": [
            {"id": "ing-1", "name": "Roma Tomatoes", "baseUnit": "kg", "currentStock": 12.0},
            {"id": "ing-2", "name": "Truffle Oil", "baseUnit": "liters", "currentStock": 2.0},
        ],
        "movementRecords": [
            {"type": "use", "ingredientId": "ing-1", "quantity": 4.0, "unit": "kg", "occurredAt": "2026-11-25T10:00:00Z"},
            {"type": "use", "ingredientId": "ing-1", "quantity": 5.0, "unit": "kg", "occurredAt": "2026-11-26T10:00:00Z"},
            {"type": "use", "ingredientId": "ing-1", "quantity": 6.0, "unit": "kg", "occurredAt": "2026-11-27T10:00:00Z"},
            {"type": "use", "ingredientId": "ing-2", "quantity": 0.5, "unit": "liters", "occurredAt": "2026-11-27T10:00:00Z"},
        ],
    }
    res = client.post(
        "/api/v1/insights/forecast",
        headers={"X-Internal-Service-Key": "test_ai_secret"},
        json=payload,
    )
    assert res.status_code == 200
    forecasts = res.get_json()["data"]["forecasts"]
    tomato = next(f for f in forecasts if f["ingredientId"] == "ing-1")
    truffle = next(f for f in forecasts if f["ingredientId"] == "ing-2")

    assert tomato["status"] == "forecast_ready"
    assert tomato["projectedDemand"] == 35.0
    assert truffle["status"] == "insufficient_data"
    assert truffle["projectedDemand"] is None
