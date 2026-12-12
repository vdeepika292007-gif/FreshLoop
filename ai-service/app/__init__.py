import os
from flask import Flask, jsonify, request

def create_app(test_config=None):
    app = Flask(__name__)
    
    # Max request body 5MB
    app.config["MAX_CONTENT_LENGTH"] = 5 * 1024 * 1024
    
    # Internal shared secret
    app.config["INTERNAL_SERVICE_SECRET"] = os.environ.get(
        "INTERNAL_SERVICE_SECRET", 
        "freshloop_internal_ai_service_shared_secret_token_12345"
    )
    
    if test_config:
        app.config.update(test_config)

    # Register Blueprints
    from app.routes.health import health_bp
    from app.routes.insights import insights_bp
    from app.routes.ocr import ocr_bp

    app.register_blueprint(health_bp)
    app.register_blueprint(insights_bp, url_prefix="/api/v1/insights")
    app.register_blueprint(ocr_bp, url_prefix="/api/v1/ocr")

    # Global security / authentication for internal endpoints
    @app.before_request
    def authenticate_internal_request():
        # Exclude health endpoints from internal key requirement
        if request.path.startswith("/health"):
            return None
            
        auth_header = request.headers.get("X-Internal-Service-Key")
        expected_secret = app.config.get("INTERNAL_SERVICE_SECRET")
        
        if not auth_header or auth_header != expected_secret:
            return jsonify({
                "error": "Unauthorized",
                "message": "Invalid or missing internal service security token",
                "status": 401
            }), 401
        return None

    # Error Handlers
    @app.errorhandler(400)
    def bad_request(e):
        return jsonify({"error": "Bad Request", "message": str(e), "status": 400}), 400

    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"error": "Not Found", "message": "The requested resource was not found", "status": 404}), 404

    @app.errorhandler(422)
    def unprocessable(e):
        return jsonify({"error": "Unprocessable Entity", "message": str(e), "status": 422}), 422

    @app.errorhandler(500)
    def internal_error(e):
        return jsonify({"error": "Internal Server Error", "message": "An unexpected server error occurred", "status": 500}), 500

    return app
