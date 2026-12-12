import base64
from app import create_app


def test_ocr_rule_based_text_extraction():
    app = create_app({"TESTING": True, "INTERNAL_SERVICE_SECRET": "test-secret"})
    client = app.test_client()

    sample_text = (
        "FreshFarm Produce\n"
        "Invoice No: INV-2026-441\n"
        "Date: 2026-12-08\n"
        "Tomatoes 10 kg 45 450\n"
        "Paneer 5 kg 380 1900\n"
        "Total: 2350\n"
    )
    res = client.post(
        "/api/v1/ocr/invoice",
        headers={"X-Internal-Service-Key": "test-secret"},
        json={"rawText": sample_text},
    )
    assert res.status_code == 200
    data = res.get_json()
    assert data["ocrAvailable"] is True
    assert data["invoiceNumber"] == "INV-2026-441"
    assert len(data["lineItems"]) == 2
    assert data["lineItems"][0]["rawName"] == "Tomatoes"
    assert data["total"] == 2350.0


def test_ocr_image_graceful_fallback_without_tesseract():
    app = create_app({"TESTING": True, "INTERNAL_SERVICE_SECRET": "test-secret"})
    client = app.test_client()

    res = client.post(
        "/api/v1/ocr/invoice",
        headers={"X-Internal-Service-Key": "test-secret"},
        json={
            "mimeType": "image/jpeg",
            "contentBase64": base64.b64encode(b"\xff\xd8\xff\xe0dummy").decode("ascii"),
        },
    )
    assert res.status_code == 200
    data = res.get_json()
    assert data["ocrAvailable"] is False
    assert "manual invoice entry" in data["message"].lower()
