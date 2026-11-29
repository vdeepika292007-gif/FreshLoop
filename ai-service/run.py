import os
from dotenv import load_dotenv
from app import create_app

load_dotenv()

app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("FLASK_RUN_PORT", 5001))
    host = os.environ.get("FLASK_RUN_HOST", "127.0.0.1")
    app.run(host=host, port=port, debug=False)
