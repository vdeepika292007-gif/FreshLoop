from flask import Blueprint, request, jsonify
from pydantic import ValidationError
from app.schemas.insight_schema import (
    InsightGenerationRequest,
    InsightGenerationResponse,
)
from app.services.analytics import (
    analyze_operational_data,
    answer_assistant_question,
    forecast_ingredient_demand,
    MODEL_VERSION,
)

insights_bp = Blueprint("insights", __name__)

@insights_bp.route("/ping", methods=["GET"])
def ping():
    return jsonify({
        "status": "ok",
        "service": "freshloop-ai-service",
        "modelVersion": MODEL_VERSION,
        "advisory": True
    }), 200

@insights_bp.route("/generate", methods=["POST"])
def generate_insights():
    try:
        body = request.get_json(silent=True)
        if body is None:
            return jsonify({
                "error": "Bad Request",
                "message": "Missing JSON request body",
                "status": 400
            }), 400

        # Validate with Pydantic
        gen_request = InsightGenerationRequest.model_validate(body)

        # Run analytics algorithms
        insights = analyze_operational_data(gen_request)

        response = InsightGenerationResponse(
            success=True,
            modelVersion=MODEL_VERSION,
            insights=insights,
        )

        return jsonify(response.model_dump()), 200

    except ValidationError as ve:
        return jsonify({
            "error": "Validation Error",
            "message": "Invalid input schema for insight generation",
            "details": ve.errors(),
            "status": 422
        }), 422
    except Exception as e:
        return jsonify({
            "error": "Internal Error",
            "message": f"Analytical computation error: {str(e)}",
            "status": 500
        }), 500


@insights_bp.route("/ask", methods=["POST"])
def ask_assistant():
    try:
        body = request.get_json(silent=True)
        if not body or not str(body.get("question", "")).strip():
            return jsonify({
                "error": "Bad Request",
                "message": "A non-empty question is required",
                "status": 400
            }), 400

        result = answer_assistant_question(body)
        return jsonify({"success": True, "data": result}), 200
    except Exception as e:
        return jsonify({
            "error": "Internal Error",
            "message": f"Assistant error: {str(e)}",
            "status": 500
        }), 500


@insights_bp.route("/forecast", methods=["POST"])
def forecast_demand():
    try:
        body = request.get_json(silent=True)
        if not body:
            return jsonify({
                "error": "Bad Request",
                "message": "Missing JSON request body",
                "status": 400
            }), 400

        result = forecast_ingredient_demand(body)
        return jsonify({"success": True, "data": result}), 200
    except Exception as e:
        return jsonify({
            "error": "Internal Error",
            "message": f"Forecast computation error: {str(e)}",
            "status": 500
        }), 500
