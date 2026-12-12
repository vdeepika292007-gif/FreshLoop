import os
from flask import Blueprint, jsonify

health_bp = Blueprint("health", __name__)

@health_bp.route("/health", methods=["GET"])
def health_check():
    gemini_configured = bool(os.environ.get("GEMINI_API_KEY", "").strip()) and os.environ.get("ENABLE_LLM_OCR", "false").lower() == "true"
    return jsonify({
        "status": "healthy",
        "service": "freshloop-ai-service",
        "version": "1.0.0",
        "geminiConfigured": gemini_configured,
        "food_safety_safequard": "Advisory only. No automated expiry/safety verdicts."
    }), 200

@health_bp.route("/health/ready", methods=["GET"])
def readiness_check():
    return jsonify({
        "status": "ready",
        "service": "freshloop-ai-service",
        "ready": True
    }), 200
