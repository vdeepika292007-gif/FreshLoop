import base64
import io
import json
import os
import re
import urllib.request
from flask import Blueprint, jsonify, request

ocr_bp = Blueprint("ocr", __name__)


def extract_with_gemini(content_base64: str, mime_type: str):
    """Optional Gemini structuring when GEMINI_API_KEY and ENABLE_LLM_OCR=true are set."""
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    enabled = os.environ.get("ENABLE_LLM_OCR", "false").lower() == "true"
    if not api_key or not enabled:
        return None

    prompt = (
        "Extract invoice fields as strict JSON with keys: "
        "supplierName (string|null), invoiceNumber (string|null), invoiceDate (YYYY-MM-DD|null), "
        "taxTotal (number|null), total (number|null), "
        "lineItems (array of {rawName, quantity, unit, rate, amount}). "
        "Do not invent missing values; use null if uncertain."
    )
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {"inline_data": {"mime_type": mime_type, "data": content_base64}},
                ]
            }
        ],
        "generationConfig": {"responseMimeType": "application/json"},
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            text = body["candidates"][0]["content"]["parts"][0]["text"]
            data = json.loads(text)
            items = data.get("lineItems") or []
            for item in items:
                item.setdefault("confidence", "medium")
            return {
                "ocrAvailable": True,
                "source": "gemini",
                "supplierName": data.get("supplierName"),
                "invoiceNumber": data.get("invoiceNumber"),
                "invoiceDate": data.get("invoiceDate"),
                "lineItems": items,
                "taxTotal": data.get("taxTotal"),
                "total": data.get("total"),
                "fieldConfidence": {
                    "supplierName": "medium" if data.get("supplierName") else "none",
                    "invoiceNumber": "medium" if data.get("invoiceNumber") else "none",
                    "invoiceDate": "medium" if data.get("invoiceDate") else "none",
                    "lineItems": "medium" if items else "none",
                    "total": "medium" if data.get("total") is not None else "none",
                },
            }
    except Exception:
        return None

LINE_ITEM_REGEX = re.compile(
    r"^([A-Za-z][A-Za-z0-9\s\-/]+?)\s+(\d+(?:\.\d+)?)\s*(kg|g|liters|litre|l|ml|count|pcs|boxes|packs)\s+(?:@|Rs\.?|INR|₹)?\s*(\d+(?:\.\d+)?)(?:\s+(\d+(?:\.\d+)?))?$",
    re.IGNORECASE,
)


def parse_invoice_text(raw_text: str):
    lines = [ln.strip() for ln in (raw_text or "").splitlines() if ln.strip()]
    supplier_name = None
    invoice_number = None
    invoice_date = None
    total = None
    tax_total = None
    items = []

    for ln in lines:
        if not invoice_number:
            m_inv = re.search(r"(?:invoice|inv|bill)\s*(?:no|number|#|:)?\s*[:#-]?\s*([A-Z0-9\-/]{3,})", ln, re.I)
            if m_inv:
                invoice_number = m_inv.group(1).strip()
        if not invoice_date:
            m_date = re.search(r"\b(\d{4}-\d{2}-\d{2}|\d{2}[/-]\d{2}[/-]\d{4})\b", ln)
            if m_date:
                invoice_date = m_date.group(1).strip()
        if total is None:
            m_tot = re.search(r"(?:grand\s*total|total\s*amount|net\s*payable|total)\s*[:\-]?\s*(?:Rs\.?|INR|₹)?\s*(\d+(?:\.\d+)?)", ln, re.I)
            if m_tot:
                total = float(m_tot.group(1))
        if tax_total is None:
            m_tax = re.search(r"(?:gst|tax)\s*[:\-]?\s*(?:Rs\.?|INR|₹)?\s*(\d+(?:\.\d+)?)", ln, re.I)
            if m_tax:
                tax_total = float(m_tax.group(1))

        m_item = LINE_ITEM_REGEX.match(ln)
        if m_item:
            name, qty, unit, rate, amt = m_item.groups()
            qty_f = float(qty)
            rate_f = float(rate)
            amt_f = float(amt) if amt else round(qty_f * rate_f, 2)
            items.append(
                {
                    "rawName": name.strip(),
                    "quantity": qty_f,
                    "unit": unit.lower(),
                    "rate": rate_f,
                    "amount": amt_f,
                    "confidence": "medium",
                }
            )

    if lines and not supplier_name:
        first = lines[0]
        if not re.search(r"invoice|tax|gst|bill", first, re.I):
            supplier_name = first

    return {
        "supplierName": supplier_name,
        "invoiceNumber": invoice_number,
        "invoiceDate": invoice_date,
        "lineItems": items,
        "taxTotal": tax_total,
        "total": total,
        "fieldConfidence": {
            "supplierName": "medium" if supplier_name else "none",
            "invoiceNumber": "high" if invoice_number else "none",
            "invoiceDate": "high" if invoice_date else "none",
            "lineItems": "medium" if items else "none",
            "total": "medium" if total is not None else "none",
        },
    }


@ocr_bp.route("/invoice", methods=["POST"])
def extract_invoice():
    payload = request.get_json(silent=True) or {}
    raw_text = payload.get("rawText")
    mime_type = payload.get("mimeType", "")
    content_base64 = payload.get("contentBase64", "")

    if raw_text and isinstance(raw_text, str):
        parsed = parse_invoice_text(raw_text)
        return jsonify({"ocrAvailable": True, "source": "text", **parsed}), 200

    if not content_base64:
        return jsonify({"error": "Provide contentBase64 or rawText"}), 400

    try:
        clean_b64 = content_base64.split(",", 1)[-1]
        file_bytes = base64.b64decode(clean_b64)
    except Exception:
        return jsonify({"error": "Invalid base64 payload"}), 400

    # Optional LLM structuring if explicitly configured via GEMINI_API_KEY + ENABLE_LLM_OCR=true
    if mime_type in ("application/pdf", "image/jpeg", "image/png", "image/webp"):
        gemini_result = extract_with_gemini(clean_b64, mime_type)
        if gemini_result is not None:
            return jsonify(gemini_result), 200

    extracted_text = ""
    if mime_type == "application/pdf":
        try:
            import pdfplumber  # type: ignore

            with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
                extracted_text = "\n".join(page.extract_text() or "" for page in pdf.pages)
        except ImportError:
            return jsonify(
                {
                    "ocrAvailable": False,
                    "message": "PDF text extraction library (pdfplumber) is not installed. Proceed with manual invoice entry.",
                    "lineItems": [],
                    "fieldConfidence": {},
                }
            ), 200
    else:
        return jsonify(
            {
                "ocrAvailable": False,
                "message": "Image OCR engine is not configured on this host. Proceed with manual invoice entry.",
                "lineItems": [],
                "fieldConfidence": {},
            }
        ), 200

    if not extracted_text.strip():
        return jsonify(
            {
                "ocrAvailable": False,
                "message": "No selectable text found in PDF. Proceed with manual invoice entry.",
                "lineItems": [],
                "fieldConfidence": {},
            }
        ), 200

    parsed = parse_invoice_text(extracted_text)
    return jsonify({"ocrAvailable": True, "source": "pdf", **parsed}), 200
